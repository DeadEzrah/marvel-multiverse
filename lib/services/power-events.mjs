import { updateChatMessageFlags } from "../chat-message-state.mjs";
import { getRollContext } from "../roll-context.mjs";
import { getAttackResolution } from "../attack-resolution.mjs";
import { getDamageContext } from "../damage-calculation.mjs";
import { getDamageApplications } from "../damage-application.mjs";
import { getFocusTransactions, parseFocusCost } from "../focus-automation.mjs";
import { resolveFocusScaling } from "../focus-scaling.mjs";
import { validateActiveEffect } from "../validation.mjs";
import { normalizeConditionKey } from "../conditions.mjs";
import { canMutateMessage, hasActorMutationPermission } from "./mutation-preflight.mjs";
import { grantFutureRollModifier } from "./future-roll-modifiers.mjs";
import { resolveActiveCombat } from "./round-targeting.mjs";

const POWER_EVENTS_VERSION = 1;
const MAX_EVENT_DEPTH = 10;
let powerEffectSweepQueue = Promise.resolve();

// Triggers that can be reliably emitted from the current workflow.
const ACTIVE_TRIGGERS = new Set([
  "action-declared",
  "before-roll",
  "after-roll",
  "source-success",
  "source-failure",
  "source-fantastic-success",
  "target-hit",
  "target-miss",
  "target-fantastic-hit",
  "damage-calculated",
  "damage-applied",
  "focus-damage-applied",
  "health-damage-applied",
  "source-effect-applied",
  "target-effect-applied",
  "escape-succeeded",
  "escape-failed",
  "concentration-started",
  "concentration-ended",
  // Schema-valid and matchable, but only ever actually emitted when the GM turns on the
  // "enableTurnBasedTriggers" world setting (see sweepTurnBoundaryTriggers below) - unlike the
  // rest of this set, "whose turn triggers whom" across arbitrary stored messages isn't an
  // officially confirmed procedure, so it stays opt-in.
  "start-of-source-turn",
  "end-of-source-turn",
  "start-of-target-turn",
  "end-of-target-turn",
]);

// Triggers that are recognized, schema-valid names, but not yet wired to a reliable emission point.
const RESERVED_TRIGGERS = new Set([
  "target-check-success",
  "target-check-failure",
  "target-check-fantastic-success",
  "opposed-check-won",
  "opposed-check-lost",
  "effect-removed",
]);

const TRIGGER_ALIASES = Object.freeze({
  onHit: "target-hit",
  onMiss: "target-miss",
  onFantastic: "target-fantastic-hit",
  onSuccess: "source-success",
  onFailure: "source-failure",
  onSaveSuccess: "target-check-success",
  onSaveFailure: "target-check-failure",
});

const RECIPIENT_TYPES = new Set([
  "source",
  "target",
  "all-hit-targets",
  "all-failed-targets",
  "all-fantastic-targets",
  "selected-target",
  "self-and-target",
]);

const OUTCOME_TYPES = new Set([
  "status",
  "active-effect",
  "damage",
  "healing",
  "resource-change",
  "forced-movement",
  "resize",
  "play-effect",
  "follow-up-check",
  "escape-check",
  "concentration",
  "future-roll-modifier",
  "remove-status",
  "remove-effect",
  "chat-note",
  "manual",
]);

// Outcome types this engine can safely execute today, with no config gate. "manual" is
// intentionally excluded: it must always surface as a distinct "Manual Special Event" needing
// GM attention, never silently marked as successfully applied.
const AUTOMATED_OUTCOME_TYPES = new Set([
  "status",
  "active-effect",
  "remove-status",
  "remove-effect",
  "chat-note",
  "concentration",
  "future-roll-modifier",
]);

// Outcome types with no confirmed official ruling backing them (unlike the ones above, which are
// direct data/status mutations already covered elsewhere in the rules). Only automated when the
// GM explicitly opts in via the "enableExperimentalPowerOutcomes" world setting.
const EXPERIMENTAL_OUTCOME_TYPES = new Set([
  "damage",
  "healing",
  "resource-change",
  "forced-movement",
  "resize",
]);

// Purely cosmetic outcome types (no rules impact at all) gated behind their own setting since
// they depend on an optional third-party module (Sequencer, used to play JB2A-style animations).
const EFFECT_PLAYBACK_OUTCOME_TYPES = new Set(["play-effect"]);

function isOutcomeTypeAutomated(type) {
  if (AUTOMATED_OUTCOME_TYPES.has(type)) return true;
  if (EXPERIMENTAL_OUTCOME_TYPES.has(type)) {
    return Boolean(globalThis.game?.settings?.get?.("marvel-multiverse", "enableExperimentalPowerOutcomes"));
  }
  if (EFFECT_PLAYBACK_OUTCOME_TYPES.has(type)) {
    return Boolean(globalThis.game?.settings?.get?.("marvel-multiverse", "enableSequencerEffects"));
  }
  return false;
}

const STATUS_MODES = new Set(["apply", "remove", "toggle"]);
const STACKING_MODES = new Set(["none", "refresh-duration", "stack-value", "replace", "allow-duplicate"]);

const DURATION_TYPES = new Set([
  "manual",
  "permanent",
  "end-of-source-turn",
  "end-of-source-next-turn",
  "end-of-target-turn",
  "end-of-target-next-turn",
  "start-of-source-turn",
  "start-of-target-turn",
  "rounds",
  "days",
  "concentration",
  "until-sleep",
]);

const REQUIREMENT_TYPES = new Set([
  "target-hit",
  "target-fantastic-hit",
  "source-fantastic-success",
  "damage-type",
  "damage-dealt",
  "minimum-damage",
  "target-has-status",
  "target-lacks-status",
  "source-has-status",
  "source-lacks-status",
  "focus-damage-applied",
  "health-damage-applied",
  "concentration-active",
  "power-option-selected",
]);

const ABILITY_KEYS = new Set(["mle", "agl", "res", "vig", "ego", "log"]);

function createIssue(severity, code, message, details = {}) {
  return { severity, code, message, ...details };
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function getMessageRollContext(message) {
  const context = typeof message?.getFlag === "function"
    ? message.getFlag("marvel-multiverse", "rollContext")
    : null;
  return context ?? getRollContext(message) ?? null;
}

function resolveActorFromUuid(uuid) {
  if (typeof uuid !== "string" || !uuid.trim()) return null;
  if (typeof globalThis.fromUuidSync !== "function") return null;
  const resolved = globalThis.fromUuidSync(uuid);
  if (!resolved) return null;
  if (resolved.documentName === "Actor") return resolved;
  if (resolved.documentName === "Token") return resolved.actor ?? null;
  return null;
}

/* ------------------------------------------ */
/* Trigger normalization                       */
/* ------------------------------------------ */

export function normalizeTrigger(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  const trimmed = value.trim();
  if (ACTIVE_TRIGGERS.has(trimmed) || RESERVED_TRIGGERS.has(trimmed)) return trimmed;
  const aliased = TRIGGER_ALIASES[trimmed];
  return aliased ?? null;
}

/* ------------------------------------------ */
/* Event schema validation                     */
/* ------------------------------------------ */

export function getPowerEvents(item) {
  const events = item?.system?.events ?? item?.events ?? [];
  return Array.isArray(events) ? events : [];
}

function validateDuration(duration, path, issues) {
  if (duration === undefined || duration === null) return;
  if (!isPlainObject(duration) || typeof duration.type !== "string") {
    issues.push(createIssue("error", "EVENT_DURATION_INVALID", "Duration must be an object with a valid type.", { path, value: duration }));
    return;
  }
  if (!DURATION_TYPES.has(duration.type)) {
    issues.push(createIssue("error", "EVENT_DURATION_INVALID", `Unsupported duration type: ${duration.type}`, { path, value: duration.type }));
  }
  if (duration.type === "rounds" && (typeof duration.value !== "number" || !Number.isFinite(duration.value) || duration.value <= 0)) {
    issues.push(createIssue("error", "EVENT_DURATION_INVALID", "Rounds duration requires a positive numeric value.", { path, value: duration.value }));
  }
  if (duration.type === "days" && (typeof duration.value !== "number" || !Number.isFinite(duration.value) || duration.value <= 0)) {
    issues.push(createIssue("error", "EVENT_DURATION_INVALID", "Days duration requires a positive numeric value.", { path, value: duration.value }));
  }
  if (duration.actor !== undefined && !["source", "target"].includes(duration.actor)) {
    issues.push(createIssue("error", "EVENT_DURATION_INVALID", "Duration actor must be source or target.", { path: `${path}.actor`, value: duration.actor }));
  }
  if (duration.requiresConcentration !== undefined && typeof duration.requiresConcentration !== "boolean") {
    issues.push(createIssue("error", "EVENT_DURATION_INVALID", "Duration requiresConcentration must be a boolean.", { path: `${path}.requiresConcentration`, value: duration.requiresConcentration }));
  }
}

function isConcentrationDuration(duration) {
  return duration?.type === "concentration" || duration?.requiresConcentration === true;
}

function validateOutcome(outcome, path, issues, seenOutcomeIds) {
  if (!isPlainObject(outcome)) {
    issues.push(createIssue("error", "EVENT_OUTCOME_INVALID", "Outcome must be an object.", { path, value: outcome }));
    return;
  }
  if (!OUTCOME_TYPES.has(outcome.type)) {
    issues.push(createIssue("error", "EVENT_OUTCOME_INVALID", `Unsupported outcome type: ${outcome.type}`, { path, value: outcome.type }));
    return;
  }
  if (outcome.id) {
    if (seenOutcomeIds.has(outcome.id)) {
      issues.push(createIssue("error", "EVENT_OUTCOME_INVALID", `Duplicate outcome id: ${outcome.id}`, { path, value: outcome.id }));
    }
    seenOutcomeIds.add(outcome.id);
  }

  if (outcome.stacking !== undefined && !STACKING_MODES.has(outcome.stacking)) {
    issues.push(createIssue("error", "EVENT_STACKING_INVALID", `Unsupported stacking mode: ${outcome.stacking}`, { path: `${path}.stacking`, value: outcome.stacking }));
  }

  if (outcome.type === "status") {
    if (typeof outcome.statusId !== "string" || !outcome.statusId.trim()) {
      issues.push(createIssue("error", "EVENT_STATUS_INVALID", "Status outcome requires a statusId.", { path: `${path}.statusId`, value: outcome.statusId }));
    }
    const mode = outcome.mode ?? "apply";
    if (!STATUS_MODES.has(mode)) {
      issues.push(createIssue("error", "EVENT_OUTCOME_INVALID", `Unsupported status mode: ${mode}`, { path: `${path}.mode`, value: mode }));
    }
    if (mode === "toggle") {
      issues.push(createIssue("warning", "EVENT_STATUS_TOGGLE_DISCOURAGED", "Avoid 'toggle' for automated status outcomes; prefer 'apply' or 'remove'.", { path: `${path}.mode`, value: mode }));
    }
    validateDuration(outcome.duration, `${path}.duration`, issues);
  }

  if (outcome.type === "remove-status" && (typeof outcome.statusId !== "string" || !outcome.statusId.trim())) {
    issues.push(createIssue("error", "EVENT_STATUS_INVALID", "remove-status outcome requires a statusId.", { path: `${path}.statusId`, value: outcome.statusId }));
  }

  if (outcome.type === "active-effect") {
    const effect = outcome.effect;
    if (!isPlainObject(effect)) {
      issues.push(createIssue("error", "EVENT_EFFECT_PATH_INVALID", "active-effect outcome requires an effect object.", { path: `${path}.effect`, value: effect }));
    } else {
      const effectValidation = validateActiveEffect(effect, { documentType: "PowerEvent" });
      for (const error of effectValidation.errors) {
        issues.push(createIssue("error", "EVENT_EFFECT_PATH_INVALID", error.message, { path: `${path}.effect`, value: error.value }));
      }
      for (const warning of effectValidation.warnings) {
        issues.push(createIssue("warning", "EVENT_EFFECT_PATH_INVALID", warning.message, { path: `${path}.effect`, value: warning.value }));
      }
      if (effect.transfer === true) {
        issues.push(createIssue("error", "EVENT_RECIPIENT_MISMATCH", "Power event Active Effects must never use transfer:true (would leak target effects onto the source).", { path: `${path}.effect.transfer`, value: true }));
      }
    }
    validateDuration(outcome.duration, `${path}.duration`, issues);
  }

  if (outcome.type === "future-roll-modifier") {
    if (!["edge", "trouble"].includes(outcome.mode)) {
      issues.push(createIssue("error", "EVENT_OUTCOME_INVALID", "future-roll-modifier requires mode: edge or trouble.", { path: `${path}.mode`, value: outcome.mode }));
    }
    if (outcome.count !== undefined && (!Number.isInteger(Number(outcome.count)) || Number(outcome.count) <= 0)) {
      issues.push(createIssue("error", "EVENT_OUTCOME_INVALID", "future-roll-modifier count must be a positive integer.", { path: `${path}.count`, value: outcome.count }));
    }
  }

  if (outcome.type === "follow-up-check") {
    if (typeof outcome.ability === "string" && !ABILITY_KEYS.has(outcome.ability) && outcome.roller !== "opposed") {
      issues.push(createIssue("error", "EVENT_REQUIREMENT_INVALID", `Unknown ability key: ${outcome.ability}`, { path: `${path}.ability`, value: outcome.ability }));
    }
  }

  if ((outcome.type === "damage" || outcome.type === "healing") && typeof outcome.amount !== "number" && typeof outcome.formula !== "string") {
    issues.push(createIssue("error", "EVENT_OUTCOME_INVALID", `${outcome.type} outcome requires a numeric amount or a formula string.`, { path: `${path}`, value: outcome }));
  }

  if (outcome.type === "resource-change") {
    if (!["health", "focus", "karma"].includes(outcome.resource)) {
      issues.push(createIssue("error", "EVENT_OUTCOME_INVALID", "resource-change outcome requires resource: health, focus, or karma.", { path: `${path}.resource`, value: outcome.resource }));
    }
    if (typeof outcome.delta !== "number" && typeof outcome.formula !== "string") {
      issues.push(createIssue("error", "EVENT_OUTCOME_INVALID", "resource-change outcome requires a numeric delta or formula string.", { path, value: outcome }));
    }
  }

  if (outcome.type === "forced-movement") {
    const hasRelative = typeof outcome.dx === "number" || typeof outcome.dy === "number";
    const hasAbsolute = typeof outcome.toX === "number" || typeof outcome.toY === "number";
    if (!hasRelative && !hasAbsolute) {
      issues.push(createIssue("error", "EVENT_OUTCOME_INVALID", "forced-movement outcome requires dx/dy (grid squares) or toX/toY (absolute pixels).", { path, value: outcome }));
    }
  }

  if (outcome.type === "resize" && (typeof outcome.scale !== "number" || !Number.isFinite(outcome.scale) || outcome.scale <= 0)) {
    issues.push(createIssue("error", "EVENT_OUTCOME_INVALID", "resize outcome requires a positive numeric scale.", { path: `${path}.scale`, value: outcome.scale }));
  }

  if (outcome.type === "play-effect" && (typeof outcome.sequencerFile !== "string" || !outcome.sequencerFile.trim())) {
    issues.push(createIssue("error", "EVENT_OUTCOME_INVALID", "play-effect outcome requires a sequencerFile path (e.g. a JB2A asset path).", { path: `${path}.sequencerFile`, value: outcome.sequencerFile }));
  }

  if (outcome.type === "manual" && (typeof outcome.label !== "string" || !outcome.label.trim())) {
    issues.push(createIssue("error", "EVENT_OUTCOME_INVALID", "Manual outcomes require a label describing what to resolve.", { path: `${path}.label`, value: outcome.label }));
  }
}

function validateRequirement(requirement, path, issues) {
  if (!isPlainObject(requirement) || !REQUIREMENT_TYPES.has(requirement.type)) {
    issues.push(createIssue("error", "EVENT_REQUIREMENT_INVALID", `Unsupported requirement type: ${requirement?.type}`, { path, value: requirement?.type }));
    return;
  }
  if (requirement.type === "damage-type" && requirement.value !== "health" && requirement.value !== "focus") {
    issues.push(createIssue("error", "EVENT_REQUIREMENT_INVALID", `Unsupported damage type: ${requirement.value}`, { path: `${path}.value`, value: requirement.value }));
  }
}

export function validatePowerEvents(events, _options = {}) {
  const issues = [];
  const list = Array.isArray(events) ? events : [];
  const seenEventIds = new Set();
  const seenOutcomeIds = new Set();

  list.forEach((event, index) => {
    const path = `events[${index}]`;
    if (!isPlainObject(event)) {
      issues.push(createIssue("error", "EVENT_TRIGGER_INVALID", "Event must be an object.", { path, value: event }));
      return;
    }
    if (typeof event.id !== "string" || !event.id.trim()) {
      issues.push(createIssue("error", "EVENT_TRIGGER_INVALID", "Event is missing a unique id.", { path: `${path}.id`, value: event.id }));
    } else if (seenEventIds.has(event.id)) {
      issues.push(createIssue("error", "EVENT_TRIGGER_INVALID", `Duplicate event id: ${event.id}`, { path: `${path}.id`, value: event.id }));
    } else {
      seenEventIds.add(event.id);
    }

    const normalizedTrigger = normalizeTrigger(event.trigger);
    if (!normalizedTrigger) {
      issues.push(createIssue("error", "EVENT_TRIGGER_INVALID", `Unsupported or ambiguous trigger: ${event.trigger}`, { path: `${path}.trigger`, value: event.trigger }));
    } else if (RESERVED_TRIGGERS.has(normalizedTrigger)) {
      issues.push(createIssue("info", "EVENT_TRIGGER_NOT_YET_EMITTED", `Trigger "${normalizedTrigger}" is recognized but not yet emitted automatically; this event will remain inactive.`, { path: `${path}.trigger`, value: normalizedTrigger }));
    }

    const recipient = event.recipient ?? "target";
    if (!RECIPIENT_TYPES.has(recipient)) {
      issues.push(createIssue("error", "EVENT_RECIPIENT_INVALID", `Unsupported recipient: ${recipient}`, { path: `${path}.recipient`, value: recipient }));
    }

    for (const [reqIndex, requirement] of (event.requirements ?? []).entries()) {
      validateRequirement(requirement, `${path}.requirements[${reqIndex}]`, issues);
    }

    if (!Array.isArray(event.outcomes) || !event.outcomes.length) {
      issues.push(createIssue("warning", "EVENT_OUTCOME_INVALID", "Event has no outcomes defined.", { path: `${path}.outcomes`, value: event.outcomes }));
    } else {
      event.outcomes.forEach((outcome, outcomeIndex) => {
        validateOutcome(outcome, `${path}.outcomes[${outcomeIndex}]`, issues, seenOutcomeIds);
      });
    }
  });

  return {
    valid: !issues.some((issue) => issue.severity === "error"),
    issues,
  };
}

/* ------------------------------------------ */
/* Event evaluation context                    */
/* ------------------------------------------ */

function buildTargetEventContext({ rollContext, attackResolution: _attackResolution, damageContext, damageApplications, targetEntry, item }) {
  const damageEntry = Array.isArray(damageContext?.targets)
    ? damageContext.targets.find((entry) => entry?.targetUuid === targetEntry?.uuid)
    : null;
  const targetActorUuid = targetEntry?.actor?.uuid ?? targetEntry?.actorUuid ?? null;
  const appliedTarget = damageApplications
    .filter((application) => !application?.undone)
    .flatMap((application) => Array.isArray(application?.targets) ? application.targets : [])
    .find((target) =>
      target?.targetUuid === targetEntry?.uuid
      || (targetActorUuid && target?.actorUuid === targetActorUuid));
  const previousValue = Number(appliedTarget?.previousValue);
  const newValue = Number(appliedTarget?.newValue);
  const appliedDamage = Number.isFinite(previousValue) && Number.isFinite(newValue)
    ? Math.max(0, previousValue - newValue)
    : 0;

  return {
    version: POWER_EVENTS_VERSION,
    source: {
      actorUuid: rollContext?.actorUuid ?? null,
      tokenUuid: rollContext?.tokenUuid ?? null,
      itemUuid: rollContext?.itemUuid ?? item?.uuid ?? null,
    },
    roll: {
      total: rollContext?.rollTotal ?? null,
      marvelDieResult: rollContext?.marvelDieResult ?? null,
      isFantasticRoll: Boolean(rollContext?.isFantastic),
    },
    target: {
      tokenUuid: targetEntry?.uuid ?? null,
      actorUuid: targetEntry?.actor?.uuid ?? null,
      outcome: targetEntry?.outcome ?? "unresolved",
      hit: targetEntry?.outcome === "hit" || targetEntry?.outcome === "fantastic-hit",
    },
    damage: {
      type: damageContext?.damageType ?? null,
      raw: damageContext?.rawDamage ?? null,
      reduction: damageEntry?.damageReduction ?? damageContext?.damageReduction ?? null,
      final: damageEntry?.finalDamage ?? damageContext?.finalDamage ?? null,
      applied: appliedDamage > 0,
      appliedAmount: appliedDamage,
    },
    selectedOptions: {},
    concentration: {
      required: Boolean(rollContext?.requiresConcentration),
      active: false,
    },
  };
}

function evaluateRequirement(requirement, context, _options = {}) {
  const type = requirement?.type;
  switch (type) {
    case "target-hit":
      return context.target.hit;
    case "target-fantastic-hit":
      return context.target.outcome === "fantastic-hit";
    case "source-fantastic-success":
      return Boolean(context.roll.isFantasticRoll && context.target.hit);
    case "damage-type":
      return context.damage.type === requirement.value;
    case "damage-dealt":
      return context.damage.applied;
    case "minimum-damage":
      return typeof context.damage.final === "number" && context.damage.final >= Number(requirement.value ?? 1);
    case "focus-damage-applied":
      return context.damage.type === "focus" && context.damage.applied;
    case "health-damage-applied":
      return context.damage.type === "health" && context.damage.applied;
    case "target-has-status": {
      const actor = resolveActorFromUuid(context.target.actorUuid);
      return actorHasStatus(actor, requirement.value);
    }
    case "target-lacks-status": {
      const actor = resolveActorFromUuid(context.target.actorUuid);
      return !actorHasStatus(actor, requirement.value);
    }
    case "source-has-status": {
      const actor = resolveActorFromUuid(context.source.actorUuid);
      return actorHasStatus(actor, requirement.value);
    }
    case "source-lacks-status": {
      const actor = resolveActorFromUuid(context.source.actorUuid);
      return !actorHasStatus(actor, requirement.value);
    }
    case "concentration-active":
      return Boolean(context.concentration.active);
    case "power-option-selected":
      return context.selectedOptions?.[requirement.optionId] === requirement.value;
    default:
      return false;
  }
}

function actorHasStatus(actor, statusValue) {
  if (!actor) return false;
  const normalized = normalizeConditionKey(statusValue);
  const effects = Array.isArray(actor?.effects?.contents) ? actor.effects.contents : Array.isArray(actor?.effects) ? actor.effects : null;
  if (effects) {
    return effects.some((effect) => {
      const effectStatuses = effect?.statuses;
      if (typeof effectStatuses?.has === "function") return effectStatuses.has(normalized) || effectStatuses.has(statusValue);
      return Array.isArray(effectStatuses) && (effectStatuses.includes(normalized) || effectStatuses.includes(statusValue));
    });
  }
  const statuses = actor?.statuses ?? actor?.system?.statuses ?? null;
  if (statuses && typeof statuses.has === "function") return statuses.has(normalized) || statuses.has(statusValue);
  return false;
}

/* ------------------------------------------ */
/* Trigger matching                            */
/* ------------------------------------------ */

function triggerMatchesTarget(trigger, context) {
  switch (trigger) {
    case "target-hit":
      return context.target.hit;
    case "target-miss":
      return context.target.outcome === "miss";
    case "target-fantastic-hit":
      return context.target.outcome === "fantastic-hit";
    case "source-success":
      return context.target.hit;
    case "source-failure":
      return context.target.outcome === "miss";
    case "source-fantastic-success":
      return Boolean(context.roll.isFantasticRoll && context.target.hit);
    case "damage-calculated":
      return typeof context.damage.final === "number";
    case "damage-applied":
      return context.damage.applied;
    case "focus-damage-applied":
      return context.damage.type === "focus" && context.damage.applied;
    case "health-damage-applied":
      return context.damage.type === "health" && context.damage.applied;
    case "action-declared":
    case "before-roll":
    case "after-roll":
    case "source-effect-applied":
    case "target-effect-applied":
    case "escape-succeeded":
    case "escape-failed":
    case "concentration-started":
    case "concentration-ended":
    case "start-of-source-turn":
    case "end-of-source-turn":
    case "start-of-target-turn":
    case "end-of-target-turn":
      return true;
    default:
      return false;
  }
}

function resolveRecipientTargets(recipient, { attackResolutionTargets, currentTargetEntry }) {
  const hitTargets = attackResolutionTargets.filter((entry) => entry?.outcome === "hit" || entry?.outcome === "fantastic-hit");
  const failedTargets = attackResolutionTargets.filter((entry) => entry?.outcome === "miss");
  const fantasticTargets = attackResolutionTargets.filter((entry) => entry?.outcome === "fantastic-hit");

  switch (recipient) {
    case "source":
      return { role: "source" };
    case "target":
      return currentTargetEntry ? { role: "target", entries: [currentTargetEntry] } : { role: "target", entries: [] };
    case "all-hit-targets":
      return { role: "target", entries: hitTargets };
    case "all-failed-targets":
      return { role: "target", entries: failedTargets };
    case "all-fantastic-targets":
      return { role: "target", entries: fantasticTargets };
    case "selected-target":
      return currentTargetEntry ? { role: "target", entries: [currentTargetEntry] } : { role: "target", entries: [] };
    case "self-and-target":
      return { role: "self-and-target", entries: currentTargetEntry ? [currentTargetEntry] : [] };
    default:
      return { role: "unknown", entries: [] };
  }
}

function resolveRollContextTargets(rollContext) {
  return (rollContext?.targetUuids ?? []).map((uuid) => {
    const resolved = typeof globalThis.fromUuidSync === "function" ? globalThis.fromUuidSync(uuid) : null;
    const actor = resolved?.actor ?? resolved;
    return {
      uuid,
      actorUuid: actor?.uuid ?? uuid,
      actor,
      name: actor?.name ?? "Target",
      outcome: null,
    };
  });
}

function resolveActionRollResolution(message) {
  const actionRoll = message?.getFlag?.("marvel-multiverse", "actionRoll");
  const requestTargets = Array.isArray(actionRoll?.request?.targets) ? actionRoll.request.targets : [];
  const resultTargets = Array.isArray(actionRoll?.result?.targetResults) ? actionRoll.result.targetResults : [];
  const toOutcome = (outcome) => {
    if (outcome === "fantastic-success") return "fantastic-hit";
    if (outcome === "success") return "hit";
    if (outcome === "failure" || outcome === "fantastic-failure") return "miss";
    return null;
  };
  const targets = (resultTargets.length ? resultTargets : requestTargets).map((entry, index) => {
    const requestEntry = requestTargets[index] ?? {};
    const actorUuid = entry?.actorUuid ?? requestEntry.actorUuid ?? null;
    const tokenUuid = entry?.tokenUuid ?? requestEntry.tokenUuid ?? null;
    const uuid = tokenUuid ?? actorUuid;
    const actor = resolveActorFromUuid(actorUuid ?? tokenUuid);
    const outcome = resultTargets.length
      ? toOutcome(entry?.outcome)
      : toOutcome(actionRoll?.result?.outcome);
    return {
      uuid,
      actorUuid: actor?.uuid ?? actorUuid,
      actor,
      name: entry?.name ?? requestEntry.name ?? actor?.name ?? "Target",
      outcome,
    };
  }).filter((entry) => entry.uuid);
  if (!targets.length) {
    const outcome = toOutcome(actionRoll?.result?.outcome);
    const sourceActorUuid = getMessageRollContext(message)?.actorUuid ?? null;
    const actor = resolveActorFromUuid(sourceActorUuid);
    if (outcome && sourceActorUuid) {
      targets.push({
        uuid: sourceActorUuid,
        actorUuid: actor?.uuid ?? sourceActorUuid,
        actor,
        name: actor?.name ?? "Source",
        outcome,
        syntheticSource: true,
      });
    }
  }
  return targets.length ? { targets } : null;
}

/* ------------------------------------------ */
/* Evaluator                                   */
/* ------------------------------------------ */

export function evaluatePowerEvents(message, options = {}) {
  const trigger = normalizeTrigger(options.trigger);
  const issues = [];
  const matchedEvents = [];
  const outcomes = [];

  if (!trigger) {
    issues.push(createIssue("warning", "EVENT_TRIGGER_INVALID", `Unknown trigger requested: ${options.trigger}`, {}));
    return { trigger: options.trigger ?? null, matchedEvents, outcomes, issues };
  }
  if (RESERVED_TRIGGERS.has(trigger)) {
    issues.push(createIssue("info", "EVENT_TRIGGER_NOT_YET_EMITTED", `Trigger "${trigger}" is not yet emitted automatically.`, {}));
    return { trigger, matchedEvents, outcomes, issues };
  }

  const item = options.item ?? null;
  const events = getPowerEvents(item);
  if (!events.length) {
    return { trigger, matchedEvents, outcomes, issues };
  }

  const schemaValidation = validatePowerEvents(events);
  issues.push(...schemaValidation.issues);

  const rollContext = getMessageRollContext(message);
  const storedAttackResolution = getAttackResolution(message);
  const attackResolution = Array.isArray(storedAttackResolution?.targets) && storedAttackResolution.targets.length
    ? storedAttackResolution
    : resolveActionRollResolution(message);
  const damageContext = getDamageContext(message);
  const damageApplications = getDamageApplications(message);
  const resolvedAttackTargets = Array.isArray(attackResolution?.targets) ? attackResolution.targets : [];
  const attackResolutionTargets = resolvedAttackTargets.length
    ? resolvedAttackTargets
    : resolveRollContextTargets(rollContext);

  const targetsToEvaluate = options.targetUuid
    ? attackResolutionTargets.filter((entry) => entry?.uuid === options.targetUuid)
    : attackResolutionTargets;

  const contextsByTarget = targetsToEvaluate.length
    ? targetsToEvaluate.map((entry) => ({ entry, context: buildTargetEventContext({ rollContext, attackResolution, damageContext, damageApplications, targetEntry: entry, item }) }))
    : [{ entry: null, context: buildTargetEventContext({ rollContext, attackResolution, damageContext, damageApplications, targetEntry: null, item }) }];

  for (const event of events) {
    const normalizedTrigger = normalizeTrigger(event.trigger);
    if (normalizedTrigger !== trigger) continue;
    if (RESERVED_TRIGGERS.has(normalizedTrigger)) continue;

    const recipient = event.recipient ?? "target";
    if (!RECIPIENT_TYPES.has(recipient)) continue;

    for (const { entry, context } of contextsByTarget) {
      if (!triggerMatchesTarget(normalizedTrigger, context)) continue;

      const requirementResults = (event.requirements ?? []).map((requirement) => evaluateRequirement(requirement, context));
      const requirementsMet = requirementResults.every(Boolean);
      if (!requirementsMet) continue;

      const recipientResolution = resolveRecipientTargets(recipient, { attackResolutionTargets, currentTargetEntry: entry });

      matchedEvents.push({
        eventId: event.id,
        trigger: normalizedTrigger,
        targetUuid: entry?.uuid ?? null,
        matched: true,
        outcomes: event.outcomes ?? [],
      });

      for (const outcome of event.outcomes ?? []) {
        if (!OUTCOME_TYPES.has(outcome.type)) {
          issues.push(createIssue("error", "EVENT_OUTCOME_INVALID", `Unsupported outcome type: ${outcome.type}`, { eventId: event.id }));
          continue;
        }
        const automated = isOutcomeTypeAutomated(outcome.type);
        outcomes.push({
          eventId: event.id,
          trigger: normalizedTrigger,
          recipient,
          recipientRole: recipientResolution.role,
          recipientEntries: recipientResolution.entries ?? [],
          outcome,
          contextTargetActorUuid: context.target.actorUuid,
          automated,
          ruleReference: event.ruleReference ?? null,
        });
        if (!automated) {
          issues.push(createIssue("info", "EVENT_OUTCOME_DEFERRED", `Outcome type "${outcome.type}" is not yet automated and requires manual resolution.`, { eventId: event.id }));
        }
      }
    }
  }

  return { trigger, matchedEvents, outcomes, issues };
}

/* ------------------------------------------ */
/* Preview                                     */
/* ------------------------------------------ */

export function previewPowerOutcomes(message, options = {}) {
  const triggers = Array.isArray(options.triggers) && options.triggers.length
    ? options.triggers
    : [...ACTIVE_TRIGGERS];

  const perTarget = new Map();
  const issues = [];

  for (const trigger of triggers) {
    const result = evaluatePowerEvents(message, { ...options, trigger });
    issues.push(...result.issues);
    for (const outcomeEntry of result.outcomes) {
      const sourceEntry = { uuid: null, name: options.sourceName ?? "Source" };
      const entries = outcomeEntry.recipientRole === "source"
        ? [sourceEntry]
        : outcomeEntry.recipientRole === "self-and-target"
          ? [sourceEntry, ...outcomeEntry.recipientEntries]
          : outcomeEntry.recipientEntries;
      for (const target of entries) {
        const key = target?.uuid ?? "source";
        if (!perTarget.has(key)) {
          perTarget.set(key, { targetUuid: target?.uuid ?? null, name: target?.actor?.name ?? target?.name ?? "Target", outcomes: [] });
        }
        const group = perTarget.get(key);
        const duplicate = group.outcomes.some((entry) =>
          entry.eventId === outcomeEntry.eventId
          && entry.trigger === outcomeEntry.trigger
          && entry.outcome?.id === outcomeEntry.outcome?.id
        );
        if (!duplicate) group.outcomes.push(outcomeEntry);
      }
    }
  }

  return {
    targets: [...perTarget.values()],
    issues,
  };
}

function getStoredEvaluatedEvents(message) {
  const existing = message?.getFlag?.("marvel-multiverse", "resolution")?.evaluatedEvents;
  return Array.isArray(existing) ? [...existing] : [];
}

function resolveItemForMessage(message, item) {
  if (item) return item;
  const rollContext = getMessageRollContext(message);
  const itemUuid = rollContext?.itemUuid ?? null;
  if (!itemUuid || typeof globalThis.fromUuidSync !== "function") return null;
  return globalThis.fromUuidSync(itemUuid) ?? null;
}

export function resolveConcentrationMaintenance(sourceItem) {
  const focusCost = parseFocusCost(sourceItem?.system?.cost);
  return focusCost.valid && focusCost.cadence === "turn"
    ? { resource: "focus", amount: focusCost.value, cadence: "turn" }
    : null;
}

// Evaluates (never mutates) power events for the given triggers and stores the resulting preview
// on the message so the GM/player can review it before choosing to apply anything.
export async function autoEvaluatePowerEvents(message, options = {}) {
  const item = resolveItemForMessage(message, options.item);
  if (!getPowerEvents(item).length) return { matchedEvents: [], issues: [] };

  const triggers = Array.isArray(options.triggers) ? options.triggers : [];
  const existing = getStoredEvaluatedEvents(message);
  const seen = new Set(existing.map((entry) => `${entry.eventId}:${entry.trigger}:${entry.targetUuid}`));
  const merged = [...existing];
  const issues = [];

  for (const trigger of triggers) {
    const result = evaluatePowerEvents(message, { ...options, item, trigger });
    issues.push(...result.issues);
    for (const matched of result.matchedEvents) {
      const key = `${matched.eventId}:${matched.trigger}:${matched.targetUuid}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(matched);
    }
  }

  if (merged.length !== existing.length) {
    await updateChatMessageFlags(message, { "marvel-multiverse": { resolution: { evaluatedEvents: merged } } });
  }

  return { matchedEvents: merged, issues };
}

/* ------------------------------------------ */
/* Apply / Undo                                */
/* ------------------------------------------ */

function getTransactionId() {
  return `power-event-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function getEventTransactions(message) {
  const existing = message?.getFlag?.("marvel-multiverse", "resolution")?.eventTransactions;
  return Array.isArray(existing) ? structuredClone(existing) : [];
}

async function writeEventTransactions(message, transactions) {
  await updateChatMessageFlags(message, { "marvel-multiverse": { resolution: { eventTransactions: transactions } } });
  return transactions;
}

function canApplyOutcomes(message, rollContext) {
  return canMutateMessage({
    message,
    rollContext,
    actorUuid: rollContext?.actorUuid ?? null,
    allowMessageOwner: true,
  }).allowed;
}

function alreadyHasStatus(actor, statusId) {
  return actorHasStatus(actor, statusId);
}

async function applyStatusOutcome(actor, outcome) {
  const statusId = normalizeConditionKey(outcome.statusId) ?? outcome.statusId;
  const mode = outcome.mode ?? "apply";
  const stacking = outcome.stacking ?? "none";

  if (mode === "remove" || outcome.type === "remove-status") {
    const effects = Array.isArray(actor?.effects?.contents) ? actor.effects.contents : Array.isArray(actor?.effects) ? actor.effects : [];
    const matches = effects.filter((effect) => {
      const statuses = effect?.statuses;
      const hasStatus = typeof statuses?.has === "function"
        ? statuses.has(statusId)
        : Array.isArray(statuses) && statuses.includes(statusId);
      return hasStatus || effect?.flags?.["marvel-multiverse"]?.powerEventStatusId === statusId;
    });
    const ids = matches.map((effect) => effect.id ?? effect._id).filter(Boolean);
    if (ids.length !== matches.length) {
      return { success: false, createdEffectIds: [], removedEffectIds: [], reason: "effect-id-missing" };
    }
    if (ids.length && typeof actor?.deleteEmbeddedDocuments !== "function") {
      return { success: false, createdEffectIds: [], removedEffectIds: [], reason: "actor-unsupported" };
    }
    const removedEffects = matches.map((effect) => {
      const data = typeof effect.toObject === "function" ? effect.toObject() : structuredClone(effect);
      const id = effect.id ?? effect._id;
      delete data._id;
      data.statuses = Array.from(data.statuses ?? []);
      return { id, statusId, data };
    });
    if (ids.length) {
      await actor.deleteEmbeddedDocuments("ActiveEffect", ids);
    }
    return { success: true, createdEffectIds: [], removedEffectIds: ids, removedEffects };
  }

  if (stacking === "none" && alreadyHasStatus(actor, statusId)) {
    return { success: true, createdEffectIds: [], removedEffectIds: [], skipped: true, reason: "already-applied" };
  }

  if (typeof actor?.createEmbeddedDocuments !== "function") {
    return { success: false, createdEffectIds: [], removedEffectIds: [], reason: "actor-unsupported" };
  }

  const created = await actor.createEmbeddedDocuments("ActiveEffect", [{
    name: `Condition: ${statusId}`,
    img: "icons/svg/statuses/condition.svg",
    statuses: [statusId],
    flags: {
      "marvel-multiverse": {
        powerEventMarker: true,
        powerEventStatusId: statusId,
      },
    },
  }]);
  const createdIds = (created ?? []).map((effect) => effect.id ?? effect._id).filter(Boolean);
  return created?.length === 1 && createdIds.length === 1
    ? { success: true, createdEffectIds: createdIds, removedEffectIds: [] }
    : { success: false, createdEffectIds: createdIds, removedEffectIds: [], reason: "effect-creation-unconfirmed" };
}

async function applyActiveEffectOutcome(actor, outcome, options = {}) {
  if (typeof actor?.createEmbeddedDocuments !== "function") {
    return { success: false, createdEffectIds: [], removedEffectIds: [], reason: "actor-unsupported" };
  }
  let sourcePowerTier = null;
  if (outcome.sourcePowerTier) {
    const sourceActor = resolveActorFromUuid(options.sourceActorUuid);
    const powerSet = String(outcome.sourcePowerTier.powerSet ?? "").trim();
    const namePrefix = String(outcome.sourcePowerTier.namePrefix ?? "").trim();
    const tiers = Array.from(sourceActor?.items ?? [])
      .filter((item) => (!powerSet || item?.system?.powerSet === powerSet) && (!namePrefix || item?.name?.startsWith(namePrefix)))
      .map((item) => Number(item?.system?.numbered))
      .filter((tier) => Number.isInteger(tier) && tier > 0);
    sourcePowerTier = tiers.length ? Math.max(...tiers) : null;
    if (!sourcePowerTier) {
      return { success: false, createdEffectIds: [], removedEffectIds: [], reason: "source-power-tier-missing" };
    }
  }
  const effectFlags = outcome.effect?.flags?.["marvel-multiverse"] ?? {};
  const elementalControl = effectFlags.elementalControl
    ? {
      ...effectFlags.elementalControl,
      ...(Number.isFinite(Number(effectFlags.elementalControl.protectionThresholdFromFocusMultiplier))
        ? {
          protectionThreshold: Math.max(
            0,
            Number(options.focusSpent) * Number(effectFlags.elementalControl.protectionThresholdFromFocusMultiplier),
          ),
        }
        : {}),
      sourceActorUuid: options.sourceActorUuid ?? effectFlags.elementalControl.sourceActorUuid ?? null,
    }
    : null;
  const healingSupport = effectFlags.healingSupport
    ? {
      ...effectFlags.healingSupport,
      sourceActorUuid: options.sourceActorUuid ?? null,
      sourceMessageUuid: options.sourceMessageUuid ?? null,
    }
    : null;
  const effectData = {
    ...outcome.effect,
    changes: (outcome.effect?.changes ?? []).map((change) => ({
      ...change,
      value: change.value === "@sourcePowerTier" ? sourcePowerTier : change.value,
    })),
    transfer: false,
    flags: healingSupport || elementalControl
      ? {
        ...(outcome.effect?.flags ?? {}),
        "marvel-multiverse": {
          ...effectFlags,
          ...(healingSupport ? { healingSupport } : {}),
          ...(elementalControl ? { elementalControl } : {}),
        },
      }
      : outcome.effect?.flags,
  };
  const created = await actor.createEmbeddedDocuments("ActiveEffect", [effectData]);
  const createdIds = (created ?? []).map((effect) => effect.id ?? effect._id).filter(Boolean);
  return created?.length === 1 && createdIds.length === 1
    ? { success: true, createdEffectIds: createdIds, removedEffectIds: [] }
    : { success: false, createdEffectIds: createdIds, removedEffectIds: [], reason: "effect-creation-unconfirmed" };
}

async function applyRemoveEffectOutcome(actor, outcome) {
  const effectIds = Array.isArray(outcome.effectIds) ? outcome.effectIds : [];
  if (!effectIds.length || typeof actor?.deleteEmbeddedDocuments !== "function") {
    return { success: false, createdEffectIds: [], removedEffectIds: [] };
  }
  await actor.deleteEmbeddedDocuments("ActiveEffect", effectIds);
  return { success: true, createdEffectIds: [], removedEffectIds: effectIds };
}

function resolveResourcePath(resource) {
  if (resource === "health") return "system.health.value";
  if (resource === "focus") return "system.focus.value";
  if (resource === "karma") return "system.karma.value";
  return null;
}

async function evaluateOutcomeAmount(outcome, actor, context = {}) {
  if (typeof outcome.amount === "number") return outcome.amount;
  if (typeof outcome.delta === "number") return outcome.delta;
  if (typeof outcome.formula !== "string") return null;
  const RollClass = globalThis.Roll ?? globalThis.CONFIG?.Dice?.MarvelMultiverseRoll;
  if (typeof RollClass !== "function") return null;
  const actorRollData = typeof actor?.getRollData === "function" ? actor.getRollData() : {};
  const rollData = {
    ...actorRollData,
    powerEvent: {
      focusSpent: Math.max(0, Number(context.focusSpent) || 0),
    },
  };
  const roll = await new RollClass(outcome.formula, rollData).evaluate();
  return roll?.total ?? null;
}

// Experimental: covers the "damage"/"healing"/"resource-change" outcome types. Only ever invoked
// when isOutcomeTypeAutomated() has already confirmed enableExperimentalPowerOutcomes is on.
async function applyResourceOutcome(actor, outcome, options = {}) {
  const resource = outcome.type === "resource-change" ? outcome.resource : "health";
  const path = resolveResourcePath(resource);
  if (!path || typeof actor?.update !== "function") {
    return { success: false, createdEffectIds: [], removedEffectIds: [], reason: "actor-unsupported" };
  }
  const hasAmountOverride = options.amountOverride !== null && options.amountOverride !== undefined;
  const configuredOverride = Number(options.amountOverride);
  const rawAmount = hasAmountOverride && Number.isFinite(configuredOverride)
    ? configuredOverride
    : await evaluateOutcomeAmount(outcome, actor, options);
  if (typeof rawAmount !== "number" || !Number.isFinite(rawAmount)) {
    return { success: false, createdEffectIds: [], removedEffectIds: [], reason: "amount-invalid" };
  }
  const amountMultiplier = Number.isFinite(Number(outcome.amountMultiplier)) ? Number(outcome.amountMultiplier) : 1;
  const adjustedAmount = rawAmount * amountMultiplier;
  const healingBonus = outcome.type === "healing" ? Math.max(0, Number(options.healingBonus) || 0) : 0;
  const uncappedAmount = adjustedAmount + healingBonus;
  const hasMaximumAmount = options.maximumAmount !== null && options.maximumAmount !== undefined;
  const maximumAmount = Number(options.maximumAmount);
  const scaledAmount = hasMaximumAmount && Number.isFinite(maximumAmount)
    ? Math.min(uncappedAmount, Math.max(0, maximumAmount))
    : uncappedAmount;
  const delta = outcome.type === "damage" ? -Math.abs(adjustedAmount) : outcome.type === "healing" ? Math.abs(scaledAmount) : adjustedAmount;
  const previousValue = foundry?.utils?.getProperty ? foundry.utils.getProperty(actor, path) : null;
  if (typeof previousValue !== "number") {
    return { success: false, createdEffectIds: [], removedEffectIds: [], reason: "resource-missing" };
  }
  const maximumPath = ["health", "focus"].includes(resource) ? `system.${resource}.max` : null;
  const maximumValue = maximumPath && foundry?.utils?.getProperty ? foundry.utils.getProperty(actor, maximumPath) : null;
  const maximumResourceMultiplier = Number(outcome.maximumResourceMultiplier);
  const configuredMaximum = Number.isFinite(maximumValue)
    && Number.isFinite(maximumResourceMultiplier)
    && maximumResourceMultiplier > 0
    ? maximumValue * maximumResourceMultiplier
    : maximumValue;
  const unboundedNextValue = Math.max(0, previousValue + delta);
  const hasReactionMaximum = options.maximumResourceValue !== null && options.maximumResourceValue !== undefined;
  const reactionMaximum = Number(options.maximumResourceValue);
  const effectiveMaximum = hasReactionMaximum && Number.isFinite(reactionMaximum) && Number.isFinite(configuredMaximum)
    ? Math.min(reactionMaximum, configuredMaximum)
    : hasReactionMaximum && Number.isFinite(reactionMaximum) ? reactionMaximum : configuredMaximum;
  const nextValue = delta > 0 && Number.isFinite(effectiveMaximum)
    ? Math.min(effectiveMaximum, unboundedNextValue)
    : unboundedNextValue;
  await actor.update({ [path]: nextValue });
  return {
    success: true,
    createdEffectIds: [],
    removedEffectIds: [],
    restoreState: { kind: "resource", actorUuid: actor.uuid, path, previousValue },
  };
}

function resolveTokenDocumentForActor(actor) {
  const token = typeof actor?.getActiveTokens === "function" ? actor.getActiveTokens()[0] : null;
  return token?.document ?? actor?.token ?? null;
}

// Experimental: covers "forced-movement". Same-scene only (dx/dy in grid squares, or absolute
// toX/toY in pixels) - deliberately does not attempt cross-scene teleport.
async function applyForcedMovementOutcome(actor, outcome) {
  const token = resolveTokenDocumentForActor(actor);
  if (!token || typeof token.update !== "function") {
    return { success: false, createdEffectIds: [], removedEffectIds: [], reason: "token-unavailable" };
  }
  const previousX = token.x;
  const previousY = token.y;
  const gridSize = globalThis.canvas?.grid?.size ?? 100;
  const nextX = typeof outcome.toX === "number" ? outcome.toX : previousX + Number(outcome.dx ?? 0) * gridSize;
  const nextY = typeof outcome.toY === "number" ? outcome.toY : previousY + Number(outcome.dy ?? 0) * gridSize;
  await token.update({ x: nextX, y: nextY });
  return {
    success: true,
    createdEffectIds: [],
    removedEffectIds: [],
    restoreState: { kind: "token-position", tokenUuid: token.uuid, previousX, previousY },
  };
}

// Experimental: covers "resize" (a multiplier on the token's current width/height).
async function applyResizeOutcome(actor, outcome) {
  const token = resolveTokenDocumentForActor(actor);
  if (!token || typeof token.update !== "function") {
    return { success: false, createdEffectIds: [], removedEffectIds: [], reason: "token-unavailable" };
  }
  const scale = Number(outcome.scale);
  if (!Number.isFinite(scale) || scale <= 0) {
    return { success: false, createdEffectIds: [], removedEffectIds: [], reason: "scale-invalid" };
  }
  const previousWidth = token.width;
  const previousHeight = token.height;
  await token.update({ width: previousWidth * scale, height: previousHeight * scale });
  return {
    success: true,
    createdEffectIds: [],
    removedEffectIds: [],
    restoreState: { kind: "token-size", tokenUuid: token.uuid, previousWidth, previousHeight },
  };
}

// Cosmetic only, gated by enableSequencerEffects: plays a Sequencer effect (e.g. a JB2A asset)
// at the recipient's token. A no-op (not an error) if Sequencer isn't installed/active - nothing
// here assumes a specific JB2A version or folder layout, the file path is always author-provided.
async function applyPlayEffectOutcome(actor, outcome) {
  if (typeof globalThis.Sequence !== "function") {
    return { success: false, createdEffectIds: [], removedEffectIds: [], reason: "sequencer-unavailable" };
  }
  try {
    const token = resolveTokenDocumentForActor(actor);
    const sequence = new globalThis.Sequence().effect().file(outcome.sequencerFile);
    if (token) sequence.atLocation(token);
    if (typeof outcome.scale === "number") sequence.scale(outcome.scale);
    if (typeof outcome.tint === "string") sequence.tint(outcome.tint);
    await sequence.play();
    return { success: true, createdEffectIds: [], removedEffectIds: [] };
  } catch {
    return { success: false, createdEffectIds: [], removedEffectIds: [], reason: "sequencer-error" };
  }
}

export async function applyPowerOutcomes(message, options = {}) {
  const rollContext = getMessageRollContext(message);
  if (!canApplyOutcomes(message, rollContext)) {
    return {
      success: false,
      issues: [createIssue("error", "EVENT_APPLY_PERMISSION_DENIED", "You do not have permission to apply this power's outcomes.", {})],
      applied: [],
    };
  }

  const preview = previewPowerOutcomes(message, options);
  const eventIds = Array.isArray(options.eventIds) ? options.eventIds : null;
  const targetUuids = Array.isArray(options.targetUuids) ? options.targetUuids : null;

  const applied = [];
  const issues = [...preview.issues];
  const transactions = getEventTransactions(message);
  const sourceItem = rollContext?.itemUuid && typeof globalThis.fromUuidSync === "function"
    ? globalThis.fromUuidSync(rollContext.itemUuid)
    : null;
  const focusSpend = message.getFlag?.("marvel-multiverse", "actionFocus") ?? null;
  const focusTransactions = getFocusTransactions(message) ?? [];
  const latestFocusSpend = [...focusTransactions].reverse().find((entry) => entry?.type === "spend" && !entry?.refunded);
  const focusSpent = focusSpend?.amount ?? latestFocusSpend?.appliedAmount;
  const focusScaling = resolveFocusScaling(sourceItem, focusSpent);
  const healingBonus = focusScaling.valid && focusScaling.mode === "healing" ? focusScaling.bonus : 0;
  const reactionContext = message.getFlag?.("marvel-multiverse", "reactionContext") ?? null;

  for (const targetGroup of preview.targets) {
    for (const outcomeEntry of targetGroup.outcomes) {
      if (eventIds && !eventIds.includes(outcomeEntry.eventId)) continue;
      if (targetUuids && targetGroup.targetUuid && !targetUuids.includes(targetGroup.targetUuid)) continue;
      if (!outcomeEntry.automated) continue;

      const isSourceRecipient = outcomeEntry.recipientRole === "source"
        || (outcomeEntry.recipientRole === "self-and-target" && !targetGroup.targetUuid);
      const actorUuid = isSourceRecipient ? rollContext?.actorUuid : targetGroup.targetUuid;
      const actor = resolveActorFromUuid(actorUuid);
      if (!actor) {
        issues.push(createIssue("warning", "EVENT_RECIPIENT_MISMATCH", "Could not resolve the recipient actor for this outcome.", { eventId: outcomeEntry.eventId, actorUuid }));
        continue;
      }

      let applyResult = { success: false, createdEffectIds: [], removedEffectIds: [] };
      const outcome = outcomeEntry.outcome;
      if (["status", "remove-status"].includes(outcome.type) && !hasActorMutationPermission(actor)) {
        issues.push(createIssue("warning", "EVENT_RECIPIENT_PERMISSION_DENIED", "You cannot change this recipient's conditions. Ask the GM to apply the outcome.", { eventId: outcomeEntry.eventId, outcomeId: outcome.id ?? null, actorUuid }));
        continue;
      }
      if (outcome.type === "status" || outcome.type === "remove-status") {
        try {
          applyResult = await applyStatusOutcome(actor, outcome.type === "remove-status" ? { ...outcome, mode: "remove" } : outcome);
        } catch (error) {
          console.warn("Marvel Multiverse | Could not apply a condition outcome.", error);
          applyResult = { success: false, reason: "condition-update-failed" };
        }
      }
      else if (outcome.type === "active-effect") {
        applyResult = await applyActiveEffectOutcome(actor, outcome, {
          sourceActorUuid: rollContext?.actorUuid ?? null,
          sourceMessageUuid: message?.uuid ?? message?.id ?? null,
          focusSpent,
        });
      }
      else if (outcome.type === "future-roll-modifier") {
        applyResult = await grantFutureRollModifier(actor, outcome, {
          message,
          sourceItem,
          targetActorUuid: outcomeEntry.contextTargetActorUuid,
        });
      }
      else if (outcome.type === "remove-effect") applyResult = await applyRemoveEffectOutcome(actor, outcome);
      else if (outcome.type === "chat-note") applyResult = { success: true, createdEffectIds: [], removedEffectIds: [] };
      else if (outcome.type === "damage" || outcome.type === "healing" || outcome.type === "resource-change") {
        applyResult = await applyResourceOutcome(actor, outcome, {
          healingBonus,
          focusSpent,
          amountOverride: outcome.type === "damage" || outcome.useReactionDamage === true ? reactionContext?.responseDamage : null,
          maximumAmount: outcome.type === "healing" ? reactionContext?.appliedDamage : null,
          maximumResourceValue: outcome.type === "healing" ? reactionContext?.previousValue : null,
        });
      }
      else if (outcome.type === "forced-movement") applyResult = await applyForcedMovementOutcome(actor, outcome);
      else if (outcome.type === "resize") applyResult = await applyResizeOutcome(actor, outcome);
      else if (outcome.type === "play-effect") applyResult = await applyPlayEffectOutcome(actor, outcome);
      else continue;

      if (!applyResult.success) {
        issues.push(createIssue("warning", "EVENT_OUTCOME_APPLY_FAILED",
          `Could not apply ${outcome.type} outcome: ${applyResult.reason ?? "unknown error"}.${applyResult.reason === "condition-update-failed" ? " Inspect the recipient before retrying." : ""}`, {
            eventId: outcomeEntry.eventId,
            outcomeId: outcome.id ?? null,
            actorUuid,
            reason: applyResult.reason ?? null,
          }));
        continue;
      }

      const transaction = {
        id: getTransactionId(),
        eventId: outcomeEntry.eventId,
        outcomeType: outcome.type,
        sourceMessageUuid: message?.uuid ?? message?.id ?? null,
        sourceActorUuid: rollContext?.actorUuid ?? null,
        targetActorUuid: actor?.uuid ?? null,
        createdEffectIds: applyResult.createdEffectIds ?? [],
        removedEffectIds: applyResult.removedEffectIds ?? [],
        ...(applyResult.removedEffects ? { removedEffects: applyResult.removedEffects } : {}),
        restoreState: applyResult.restoreState ?? null,
        appliedAt: Date.now(),
        duration: outcome.duration ? structuredClone(outcome.duration) : { type: "manual" },
        expiration: buildExpirationSnapshot(outcome.duration, {
          sourceActorUuid: rollContext?.actorUuid ?? null,
          targetActorUuid: actor?.uuid ?? null,
        }),
        undone: false,
      };
      transactions.push(transaction);
      applied.push({ ...transaction, skipped: Boolean(applyResult.skipped) });
    }
  }

  if (applied.length) {
    await writeEventTransactions(message, transactions);
  }

  const concentrationTransactions = applied.filter((transaction) => isConcentrationDuration(transaction.duration));
  if (concentrationTransactions.length) {
    const sourceActor = resolveActorFromUuid(rollContext?.actorUuid);
    const startConcentration = options.startConcentration ?? globalThis.game?.marvelMultiverse?.startConcentration;
    let concentrationStarted = false;
    if (!sourceActor) {
      issues.push(createIssue("error", "EVENT_RECIPIENT_MISMATCH", "Could not start concentration because the source actor was unavailable.", {
        actorUuid: rollContext?.actorUuid ?? null,
      }));
    } else if (typeof startConcentration !== "function") {
      issues.push(createIssue("error", "EVENT_CONCENTRATION_UNAVAILABLE", "Could not start concentration because the concentration API was unavailable.", {}));
    } else {
      const maintenance = resolveConcentrationMaintenance(sourceItem);
      const area = sourceItem?.system?.targeting?.area;
      const regionUuid = Array.isArray(rollContext?.areaRegionUuids) ? rollContext.areaRegionUuids[0] : null;
      const concentrationResult = await startConcentration(sourceActor, {
        itemName: sourceItem?.name ?? null,
        itemUuid: sourceItem?.uuid ?? rollContext?.itemUuid ?? null,
        img: sourceItem?.img ?? null,
        message,
        statusTransactionIds: concentrationTransactions.map((transaction) => transaction.id),
        source: "power-outcome",
        maintenance,
        regionUuids: regionUuid ? [regionUuid] : [],
        areaMaintenance: regionUuid && Number(area?.maintenanceRange) > 0 ? {
          range: Number(area.maintenanceRange),
          requiresLineOfSight: Boolean(area.maintenanceRequiresLineOfSight),
          sourceTokenUuid: rollContext?.tokenUuid ?? null,
          regionUuid,
        } : null,
      });
      concentrationStarted = concentrationResult?.success === true;
      if (!concentrationResult?.success) {
        issues.push(createIssue("error", "EVENT_CONCENTRATION_START_FAILED", "Concentration could not start; its applied outcomes will be rolled back.", {}));
        issues.push(...(concentrationResult?.issues ?? []));
      }
    }
    if (!concentrationStarted) {
      const rollback = await undoPowerOutcomeTransactions(message, {
        transactionIds: concentrationTransactions.map((transaction) => transaction.id),
        transactionIdsOnly: true,
        reason: "concentration-start-failed",
      });
      issues.push(...rollback.issues);
      if (rollback.issues.length) {
        issues.push(createIssue("error", "EVENT_CONCENTRATION_ROLLBACK_FAILED", "Some outcomes could not be rolled back; inspect the recipients and retry undo.", {}));
      }
      const rolledBackIds = new Set(rollback.undone.map((transaction) => transaction.id));
      for (let index = applied.length - 1; index >= 0; index -= 1) {
        if (rolledBackIds.has(applied[index].id)) applied.splice(index, 1);
      }
    }
  }

  return { success: applied.length > 0 && !issues.some((issue) => issue.severity === "error"), applied, issues };
}

function buildExpirationSnapshot(duration, actors = {}) {
  if (!duration) return null;
  if (duration.type === "days") {
    const worldTime = Number(globalThis.game?.time?.worldTime);
    return Number.isFinite(worldTime)
      ? { expiresAtWorldTime: worldTime + (Number(duration.value) * 86400) }
      : null;
  }
  if (!["rounds", "end-of-source-turn", "end-of-source-next-turn", "end-of-target-turn", "end-of-target-next-turn", "start-of-source-turn", "start-of-target-turn"].includes(duration.type)) return null;
  const combat = resolveActiveCombat();
  if (!combat) return null;
  return {
    combatId: combat.id ?? null,
    round: combat.round ?? null,
    turn: combat.turn ?? null,
    sourceCombatantId: resolveCombatantId(combat, actors.sourceActorUuid),
    targetCombatantId: resolveCombatantId(combat, actors.targetActorUuid),
  };
}

function resolveCombatantId(combat, actorUuid) {
  if (!combat || !actorUuid) return null;
  return Array.from(combat.combatants ?? []).find((combatant) => combatant?.actor?.uuid === actorUuid)?.id ?? null;
}

export async function undoPowerOutcomes(message, options = {}) {
  if (!canApplyOutcomes(message, getMessageRollContext(message))) {
    return { success: false, issues: [createIssue("error", "EVENT_UNDO_PERMISSION_DENIED", "You do not have permission to undo this power's outcomes.")], transactions: [] };
  }
  const transactions = getEventTransactions(message);
  const issues = [];
  const targetId = options.transactionId ?? null;
  const matches = targetId
    ? transactions.filter((entry) => entry?.id === targetId && !entry?.undone)
    : transactions.filter((entry) => !entry?.undone).reverse();

  if (!matches.length) {
    return { success: false, issues: [createIssue("warning", "EVENT_TRANSACTION_NOT_FOUND", "No power event transaction was found to undo.", {})] };
  }

  const undone = [];
  for (const transaction of matches) {
    const issue = await undoTransactionMutation(transaction, options.reason ?? "manual-undo");
    if (issue) issues.push(issue);
    else undone.push(transaction);
  }
  if (undone.length) await writeEventTransactions(message, transactions);

  const concentrationTransaction = undone.find((transaction) => isConcentrationDuration(transaction.duration));
  if (concentrationTransaction) {
    const sourceActor = resolveActorFromUuid(concentrationTransaction.sourceActorUuid);
    const concentration = sourceActor?.flags?.["marvel-multiverse"]?.concentration;
    const messageUuid = message?.uuid ?? message?.id ?? null;
    if (sourceActor && concentration?.active && concentration.messageUuid === messageUuid) {
      const endConcentration = options.endConcentration ?? globalThis.game?.marvelMultiverse?.endConcentration;
      if (typeof endConcentration === "function") {
        const ended = await endConcentration(sourceActor, {
          reason: options.reason ?? "manual-undo",
        });
        if (!ended?.success) {
          issues.push(createIssue("error", "EVENT_CONCENTRATION_CLEANUP_FAILED", "Concentration cleanup was incomplete; resolve its remaining effects and retry.", {}));
          issues.push(...(ended?.issues ?? []));
        }
      } else {
        issues.push(createIssue("error", "EVENT_CONCENTRATION_UNAVAILABLE", "The outcomes were undone, but concentration could not be ended because the concentration API was unavailable.", {}));
      }
    }
  }

  return { success: undone.length > 0 && issues.length === 0, transaction: undone[0] ?? null, transactions: undone, issues };
}

export async function undoPowerOutcomeTransactions(message, options = {}) {
  const transactions = getEventTransactions(message);
  const transactionIds = new Set(Array.isArray(options.transactionIds) ? options.transactionIds : []);
  const durationType = typeof options.durationType === "string" ? options.durationType : null;
  const matches = transactions.filter((transaction) => {
    if (transaction?.undone) return false;
    if (options.transactionIdsOnly === true) return transactionIds.has(transaction?.id);
    if (transactionIds.size && transactionIds.has(transaction?.id)) return true;
    return Boolean(durationType && transaction?.duration?.type === durationType);
  });
  if (!matches.length) return { success: false, undone: [], issues: [] };

  const undone = [];
  const issues = [];
  for (const transaction of matches) {
    const issue = await undoTransactionMutation(transaction, options.reason ?? "lifecycle-ended");
    if (issue) issues.push(issue);
    else undone.push(transaction);
  }
  if (undone.length) await writeEventTransactions(message, transactions);
  return { success: undone.length > 0 && issues.length === 0, undone, issues };
}

// Reverses the experimental resource/token mutations recorded on a transaction's restoreState
// snapshot (taken immediately before the mutation was applied).
async function restoreTransactionSnapshot(restoreState, transactionId) {
  if (!restoreState) return null;
  const issue = () => createIssue("warning", "EVENT_UNDO_SNAPSHOT_RESTORE_FAILED", "The previous resource or token state could not be restored; inspect the document and retry.", { transactionId });
  let document;
  let changes;
  if (restoreState.kind === "resource") {
    if (!["system.health.value", "system.focus.value", "system.karma.value"].includes(restoreState.path)
      || !Number.isFinite(restoreState.previousValue)) return issue();
    document = resolveActorFromUuid(restoreState.actorUuid);
    changes = { [restoreState.path]: restoreState.previousValue };
  } else if (restoreState.kind === "token-position" || restoreState.kind === "token-size") {
    document = typeof globalThis.fromUuidSync === "function" ? globalThis.fromUuidSync(restoreState.tokenUuid) : null;
    changes = restoreState.kind === "token-position"
      ? { x: restoreState.previousX, y: restoreState.previousY }
      : { width: restoreState.previousWidth, height: restoreState.previousHeight };
    if (Object.values(changes).some((value) => !Number.isFinite(value))) return issue();
  } else {
    return issue();
  }
  if (typeof document?.update !== "function") return issue();
  try {
    await document.update(changes);
  } catch (error) {
    console.warn("Marvel Multiverse | Could not restore a power outcome snapshot.", error);
    return issue();
  }
  const getProperty = globalThis.foundry?.utils?.getProperty;
  for (const [path, value] of Object.entries(changes)) {
    const actual = path.includes(".") && typeof getProperty === "function"
      ? getProperty(document, path)
      : path.includes(".") ? undefined : document[path];
    if (actual !== value) return issue();
  }
  return null;
}

async function undoTransactionMutation(transaction, reason) {
  const actor = resolveActorFromUuid(transaction.targetActorUuid);
  if (transaction.outcomeType === "remove-status" || transaction.outcomeType === "status") {
    if (actor && (transaction.removedEffectIds?.length || transaction.createdEffectIds?.length)
      && !hasActorMutationPermission(actor)) {
      return createIssue("warning", "EVENT_UNDO_RECIPIENT_PERMISSION_DENIED", "You cannot change this recipient's conditions. Ask the GM to undo the outcome.", { transactionId: transaction.id });
    }
    if (transaction.removedEffectIds?.length) {
      if (!Array.isArray(transaction.removedEffects) || transaction.removedEffects.length !== transaction.removedEffectIds.length) {
        return createIssue("warning", "EVENT_UNDO_SNAPSHOT_MISSING", "The removed condition cannot be restored automatically because its original effect was not saved.", { transactionId: transaction.id });
      }
      if (transaction.removedEffects.some((snapshot) => !snapshot.id || !snapshot.data)) {
        return createIssue("warning", "EVENT_UNDO_SNAPSHOT_MISSING", "The removed condition cannot be restored automatically because its original effect was not saved.", { transactionId: transaction.id });
      }
      if (!actor || typeof actor.createEmbeddedDocuments !== "function") {
        return createIssue("warning", "EVENT_UNDO_RECIPIENT_UNAVAILABLE", "The removed condition cannot be restored because its actor is unavailable.", { transactionId: transaction.id });
      }
      const effects = Array.from(actor.effects?.contents ?? actor.effects ?? []);
      const conflict = transaction.removedEffects.some((snapshot) =>
        effects.some((effect) => (effect.id ?? effect._id) === snapshot.id)
        || actorHasStatus(actor, snapshot.statusId)
        || (snapshot.data.statuses ?? []).some((status) => actorHasStatus(actor, status)));
      if (conflict) {
        return createIssue("warning", "EVENT_UNDO_STATUS_CONFLICT", "The removed condition was changed or reapplied; resolve it manually before undoing.", { transactionId: transaction.id });
      }
      let restored;
      try {
        restored = await actor.createEmbeddedDocuments("ActiveEffect", transaction.removedEffects.map((snapshot) => ({
          ...snapshot.data,
          _id: snapshot.id,
        })), { keepId: true });
      } catch (error) {
        console.warn("Marvel Multiverse | Could not restore a removed condition.", error);
        return createIssue("warning", "EVENT_UNDO_RESTORE_INCOMPLETE", "Condition restoration failed; inspect the actor and retry.", { transactionId: transaction.id });
      }
      if (!Array.isArray(restored) || restored.length !== transaction.removedEffects.length
        || transaction.removedEffects.some((snapshot) => !restored.some((effect) => (effect.id ?? effect._id) === snapshot.id))) {
        return createIssue("warning", "EVENT_UNDO_RESTORE_INCOMPLETE", "Condition restoration was incomplete; inspect the actor before retrying.", { transactionId: transaction.id });
      }
    }
  }
  if (Array.isArray(transaction.createdEffectIds) && transaction.createdEffectIds.length) {
    if (!actor) {
      return createIssue("warning", "EVENT_UNDO_RECIPIENT_UNAVAILABLE", "The created effects cannot be removed because their actor is unavailable.", { transactionId: transaction.id });
    }
    const effects = actor.effects;
    const existingIds = typeof effects?.has === "function"
      ? transaction.createdEffectIds.filter((id) => effects.has(id))
      : Array.isArray(effects?.contents) || Array.isArray(effects)
        ? transaction.createdEffectIds.filter((id) => (effects.contents ?? effects).some((effect) => (effect.id ?? effect._id) === id))
        : transaction.createdEffectIds;
    if (existingIds.length) {
      if (typeof actor.deleteEmbeddedDocuments !== "function") {
        return createIssue("warning", "EVENT_UNDO_RECIPIENT_UNAVAILABLE", "The created effects cannot be removed because their actor does not support effect deletion.", { transactionId: transaction.id });
      }
      try {
        await actor.deleteEmbeddedDocuments("ActiveEffect", existingIds);
      } catch (error) {
        console.warn("Marvel Multiverse | Could not remove power outcome effects.", error);
        return createIssue("warning", "EVENT_UNDO_EFFECT_CLEANUP_FAILED", "The created effects could not be removed; check permissions and retry.", { transactionId: transaction.id });
      }
      const currentEffects = actor.effects;
      const remainingIds = typeof currentEffects?.has === "function"
        ? existingIds.filter((id) => currentEffects.has(id))
        : Array.isArray(currentEffects?.contents) || Array.isArray(currentEffects)
          ? existingIds.filter((id) => (currentEffects.contents ?? currentEffects).some((effect) => (effect.id ?? effect._id) === id))
          : [];
      if (remainingIds.length) {
        return createIssue("warning", "EVENT_UNDO_EFFECT_CLEANUP_FAILED", "Some created effects remain after deletion; inspect the actor and retry.", { transactionId: transaction.id });
      }
    }
  }
  const snapshotIssue = await restoreTransactionSnapshot(transaction.restoreState, transaction.id);
  if (snapshotIssue) return snapshotIssue;
  transaction.undone = true;
  transaction.undoneAt = Date.now();
  transaction.undoneReason = reason;
  return null;
}

/* ------------------------------------------ */
/* Duration sweep (combat-round based expiry)  */
/* ------------------------------------------ */

function isDurationExpired(duration, expiration, combat, options = {}) {
  if (!duration || !expiration) return false;
  if (duration.type === "days") {
    return Number.isFinite(options.worldTime) && options.worldTime >= expiration.expiresAtWorldTime;
  }
  if (!combat || expiration.combatId !== combat.id) return false;
  if (duration.type === "rounds") {
    const targetRound = (expiration.round ?? 0) + Number(duration.value ?? 1);
    return combat.round >= targetRound;
  }
  const expectedBoundary = duration.type.startsWith("start-") ? "start" : "end";
  if (options.boundary !== expectedBoundary) return false;
  const expectedCombatantId = duration.type.includes("source")
    ? expiration.sourceCombatantId
    : expiration.targetCombatantId;
  if (!expectedCombatantId || options.combatantId !== expectedCombatantId) return false;
  return !duration.type.includes("next-turn") || combat.round > (expiration.round ?? 0);
}

function isLifecycleAuthority() {
  const activeGM = globalThis.game?.users?.activeGM;
  if (activeGM) return activeGM.id === globalThis.game?.user?.id;
  return globalThis.game?.user?.isGM === true;
}

async function sweepMatchingPowerEffects(predicate, reason) {
  if (!isLifecycleAuthority() || !globalThis.game?.messages) return { sweptCount: 0 };
  let sweptCount = 0;
  for (const message of globalThis.game.messages) {
    const transactions = getEventTransactions(message);
    let changed = false;
    for (const transaction of transactions) {
      if (transaction.undone || !predicate(transaction)) continue;
      const issue = await undoTransactionMutation(transaction, reason);
      if (issue) {
        console.warn("Marvel Multiverse | Could not expire a power outcome:", issue);
        continue;
      }
      changed = true;
      sweptCount += 1;
    }
    if (changed) await writeEventTransactions(message, transactions);
  }
  return { sweptCount };
}

export function sweepExpiredPowerEffects(combat = null, options = {}) {
  const sweep = async () => {
    const transactionResult = await sweepMatchingPowerEffects(
      (transaction) => isDurationExpired(transaction.duration, transaction.expiration, combat, options),
      "duration-expired",
    );
    const actorResult = await sweepActorTurnDefensiveEffects(combat, options);
    return { sweptCount: transactionResult.sweptCount + actorResult.sweptCount };
  };
  const queued = powerEffectSweepQueue.then(sweep, sweep);
  powerEffectSweepQueue = queued.catch(() => {});
  return queued;
}

export async function sweepActorTurnDefensiveEffects(combat, options = {}) {
  if (!isLifecycleAuthority() || options.boundary !== "start" || !combat?.id || !options.combatantId) {
    return { sweptCount: 0 };
  }

  let sweptCount = 0;
  const actors = globalThis.game?.actors?.contents ?? globalThis.game?.actors ?? [];
  for (const actor of actors) {
    const effects = Array.isArray(actor?.effects?.contents) ? actor.effects.contents : Array.from(actor?.effects ?? []);
    const ids = effects
      .filter((effect) => {
        const lifecycle = effect?.flags?.["marvel-multiverse"]?.untouchablePosition;
        return lifecycle?.active === true
          && lifecycle.combatId === combat.id
          && lifecycle.combatantId === options.combatantId;
      })
      .map((effect) => effect.id ?? effect._id)
      .filter(Boolean);
    if (!ids.length || typeof actor?.deleteEmbeddedDocuments !== "function") continue;
    await actor.deleteEmbeddedDocuments("ActiveEffect", ids);
    sweptCount += ids.length;
  }
  return { sweptCount };
}

export async function expirePowerEffectsForActor(actor, options = {}) {
  const actorUuid = actor?.uuid ?? options.actorUuid ?? null;
  if (!actorUuid) return { sweptCount: 0 };
  return sweepMatchingPowerEffects((transaction) => {
    if (transaction?.duration?.type !== "until-sleep") return false;
    return transaction.duration.actor === "source"
      ? transaction.sourceActorUuid === actorUuid
      : transaction.targetActorUuid === actorUuid;
  }, options.reason ?? "actor-slept");
}

/* ------------------------------------------ */
/* Turn-boundary triggers (opt-in)             */
/* ------------------------------------------ */

function messageActorIsSource(message, actorUuid) {
  return getMessageRollContext(message)?.actorUuid === actorUuid;
}

function messageActorIsTarget(message, actorUuid) {
  const attackResolution = getAttackResolution(message);
  const targets = Array.isArray(attackResolution?.targets) ? attackResolution.targets : [];
  return targets.some((entry) => entry?.actor?.uuid === actorUuid || entry?.uuid === actorUuid);
}

// Fires start/end-of-turn power-event triggers for whichever actor's turn is starting/ending.
// Never applies anything automatically - like every other Hooks-driven trigger in this file, it
// only calls autoEvaluatePowerEvents (preview-only) so a GM/player must still press Apply.
// Gated entirely behind the "enableTurnBasedTriggers" world setting: "whose turn triggers whom"
// across arbitrary stored messages has no confirmed official procedure, unlike the always-on
// triggers above.
export async function sweepTurnBoundaryTriggers(combat, boundary, combatantId = null) {
  if (!combat || !globalThis.game?.messages) return { evaluatedCount: 0 };
  if (!globalThis.game?.settings?.get?.("marvel-multiverse", "enableTurnBasedTriggers")) return { evaluatedCount: 0 };

  const combatant = combatantId ? combat.combatants?.get?.(combatantId) : combat.combatant;
  const actorUuid = combatant?.actor?.uuid ?? null;
  if (!actorUuid) return { evaluatedCount: 0 };

  const sourceTrigger = boundary === "start" ? "start-of-source-turn" : "end-of-source-turn";
  const targetTrigger = boundary === "start" ? "start-of-target-turn" : "end-of-target-turn";

  let evaluatedCount = 0;
  for (const message of globalThis.game.messages) {
    const item = resolveItemForMessage(message, null);
    if (!getPowerEvents(item).length) continue;

    if (messageActorIsSource(message, actorUuid)) {
      await autoEvaluatePowerEvents(message, { item, triggers: [sourceTrigger] });
      evaluatedCount += 1;
    }
    if (messageActorIsTarget(message, actorUuid)) {
      await autoEvaluatePowerEvents(message, { item, triggers: [targetTrigger] });
      evaluatedCount += 1;
    }
  }
  return { evaluatedCount };
}

export {
  ACTIVE_TRIGGERS,
  RESERVED_TRIGGERS,
  RECIPIENT_TYPES,
  OUTCOME_TYPES,
  AUTOMATED_OUTCOME_TYPES,
  EXPERIMENTAL_OUTCOME_TYPES,
  EFFECT_PLAYBACK_OUTCOME_TYPES,
  DURATION_TYPES,
  REQUIREMENT_TYPES,
  MAX_EVENT_DEPTH,
};
