import { updateChatMessageFlags } from "../chat-message-state.mjs";
import { resolveActorFocusCost, spendActorFocus } from "../focus-automation.mjs";
import { buildRollContext } from "../roll-context.mjs";
import {
  findLineOfSightBlockedTarget,
  measureTokenRangeSpaces,
  resolveTargetingConfig,
} from "./action-roll.mjs";
import { promptDialog } from "./dialog-compat.mjs";
import { createEffectProfileSession } from "./effect-profile-manager.mjs";
import { autoEvaluatePowerEvents } from "./power-events.mjs";
import { resolveLatestReactionContext, resolveReactionTarget } from "./reaction-context.mjs";
import { evaluateTargetPrerequisites } from "./target-prerequisites.mjs";
import { persistPowerAreaRegion, placePowerArea } from "./area-targeting.mjs";
import { notifyPendingPower } from "./power-readiness.mjs";

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[character]));
}

function normalizeTargets(targets, actor, includeSelf = false) {
  const values = Array.isArray(targets)
    ? targets
    : targets && typeof targets === "object" ? Array.from(targets) : [];
  return values.filter((target) => {
    const targetActor = target?.actor ?? target?.document?.actor ?? null;
    const isSelf = targetActor === actor || targetActor?.uuid === actor?.uuid;
    return (targetActor || target?.uuid) && (includeSelf || !isSelf);
  });
}

function resolveUtilityTargeting(source, actor) {
  return resolveTargetingConfig({
    system: source?.system ?? {},
    actor,
    parent: actor,
  });
}

export function resolveUtilityTargetLimits(source, actor) {
  const activation = source?.system?.activation ?? {};
  const targeting = resolveUtilityTargeting(source, actor);
  const rank = Math.max(1, resolveActorRankScale(actor, 1));
  const abilityPath = String(activation.maxTargetsAbility ?? "").trim().toLowerCase().split(".").filter(Boolean);
  const abilityValue = abilityPath.length === 2
    ? actor?.system?.abilities?.[abilityPath[0]]?.[abilityPath[1]]
    : undefined;
  const abilityMaximum = typeof abilityValue === "number" && Number.isInteger(abilityValue)
    ? Math.max(0, abilityValue)
    : null;
  const required = activation.target === "required" || targeting.required;
  const noTarget = activation.target === "none";
  const configuredMinimum = Number.isFinite(Number(activation.minTargets)) ? Number(activation.minTargets) : 0;
  const minimum = Math.max(required ? 1 : 0, configuredMinimum, targeting.minCount ?? 0);
  const explicitMaximum = Number(activation.maxTargets);
  const perRankMaximum = Number(activation.maxTargetsPerRank);
  const maximum = noTarget
    ? 0
    : Number.isFinite(explicitMaximum) && explicitMaximum > 0
    ? explicitMaximum
    : abilityMaximum !== null
      ? abilityMaximum
    : Number.isFinite(perRankMaximum) && perRankMaximum > 0
      ? perRankMaximum * rank
      : targeting.required ? targeting.count : null;
  const invalidAbilityMaximum = !noTarget && !(Number.isFinite(explicitMaximum) && explicitMaximum > 0)
    && abilityPath.length > 0 && abilityMaximum === null;
  return { minimum, maximum, targeting, invalidAbilityMaximum };
}

export function resolveConcentrationStatusActorUuids(actor, targets, includeSource = false) {
  return [
    ...(includeSource && actor?.uuid ? [actor.uuid] : []),
    ...(targets ?? []).map((target) => {
      const targetActor = target?.actor
        ?? target?.document?.actor
        ?? (target?.documentName === "Actor" ? target : null);
      return targetActor?.uuid ?? null;
    }),
  ].filter(Boolean);
}

function findOutOfRangeTarget(source, actor, sourceToken, targets, targeting = resolveUtilityTargeting(source, actor)) {
  const activation = source?.system?.activation ?? {};
  const rank = Math.max(1, resolveActorRankScale(actor, 1));
  const fixedRange = Number(activation.range);
  const rangePerRank = Number(activation.rangePerRank);
  const maximum = Number.isFinite(fixedRange) && fixedRange > 0
    ? fixedRange
    : Number.isFinite(rangePerRank) && rangePerRank > 0 ? rangePerRank * rank : targeting.range;
  if (!Number.isFinite(maximum) || maximum <= 0 || !sourceToken) return null;
  for (const target of targets) {
    const distance = measureTokenRangeSpaces(sourceToken, target);
    if (Number.isFinite(distance) && distance > maximum + 0.001) return { target, distance, maximum };
  }
  return null;
}

function findTargetFilterMismatch(actor, sourceToken, targets, targeting) {
  if (targeting.targetFilter === "all") return null;
  const sourceDisposition = Number((sourceToken?.document ?? sourceToken)?.disposition);
  if (!Number.isFinite(sourceDisposition) || sourceDisposition === 0) return null;
  return targets.find((target) => {
    const targetActor = target?.actor ?? target?.document?.actor ?? null;
    if (targetActor === actor || targetActor?.uuid === actor?.uuid) return targeting.targetFilter !== "allies";
    const targetDisposition = Number((target?.document ?? target)?.disposition);
    if (!Number.isFinite(targetDisposition) || targetDisposition === 0) return true;
    return targeting.targetFilter === "enemies"
      ? targetDisposition !== -sourceDisposition
      : targetDisposition !== sourceDisposition;
  }) ?? null;
}

function getActorFocus(actor) {
  const value = Number(actor?.system?.focus?.value);
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

export const resolveLatestDamageReactionContext = resolveLatestReactionContext;

export async function resolveUtilityFocusAmount(source, actor, requestedAmount) {
  const cost = resolveActorFocusCost(source, actor);
  if (!cost.valid) return { success: true, amount: 0 };
  if (cost.type === "fixed") return { success: true, amount: cost.value };
  if (cost.type !== "variable") return { success: false, reason: "unsupported-focus-cost" };

  const available = getActorFocus(actor);
  const minimum = Math.max(0, Number(cost.minimum) || 0);
  const step = Math.max(1, Number(cost.step) || 1);
  const maximum = cost.maximum !== null && cost.maximum !== undefined && Number.isFinite(Number(cost.maximum))
    ? Math.min(Number(cost.maximum), available)
    : available;
  if (maximum < minimum) return { success: false, reason: "insufficient-focus" };

  let amount = Number(requestedAmount);
  if (!Number.isInteger(amount)) {
    const selected = await promptDialog({
      title: `${source.name ?? "Power"} Focus`,
      content: `<div class="form-group"><label>Focus</label><input type="number" name="focusAmount" min="${minimum}" max="${maximum}" step="${step}" value="${minimum}"></div>`,
      label: "Activate",
      callback: (root) => Number(root?.querySelector?.('[name="focusAmount"]')?.value),
    });
    if (!Number.isInteger(selected)) return { success: false, reason: "cancelled" };
    amount = selected;
  }
  if (amount < minimum || amount > maximum || (amount - minimum) % step !== 0) {
    return { success: false, reason: "invalid-focus-amount" };
  }
  return { success: true, amount };
}

function notifyTargetIssue(actionName, limits, count) {
  let message = `${actionName} requires at least ${limits.minimum} selected target${limits.minimum === 1 ? "" : "s"}.`;
  if (limits.maximum === 0 && limits.minimum > 0) {
    message = `${actionName} cannot affect any targets with the character's current ability.`;
  } else if (limits.maximum === 0 && count > 0) {
    message = `${actionName} does not use selected targets.`;
  } else if (limits.maximum !== null && count > limits.maximum) {
    message = `${actionName} allows no more than ${limits.maximum} selected target${limits.maximum === 1 ? "" : "s"}.`;
  }
  globalThis.ui?.notifications?.warn?.(message);
}

function validateUtilityTargets(actor, source, sourceToken, targets) {
  const limits = resolveUtilityTargetLimits(source, actor);
  if (limits.invalidAbilityMaximum) {
    return { error: "target-cap-unavailable", message: `The target limit for ${source.name ?? "this power"} could not be calculated from the character's ability.` };
  }
  if (targets.length < limits.minimum || (limits.maximum !== null && targets.length > limits.maximum)) {
    return { error: "invalid-target-count", limits };
  }
  if (findTargetFilterMismatch(actor, sourceToken, targets, limits.targeting)) {
    return { error: "target-filter-mismatch", message: `${source.name} cannot target that character.` };
  }
  const rangeViolation = findOutOfRangeTarget(source, actor, sourceToken, targets, limits.targeting);
  if (rangeViolation) {
    const targetName = rangeViolation.target?.name ?? rangeViolation.target?.document?.name ?? "A selected target";
    return { error: "target-out-of-range", message: `${targetName} is beyond ${rangeViolation.maximum} spaces for ${source.name}.` };
  }
  const blocked = findLineOfSightBlockedTarget({ targeting: limits.targeting, token: sourceToken, allTargets: targets });
  if (blocked) {
    const targetName = blocked?.name ?? blocked?.document?.name ?? "A selected target";
    return { error: "target-line-of-sight-blocked", message: `${targetName} is not within line of sight.` };
  }
  const prerequisites = evaluateTargetPrerequisites(actor, targets, source.system?.targeting?.prerequisites);
  if (!prerequisites.success) return { error: "target-prerequisite-failed", message: prerequisites.failures[0].message };
  return null;
}

export async function activateUtilityPower({ actor, token = null, source, targets = [], focusAmount, effectsEnabled, effectLibrary } = {}) {
  if (notifyPendingPower(source)) return { cancelled: true, error: "power-pending", message: null };
  if (!actor || !source) return { cancelled: true, error: "missing-source" };

  const reactionType = source.system?.activation?.reactionType;
  const reactionContext = reactionType ? resolveLatestReactionContext(actor, source) : null;
  if (reactionType && !reactionContext) {
    globalThis.ui?.notifications?.warn?.(`${source.name} requires an unresolved qualifying damage message.`);
    return { cancelled: true, error: "reaction-trigger-missing", message: null };
  }

  const reactionTarget = resolveReactionTarget(reactionContext);
  const limits = resolveUtilityTargetLimits(source, actor);
  const resolvedTargets = reactionTarget
    ? [reactionTarget]
    : normalizeTargets(targets, actor, limits.targeting.includeSelf);
  const sourceToken = token?.object ?? token ?? actor?.token;
  const targetIssue = validateUtilityTargets(actor, source, sourceToken, resolvedTargets);
  if (targetIssue) {
    if (targetIssue.limits) notifyTargetIssue(source.name ?? "This power", targetIssue.limits, resolvedTargets.length);
    else globalThis.ui?.notifications?.warn?.(targetIssue.message);
    return { cancelled: true, error: targetIssue.error, message: null };
  }
  const capturedTargets = resolvedTargets.map((target) => ({
    target,
    actor: target?.actor ?? target?.document?.actor ?? null,
    document: target?.document ?? (target?.documentName === "Token" ? target : null),
    documentActor: (target?.document ?? target)?.actor ?? null,
  }));
  let areaPlacement = await placePowerArea(source, { sourceToken });
  if (areaPlacement.configured) {
    if (areaPlacement.cancelled) {
      return { cancelled: true, error: areaPlacement.error ?? "area-placement-cancelled", message: null };
    }
  }

  const focusSelection = await resolveUtilityFocusAmount(source, actor, focusAmount);
  if (!focusSelection.success) {
    if (focusSelection.reason !== "cancelled") {
      globalThis.ui?.notifications?.warn?.(`Focus could not be selected for ${source.name}.`);
    }
    return { cancelled: true, error: focusSelection.reason, message: null };
  }
  const targetChanged = capturedTargets.some(({ target, actor: capturedActor, document, documentActor }) => {
    const currentActor = target?.actor ?? target?.document?.actor ?? null;
    if (currentActor !== capturedActor) return true;
    if (document && (target?.document ?? target) !== document) return true;
    if (((target?.document ?? target)?.actor ?? null) !== documentActor) return true;
    return document?.uuid && typeof globalThis.fromUuidSync === "function"
      && globalThis.fromUuidSync(document.uuid) !== document;
  });
  if (targetChanged || validateUtilityTargets(actor, source, sourceToken, resolvedTargets)) {
    globalThis.ui?.notifications?.warn?.("A captured target's state or position changed during activation. Reopen the power to review the targets.");
    return { cancelled: true, error: "target-state-changed", message: null };
  }
  const focusCost = focusSelection.amount;
  const focusSpend = focusCost > 0 ? await spendActorFocus(actor, focusCost) : null;
  if (focusCost > 0 && !focusSpend?.success) {
    globalThis.ui?.notifications?.warn?.(focusSpend?.issues?.[0]?.message ?? `Focus could not be spent for ${source.name}.`);
    return { cancelled: true, error: "focus-spend-failed", message: null };
  }
  areaPlacement = await persistPowerAreaRegion(areaPlacement);

  const effectSession = createEffectProfileSession(source, {
    actor,
    source,
    sourceToken: token?.object ?? token ?? actor?.token,
    targets: resolvedTargets.map((target) => target?.object ?? target),
  }, { enabled: effectsEnabled, library: effectLibrary });
  await effectSession.playPhase("activation");
  await effectSession.playPhase("cast");

  const rollContext = buildRollContext({
    actor,
    token,
    item: source,
    roll: null,
    rollType: "utility",
    targets: resolvedTargets,
    options: { dealsDamage: false },
  });
  const areaRegionUuids = areaPlacement.config?.persistent && areaPlacement.region?.uuid
    ? [areaPlacement.region.uuid]
    : [];
  rollContext.areaRegionUuids = areaRegionUuids;
  const speaker = globalThis.ChatMessage?.getSpeaker?.({ actor }) ?? {};
  const rollMode = globalThis.game?.settings?.get?.("core", "rollMode") ?? "publicroll";
  const targetNames = resolvedTargets
    .map((target) => target?.name ?? target?.document?.name ?? target?.actor?.name)
    .filter(Boolean);
  const targetLine = targetNames.length ? `<p><strong>Targets:</strong> ${targetNames.map(escapeHtml).join(", ")}</p>` : "";
  const activation = source.system?.activation ?? {};
  const concentrationStatusActorUuids = resolveConcentrationStatusActorUuids(
    actor,
    resolvedTargets,
    activation.concentrationStatusIncludesSource,
  );
  const message = await globalThis.ChatMessage?.create?.({
    speaker,
    rollMode,
    flavor: escapeHtml(source.name),
    content: `<div class="marvel-multiverse utility-activation"><p>${escapeHtml(source.system?.description)}</p>${targetLine}<p>${escapeHtml(source.system?.effect)}</p></div>`,
    flags: {
      "marvel-multiverse": {
        rollContext,
        utilityActivation: {
          version: 1,
          targetCount: resolvedTargets.length,
          concentrationStatus: activation.concentrationStatus || null,
          concentrationStatusActorUuids,
        },
        actionFocus: focusSpend?.success ? {
          version: 1,
          actorUuid: actor.uuid ?? null,
          amount: focusCost,
          previousValue: focusSpend.previousValue,
          newValue: focusSpend.newValue,
        } : null,
        reactionContext,
        effectsPlayed: effectSession.getPlayedMetadata(),
      },
    },
  });

  if (message) {
    await updateChatMessageFlags(message, { "marvel-multiverse": { rollContext } });
    await autoEvaluatePowerEvents(message, { item: source, triggers: ["action-declared"] });
  }
  return { cancelled: false, message, roll: null };
}
import { resolveActorRankScale } from "../rank.mjs";
