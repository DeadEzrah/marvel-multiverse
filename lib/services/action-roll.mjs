/**
 * Universal Action Roll Dialog service.
 *
 * Provides a single, reusable entry point (`requestRoll`) for turning any rollable click
 * (ability check, skill, power, weapon attack, etc.) into: a pre-roll configuration dialog,
 * a normalized roll request, an executed Marvel Multiverse dice roll (reusing the existing
 * `CONFIG.Dice.MarvelMultiverseRoll` engine and Edge/Trouble mechanics), a normalized outcome,
 * and a ChatMessage.
 *
 * Foundry token targeting is a first-class part of this workflow: `resolveTargetingConfig()`
 * centralizes whether an action requires a target/how many/which defense it opposes (either from
 * an explicit `item.system.targeting` object, or inferred from the existing attack-like fields
 * so no Item data migration is required), and `getDefenseValue()` is the single place that maps a
 * Marvel ability defense type to an actor's actual defense score - nothing else in this module
 * reaches into `target.system.foo.bar` directly.
 *
 * Scope note: this module spends configured Focus costs and resolves automatic Health/Focus
 * damage for damaging actions once the roll succeeds (via `lib/services/damage-resolver.mjs`).
 * `roll.toMessage()` is still used under the hood so the existing rollContext / attack-resolution /
 * damage-context automation pipeline keeps working unchanged for attack rolls.
 */
import { resolveCheckOutcome } from "../check-resolution.mjs";
import { notifyPendingPower } from "./power-readiness.mjs";
import { updateChatMessageFlags } from "../chat-message-state.mjs";
import { recordActionDamageApplication } from "../damage-application.mjs";
import { deriveConditionCircumstances } from "../roll-context.mjs";
import { resolveActorFocusCost, spendActorFocus } from "../focus-automation.mjs";
import { resolveFocusScaling, resolveFocusScalingConfig } from "../focus-scaling.mjs";
import { applyResolvedDamage, canApplyMultiTargetDamage, resolveDamage, resolveDamageConfig } from "./damage-resolver.mjs";
import { requestAutoApplyActionDamage } from "./socket-relay.mjs";
import { createEffectProfileSession, getOutcomeEffectPhases, normalizeEffectMetadata } from "./effect-profile-manager.mjs";
import { persistPowerAreaRegion, placePowerArea, resolveAreaTargetingConfig } from "./area-targeting.mjs";
import { materializeAutomationSource } from "./automation-presets.mjs";
import { resolveLatestReactionContext, resolveReactionTarget } from "./reaction-context.mjs";
import { resolveActiveCombatContext, resolveOncePerRoundTargetActorUuids } from "./round-targeting.mjs";
import {
  consumeFutureRollModifiers,
  resolveFutureRollModifiers,
  restoreFutureRollModifierSnapshots,
} from "./future-roll-modifiers.mjs";
import { evaluateTargetPrerequisites } from "./target-prerequisites.mjs";
import { getHealingSupportRestriction } from "./healing-support.mjs";
import { evaluatePhasingInteraction } from "./phasing-interaction.mjs";

const ABILITY_KEYS = ["mle", "agl", "res", "vig", "ego", "log"];

const ABILITY_ALIASES = {
  mle: "mle",
  melee: "mle",
  close: "mle",
  agl: "agl",
  agility: "agl",
  res: "res",
  resilience: "res",
  vig: "vig",
  vigilance: "vig",
  ego: "ego",
  log: "log",
  logic: "log",
};

const ABILITY_LABEL_FALLBACKS = {
  mle: "Melee",
  agl: "Agility",
  res: "Resilience",
  vig: "Vigilance",
  ego: "Ego",
  log: "Logic",
};

function localize(key, fallback) {
  const i18n = globalThis.game?.i18n;
  if (typeof i18n?.localize === "function") {
    const value = i18n.localize(key);
    if (value && value !== key) return value;
  }
  return fallback;
}

function localizeFormat(key, data, fallbackTemplate) {
  const i18n = globalThis.game?.i18n;
  if (typeof i18n?.has === "function" ? i18n.has(key) : i18n?.localize?.(key) !== key) {
    if (typeof i18n?.format === "function") return i18n.format(key, data);
  }
  return Object.entries(data ?? {}).reduce(
    (text, [name, value]) => text.replaceAll(`{${name}}`, String(value)),
    fallbackTemplate,
  );
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[ch]));
}

function parseIntSafe(raw, fallback) {
  if (raw === undefined || raw === null || raw === "") return fallback;
  const value = Number.parseInt(String(raw), 10);
  return Number.isFinite(value) ? value : fallback;
}

/**
 * Normalizes an ability key OR a human-readable ability label (both forms exist across the
 * templates in this codebase) down to one of the six canonical ability keys.
 */
function normalizeAbilityKey(value) {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  return ABILITY_ALIASES[normalized] ?? (ABILITY_KEYS.includes(normalized) ? normalized : null);
}

function resolveAbilityLabel(key) {
  const configKey = globalThis.CONFIG?.MARVEL_MULTIVERSE?.abilities?.[key];
  if (configKey) {
    const localized = localize(configKey, null);
    if (localized) return localized;
  }
  return ABILITY_LABEL_FALLBACKS[key] ?? key ?? "";
}

function getAbilityValue(actor, abilityKey) {
  const value = actor?.system?.abilities?.[abilityKey]?.value;
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function getActionSourceData(source) {
  return source?.system ?? source ?? {};
}

/**
 * The single centralized Marvel defense-value lookup. `defenseType` accepts either a raw ability
 * key ("agl") or a human-readable defense name ("Agility defense"/"Agility") - both are normalized
 * the same way `normalizeAbilityKey` already handles ability input elsewhere in this module.
 * Nothing else in this codebase should reach into `target.system.abilities[...].defense` directly;
 * this is the one place that mapping happens, so it stays correct if the defense formula ever
 * changes (defense is currently `ability value + 10`, computed once in lib/documents.mjs).
 */
export function getDefenseValue(actor, defenseType) {
  const key = normalizeAbilityKey(defenseType);
  if (!key) return null;
  const candidates = [getAbilityDefense(actor, key)];
  const items = Array.isArray(actor?.items)
    ? actor.items
    : Array.isArray(actor?.items?.contents)
      ? actor.items.contents
      : actor?.items && typeof actor.items[Symbol.iterator] === "function"
        ? [...actor.items]
        : [];
  for (const item of items) {
    const substitution = item?.system?.basic;
    if (substitution?.mode !== "defense-substitution" || normalizeAbilityKey(substitution.incomingDefense) !== key) continue;
    candidates.push(getAbilityDefense(actor, normalizeAbilityKey(substitution.substituteDefense)));
  }
  const valid = candidates.filter((value) => typeof value === "number" && Number.isFinite(value));
  return valid.length ? Math.max(...valid) : null;
}

function getAbilityDefense(actor, abilityKey) {
  const value = actor?.system?.abilities?.[abilityKey]?.defense;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * Retrieves the tokens the current Foundry user has targeted (`game.user.targets`), deduped by
 * token/actor uuid. `rawTargets` lets call sites pass an already-known target list (e.g. a stored
 * roll context) instead of reading live user targeting.
 */
function resolveUserTargets(rawTargets) {
  const collection = rawTargets ?? globalThis.game?.user?.targets;
  const list = Array.isArray(collection)
    ? collection
    : collection && typeof collection === "object"
      ? Array.from(collection)
      : [];
  const seen = new Set();
  const deduped = [];
  for (const entry of list) {
    const uuid = entry?.document?.uuid ?? entry?.uuid ?? null;
    if (uuid && seen.has(uuid)) continue;
    if (uuid) seen.add(uuid);
    deduped.push(entry);
  }
  return deduped;
}

function resolveTargetActor(target) {
  return target?.actor ?? target?.document?.actor ?? null;
}

function resolveTargetName(target) {
  const actor = resolveTargetActor(target);
  return actor?.name ?? target?.document?.name ?? target?.name ?? null;
}

function resolveTargetTokenUuid(target) {
  if (target?.document?.uuid) return target.document.uuid;
  if (target?.documentName === "Token" && target?.uuid) return target.uuid;
  return null;
}

/**
 * Resolves the raw targeted tokens/placeables into a normalized candidate list, distinguishing
 * targets with a resolvable Actor from targets that are tokens without an Actor (deleted/unlinked
 * actor) - the latter are never silently treated as valid, per the "token without actor" error
 * handling requirement.
 */
function resolveTargetCandidates(rawTargets) {
  const targets = resolveUserTargets(rawTargets);
  const candidates = targets.map((raw) => {
    const actor = resolveTargetActor(raw);
    return {
      raw,
      actor,
      hasActor: Boolean(actor),
      tokenUuid: resolveTargetTokenUuid(raw),
      actorUuid: actor?.uuid ?? null,
      name: resolveTargetName(raw),
    };
  });
  return {
    all: candidates,
    valid: candidates.filter((candidate) => candidate.hasActor),
    invalidCount: candidates.filter((candidate) => !candidate.hasActor).length,
  };
}

function inferIsAttack(item, options) {
  if (typeof options?.isAttack === "boolean") return options.isAttack;
  const itemSystem = getActionSourceData(item);
  const hasAttackTarget = typeof itemSystem.attackTarget === "string" && itemSystem.attackTarget.trim().length > 0;
  const hasAttackKind = typeof itemSystem.attackKind === "string" && itemSystem.attackKind.trim().length > 0;
  const hasDamageType = typeof itemSystem.damageType === "string" && itemSystem.damageType.trim().length > 0;
  return Boolean(itemSystem.attack || hasAttackTarget || hasAttackKind || hasDamageType || itemSystem.damage?.enabled);
}

function hasTargetedDamageOutcome(item) {
  const itemSystem = getActionSourceData(item);
  return Array.isArray(itemSystem.events) && itemSystem.events.some((event) =>
    Array.isArray(event?.outcomes) && event.outcomes.some((outcome) =>
      outcome?.type === "damage"
      || (outcome?.type === "resource-change"
        && ["health", "focus"].includes(outcome.resource)
        && Number(outcome.delta) < 0)
    )
  );
}

/**
 * Declarative targeting requirements for an action, e.g. `{ required: true, count: 1,
 * defense: "agility" }`. An Item may opt in to an explicit `system.targeting` object to describe
 * this itself; otherwise (the common case, requiring zero data migration) it's derived from the
 * existing attack-like fields already on the item (`attack`/`attackTarget`/`attackKind`/
 * `damageType`) - a non-attack ability/skill check never requires or auto-fills a target.
 */
export function resolveTargetingConfig(item, options = {}) {
  const itemSystem = getActionSourceData(item);
  const explicit = itemSystem.targeting;
  if (explicit && typeof explicit === "object") {
    const count = Number(explicit.count);
    const minCount = Number(explicit.minCount);
    const baseRange = Number(explicit.range ?? itemSystem.attackRange);
    const minimumRange = Number(explicit.minimumRange);
    const rank = resolveActorRankScale(item?.actor ?? item?.parent, Number.NaN);
    const reach = Number(item?.actor?.system?.reach ?? item?.parent?.system?.reach);
    const rangeScaling = String(explicit.rangeScaling ?? "").toLowerCase();
    const countScaling = String(explicit.countScaling ?? "").toLowerCase();
    const resolvedCount = countScaling === "rank" && Number.isFinite(rank) && rank > 0
      ? count * rank
      : count;
    const range = rangeScaling === "rank" && Number.isFinite(rank) && rank > 0
      ? baseRange * rank
      : rangeScaling === "reach" && Number.isFinite(reach) && reach > 0
        ? baseRange * reach
        : baseRange;
    const targetFilter = ["all", "enemies", "allies"].includes(String(explicit.targetFilter ?? "all").toLowerCase())
      ? String(explicit.targetFilter ?? "all").toLowerCase()
      : "all";
    const isAttack = inferIsAttack(item, options);
    const requiresDamageTarget = hasTargetedDamageOutcome(item);
    const area = resolveAreaTargetingConfig(item);
    return {
      required: isAttack || requiresDamageTarget || Boolean(explicit.required),
      count: Number.isFinite(resolvedCount) && resolvedCount > 0 ? resolvedCount : area ? 999 : 1,
      minCount: Number.isFinite(minCount) && minCount > 0
        ? Math.min(minCount, Number.isFinite(resolvedCount) && resolvedCount > 0 ? resolvedCount : area ? 999 : 1)
        : isAttack || requiresDamageTarget || Boolean(explicit.required) ? 1 : 0,
      defense: normalizeAbilityKey(explicit.defense ?? options.attackTarget ?? itemSystem.attackTarget) ?? null,
      range: Number.isFinite(range) && range > 0 ? range : null,
      minimumRange: Number.isFinite(minimumRange) && minimumRange > 0 ? minimumRange : null,
      requiresLineOfSight: Boolean(explicit.requiresLineOfSight),
      targetFilter,
      includeSelf: Boolean(explicit.includeSelf),
      groupMaxSeparation: Number.isFinite(Number(explicit.groupMaxSeparation)) && Number(explicit.groupMaxSeparation) > 0
        ? Number(explicit.groupMaxSeparation)
        : null,
      prerequisites: Array.isArray(explicit.prerequisites) ? explicit.prerequisites : [],
      area,
    };
  }

  const isAttack = inferIsAttack(item, options);
  const requiresDamageTarget = hasTargetedDamageOutcome(item);
  const defenseRaw = options.attackTarget ?? itemSystem.attackTarget ?? null;
  const range = Number(itemSystem.attackRange);
  const defense = normalizeAbilityKey(defenseRaw);
  if (defenseRaw && !defense) {
    console.warn(`Marvel Multiverse | Action roll: unrecognized defense type "${defenseRaw}" on "${item?.name ?? "unknown item"}" - Target Number will need to be entered manually.`);
  }

  return {
    required: isAttack || requiresDamageTarget,
    count: 1,
    defense,
    range: Number.isFinite(range) && range > 0 ? range : null,
    minimumRange: null,
    requiresLineOfSight: false,
    targetFilter: "all",
    includeSelf: false,
    groupMaxSeparation: null,
    prerequisites: [],
    area: null,
  };
}

function matchesTargetFilter(candidate, sourceActor, sourceToken, targeting) {
  const isSelf = candidate.actor === sourceActor || (candidate.actorUuid && candidate.actorUuid === sourceActor?.uuid);
  if (isSelf) return targeting.includeSelf;
  if (targeting.targetFilter === "all") return true;

  const sourceDisposition = Number((sourceToken?.document ?? sourceToken)?.disposition);
  const targetDisposition = Number((candidate.raw?.document ?? candidate.raw)?.disposition);
  if (!Number.isFinite(sourceDisposition) || sourceDisposition === 0) return true;
  if (!Number.isFinite(targetDisposition) || targetDisposition === 0) return false;
  return targeting.targetFilter === "enemies"
    ? targetDisposition === -sourceDisposition
    : targetDisposition === sourceDisposition;
}

function computeEdgeModeValue(edge, trouble) {
  const EDGE_MODE = globalThis.CONFIG?.Dice?.MarvelMultiverseRoll?.EDGE_MODE ?? { NORMAL: 0, EDGE: 1, TROUBLE: -1 };
  const net = (Number(edge) || 0) - (Number(trouble) || 0);
  if (net > 0) return EDGE_MODE.EDGE;
  if (net < 0) return EDGE_MODE.TROUBLE;
  return EDGE_MODE.NORMAL;
}

export function resolveItemRollModifiers(item, context = {}) {
  const rules = item?.system?.rollModifiers ?? item?.rollModifiers ?? [];
  if (!Array.isArray(rules)) return { edge: 0, trouble: 0, reasons: [] };

  const sourceToken = resolveEffectToken(context.sourceToken);
  const targets = Array.isArray(context.targets) ? context.targets.map(resolveEffectToken).filter(Boolean) : [];
  let edge = 0;
  let trouble = 0;
  const reasons = [];

  for (const rule of rules) {
    if (!rule || !["edge", "trouble"].includes(rule.mode)) continue;
    const maximumRange = Number(rule.when?.maximumRange);
    if (!Number.isFinite(maximumRange) || maximumRange < 0 || !sourceToken || targets.length === 0) continue;
    const applies = targets.some((target) => {
      const distance = measureTokenRangeSpaces(sourceToken, target, context.canvas);
      return Number.isFinite(distance) && distance <= maximumRange + 0.001;
    });
    if (!applies) continue;
    const count = Number.isInteger(Number(rule.count)) && Number(rule.count) > 0 ? Number(rule.count) : 1;
    if (rule.mode === "edge") edge += count;
    else trouble += count;
    reasons.push(rule.label ?? `${rule.mode} within ${maximumRange} spaces`);
  }

  return { edge, trouble, reasons };
}

export function resolveItemSelectableRollModifiers(item) {
  const rules = item?.system?.rollModifiers ?? item?.rollModifiers ?? [];
  if (!Array.isArray(rules)) return [];
  return rules.flatMap((rule, index) => {
    if (!rule || !["edge", "trouble"].includes(rule.mode) || !["optional", "automatic"].includes(rule.selection)) return [];
    const count = Number.isInteger(Number(rule.count)) && Number(rule.count) > 0 ? Number(rule.count) : 1;
    const selection = rule.selection === "automatic" ? "automatic" : "optional";
    return [{
      id: `${item?.uuid ?? item?.id ?? item?.name ?? "item"}:${rule.id ?? index}`,
      itemId: item?.id ?? item?._id ?? null,
      itemName: item?.name ?? null,
      mode: rule.mode,
      count,
      label: rule.label ?? item?.name ?? "Action roll modifier",
      selection,
      selected: selection === "automatic" || rule.selected === true,
      nonStacking: rule.nonStacking === true,
    }];
  });
}

function collectionToArray(collection) {
  if (Array.isArray(collection)) return collection;
  if (Array.isArray(collection?.contents)) return collection.contents;
  if (collection && typeof collection[Symbol.iterator] === "function") return [...collection];
  return [];
}

function hasUntouchablePosition(actor) {
  return collectionToArray(actor?.items).some((item) =>
    item?.flags?.["marvel-multiverse"]?.passiveAutomation === "untouchable-position"
    || item?.getFlag?.("marvel-multiverse", "passiveAutomation") === "untouchable-position");
}

export async function applyPostAttackDefensivePowers(targets, options = {}) {
  const combats = collectionToArray(globalThis.game?.combats);
  const combat = options.combat
    ?? globalThis.game?.combats?.active
    ?? combats.find((entry) => entry?.active)
    ?? globalThis.game?.combat
    ?? null;
  if (!combat?.id) return { success: false, applied: [], reason: "combat-required" };

  const applied = [];
  for (const target of Array.isArray(targets) ? targets : []) {
    const actor = target?.actor ?? null;
    if (!actor || !hasUntouchablePosition(actor)) continue;

    const combatant = collectionToArray(combat.combatants).find((entry) =>
      entry?.actor?.uuid === actor.uuid || entry?.actorId === actor.id);
    if (!combatant?.id) {
      applied.push({ actorUuid: actor.uuid ?? null, success: false, reason: "combatant-required" });
      continue;
    }

    const existing = collectionToArray(actor.effects).find((effect) =>
      effect?.flags?.["marvel-multiverse"]?.untouchablePosition?.active === true);
    if (existing) {
      applied.push({ actorUuid: actor.uuid ?? null, success: true, effectId: existing.id ?? existing._id, skipped: true });
      continue;
    }
    if (typeof actor.createEmbeddedDocuments !== "function") {
      applied.push({ actorUuid: actor.uuid ?? null, success: false, reason: "actor-unsupported" });
      continue;
    }

    const [effect] = await actor.createEmbeddedDocuments("ActiveEffect", [{
      name: "Untouchable Position",
      img: "systems/marvel-multiverse/icons/martial-arts.svg",
      changes: [],
      statuses: [],
      flags: {
        "marvel-multiverse": {
          untouchablePosition: {
            active: true,
            combatId: combat.id,
            combatantId: combatant.id,
          },
          defensiveRollModifier: {
            mode: "trouble",
            count: 1,
            label: "Untouchable Position",
            attackKinds: ["close"],
            endConcentrationOnSuccessfulAttack: false,
          },
        },
      },
    }]);
    applied.push({ actorUuid: actor.uuid ?? null, success: Boolean(effect), effectId: effect?.id ?? effect?._id ?? null });

    const token = target?.raw ?? target?.token ?? null;
    if (effect && token) {
      void globalThis.game?.marvelMultiverse?.playEffect?.("martial.untouchable", { location: token });
    }
  }

  return {
    success: applied.every((entry) => entry.success),
    applied,
    reason: applied.find((entry) => !entry.success)?.reason ?? null,
  };
}

function normalizedList(value) {
  return (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value])
    .map((entry) => String(entry).trim().toLowerCase())
    .filter(Boolean);
}

function actorRank(actor) {
  const rank = resolveActorRankScale(actor, Number.NaN);
  return Number.isFinite(rank) ? rank : null;
}

function traitRuleMatches(rule, context) {
  const when = rule?.when ?? {};
  const abilities = normalizedList(when.abilities ?? when.ability);
  if (abilities.length && !abilities.includes(String(context.ability ?? "").toLowerCase())) return false;

  const rollTypes = normalizedList(when.rollTypes ?? when.rollType);
  if (rollTypes.length && !rollTypes.includes(String(context.rollType ?? "").toLowerCase())) return false;

  const actionTypes = normalizedList(when.actionTypes ?? when.actionType);
  if (actionTypes.length && !actionTypes.includes(String(context.actionType ?? "").toLowerCase())) return false;

  if (typeof when.isAttack === "boolean" && when.isAttack !== Boolean(context.isAttack)) return false;

  const attackKinds = normalizedList(when.attackKinds ?? when.attackKind);
  if (attackKinds.length && !attackKinds.includes(String(context.attackKind ?? "").toLowerCase())) return false;

  const circumstances = new Set(normalizedList(context.circumstances));
  const anyCircumstances = normalizedList(when.circumstancesAny ?? when.circumstance);
  if (anyCircumstances.length && !anyCircumstances.some((entry) => circumstances.has(entry))) return false;
  const allCircumstances = normalizedList(when.circumstancesAll);
  if (allCircumstances.length && !allCircumstances.every((entry) => circumstances.has(entry))) return false;

  const targetRanks = (context.targets ?? []).map((target) => actorRank(target?.actor)).filter(Number.isFinite);
  const minimumTargetRank = Number(when.minimumTargetRank);
  if (Number.isFinite(minimumTargetRank) && (!targetRanks.length || targetRanks.some((rank) => rank < minimumTargetRank))) return false;
  const maximumTargetRank = Number(when.maximumTargetRank);
  if (Number.isFinite(maximumTargetRank) && (!targetRanks.length || targetRanks.some((rank) => rank > maximumTargetRank))) return false;

  return true;
}

export function resolveActorTraitRollModifiers(actor, context = {}) {
  const modifiers = [];
  for (const trait of collectionToArray(actor?.items)) {
    if (trait?.type !== "trait") continue;
    const rules = trait?.system?.rollModifiers;
    if (!Array.isArray(rules)) continue;
    for (let index = 0; index < rules.length; index += 1) {
      const rule = rules[index];
      if (!rule || !["edge", "trouble"].includes(rule.mode) || !traitRuleMatches(rule, context)) continue;
      const count = Number.isInteger(Number(rule.count)) && Number(rule.count) > 0 ? Number(rule.count) : 1;
      const selection = rule.selection === "automatic" ? "automatic" : "optional";
      modifiers.push({
        id: `${trait.id ?? trait._id ?? trait.name}:${rule.id ?? index}`,
        traitId: trait.id ?? trait._id ?? null,
        traitName: trait.name,
        mode: rule.mode,
        count,
        label: rule.label ?? trait.name,
        selection,
        selected: selection === "automatic" || rule.selected === true,
      });
    }
  }
  return modifiers;
}

function getMessageFlag(message, key) {
  return message?.getFlag?.("marvel-multiverse", key)
    ?? message?.flags?.["marvel-multiverse"]?.[key]
    ?? null;
}

function wasActorEffectModifierUsedThisRound(actor, modifierId, context = {}) {
  const combatContext = context.combatContext;
  if (!combatContext?.combatId || !Number.isFinite(Number(combatContext.round))) return false;
  for (const message of collectionToArray(context.messages ?? globalThis.game?.messages)) {
    const rollContext = getMessageFlag(message, "rollContext");
    const actionRoll = getMessageFlag(message, "actionRoll");
    if (rollContext?.actorUuid !== actor?.uuid
      || rollContext?.combatContext?.combatId !== combatContext.combatId
      || Number(rollContext?.combatContext?.round) !== Number(combatContext.round)) continue;
    if (actionRoll?.request?.selectedCircumstanceModifierIds?.includes(modifierId)) return true;
  }
  return false;
}

export function resolveActorEffectRollModifiers(actor, context = {}) {
  const actorEffects = collectionToArray(actor?.effects);
  const transferredItemEffects = collectionToArray(actor?.items)
    .flatMap((item) => collectionToArray(item?.effects).filter((effect) => effect?.transfer));
  const modifiers = [];
  for (const effect of [...actorEffects, ...transferredItemEffects]) {
    if (effect?.disabled || effect?.isSuppressed) continue;
    const effectFlags = effect?.flags?.["marvel-multiverse"] ?? {};
    const pluralRules = Array.isArray(effectFlags.actionRollModifiers) ? effectFlags.actionRollModifiers : null;
    const rules = pluralRules ?? (effectFlags.actionRollModifier ? [effectFlags.actionRollModifier] : []);
    const effectId = effect.uuid ?? effect.id ?? effect._id;
    for (let index = 0; index < rules.length; index += 1) {
      const rule = rules[index];
      if (!rule || !["edge", "trouble"].includes(rule.mode) || !effectId) continue;
      const id = pluralRules ? `${effectId}:${rule.id ?? index}` : effectId;
      if (rule.oncePerRound && wasActorEffectModifierUsedThisRound(actor, id, context)) continue;
      if (rule.requiresAttack === true && context.isAttack !== true) continue;
      if (rule.ability && normalizeAbilityKey(rule.ability) !== context.ability) continue;
      if (!traitRuleMatches(rule, context)) continue;
      const count = Number.isInteger(Number(rule.count)) && Number(rule.count) > 0 ? Number(rule.count) : 1;
      const selection = rule.selection === "optional" ? "optional" : "automatic";
      modifiers.push({
        id,
        effectId: effect.id ?? effect._id ?? null,
        effectName: effect.name ?? null,
        mode: rule.mode,
        count,
        label: rule.label ?? effect.name ?? "Action roll modifier",
        selection,
        selected: selection === "automatic" || rule.selected === true,
        nonStacking: rule.nonStacking === true,
        oncePerRound: rule.oncePerRound === true,
        exclusiveGroup: rule.exclusiveGroup ?? null,
      });
    }
  }
  return modifiers;
}

export function resolveActorRollModifiers(actor, context = {}) {
  return [
    ...resolveActorTraitRollModifiers(actor, context),
    ...resolveActorEffectRollModifiers(actor, context),
  ];
}

function resolveSelectedModifierContribution(modifiers, mode, baseCount) {
  const selected = (modifiers ?? []).filter((modifier) => modifier.selected && modifier.mode === mode);
  const stacking = selected
    .filter((modifier) => !modifier.nonStacking)
    .reduce((total, modifier) => total + modifier.count, 0);
  const nonStacking = selected
    .filter((modifier) => modifier.nonStacking)
    .reduce((maximum, modifier) => Math.max(maximum, modifier.count), 0);
  return stacking + Math.max(0, nonStacking - baseCount);
}

export function resolveTargetDefensiveRollModifiers(targets, context = {}) {
  const attackKind = String(context.attackKind ?? "").trim().toLowerCase();
  const attackTarget = normalizeAbilityKey(context.attackTarget ?? context.defense);
  const modifiers = [];
  for (let targetIndex = 0; targetIndex < (targets ?? []).length; targetIndex += 1) {
    const target = targets[targetIndex];
    const actorEffects = collectionToArray(target?.actor?.effects);
    const transferredItemEffects = collectionToArray(target?.actor?.items)
      .flatMap((item) => collectionToArray(item?.effects).filter((effect) => effect?.transfer));
    for (const effect of [...actorEffects, ...transferredItemEffects]) {
      if (effect?.disabled || effect?.isSuppressed) continue;
      const modifier = effect?.flags?.["marvel-multiverse"]?.defensiveRollModifier;
      if (!modifier || !["edge", "trouble"].includes(modifier.mode)) continue;
      if (modifier.requiresAttack === true && context.isAttack !== true) continue;
      const attackKinds = normalizedList(modifier.attackKinds ?? modifier.attackKind);
      if (attackKinds.length && !attackKinds.includes(attackKind)) continue;
      const defenses = normalizedList(modifier.defenses ?? modifier.defense);
      if (defenses.length && (!attackTarget || !defenses.includes(attackTarget))) continue;
      modifiers.push({
        id: effect.id ?? effect._id ?? `${target.actorUuid}:${targetIndex}`,
        effectId: effect.id ?? effect._id ?? null,
        targetIndex,
        targetActor: target.actor,
        targetActorUuid: target.actorUuid ?? target.actor?.uuid ?? null,
        mode: modifier.mode,
        count: Number.isInteger(Number(modifier.count)) && Number(modifier.count) > 0 ? Number(modifier.count) : 1,
        label: modifier.label ?? effect.name ?? "Defensive modifier",
        nonStacking: modifier.nonStacking === true,
        endConcentrationOnSuccessfulAttack: Boolean(modifier.endConcentrationOnSuccessfulAttack),
      });
    }
  }
  return modifiers;
}

export async function expireTargetDefensiveRollModifiers(modifiers, targetResults, options = {}) {
  const endConcentration = options.endConcentration ?? globalThis.game?.marvelMultiverse?.endConcentration;
  const actors = new Map();
  for (const modifier of modifiers ?? []) {
    if (!modifier?.endConcentrationOnSuccessfulAttack || !targetResults?.[modifier.targetIndex]?.isSuccess) continue;
    if (modifier.targetActorUuid && modifier.targetActor) actors.set(modifier.targetActorUuid, modifier.targetActor);
  }
  if (!actors.size) return { success: true, expiredActorUuids: [] };
  if (typeof endConcentration !== "function") {
    return { success: false, expiredActorUuids: [], reason: "concentration-api-unavailable" };
  }
  for (const actor of actors.values()) {
    await endConcentration(actor, { reason: "successful-close-attack" });
  }
  return { success: true, expiredActorUuids: [...actors.keys()] };
}

export function resolveDefensiveTargetResults(result, targetCount) {
  if (result?.targetResults?.length) return result.targetResults;
  return Array.from({ length: Math.max(0, Number(targetCount) || 0) }, (_entry, index) =>
    index === 0 ? result : { isSuccess: false });
}

function resolveDefaultActionName(ability, item) {
  if (item?.name) return item.name;
  return `${resolveAbilityLabel(ability)} ${localize("MARVEL_MULTIVERSE.ActionRoll.CheckSuffix", "Check")}`;
}

function resolveActionName(value, fallback) {
  const name = String(value ?? "").trim();
  if (!name) return fallback;

  const localized = localize(name, null);
  if (localized) return localized;

  const nonCombatMatch = /^(\w+)\s+non[- ]combat$/i.exec(name);
  const nonCombatAbility = normalizeAbilityKey(nonCombatMatch?.[1]);
  if (nonCombatAbility) return `${resolveAbilityLabel(nonCombatAbility)} Non-Combat`;

  const ability = normalizeAbilityKey(name);
  if (ability) return resolveAbilityLabel(ability);
  if (!/^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)+$/.test(name)) return name;

  return name
    .split(".")
    .at(-1)
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

/**
 * Builds a normalized roll request from raw call-site options. This is the shape passed to the
 * dialog, then re-derived from the dialog's own field values once the user confirms.
 */
export function buildActionRollRequest(options = {}) {
  const actor = options.actor ?? null;
  const item = options.source ?? options.item ?? null;
  const itemSystem = getActionSourceData(item);
  const ability = normalizeAbilityKey(options.ability ?? itemSystem.ability) ?? "mle";
  const isAttack = inferIsAttack(item, options);
  const dealsDamage = typeof options.dealsDamage === "boolean"
    ? options.dealsDamage
    : typeof itemSystem.damage?.enabled === "boolean"
      ? itemSystem.damage.enabled
      : isAttack;
  const targeting = resolveTargetingConfig(item, options);
  const effectMetadata = normalizeEffectMetadata({
    effectProfile: options.effectProfile ?? itemSystem.effectProfile,
    effectProfiles: options.effectProfiles ?? itemSystem.effectProfiles,
    effectOverrides: options.effectOverrides ?? itemSystem.effectOverrides,
  });

  const targetCandidates = resolveTargetCandidates(options.targets);
  const allTargets = targetCandidates.all.map((candidate) => candidate.raw);
  const sourceToken = options.token ?? actor?.token ?? null;
  const validTargets = targetCandidates.valid.filter((candidate) => matchesTargetFilter(candidate, actor, sourceToken, targeting));
  const primaryCandidate = validTargets[0] ?? null;
  // "Do not silently pick an arbitrary token": more valid targets than `targeting.count`
  // supports only ever surfaces as a warning here - `requestRoll` is what turns this into a
  // hard block. Comparing against `targeting.count` (not a hardcoded 1) means multi-target
  // support can be layered on later just by raising an item's declared count.
  const validTargetCount = validTargets.length;
  const insufficientTargetsWarning = validTargetCount < targeting.minCount;
  const multipleTargetsWarning = validTargetCount > targeting.count;
  const targetHasNoActor = targetCandidates.all.length > 0 && validTargets.length === 0;
  const targetFilterMismatch = targetCandidates.valid.length > 0 && validTargets.length === 0;

  const targetWarnings = [];
  const targets = validTargets.map((candidate) => {
    const defenseValue = targeting.defense ? getDefenseValue(candidate.actor, targeting.defense) : null;
    if (targeting.defense && defenseValue === null) targetWarnings.push("defense-unavailable");
    return {
      tokenUuid: candidate.tokenUuid,
      actorUuid: candidate.actorUuid,
      actor: candidate.actor,
      name: candidate.name,
      defenseType: targeting.defense,
      defenseLabel: targeting.defense ? resolveAbilityLabel(targeting.defense) : null,
      defenseValue,
    };
  });
  const target = targets[0] ?? null;
  const targetPrerequisiteResult = evaluateTargetPrerequisites(actor, targets, targeting.prerequisites);
  const phasingInteractionResult = evaluatePhasingInteraction(actor, targets, item);
  let targetNumber = null;
  let targetNumberSource = null;
  if (target) {
    if (targeting.defense && target.defenseValue === null) {
      console.warn(`Marvel Multiverse | Action roll: could not resolve a "${targeting.defense}" defense value for ${primaryCandidate.name ?? "the target"} - enter a Target Number manually.`);
    }
    targetNumber = target.defenseValue;
    if (targetNumber !== null) targetNumberSource = "defense";
  }
  if (Number.isFinite(Number(options.reactionContext?.targetNumber))) {
    targetNumber = Number(options.reactionContext.targetNumber);
    targetNumberSource = "reaction";
  } else if (targetNumber === null && options.targetNumber !== undefined && Number.isFinite(Number(options.targetNumber))) {
    targetNumber = Number(options.targetNumber);
    targetNumberSource = "request";
  }
  if (targetNumber === null && itemSystem.targetNumber !== undefined && Number.isFinite(Number(itemSystem.targetNumber))) {
    targetNumber = Number(itemSystem.targetNumber);
    targetNumberSource = "item";
  }
  if (targetHasNoActor) targetWarnings.push("target-has-no-actor");

  const baseModifier = options.baseModifier !== undefined && Number.isFinite(Number(options.baseModifier))
    ? Number(options.baseModifier)
    : getAbilityValue(actor, ability);
  const situationalModifier = Number.isFinite(Number(options.situationalModifier)) ? Number(options.situationalModifier) : 0;

  const edgeModeInfo = globalThis.CONFIG?.Dice?.MarvelMultiverseRoll?.determineEdgeMode?.({
    event: options.event,
    trouble: Boolean(options.trouble),
    fastForward: options.fastForward,
  }) ?? { edgeMode: 0 };
  const declaredEdgeMode = String(itemSystem.attackEdgeMode ?? "").trim().toLowerCase();
  const itemRollModifiers = resolveItemRollModifiers(item, { sourceToken, targets: allTargets, canvas: options.canvas });
  const targetDefensiveRollModifiers = resolveTargetDefensiveRollModifiers(targets, {
    attackKind: itemSystem.attackKind,
    attackTarget: itemSystem.attackTarget,
    isAttack,
  });
  const futureRollModifiers = resolveFutureRollModifiers(actor, { source: item, targets });
  const futureEdge = futureRollModifiers
    .filter((modifier) => modifier.mode === "edge")
    .reduce((total, modifier) => total + modifier.count, 0);
  const futureTrouble = futureRollModifiers
    .filter((modifier) => modifier.mode === "trouble")
    .reduce((total, modifier) => total + modifier.count, 0);
  const stackingTargetDefensiveEdge = targetDefensiveRollModifiers
    .filter((modifier) => modifier.mode === "edge" && !modifier.nonStacking)
    .reduce((total, modifier) => total + modifier.count, 0);
  const nonStackingTargetDefensiveEdge = targetDefensiveRollModifiers
    .filter((modifier) => modifier.mode === "edge" && modifier.nonStacking)
    .reduce((maximum, modifier) => Math.max(maximum, modifier.count), 0);
  const stackingTargetDefensiveTrouble = targetDefensiveRollModifiers
    .filter((modifier) => modifier.mode === "trouble" && !modifier.nonStacking)
    .reduce((total, modifier) => total + modifier.count, 0);
  const nonStackingTargetDefensiveTrouble = targetDefensiveRollModifiers
    .filter((modifier) => modifier.mode === "trouble" && modifier.nonStacking)
    .reduce((maximum, modifier) => Math.max(maximum, modifier.count), 0);
  const otherEdge = (Number.isFinite(Number(options.edgeCount))
    ? Number(options.edgeCount)
    : edgeModeInfo.edgeMode > 0 || declaredEdgeMode === "edge" ? 1 : 0) + itemRollModifiers.edge + futureEdge + stackingTargetDefensiveEdge;
  const otherTrouble = (Number.isFinite(Number(options.troubleCount))
    ? Number(options.troubleCount)
    : edgeModeInfo.edgeMode < 0 || declaredEdgeMode === "trouble" ? 1 : 0) + itemRollModifiers.trouble + futureTrouble + stackingTargetDefensiveTrouble;
  const baseEdge = Math.max(otherEdge, nonStackingTargetDefensiveEdge);
  const baseTrouble = Math.max(otherTrouble, nonStackingTargetDefensiveTrouble);
  const circumstances = deriveConditionCircumstances(item, { circumstances: options.circumstances });
  const modifierContext = {
    ability,
    rollType: isAttack ? "attack" : options.actionType ?? item?.type ?? "ability",
    actionType: options.actionType ?? item?.type ?? "ability",
    attackKind: itemSystem.attackKind,
    isAttack,
    circumstances,
    targets,
    combatContext: options.combatContext,
  };
  const circumstanceModifiers = [
    ...resolveActorRollModifiers(actor, modifierContext),
    ...resolveItemSelectableRollModifiers(item),
  ];
  const traitModifierContext = {
    rollType: isAttack ? "attack" : options.actionType ?? item?.type ?? "ability",
    actionType: options.actionType ?? item?.type ?? "ability",
    attackKind: itemSystem.attackKind,
    isAttack,
    circumstances,
    targets,
    combatContext: options.combatContext,
  };
  const selectedEdge = resolveSelectedModifierContribution(circumstanceModifiers, "edge", baseEdge);
  const selectedTrouble = resolveSelectedModifierContribution(circumstanceModifiers, "trouble", baseTrouble);
  const defaultEdge = baseEdge + selectedEdge;
  const defaultTrouble = baseTrouble + selectedTrouble;

  const defaultActionName = resolveDefaultActionName(ability, item);

  return {
    actor,
    token: options.token ?? actor?.token ?? null,
    source: item,
    actionName: resolveActionName(options.actionName, defaultActionName),
    actionType: options.actionType ?? item?.type ?? "ability",
    sourceType: options.sourceType ?? item?.type ?? options.actionType ?? "ability",
    ability,
    abilityLabel: resolveAbilityLabel(ability),
    baseModifier,
    situationalModifier,
    totalModifier: baseModifier + situationalModifier,
    targeting,
    target,
    targets,
    allTargets,
    validTargetCount,
    insufficientTargetsWarning,
    multipleTargetsWarning,
    targetHasNoActor,
    targetFilterMismatch,
    targetWarnings,
    targetPrerequisiteResult,
    phasingInteractionResult,
    targetNumber,
    targetNumberSource,
    autoPopulatedTargetNumber: targetNumber !== null,
    edge: Math.max(0, defaultEdge),
    trouble: Math.max(0, defaultTrouble),
    circumstances,
    circumstanceModifiers,
    baseEdgeWithoutCircumstances: baseEdge,
    baseTroubleWithoutCircumstances: baseTrouble,
    futureRollModifiers,
    targetDefensiveRollModifiers,
    traitModifierContext,
    reactionContext: options.reactionContext ?? null,
    rollModifierReasons: [
      ...itemRollModifiers.reasons,
      ...futureRollModifiers.map((modifier) => modifier.label),
      ...targetDefensiveRollModifiers.map((modifier) => modifier.label),
      ...circumstanceModifiers.filter((modifier) => modifier.selected).map((modifier) => modifier.label),
    ],
    focusAmount: Number.isFinite(Number(options.focusAmount)) ? Number(options.focusAmount) : null,
    edgeModeValue: computeEdgeModeValue(defaultEdge, defaultTrouble),
    isAttack,
    dealsDamage,
    effectProfile: effectMetadata.effectProfile,
    effectProfiles: effectMetadata.effectProfiles,
    effectOverrides: effectMetadata.effectOverrides,
  };
}

export function validateActionResourcePreflight(request) {
  const cost = resolveActorFocusCost(request?.source, request?.actor);
  if (!cost?.valid) return { success: true, reason: "cost-not-configured", requiredFocus: 0 };

  const requiredFocus = cost.type === "fixed"
    ? cost.value
    : cost.type === "variable"
      ? Number(request?.focusAmount ?? cost.minimum)
      : 0;
  const focusScaling = resolveFocusScaling(request?.source, requiredFocus);
  if (focusScaling.enabled && !focusScaling.valid) {
    return {
      success: false,
      reason: focusScaling.reason,
      requiredFocus,
      availableFocus: request?.actor?.system?.focus?.value ?? null,
      maximumFocus: focusScaling.maxTotalFocus ?? null,
    };
  }
  const focusStep = Math.max(1, Number(cost.step) || 1);
  if (cost.type === "variable" && (
    !Number.isInteger(requiredFocus)
    || requiredFocus < cost.minimum
    || (cost.maximum !== null && requiredFocus > cost.maximum)
    || (requiredFocus - cost.minimum) % focusStep !== 0
  )) {
    return { success: false, reason: "invalid-focus-amount", requiredFocus, availableFocus: request?.actor?.system?.focus?.value ?? null };
  }
  if (!Number.isFinite(requiredFocus) || requiredFocus <= 0) return { success: true, reason: null, requiredFocus: 0 };
  const availableFocus = request?.actor?.system?.focus?.value;
  if (!Number.isFinite(availableFocus)) {
    return { success: false, reason: "focus-unavailable", requiredFocus, availableFocus: null };
  }
  if (availableFocus < requiredFocus) {
    return { success: false, reason: "insufficient-focus", requiredFocus, availableFocus };
  }
  return { success: true, reason: null, requiredFocus, availableFocus };
}

function resolveEffectToken(value) {
  return value?.object ?? value?.document?.object ?? value?.document ?? value ?? null;
}

function resolveSourceEffectToken(request) {
  const supplied = resolveEffectToken(request.token ?? request.actor?.token);
  if (supplied) return supplied;
  const activeTokens = request.actor?.getActiveTokens?.(false, true);
  if (Array.isArray(activeTokens) && activeTokens.length) return resolveEffectToken(activeTokens[0]);
  return null;
}

function getTokenCenter(token, canvas = globalThis.canvas) {
  const placeable = resolveEffectToken(token);
  if (Number.isFinite(placeable?.center?.x) && Number.isFinite(placeable?.center?.y)) return placeable.center;
  const document = placeable?.document ?? placeable;
  const gridSize = Number(canvas?.grid?.size) || 100;
  if (!Number.isFinite(Number(document?.x)) || !Number.isFinite(Number(document?.y))) return null;
  return {
    x: Number(document.x) + ((Number(document.width) || 1) * gridSize) / 2,
    y: Number(document.y) + ((Number(document.height) || 1) * gridSize) / 2,
  };
}

function getTokenCellCenters(token, canvas = globalThis.canvas) {
  const placeable = resolveEffectToken(token);
  const document = placeable?.document ?? placeable;
  const gridSize = Number(canvas?.grid?.size);
  const x = Number(document?.x);
  const y = Number(document?.y);
  const width = Number(document?.width);
  const height = Number(document?.height);
  if (![gridSize, x, y, width, height].every(Number.isFinite) || gridSize <= 0 || width <= 0 || height <= 0) return [];
  if (!Number.isInteger(width) || !Number.isInteger(height)) return [];

  const centers = [];
  for (let column = 0; column < width; column += 1) {
    for (let row = 0; row < height; row += 1) {
      centers.push({
        x: x + (column + 0.5) * gridSize,
        y: y + (row + 0.5) * gridSize,
      });
    }
  }
  return centers;
}

export function measureTokenRangeSpaces(source, target, canvas = globalThis.canvas) {
  const sourceCells = getTokenCellCenters(source, canvas);
  const targetCells = getTokenCellCenters(target, canvas);
  const sourcePoint = getTokenCenter(source, canvas);
  const targetPoint = getTokenCenter(target, canvas);
  const pointPairs = sourceCells.length && targetCells.length
    ? sourceCells.flatMap((sourceCell) => targetCells.map((targetCell) => [sourceCell, targetCell]))
    : sourcePoint && targetPoint ? [[sourcePoint, targetPoint]] : [];
  if (!pointPairs.length) return null;

  const sceneCellDistance = Number(canvas?.scene?.grid?.distance);
  if (Number.isFinite(sceneCellDistance) && sceneCellDistance > 0 && typeof canvas?.grid?.measurePath === "function") {
    const measuredDistances = pointPairs
      .map(([from, to]) => Number(canvas.grid.measurePath([from, to])?.distance))
      .filter((distance) => Number.isFinite(distance) && distance >= 0);
    if (measuredDistances.length) return Math.min(...measuredDistances) / sceneCellDistance;
  }

  const gridSize = Number(canvas?.grid?.size);
  if (!Number.isFinite(gridSize) || gridSize <= 0) return null;
  return Math.min(...pointPairs.map(([from, to]) => Math.hypot(to.x - from.x, to.y - from.y))) / gridSize;
}

export function findTargetRangeViolation(request, canvas = globalThis.canvas) {
  const maximum = Number(request?.targeting?.range);
  const minimum = Number(request?.targeting?.minimumRange);
  const hasMaximum = Number.isFinite(maximum) && maximum > 0;
  const hasMinimum = Number.isFinite(minimum) && minimum > 0;
  if (!hasMaximum && !hasMinimum) return null;
  const sourceToken = resolveSourceEffectToken(request);
  if (!sourceToken) return null;
  for (const target of request.allTargets ?? []) {
    const distance = measureTokenRangeSpaces(sourceToken, target, canvas);
    if (!Number.isFinite(distance)) continue;
    if (hasMinimum && distance < minimum - 0.001) return { target, distance, minimum, type: "minimum" };
    if (hasMaximum && distance > maximum + 0.001) return { target, distance, maximum, type: "maximum" };
  }
  return null;
}

export function findTargetGroupSeparationViolation(request, canvas = globalThis.canvas) {
  const maximum = Number(request?.targeting?.groupMaxSeparation);
  const targets = request?.allTargets ?? [];
  if (!Number.isFinite(maximum) || maximum <= 0 || targets.length < 2) return null;

  const connected = new Set([0]);
  const pending = [0];
  while (pending.length) {
    const left = pending.shift();
    for (let right = 0; right < targets.length; right += 1) {
      if (connected.has(right)) continue;
      const distance = measureTokenRangeSpaces(targets[left], targets[right], canvas);
      if (Number.isFinite(distance) && distance <= maximum + 0.001) {
        connected.add(right);
        pending.push(right);
      }
    }
  }
  if (connected.size === targets.length) return null;
  const disconnectedIndex = targets.findIndex((_target, index) => !connected.has(index));
  return { target: targets[disconnectedIndex], maximum };
}

export function findLineOfSightBlockedTarget(request, canvas = globalThis.canvas) {
  if (!request?.targeting?.requiresLineOfSight) return null;
  const sourceToken = resolveSourceEffectToken(request);
  if (!sourceToken) return null;
  const sourcePoint = getTokenCenter(sourceToken, canvas);
  const sight = globalThis.CONFIG?.Canvas?.polygonBackends?.sight;
  if (!sourcePoint || typeof sight?.testCollision !== "function") return null;
  for (const target of request.allTargets ?? []) {
    const targetPoint = getTokenCenter(target, canvas);
    if (targetPoint && sight.testCollision(sourcePoint, targetPoint, { type: "sight", mode: "any" })) return target;
  }
  return null;
}

async function playActionOutcomeEffects(session, request, result, damageResult = null) {
  const phases = getOutcomeEffectPhases({
    isAttack: request.isAttack,
    isSuccess: result.isSuccess,
    isFantastic: result.isFantastic,
  });
  for (const phase of phases) {
    await session.playPhase(phase, { rollResult: result, damageResult });
  }
  await session.playPhase("landing", { rollResult: result, damageResult });
}

function buildActionRollDialogContent(request) {
  const abilityOptions = ABILITY_KEYS.map((key) => {
    const value = getAbilityValue(request.actor, key);
    const label = resolveAbilityLabel(key);
    return `<option value="${key}" data-value="${value}" ${key === request.ability ? "selected" : ""}>${escapeHtml(label)}</option>`;
  }).join("");

  const isMultiTarget = Array.isArray(request.targets) && request.targets.length > 1;
  const targetLine = isMultiTarget
    ? `<div class="mm-action-roll-targets"><strong>${localize("MARVEL_MULTIVERSE.ActionRoll.Targets", "Targets")}:</strong><ul>${request.targets.map((target) => `<li>${escapeHtml(target.name)}${target.defenseValue !== null ? ` - ${escapeHtml(target.defenseLabel)} ${target.defenseValue}` : ""}</li>`).join("")}</ul></div>`
    : request.target?.name
      ? `<p class="mm-action-roll-target-name"><strong>${localize("MARVEL_MULTIVERSE.ActionRoll.Target", "Target")}:</strong> ${escapeHtml(request.target.name)}</p>`
    : `<p class="mm-action-roll-target-name">${localize("MARVEL_MULTIVERSE.ActionRoll.NoTarget", "No target selected")}</p>`;

  const defenseLine = !isMultiTarget && request.target?.defenseLabel && request.target.defenseValue !== null
    ? `<p class="mm-action-roll-target-defense">${localize("MARVEL_MULTIVERSE.ActionRoll.Defense", "Defense")}: ${escapeHtml(request.target.defenseLabel)} ${request.target.defenseValue}</p>`
    : "";

  const multipleWarning = request.multipleTargetsWarning
    ? `<p class="notification info">${localize("MARVEL_MULTIVERSE.ActionRoll.MultipleTargetsWarning", "Each selected target will be resolved against its own defense.")}</p>`
    : "";

  const defenseUnavailableWarning = request.targetWarnings?.includes("defense-unavailable")
    ? `<p class="notification warning">${localize("MARVEL_MULTIVERSE.ActionRoll.DefenseUnavailable", "Defense value unavailable - enter a Target Number manually.")}</p>`
    : "";

  const targetNumberHint = request.autoPopulatedTargetNumber
    ? `<p class="mm-action-roll-target-number-hint">${request.targetNumberSource === "reaction"
      ? "Auto-filled from the triggering attack result - still editable."
      : localize("MARVEL_MULTIVERSE.ActionRoll.TargetNumberAuto", "Auto-filled from the target's defense - still editable.")}</p>`
    : "";
  const targetNumberInputClass = request.autoPopulatedTargetNumber ? "mm-target-number-auto" : "";
  const targetNumberControl = isMultiTarget
    ? `<p class="mm-action-roll-target-number-hint">${localize("MARVEL_MULTIVERSE.ActionRoll.MultiTargetDefenseHint", "Each target uses its own defense as the Target Number.")}</p>`
    : `<div class="form-group">
        <label for="action-roll-target-number">${localize("MARVEL_MULTIVERSE.ActionRoll.TargetNumber", "Target Number")}</label>
        <input id="action-roll-target-number" name="targetNumber" type="number" step="1" class="${targetNumberInputClass}" value="${request.targetNumber ?? ""}" placeholder="${localize("MARVEL_MULTIVERSE.ActionRoll.TargetNumberPlaceholder", "Optional")}" />
        ${targetNumberHint}
      </div>`;
  const focusCost = resolveActorFocusCost(request.source, request.actor);
  const focusScaling = resolveFocusScalingConfig(request.source);
  const maximumFocus = focusScaling.enabled && focusScaling.valid ? focusScaling.maxTotalFocus : focusCost?.maximum;
  const focusControl = focusCost?.valid
    ? focusCost.type === "variable"
      ? `<div class="form-group">
        <label for="action-roll-focus-amount">${localize("MARVEL_MULTIVERSE.ActionRoll.FocusCost", "Focus Cost")}</label>
        <input id="action-roll-focus-amount" name="focusAmount" type="number" min="${focusCost.minimum}" ${maximumFocus !== null ? `max="${maximumFocus}"` : ""} step="${Math.max(1, Number(focusCost.step) || 1)}" value="${request.focusAmount ?? focusCost.minimum}" />
        ${focusScaling.enabled && focusScaling.valid ? `<p class="hint">${focusScaling.maxExtraFocus === null ? "No extra Focus cap" : `Up to ${focusScaling.maxExtraFocus} extra Focus`}; +${focusScaling.benefitPerFocus} ${focusScaling.mode} per ${focusScaling.focusPerBenefit} extra Focus.</p>` : ""}
      </div>`
      : `<p class="mm-action-roll-focus-cost"><strong>${localize("MARVEL_MULTIVERSE.ActionRoll.FocusCost", "Focus Cost")}:</strong> ${focusCost.value}</p>`
    : "";
  const circumstanceControls = request.circumstanceModifiers?.length
    ? `<fieldset class="mm-action-roll-circumstances">
        <legend>${localize("MARVEL_MULTIVERSE.ActionRoll.Circumstances", "Circumstances")}</legend>
        ${request.circumstanceModifiers.map((modifier) => `<label class="checkbox">
          <input type="${modifier.exclusiveGroup ? "radio" : "checkbox"}" name="${modifier.exclusiveGroup ? `circumstanceModifier:${escapeHtml(modifier.exclusiveGroup)}` : "circumstanceModifier"}" data-circumstance-modifier value="${escapeHtml(modifier.id)}" ${modifier.selected ? "checked" : ""} />
          ${escapeHtml(modifier.label)} (${modifier.mode === "edge" ? localize("MARVEL_MULTIVERSE.ActionRoll.Edge", "Edge") : localize("MARVEL_MULTIVERSE.ActionRoll.Trouble", "Trouble")}${modifier.count > 1 ? ` ${modifier.count}` : ""})
        </label>`).join("")}
      </fieldset>`
    : "";

  return `
    <div class="mm-action-roll-dialog">
      <header class="mm-action-roll-header">
        <h2>${escapeHtml(request.actionName)}</h2>
      </header>
      <p class="hint">${localize("MARVEL_MULTIVERSE.ActionRoll.ConfigureHint", "Review the ability, modifiers, targets, and Focus cost before rolling. Leave Target Number blank only when the Narrator will set the difficulty afterward.")}</p>
      <div class="form-group">
        <label for="action-roll-ability">${localize("MARVEL_MULTIVERSE.ActionRoll.Ability", "Ability")}</label>
        <select id="action-roll-ability" name="ability">${abilityOptions}</select>
      </div>
      <div class="form-group">
        <label for="action-roll-base-modifier">${localize("MARVEL_MULTIVERSE.ActionRoll.CheckModifier", "Check Modifier")}</label>
        <input id="action-roll-base-modifier" name="baseModifier" type="number" step="1" value="${request.baseModifier}" />
      </div>
      <div class="form-group">
        <label for="action-roll-situational-modifier">${localize("MARVEL_MULTIVERSE.ActionRoll.SituationalModifier", "Situational Modifier")}</label>
        <input id="action-roll-situational-modifier" name="situationalModifier" type="number" step="1" value="${request.situationalModifier}" />
      </div>
      ${focusControl}
      ${targetLine}
      <p class="hint">${localize("MARVEL_MULTIVERSE.ActionRoll.TargetSelectionHint", "Targets are captured when this action starts. To change them, cancel, select the intended targets, and reopen the action. Selecting tokens later does not retarget an existing roll.")}</p>
      ${defenseLine}
      ${multipleWarning}
      ${defenseUnavailableWarning}
      ${targetNumberControl}
      <div class="form-group">
        <label for="action-roll-edge">${localize("MARVEL_MULTIVERSE.ActionRoll.Edge", "Edge")}</label>
        <input id="action-roll-edge" name="edge" type="number" min="0" step="1" value="${request.edge}" />
      </div>
      <div class="form-group">
        <label for="action-roll-trouble">${localize("MARVEL_MULTIVERSE.ActionRoll.Trouble", "Trouble")}</label>
        <input id="action-roll-trouble" name="trouble" type="number" min="0" step="1" value="${request.trouble}" />
      </div>
      ${circumstanceControls}
    </div>`;
}

/**
 * Reads the submitted dialog form fields back into an updated normalized request. `formRoot`
 * can be a bare HTMLElement (DialogV2) or a jQuery-like wrapper (classic Dialog) - both expose
 * `.querySelector`, the latter via index 0.
 */
function parseActionRollForm(formRoot, request) {
  const root = formRoot?.querySelector ? formRoot : formRoot?.[0] ?? formRoot;
  const readValue = (name) => root?.querySelector?.(`[name="${name}"]`)?.value;

  const ability = normalizeAbilityKey(readValue("ability")) ?? request.ability;
  const baseModifier = parseIntSafe(readValue("baseModifier"), request.baseModifier);
  const situationalModifier = parseIntSafe(readValue("situationalModifier"), 0);
  const targetNumberRaw = readValue("targetNumber");
  const targetNumber = targetNumberRaw === undefined || targetNumberRaw === null || targetNumberRaw === ""
    ? null
    : parseIntSafe(targetNumberRaw, null);
  const selectedModifierIds = new Set([...root?.querySelectorAll?.("[data-circumstance-modifier]:checked") ?? []].map((input) => input.value));
  const initialSelected = (request.circumstanceModifiers ?? []).filter((modifier) => modifier.selected);
  const applicableModifierIds = new Set([
    ...resolveActorRollModifiers(request.actor, {
      ...(request.traitModifierContext ?? {}),
      ability,
    }),
    ...resolveItemSelectableRollModifiers(request.source),
  ].map((modifier) => modifier.id));
  const selectedModifiers = (request.circumstanceModifiers ?? []).map((modifier) => ({
    ...modifier,
    selected: selectedModifierIds.has(modifier.id) && applicableModifierIds.has(modifier.id),
  }));
  const modifierDelta = (mode) => {
    const base = mode === "edge" ? request.baseEdgeWithoutCircumstances : request.baseTroubleWithoutCircumstances;
    return resolveSelectedModifierContribution(selectedModifiers, mode, base)
      - resolveSelectedModifierContribution(initialSelected, mode, base);
  };
  const edge = Math.max(0, parseIntSafe(readValue("edge"), 0) + modifierDelta("edge"));
  const trouble = Math.max(0, parseIntSafe(readValue("trouble"), 0) + modifierDelta("trouble"));
  const focusAmountRaw = readValue("focusAmount");
  const focusAmount = focusAmountRaw === undefined || focusAmountRaw === null || focusAmountRaw === ""
    ? request.focusAmount
    : parseIntSafe(focusAmountRaw, request.focusAmount);

  return {
    ...request,
    ability,
    abilityLabel: resolveAbilityLabel(ability),
    baseModifier,
    situationalModifier,
    totalModifier: baseModifier + situationalModifier,
    targetNumber,
    edge,
    trouble,
    circumstanceModifiers: selectedModifiers,
    rollModifierReasons: [
      ...(request.rollModifierReasons ?? []).filter((reason) => !initialSelected.some((modifier) => modifier.label === reason)),
      ...selectedModifiers.filter((modifier) => modifier.selected).map((modifier) => modifier.label),
    ],
    focusAmount,
    edgeModeValue: computeEdgeModeValue(edge, trouble),
  };
}

function getDialogClass() {
  return globalThis.foundry?.applications?.api?.DialogV2 ?? globalThis.Dialog ?? null;
}

function positionActionRollDialog(dialog, request) {
  const sheetElement = request.actor?.sheet?.element?.[0] ?? request.actor?.sheet?.element;
  const sheetBounds = sheetElement?.getBoundingClientRect?.();
  if (!sheetBounds || typeof dialog?.setPosition !== "function") return;

  const width = 320;
  const gap = 10;
  const viewportWidth = globalThis.innerWidth ?? 1920;
  const viewportHeight = globalThis.innerHeight ?? 1080;
  const fitsRight = sheetBounds.right + gap + width <= viewportWidth - 8;
  const left = fitsRight
    ? sheetBounds.right + gap
    : Math.max(8, sheetBounds.left - width - gap);
  const top = Math.max(8, Math.min(sheetBounds.top, viewportHeight - 420));

  dialog.setPosition({ left, top, width });
}

/**
 * Prompts the universal Action Roll dialog. Follows the same DialogV2-preferred / classic-Dialog
 * fallback dual-path pattern already established by `promptGuidedResolution` and `promptDialog`.
 * Resolves to `{ confirmed: false }` on cancel, or `{ confirmed: true, request }` on Roll.
 */
export async function promptActionRollDialog(request) {
  const DialogClass = getDialogClass();
  if (!DialogClass) {
    // No Dialog API available (e.g. headless/test environment) - proceed with current defaults,
    // matching this codebase's established "bypass when unavailable" convention.
    return { confirmed: true, request };
  }

  const title = localize("MARVEL_MULTIVERSE.ActionRoll.DialogTitle", "Configure Roll");
  const content = buildActionRollDialogContent(request);
  const cancelLabel = localize("MARVEL_MULTIVERSE.ActionRoll.Cancel", "Cancel");
  const rollLabel = localize("MARVEL_MULTIVERSE.ActionRoll.RollButton", "Roll");

  if (typeof DialogClass.wait === "function") {
    const result = await DialogClass.wait({
      window: { title },
      position: { width: 320 },
      content,
      rejectClose: false,
      render: (_event, dialog) => positionActionRollDialog(dialog, request),
      buttons: [
        { action: "cancel", label: cancelLabel, callback: () => ({ confirmed: false }) },
        {
          action: "roll",
          label: rollLabel,
          default: true,
          callback: (_event, button) => ({ confirmed: true, request: parseActionRollForm(button?.form, request) }),
        },
      ],
    });
    return result ?? { confirmed: false };
  }

  return new Promise((resolve) => {
    const dialog = new DialogClass({
      title,
      content,
      buttons: {
        cancel: { label: cancelLabel, callback: () => resolve({ confirmed: false }) },
        roll: {
          label: rollLabel,
          callback: (html) => resolve({ confirmed: true, request: parseActionRollForm(html, request) }),
        },
      },
      default: "roll",
      close: () => resolve({ confirmed: false }),
    });
    dialog.render(true);
  });
}

function buildActionRollFormula(request) {
  const base = "{1d6,1dm,1d6}";
  const modifier = Number(request.totalModifier) || 0;
  if (modifier === 0) return base;
  return modifier > 0 ? `${base} + ${modifier}` : `${base} - ${Math.abs(modifier)}`;
}

function getActiveDieResult(die) {
  const result = die?.results?.find((entry) => entry?.active !== false && !entry?.discarded)?.result;
  return Number.isFinite(Number(result)) ? Number(result) : null;
}

/**
 * Builds and evaluates the roll for a confirmed request, then determines its normalized outcome
 * by reusing the same `resolveCheckOutcome` logic already used for Narrator-adjudicated checks.
 * The M face contributes 6 to the total; meeting the Target Number is a Fantastic Success and
 * missing it is a Fantastic Failure. Without a Target Number, the check remains unresolved.
 */
export async function resolveActionRoll(request) {
  const RollClass = globalThis.CONFIG?.Dice?.MarvelMultiverseRoll;
  if (typeof RollClass !== "function") {
    throw new Error("Marvel Multiverse | Action roll: CONFIG.Dice.MarvelMultiverseRoll is unavailable.");
  }

  const formula = buildActionRollFormula(request);
  const rollData = request.actor?.getRollData?.() ?? {};
  const edgeModeValue = request.edgeModeValue ?? computeEdgeModeValue(request.edge, request.trouble);
  const roll = new RollClass(formula, rollData, {
    edgeMode: edgeModeValue,
    edgeCount: request.edge,
    troubleCount: request.trouble,
    actionType: request.actionType,
    cardPresentation: request.actionType === "initiative" ? "compact" : null,
  });
  if (!roll._evaluated) await roll.evaluate({});

  const total = typeof roll.total === "number" ? roll.total : null;
  const isFantastic = Boolean(roll.isFantastic);
  const marvelDie = getActiveDieResult(roll.dice?.[1]);
  let outcome = resolveCheckOutcome({ rollTotal: total, isFantastic, difficulty: request.targetNumber });
  const targetResults = Array.isArray(request.targets) && request.targets.length > 1
    ? request.targets.map((target) => {
      const defenseValue = Number(target?.defenseValue);
      const evaluable = Number.isFinite(total) && Number.isFinite(defenseValue);
      const isSuccess = evaluable && total >= defenseValue;
      return {
        tokenUuid: target?.tokenUuid ?? null,
        actorUuid: target?.actorUuid ?? null,
        name: target?.name ?? null,
        defenseType: target?.defenseType ?? null,
        defenseValue: evaluable ? defenseValue : null,
        outcome: !evaluable ? "unresolved" : isSuccess ? (isFantastic ? "fantastic-success" : "success") : "failure",
        isSuccess,
        isFantastic: isSuccess && isFantastic,
      };
    })
    : [];
  if (targetResults.length) {
    const anySuccess = targetResults.some((target) => target.isSuccess);
    const allResolved = targetResults.every((target) => target.outcome !== "unresolved");
    outcome = anySuccess
      ? (isFantastic ? "fantastic-success" : "success")
      : allResolved ? "failure" : "unresolved";
  }

  const result = {
    dice: Array.isArray(roll.dice) ? roll.dice : [],
    marvelDie,
    modifier: request.totalModifier,
    total,
    targetNumber: request.targetNumber ?? null,
    edge: request.edge,
    trouble: request.trouble,
    outcome,
    isSuccess: outcome === "success" || outcome === "fantastic-success",
    isFantastic,
    targetResults,
  };

  return { roll, result };
}

function resolveOutcomeLabel(outcome) {
  const labels = {
    success: ["MARVEL_MULTIVERSE.CheckOutcome.Success", "Success"],
    failure: ["MARVEL_MULTIVERSE.CheckOutcome.Failure", "Failure"],
    "fantastic-success": ["MARVEL_MULTIVERSE.CheckOutcome.FantasticSuccess", "Fantastic Success"],
    "fantastic-failure": ["MARVEL_MULTIVERSE.CheckOutcome.FantasticFailure", "Fantastic Failure"],
    unresolved: ["MARVEL_MULTIVERSE.AttackOutcome.Unresolved", "Unresolved"],
  };
  const [key, fallback] = labels[outcome] ?? labels.unresolved;
  return localize(key, fallback);
}

function resolveOutcomeTone(outcome) {
  if (outcome === "fantastic-success") return "fantastic";
  if (outcome === "success") return "success";
  if (outcome === "failure" || outcome === "fantastic-failure") return "failure";
  return "pending";
}

function resolveOutcomeIcon(tone) {
  if (tone === "fantastic") return "fa-star";
  if (tone === "success") return "fa-check";
  if (tone === "failure") return "fa-xmark";
  return "fa-question";
}

export function refreshActionRollResultBanners(root, outcomeStatus) {
  if (!outcomeStatus) return;
  for (const banner of root.querySelectorAll(".action-roll-card .difficulty-banner")) {
    banner.classList.remove("is-pending", "is-success", "is-failure", "is-fantastic");
    banner.classList.add(`is-${outcomeStatus.tone}`);
    banner.setAttribute("aria-label", `Result: ${outcomeStatus.label}`);
    const text = banner.querySelector(".difficulty-banner__text");
    if (text) text.textContent = outcomeStatus.label;
    const icon = banner.querySelector(".difficulty-banner__icon i");
    if (icon) icon.className = `fas ${resolveOutcomeIcon(outcomeStatus.tone)}`;
  }
  for (const hint of root.querySelectorAll(".action-roll-next-step")) hint.remove();
}

function formatSigned(value) {
  const number = Number(value) || 0;
  return number >= 0 ? `+${number}` : `${number}`;
}

function resolveResourceLabel(damageType) {
  return damageType === "focus"
    ? localize("MARVEL_MULTIVERSE.ActionRoll.FocusLabel", "Focus")
    : localize("MARVEL_MULTIVERSE.ActionRoll.HealthLabel", "Health");
}

/**
 * Builds the Damage/Health (or Focus) portion of the chat flavor, if any:
 * - Non-damaging actions (`damageResolution` disabled/absent) render nothing.
 * - A miss/failure on a damaging action renders a plain "No damage." line - never a damage number,
 *   per the "Do not display misleading damage values when the attack failed" requirement.
 * - A hit that was applied immediately renders "Damage: N" plus "{target}\nHealth: before → after".
 * - A hit that could not be applied yet (e.g. pending a GM relay) still reports the damage total
 *   but flags it as not yet applied, rather than silently reporting a Health change that hasn't
 *   happened.
 */
function buildDamageFlavor(request, result, damageResolution, applyResult) {
  if (!damageResolution?.enabled) return "";
  if (damageResolution.multiTarget) {
    const entries = damageResolution.targets.map((target) => {
      const outcome = resolveOutcomeLabel(target.outcome);
      const damage = target.damage?.hit
        ? ` - ${localize("MARVEL_MULTIVERSE.ActionRoll.Damage", "Damage")}: ${target.damage.finalDamage}`
        : "";
      const application = applyResult?.targets?.find((entry) => entry.tokenUuid === target.tokenUuid)?.apply;
      const resource = application?.success
        ? ` (${resolveResourceLabel(target.damage.damageType)}: ${application.previousValue} &rarr; ${application.newValue})`
        : "";
      return `<li><strong>${escapeHtml(target.name)}</strong>: ${outcome}${damage}${resource}</li>`;
    }).join("");
    return `<div class="action-roll-multi-damage"><ul>${entries}</ul></div>`;
  }
  if (!result.isSuccess) {
    return `<p class="action-roll-no-damage">${localize("MARVEL_MULTIVERSE.ActionRoll.NoDamage", "No damage.")}</p>`;
  }
  if (!damageResolution.hit) return "";

  const resourceLabel = resolveResourceLabel(damageResolution.damageType);
  const damageLine = `<p class="action-roll-damage">${localize("MARVEL_MULTIVERSE.ActionRoll.Damage", "Damage")}: ${damageResolution.finalDamage}</p>`;

  if (applyResult?.success) {
    const targetName = request.target?.name ?? "";
    return `${damageLine}
      <p class="action-roll-resource-change"><strong>${escapeHtml(targetName)}</strong><br />${resourceLabel}: ${applyResult.previousValue} &rarr; ${applyResult.newValue}</p>`;
  }

  const pendingMessage = applyResult?.reason === "permission-denied"
    ? localize("MARVEL_MULTIVERSE.ActionRoll.DamagePendingGM", "Awaiting GM to apply this damage.")
    : localize("MARVEL_MULTIVERSE.ActionRoll.DamageNotApplied", "Damage could not be applied automatically.");
  return `${damageLine}
    <p class="notification warning action-roll-damage-pending">${pendingMessage}</p>`;
}

/**
 * Builds the compact chat-message flavor block for the resolved action roll (action name,
 * ability check line, target line, roll/target-number line, outcome banner, damage/health lines,
 * and a diagnostics line breaking down base/situational modifiers and Edge/Trouble). Reuses the
 * existing `.difficulty-banner` tone-colored classes for the outcome banner. `damageResolution`/
 * `applyResult` are optional - omitted entirely for non-damaging actions.
 */
export function buildActionRollFlavor(request, result, damageResolution = null, applyResult = null) {
  const tone = resolveOutcomeTone(result.outcome);
  const outcomeLabel = resolveOutcomeLabel(result.outcome);
  const outcomeIcon = resolveOutcomeIcon(tone);
  const abilityLine = `${request.abilityLabel ?? request.ability} ${localize("MARVEL_MULTIVERSE.ActionRoll.CheckSuffix", "Check")}`;
  const targetLine = result.targetResults?.length
    ? `<p class="action-roll-target">${localize("MARVEL_MULTIVERSE.ActionRoll.Targets", "Targets")}: ${result.targetResults.length}</p>`
    : request.target?.name
    ? `<p class="action-roll-target">${localize("MARVEL_MULTIVERSE.ActionRoll.Target", "Target")}: ${escapeHtml(request.target.name)}</p>`
    : "";
  const defenseLine = !result.targetResults?.length && request.target?.defenseLabel && request.target.defenseValue !== null
    ? `<p class="action-roll-defense">${localize("MARVEL_MULTIVERSE.ActionRoll.Defense", "Defense")}: ${escapeHtml(request.target.defenseLabel)} ${request.target.defenseValue}</p>`
    : "";
  const numbersLine = result.targetResults?.length
    ? `<p class="action-roll-numbers">${localize("MARVEL_MULTIVERSE.ActionRoll.Roll", "Roll")}: ${result.total}</p>`
    : result.targetNumber !== null && result.targetNumber !== undefined
    ? `<p class="action-roll-numbers">${localize("MARVEL_MULTIVERSE.ActionRoll.Roll", "Roll")}: ${result.total} / ${localize("MARVEL_MULTIVERSE.ActionRoll.TargetNumber", "Target Number")}: ${result.targetNumber}</p>`
    : `<p class="action-roll-numbers">${localize("MARVEL_MULTIVERSE.ActionRoll.Roll", "Roll")}: ${result.total}</p>`;
  const damageSection = buildDamageFlavor(request, result, damageResolution, applyResult);
  const modifierReasons = request.rollModifierReasons?.length
    ? `<p class="action-roll-circumstances"><strong>${localize("MARVEL_MULTIVERSE.ActionRoll.Circumstances", "Circumstances")}:</strong> ${request.rollModifierReasons.map(escapeHtml).join(", ")}</p>`
    : "";

  return `
    <div class="marvel-multiverse action-roll-card">
      <h3 class="action-roll-title">${escapeHtml(request.actionName)}</h3>
      <p class="action-roll-subtitle">${escapeHtml(abilityLine)}</p>
      ${targetLine}
      ${defenseLine}
      ${numbersLine}
      <div class="difficulty-banner is-${tone}" role="status" aria-label="Result: ${escapeHtml(outcomeLabel)}">
        <span class="difficulty-banner__icon" aria-hidden="true"><i class="fas ${outcomeIcon}"></i></span>
        <span class="difficulty-banner__label">Result</span>
        <strong class="difficulty-banner__text">${outcomeLabel}</strong>
      </div>
      ${!request.isAttack && result.outcome === "unresolved" ? `<p class="action-roll-next-step">${localize("MARVEL_MULTIVERSE.ActionRoll.UnresolvedHint", "Next: use Set Difficulty to enter the Narrator's difficulty and resolve this existing roll; no reroll is needed.")}</p>` : ""}
      ${damageSection}
      ${modifierReasons}
      <p class="action-roll-diagnostics">${localize("MARVEL_MULTIVERSE.ActionRoll.BaseModifier", "Base Modifier")}: ${formatSigned(request.baseModifier)}
        &middot; ${localize("MARVEL_MULTIVERSE.ActionRoll.SituationalModifier", "Situational Modifier")}: ${formatSigned(request.situationalModifier)}
        &middot; ${localize("MARVEL_MULTIVERSE.ActionRoll.Edge", "Edge")}: ${request.edge}
        &middot; ${localize("MARVEL_MULTIVERSE.ActionRoll.Trouble", "Trouble")}: ${request.trouble}</p>
    </div>`;
}

/**
 * Summarizes a resolved request into the normalized Roll Context shape stored on the chat
 * message's `actionRoll` flag - extends the existing flat fields (kept for backward
 * compatibility) with a nested `target` object (`tokenUuid`/`actorUuid`/`name`/`defenseType`/
 * `defenseValue`) matching the Universal Action Roll Dialog's roll-context schema. The target
 * Actor document itself is never stored here - only its uuid - per the "no long-term mutable
 * roller state" design requirement.
 */
function summarizeRequest(request) {
  return {
    actionName: request.actionName,
    actionType: request.actionType,
    sourceType: request.sourceType,
    ability: request.ability,
    baseModifier: request.baseModifier,
    situationalModifier: request.situationalModifier,
    totalModifier: request.totalModifier,
    targeting: request.targeting ?? null,
    target: request.target
      ? {
        tokenUuid: request.target.tokenUuid ?? null,
        actorUuid: request.target.actorUuid ?? null,
        name: request.target.name ?? null,
        defenseType: request.target.defenseType ?? null,
        defenseValue: request.target.defenseValue ?? null,
      }
      : null,
    targets: Array.isArray(request.targets)
      ? request.targets.map((target) => ({
        tokenUuid: target?.tokenUuid ?? null,
        actorUuid: target?.actorUuid ?? null,
        name: target?.name ?? null,
        defenseType: target?.defenseType ?? null,
        defenseValue: target?.defenseValue ?? null,
      }))
      : [],
    targetUuid: request.target?.tokenUuid ?? null,
    targetName: request.target?.name ?? null,
    targetNumber: request.targetNumber ?? null,
    edge: request.edge,
    trouble: request.trouble,
    circumstances: request.circumstances ?? [],
    rollModifierReasons: request.rollModifierReasons ?? [],
    selectedCircumstanceModifierIds: (request.circumstanceModifiers ?? [])
      .filter((modifier) => modifier.selected)
      .map((modifier) => modifier.id),
    futureRollModifierIds: (request.futureRollModifiers ?? []).map((modifier) => modifier.effectId).filter(Boolean),
    effectProfile: request.effectProfile ?? null,
    effectProfiles: request.effectProfiles ?? {},
    effectOverrides: request.effectOverrides ?? {},
  };
}

/**
 * The universal Action Roll entry point. Prompts the configuration dialog, executes the roll,
 * determines the normalized outcome, resolves and applies automatic Health/Focus damage for a
 * successful damaging action (see `lib/services/damage-resolver.mjs` - never re-derives hit/miss),
 * and posts a ChatMessage (via the existing `roll.toMessage()` pipeline, so rollContext/attack-
 * resolution/damage-context automation keeps working unchanged for attack-type actions, running
 * independently in parallel). Conditions remain part of the separate resolution workflow.
 */
export async function requestRoll(options = {}) {
  if (notifyPendingPower(options.source ?? options.item)) {
    return { cancelled: true, error: "power-pending", request: null, roll: null, result: null, message: null };
  }
  try {
    const actor = options.actor ?? null;
    if (!actor) {
      console.warn("Marvel Multiverse | Action roll: no actor supplied, aborting.");
      globalThis.ui?.notifications?.warn?.(
        localize("MARVEL_MULTIVERSE.ActionRoll.ActorMissing", "Select or own an actor before rolling.")
      );
      return { cancelled: true, error: "actor-missing", request: null, roll: null, result: null, message: null };
    }

    const source = materializeAutomationSource(options.source ?? options.item ?? null);
    const healingRestriction = getHealingSupportRestriction(actor);
    if (healingRestriction) {
      globalThis.ui?.notifications?.warn?.(
        `${actor.name ?? "This character"} can only take movement actions while ${healingRestriction.effectName} is active.`
      );
      return {
        cancelled: true,
        error: "healing-support-movement-only",
        request: null,
        roll: null,
        result: null,
        message: null,
      };
    }
    let resolvedOptions = { ...options, source };
    const combatContext = resolveActiveCombatContext();
    const reactionType = source?.system?.activation?.reactionType;
    if (reactionType) {
      const reactionContext = resolveLatestReactionContext(actor, source);
      const reactionTarget = resolveReactionTarget(reactionContext);
      if (!reactionContext || !reactionTarget) {
        globalThis.ui?.notifications?.warn?.(`${source.name ?? "This reaction"} has no qualifying unresolved trigger.`);
        return { cancelled: true, error: "reaction-trigger-unavailable", request: null, roll: null, result: null, message: null };
      }
      resolvedOptions = {
        ...resolvedOptions,
        targets: [reactionTarget.raw],
        reactionContext,
        targetNumber: reactionContext.targetNumber ?? resolvedOptions.targetNumber,
      };
    }
    let areaPlacement = await placePowerArea(source, {
      sourceToken: resolveSourceEffectToken({ token: options.token, actor }),
    });
    if (areaPlacement.configured) {
      if (areaPlacement.cancelled) {
        return { cancelled: true, error: areaPlacement.error ?? "area-placement-cancelled", request: null, roll: null, result: null, message: null };
      }
      if (areaPlacement.targets.length === 0) {
        globalThis.ui?.notifications?.warn?.(
          localize("MARVEL_MULTIVERSE.ActionRoll.AreaTargetRequired", "The selected area does not contain any valid targets.")
        );
        return { cancelled: true, error: "area-target-required", request: null, roll: null, result: null, message: null };
      }
      resolvedOptions = { ...resolvedOptions, targets: areaPlacement.targets };
    }

    const oncePerRoundTargetActorUuids = resolveOncePerRoundTargetActorUuids(actor, source, { combatContext });
    if (oncePerRoundTargetActorUuids.size > 0) {
      const selectedTargets = resolveUserTargets(resolvedOptions.targets);
      const eligibleTargets = selectedTargets.filter((target) =>
        !oncePerRoundTargetActorUuids.has(resolveTargetActor(target)?.uuid));
      if (selectedTargets.length > 0 && eligibleTargets.length === 0) {
        globalThis.ui?.notifications?.warn?.(
          `${source.name ?? "This action"} has already affected every selected target this round.`
        );
        return { cancelled: true, error: "once-per-round-targets-exhausted", request: null, roll: null, result: null, message: null };
      }
      resolvedOptions = { ...resolvedOptions, targets: eligibleTargets };
    }

    const request = buildActionRollRequest({ ...resolvedOptions, combatContext });

    // Target validation is a first-class part of this workflow (not left to individual call
    // sites): a required target that's missing, or more targets than the action supports, blocks
    // the roll entirely with a friendly, actionable message - the dialog never opens.
    if (request.targeting.required && !request.target) {
      const reason = request.targetFilterMismatch ? "target-filter-mismatch" : request.targetHasNoActor ? "target-has-no-actor" : "target-required";
      const message = request.targetFilterMismatch
        ? `${request.actionName} cannot target that token.`
        : request.targetHasNoActor
        ? localize("MARVEL_MULTIVERSE.ActionRoll.TargetHasNoActor", "The selected target has no character data and cannot be used.")
        : localizeFormat(
          "MARVEL_MULTIVERSE.ActionRoll.TargetRequiredFor",
          { action: request.actionName },
          "{action} requires a target. Target a token and try again.",
        );
      console.warn(`Marvel Multiverse | Action roll: "${request.actionName}" requires a target but none is available (${reason}).`);
      globalThis.ui?.notifications?.warn?.(message);
      return { cancelled: true, error: reason, request, roll: null, result: null, message: null };
    }

    if (request.insufficientTargetsWarning) {
      const minimum = request.targeting.minCount;
      const message = `${request.actionName} requires at least ${minimum} targets. Select ${minimum} targets and try again.`;
      console.warn(`Marvel Multiverse | Action roll: "${request.actionName}" requires ${minimum} targets but ${request.validTargetCount} were selected.`);
      globalThis.ui?.notifications?.warn?.(message);
      return { cancelled: true, error: "too-few-targets", request, roll: null, result: null, message: null };
    }

    if (request.multipleTargetsWarning) {
      const maximum = request.targeting.count;
      const message = maximum === 1
        ? localizeFormat(
          "MARVEL_MULTIVERSE.ActionRoll.MultipleTargetsBlocked",
          { action: request.actionName },
          "{action} supports only one target. Select a single target and try again.",
        )
        : `${request.actionName} supports up to ${maximum} targets. Select fewer targets and try again.`;
      console.warn(`Marvel Multiverse | Action roll: "${request.actionName}" supports ${maximum} targets but ${request.validTargetCount} were selected.`);
      globalThis.ui?.notifications?.warn?.(message);
      return { cancelled: true, error: "too-many-targets", request, roll: null, result: null, message: null };
    }

    if (!request.targetPrerequisiteResult.success) {
      const failure = request.targetPrerequisiteResult.failures[0];
      globalThis.ui?.notifications?.warn?.(failure.message);
      return { cancelled: true, error: "target-prerequisite-failed", request, roll: null, result: null, message: null };
    }

    if (!request.phasingInteractionResult.success) {
      const failure = request.phasingInteractionResult.failures[0];
      globalThis.ui?.notifications?.warn?.(failure.message);
      return { cancelled: true, error: "phasing-interaction-blocked", request, roll: null, result: null, message: null };
    }

    const maximumTargetFocus = Number(getActionSourceData(source)?.targeting?.maximumFocus);
    if (Number.isFinite(maximumTargetFocus) && request.target?.actor) {
      const targetFocus = Number(request.target.actor.system?.focus?.value);
      if (!Number.isFinite(targetFocus) || targetFocus > maximumTargetFocus) {
        const targetName = resolveTargetName(request.target);
        globalThis.ui?.notifications?.warn?.(`${targetName} must have ${maximumTargetFocus} Focus or less for ${request.actionName}.`);
        return { cancelled: true, error: "target-focus-too-high", request, roll: null, result: null, message: null };
      }
    }

    const rangeViolation = findTargetRangeViolation(request);
    if (rangeViolation) {
      const targetName = resolveTargetName(rangeViolation.target);
      if (rangeViolation.type === "minimum") {
        globalThis.ui?.notifications?.warn?.(`${targetName} must be at least ${rangeViolation.minimum} spaces away.`);
        return { cancelled: true, error: "target-too-close", request, roll: null, result: null, message: null };
      }
      globalThis.ui?.notifications?.warn?.(`${targetName} is beyond ${rangeViolation.maximum} spaces.`);
      return { cancelled: true, error: "target-out-of-range", request, roll: null, result: null, message: null };
    }

    const separatedTargets = findTargetGroupSeparationViolation(request);
    if (separatedTargets) {
      globalThis.ui?.notifications?.warn?.(`Targets must be within ${separatedTargets.maximum} space of each other.`);
      return { cancelled: true, error: "targets-not-adjacent", request, roll: null, result: null, message: null };
    }

    const lineOfSightBlocked = findLineOfSightBlockedTarget(request);
    if (lineOfSightBlocked) {
      const targetName = resolveTargetName(lineOfSightBlocked);
      globalThis.ui?.notifications?.warn?.(`${targetName} is not within line of sight.`);
      return { cancelled: true, error: "target-line-of-sight-blocked", request, roll: null, result: null, message: null };
    }

    const promptResult = await promptActionRollDialog(request);
    if (!promptResult?.confirmed) {
      return { cancelled: true, request, roll: null, result: null, message: null };
    }
    const finalRequest = promptResult.request ?? request;

    if (request.allTargets.length) {
      const missingCapturedToken = typeof globalThis.fromUuidSync === "function"
        && request.allTargets.some((target) => {
          const uuid = resolveTargetTokenUuid(target);
          if (!uuid) return false;
          const document = globalThis.fromUuidSync(uuid);
          return !document || document !== (target.document ?? target);
        });
      const currentRequest = buildActionRollRequest({
        ...resolvedOptions,
        targets: request.allTargets,
        combatContext,
      });
      const targetsChanged = currentRequest.targets.length !== request.targets.length
        || currentRequest.targets.some((target, index) => {
          const previous = request.targets[index];
          return target.actorUuid !== previous.actorUuid
            || target.tokenUuid !== previous.tokenUuid
            || target.defenseValue !== previous.defenseValue;
        });
      const currentFocus = Number(currentRequest.target?.actor?.system?.focus?.value);
      const focusInvalid = Number.isFinite(maximumTargetFocus)
        && currentRequest.target?.actor
        && (!Number.isFinite(currentFocus) || currentFocus > maximumTargetFocus);
      if (missingCapturedToken || targetsChanged || currentRequest.insufficientTargetsWarning || currentRequest.multipleTargetsWarning
        || !currentRequest.targetPrerequisiteResult.success || !currentRequest.phasingInteractionResult.success
        || focusInvalid || findTargetRangeViolation(currentRequest)
        || findTargetGroupSeparationViolation(currentRequest) || findLineOfSightBlockedTarget(currentRequest)) {
        globalThis.ui?.notifications?.warn?.("A captured target's state or position changed while the roll dialog was open. Reopen the action to review the targets.");
        return { cancelled: true, error: "target-state-changed", request: finalRequest, roll: null, result: null, message: null };
      }
    }

    const resourcePreflight = validateActionResourcePreflight(finalRequest);
    if (!resourcePreflight.success) {
      console.warn(`Marvel Multiverse | Action roll: resource preflight failed for "${finalRequest.actionName}" (${resourcePreflight.reason}).`);
      globalThis.ui?.notifications?.warn?.(
        resourcePreflight.reason === "insufficient-focus"
          ? `Not enough Focus for ${finalRequest.actionName}.`
          : `Focus could not be validated for ${finalRequest.actionName}.`
      );
      return { cancelled: true, error: resourcePreflight.reason, request: finalRequest, roll: null, result: null, message: null };
    }

    let focusSpend = null;
    if (resourcePreflight.requiredFocus > 0) {
      focusSpend = await spendActorFocus(finalRequest.actor, resourcePreflight.requiredFocus);
      if (!focusSpend.success) {
        globalThis.ui?.notifications?.warn?.(focusSpend.issues?.[0]?.message ?? `Focus could not be spent for ${finalRequest.actionName}.`);
        return { cancelled: true, error: "focus-spend-failed", request: finalRequest, roll: null, result: null, message: null };
      }
    }

    const sourceToken = resolveSourceEffectToken(finalRequest);
    const effectTargets = finalRequest.allTargets.map(resolveEffectToken).filter(Boolean);
    const effectSession = createEffectProfileSession({
      effectProfile: finalRequest.effectProfile,
      effectProfiles: finalRequest.effectProfiles,
      effectOverrides: finalRequest.effectOverrides,
    }, {
      actor: finalRequest.actor,
      source: finalRequest.source,
      sourceToken,
      targets: effectTargets,
      areaLocation: areaPlacement.location ?? areaPlacement.region,
      areaConfig: areaPlacement.config,
      rollContext: finalRequest,
    }, {
      library: options.effectLibrary,
      enabled: options.effectsEnabled,
    });

    await effectSession.playPhase("activation");
    if (finalRequest.sourceType === "power") await effectSession.playPhase("cast");
    await effectSession.playPhase("movement");
    if (finalRequest.isAttack) await effectSession.playPhase("attack");

    let roll;
    let result;
    try {
      ({ roll, result } = await resolveActionRoll(finalRequest));
    } catch (error) {
      if (focusSpend?.success && typeof finalRequest.actor?.update === "function") {
        await finalRequest.actor.update({ system: { focus: { value: focusSpend.previousValue } } });
      }
      console.error("Marvel Multiverse | Action roll: roll evaluation failed.", error);
      globalThis.ui?.notifications?.error?.(
        localize("MARVEL_MULTIVERSE.ActionRoll.RollFailed", "The roll could not be completed.")
      );
      return { cancelled: true, error: "roll-failed", request: finalRequest, roll: null, result: null, message: null };
    }

    areaPlacement = await persistPowerAreaRegion(areaPlacement);
    if (areaPlacement.config?.persistent && areaPlacement.region?.uuid) {
      await effectSession.playPersistentArea("cast", {
        areaLocation: areaPlacement.region,
        areaConfig: areaPlacement.config,
        persistentOrigin: areaPlacement.region.uuid,
      });
    }

    // Initiative and similar Foundry workflows own message creation and document updates. They
    // still use this service for the mandatory configuration dialog and evaluated roll.
    if (options.postMessage === false) {
      return { cancelled: false, request: finalRequest, roll, result, message: null };
    }

    // Damage resolution: pure calculation only, trusting `result.isSuccess` as-is (see
    // resolveDamage's own docs for why it never re-derives hit/miss). Non-damaging actions get
    // `damageResolution.enabled === false` and are never touched further below.
    const damageConfig = resolveDamageConfig(finalRequest.source, finalRequest);
    const targetActor = finalRequest.target?.actor ?? null;
    const isMultiTarget = result.targetResults.length > 1;
    const multiTargetDamageConfig = isMultiTarget && damageConfig.distributeAcrossTargets
      ? { ...damageConfig, scale: damageConfig.scale / finalRequest.targets.length }
      : damageConfig;
    const damageResolution = isMultiTarget
      ? {
        version: 1,
        enabled: damageConfig.enabled,
        multiTarget: true,
        hit: result.targetResults.some((target) =>
          canApplyMultiTargetDamage(damageConfig, target, result.targetResults)),
        targets: result.targetResults.map((targetResult, index) => ({
          ...targetResult,
          damage: resolveDamage({
            attacker: finalRequest.actor,
            target: finalRequest.targets[index]?.actor ?? null,
            source: finalRequest.source,
            rollContext: finalRequest,
            rollResult: {
              ...result,
              isSuccess: canApplyMultiTargetDamage(damageConfig, targetResult, result.targetResults),
            },
            config: multiTargetDamageConfig,
          }),
        })),
      }
      : resolveDamage({
        attacker: finalRequest.actor,
        target: targetActor,
        source: finalRequest.source,
        rollContext: finalRequest,
        rollResult: result,
        config: damageConfig,
      });

    await playActionOutcomeEffects(effectSession, finalRequest, result, damageResolution);

    // The user has already confirmed by pressing Roll - apply immediately on a hit rather than
    // requiring a second confirmation dialog. If the current user lacks permission to mutate the
    // target Actor, this reports `permission-denied` here and a GM-relay attempt is made below
    // once the message (and its audit flag) exists.
    let applyResult = null;
    if (isMultiTarget && damageResolution.enabled) {
      const targetApplications = [];
      for (let index = 0; index < damageResolution.targets.length; index += 1) {
        const targetDamage = damageResolution.targets[index];
        const targetActor = finalRequest.targets[index]?.actor ?? null;
        const application = targetDamage.damage?.hit
          ? await applyResolvedDamage(targetActor, targetDamage.damage, { user: globalThis.game?.user })
          : { success: false, reason: "not-applicable" };
        targetApplications.push({
          tokenUuid: targetDamage.tokenUuid ?? null,
          actorUuid: targetDamage.actorUuid ?? null,
          name: targetDamage.name ?? null,
          apply: application,
        });
      }
      const applicable = targetApplications.filter((entry) => entry.apply.reason !== "not-applicable");
      const failed = applicable.find((entry) => !entry.apply.success);
      applyResult = {
        success: applicable.length > 0 && !failed,
        multiTarget: true,
        reason: failed?.apply?.reason ?? null,
        targets: targetApplications,
      };
    } else if (damageResolution.hit) {
      applyResult = await applyResolvedDamage(targetActor, damageResolution, { user: globalThis.game?.user });
    } else if (damageResolution.enabled && result.isSuccess && damageResolution.reason && damageResolution.reason !== "no-hit") {
      // A hit that couldn't be turned into a damage number (missing target, unrecognized ability,
      // missing Marvel die, etc.) - surfaced for diagnosis, but never allowed to silently corrupt
      // Actor Health: no update is attempted and the chat card simply omits the damage lines.
      console.warn(`Marvel Multiverse | Action roll: damage could not be resolved for "${finalRequest.actionName}" (${damageResolution.reason}).`, damageResolution.issues);
    }

    const speaker = globalThis.ChatMessage?.getSpeaker?.({ actor: finalRequest.actor }) ?? {};
    const rollMode = globalThis.game?.settings?.get?.("core", "rollMode") ?? "publicroll";
    const flavor = buildActionRollFlavor(finalRequest, result, damageResolution, applyResult);

    const message = await roll.toMessage(
      { speaker, flavor, title: finalRequest.actionName },
      {
        rollMode,
        itemId: finalRequest.source?._id ?? finalRequest.source?.id,
        actor: finalRequest.actor,
        token: finalRequest.token,
        item: finalRequest.source,
        rollType: finalRequest.isAttack ? "attack" : "ability",
        targets: finalRequest.allTargets,
        userId: globalThis.game?.user?.id,
        ability: finalRequest.ability,
        targetNumber: finalRequest.targetNumber,
        dealsDamage: finalRequest.dealsDamage,
        deferAttackResolved: true,
      },
    );

    if (message) {
      const consumedFutureRollModifiers = await consumeFutureRollModifiers(finalRequest.actor, finalRequest.futureRollModifiers);
      if (!consumedFutureRollModifiers.success) {
        console.warn(`Marvel Multiverse | Action roll: could not consume a one-use modifier for "${finalRequest.actionName}".`);
      }
      const areaRegionUuids = areaPlacement.config?.persistent && areaPlacement.region?.uuid
        ? [areaPlacement.region.uuid]
        : [];
      const rollContext = message.getFlag?.("marvel-multiverse", "rollContext") ?? {};
      try {
        await updateChatMessageFlags(message, {
          "marvel-multiverse": {
          rollContext: { ...rollContext, areaRegionUuids, combatContext },
          actionRoll: { version: 1, request: summarizeRequest(finalRequest), result },
          reactionContext: finalRequest.reactionContext,
          consumedFutureRollModifierIds: consumedFutureRollModifiers.consumedEffectIds,
          consumedFutureRollModifiers: consumedFutureRollModifiers.consumed,
          actionFocus: focusSpend?.success
            ? {
              version: 1,
              actorUuid: finalRequest.actor?.uuid ?? null,
              amount: resourcePreflight.requiredFocus,
              previousValue: focusSpend.previousValue,
              newValue: focusSpend.newValue,
            }
            : null,
          effectsPlayed: effectSession.getPlayedMetadata(),
          // Audit trail for the damage resolution/application step - kept independent of the
          // actionRoll flag so a future undo/reapply tool can key off it directly. Stores uuids
          // (never live document references) plus the full damage breakdown and the Health/Focus
          // value observed immediately before and after the update, per the "preserve roll audit
          // data" requirement. Undo itself is intentionally not implemented yet.
          actionDamage: damageResolution.enabled
            ? {
              version: 1,
              attackerUuid: finalRequest.actor?.uuid ?? null,
              targetUuid: isMultiTarget ? null : targetActor?.uuid ?? null,
              sourceUuid: finalRequest.source?.uuid ?? null,
              damage: damageResolution,
              apply: applyResult,
            }
            : null,
          },
        });
      } catch (error) {
        const rollback = await restoreFutureRollModifierSnapshots(consumedFutureRollModifiers.consumed);
        if (consumedFutureRollModifiers.consumed.length && !rollback.success) {
          console.error("Marvel Multiverse | Action roll: failed to roll back consumed one-use modifiers.");
        }
        throw error;
      }
      if (applyResult?.success) {
        await recordActionDamageApplication(message);
      }

      const defensiveExpiration = await expireTargetDefensiveRollModifiers(
        finalRequest.targetDefensiveRollModifiers,
        resolveDefensiveTargetResults(result, finalRequest.targets.length),
      );
      if (!defensiveExpiration.success) {
        console.error(`Marvel Multiverse | Action roll: defensive modifier expiration failed (${defensiveExpiration.reason}).`);
      }

      if (finalRequest.isAttack) {
        const passiveDefense = await applyPostAttackDefensivePowers(finalRequest.targets);
        if (!passiveDefense.success && passiveDefense.reason !== "combat-required") {
          console.error(`Marvel Multiverse | Action roll: post-attack defensive power activation failed (${passiveDefense.reason}).`);
        }
      }

      // If the roll dealt damage but the current user couldn't apply it directly (they don't own
      // the target Actor), relay the already-resolved damage to a GM client via the existing
      // socketlib pattern instead of leaving it unapplied or attempting an insecure client-side
      // write. `applyActionRollDamageRpc` re-reads the same audit flag we just stored, so nothing
      // is recalculated - only the Health/Focus update itself runs on the GM's client.
      if (damageResolution.hit && applyResult?.success !== true && applyResult?.reason === "permission-denied") {
        const relayResult = await requestAutoApplyActionDamage(message.id);
        if (!relayResult?.success) {
          console.warn(`Marvel Multiverse | Action roll: automatic damage application is pending a GM (${relayResult?.reason ?? "unknown"}).`);
        }
      }

      globalThis.Hooks?.callAll?.("marvel-multiverse.attackResolved", message, finalRequest.source ?? null);
    }

    return { cancelled: false, request: finalRequest, roll, result, message, damage: damageResolution, damageApply: applyResult };
  } catch (error) {
    console.error("Marvel Multiverse | Action roll: unexpected failure.", error);
    globalThis.ui?.notifications?.error?.(
      localize("MARVEL_MULTIVERSE.ActionRoll.UnexpectedError", "Something went wrong configuring this roll.")
    );
    return { cancelled: true, error: "unexpected", request: null, roll: null, result: null, message: null };
  }
}
import { resolveActorRankScale } from "../rank.mjs";
