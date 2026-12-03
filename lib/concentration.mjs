import { undoPowerOutcomeTransactions } from "./services/power-events.mjs";
import { spendActorFocus } from "./focus-automation.mjs";

const CONCENTRATION_VERSION = 1;
const CONCENTRATION_STATUS_KEY = "concentrating";
const ENDING_ACTORS = new Set();

function getConcentrationFlags(actor) {
  const flags = actor?.flags?.["marvel-multiverse"] ?? actor?.flags?.marvelMultiverse ?? {};
  return flags.concentration ?? {};
}

async function writeConcentrationFlags(actor, state) {
  const payload = {
    flags: {
      "marvel-multiverse": {
        concentration: state,
      },
    },
  };

  if (typeof actor?.update === "function") {
    await actor.update(payload);
  } else {
    actor.flags = {
      ...(actor.flags ?? {}),
      "marvel-multiverse": {
        ...(actor.flags?.["marvel-multiverse"] ?? actor.flags?.marvelMultiverse ?? {}),
        concentration: state,
      },
    };
  }

  return state;
}

export function isConcentrationMarker(effect) {
  const flags = effect?.flags?.["marvel-multiverse"] ?? effect?.flags?.marvelMultiverse ?? {};
  return Boolean(flags.concentrationMarker || effect?.statuses?.includes?.(CONCENTRATION_STATUS_KEY));
}

function getEffectId(effect) {
  return effect?.id ?? effect?._id ?? null;
}

function effectExists(actor, effectId) {
  const effects = actor?.effects;
  if (typeof effects?.has === "function") return effects.has(effectId);
  if (Array.isArray(effects?.contents) || Array.isArray(effects)) {
    return (effects.contents ?? effects).some((effect) => getEffectId(effect) === effectId);
  }
  return null;
}

async function removeConcentrationEffect(actor, effectId) {
  if (!effectId) return true;
  if (effectExists(actor, effectId) === false) return true;
  if (typeof actor?.deleteEmbeddedDocuments !== "function") return false;
  try {
    await actor.deleteEmbeddedDocuments("ActiveEffect", [effectId]);
    return effectExists(actor, effectId) !== true;
  } catch (error) {
    console.warn("Marvel Multiverse | Could not remove the concentration marker.", error);
    return false;
  }
}

function reportMarkerCleanupFailure() {
  const issue = { code: "CONCENTRATION_MARKER_CLEANUP_FAILED", message: "The concentration marker could not be removed. Check permissions and retry ending concentration." };
  globalThis.ui?.notifications?.warn?.(issue.message);
  return issue;
}

async function removeConcentrationRegions(regionUuids, retainedRegionUuids = []) {
  const retained = new Set(retainedRegionUuids);
  const issues = [];
  for (const regionUuid of Array.isArray(regionUuids) ? regionUuids : []) {
    if (!regionUuid || retained.has(regionUuid)) continue;
    if (typeof globalThis.Sequencer?.EffectManager?.endEffects === "function") {
      try {
        await globalThis.Sequencer.EffectManager.endEffects({ origin: regionUuid });
      } catch (error) {
        console.warn("Marvel Multiverse | Could not end a concentration visual effect.", error);
      }
    }
    try {
      if (typeof globalThis.fromUuid !== "function") throw new Error("Region lookup unavailable");
      const region = await globalThis.fromUuid(regionUuid);
      if (!region) continue;
      if (typeof region.delete !== "function") throw new Error("Region deletion unavailable");
      await region.delete();
      if (await globalThis.fromUuid(regionUuid)) throw new Error("Region deletion was not confirmed");
    } catch (error) {
      console.warn("Marvel Multiverse | Could not remove a concentration region.", error);
      issues.push({
        code: "CONCENTRATION_REGION_CLEANUP_FAILED",
        message: `Could not remove concentration region ${regionUuid}; check access and retry.`,
      });
    }
  }
  return issues;
}

async function removeConcentrationStatuses(effectRefs, retainedEffectRefs = []) {
  const retained = new Set(retainedEffectRefs.map((entry) => `${entry?.actorUuid}:${entry?.effectId}`));
  const issues = [];
  for (const entry of Array.isArray(effectRefs) ? effectRefs : []) {
    if (retained.has(`${entry?.actorUuid}:${entry?.effectId}`)) continue;
    try {
      if (!entry?.actorUuid || !entry?.effectId) throw new Error("Status reference is incomplete");
      const actor = typeof globalThis.fromUuid === "function" ? await globalThis.fromUuid(entry.actorUuid) : null;
      if (!actor) throw new Error("Actor unavailable");
      if (effectExists(actor, entry.effectId) === false) continue;
      if (typeof actor.deleteEmbeddedDocuments !== "function") throw new Error("Effect deletion unavailable");
      await actor.deleteEmbeddedDocuments("ActiveEffect", [entry.effectId]);
      if (effectExists(actor, entry.effectId) === true) throw new Error("Effect deletion was not confirmed");
    } catch (error) {
      console.warn("Marvel Multiverse | Could not remove a concentration status.", error);
      issues.push({
        code: "CONCENTRATION_STATUS_CLEANUP_FAILED",
        message: `Could not remove concentration status ${entry?.effectId ?? "(unknown)"} from ${entry?.actorUuid ?? "(unknown actor)"}; inspect it before retrying.`,
      });
    }
  }
  return issues;
}

async function createConcentrationStatuses(statusId, actorUuids, itemUuid) {
  if (!statusId) return { effectRefs: [], issues: [] };
  const statusPresentation = {
    "mentally-concealed": {
      name: "Mentally Concealed",
      img: "systems/marvel-multiverse/icons/statuses/invisible.svg",
    },
    "astral-form": {
      name: "Astral Form",
      img: "systems/marvel-multiverse/icons/statuses/flying.svg",
    },
  }[statusId] ?? {
    name: statusId,
    img: "icons/svg/statuses/condition.svg",
  };
  const effectRefs = [];
  const issues = [];
  for (const actorUuid of [...new Set(Array.isArray(actorUuids) ? actorUuids : [])]) {
    let created;
    try {
      const actor = typeof globalThis.fromUuid === "function" ? await globalThis.fromUuid(actorUuid) : null;
      if (typeof actor?.createEmbeddedDocuments !== "function") throw new Error("Actor or effect creation unavailable");
      created = await actor.createEmbeddedDocuments("ActiveEffect", [{
        name: statusPresentation.name,
        img: statusPresentation.img,
        statuses: [statusId],
        origin: itemUuid ?? null,
        flags: {
          "marvel-multiverse": {
            concentrationOwnedStatus: true,
            concentrationSourceItemUuid: itemUuid ?? null,
          },
        },
      }]);
    } catch (error) {
      console.warn("Marvel Multiverse | Could not create a concentration status.", error);
      issues.push({ code: "CONCENTRATION_STATUS_CREATE_FAILED", message: `Could not create concentration status for ${actorUuid}; inspect the actor before retrying.` });
      break;
    }
    const createdIds = Array.isArray(created) ? created.map(getEffectId).filter(Boolean) : [];
    effectRefs.push(...createdIds.map((effectId) => ({ actorUuid, effectId })));
    if (!Array.isArray(created) || created.length !== 1 || createdIds.length !== 1) {
      issues.push({ code: "CONCENTRATION_STATUS_CREATE_FAILED", message: `Concentration status creation for ${actorUuid} was not confirmed; inspect the actor before retrying.` });
      break;
    }
  }
  return { effectRefs, issues };
}

function getEffectLabel(effect) {
  if (typeof effect?.name === "string" && effect.name.trim()) return effect.name.trim();
  return "Concentrating";
}

export async function startConcentration(actor, options = {}) {
  if (!actor) return { success: false, issues: [{ code: "CONCENTRATION_NO_ACTOR", message: "No actor was provided." }] };
  if (typeof actor.createEmbeddedDocuments !== "function") {
    const issue = { code: "CONCENTRATION_MARKER_UNAVAILABLE", message: "Concentration cannot start because the character cannot create its concentration marker." };
    globalThis.ui?.notifications?.warn?.(issue.message);
    return { success: false, issues: [issue] };
  }

  let currentState = getConcentrationFlags(actor) ?? {};
  if (currentState.active) {
    const ended = await endConcentration(actor, { reason: "replaced" });
    if (!ended.success) return ended;
    currentState = getConcentrationFlags(actor) ?? {};
  }
  const effectId = currentState?.effectId ?? null;
  if (effectId) {
    if (!await removeConcentrationEffect(actor, effectId)) {
      return { success: false, issues: [reportMarkerCleanupFailure()], state: currentState };
    }
  }
  const regionUuids = Array.isArray(options.regionUuids) ? options.regionUuids : [];
  const oldRegionIssues = await removeConcentrationRegions(currentState.regionUuids, regionUuids);
  if (oldRegionIssues.length) {
    globalThis.ui?.notifications?.warn?.(oldRegionIssues.map((issue) => issue.message).join(" "));
    return { success: false, issues: oldRegionIssues, state: currentState };
  }
  const oldStatusIssues = await removeConcentrationStatuses(currentState.statusEffectRefs);
  if (oldStatusIssues.length) {
    globalThis.ui?.notifications?.warn?.(oldStatusIssues.map((issue) => issue.message).join(" "));
    return { success: false, issues: oldStatusIssues, state: currentState };
  }
  const statusResult = await createConcentrationStatuses(
    options.concentrationStatus,
    options.concentrationStatusActorUuids,
    options.itemUuid,
  );
  const statusEffectRefs = statusResult.effectRefs;
  if (statusResult.issues.length) {
    const cleanupIssues = await removeConcentrationStatuses(statusEffectRefs);
    const issues = [...statusResult.issues, ...cleanupIssues];
    globalThis.ui?.notifications?.warn?.(issues.map((issue) => issue.message).join(" "));
    return { success: false, issues };
  }

  const effectData = {
    name: options.itemName ? `Concentrating: ${options.itemName}` : "Concentrating",
    img: options.img ?? "icons/svg/aura.svg",
    statuses: [CONCENTRATION_STATUS_KEY],
    flags: {
      "marvel-multiverse": {
        concentrationMarker: true,
        concentration: {
          itemUuid: options.itemUuid ?? null,
          itemName: options.itemName ?? null,
          targetUuids: Array.isArray(options.targetUuids) ? options.targetUuids : [],
          statusTransactionIds: Array.isArray(options.statusTransactionIds) ? options.statusTransactionIds : [],
          statusEffectRefs,
          regionUuids,
          messageUuid: options.message?.uuid ?? options.message?.id ?? null,
          source: options.source ?? null,
        },
      },
    },
    origin: actor?.uuid ?? null,
  };

  let createdEffects;
  let markerError = null;
  try {
    createdEffects = await actor.createEmbeddedDocuments("ActiveEffect", [effectData]);
  } catch (error) {
    markerError = error;
    console.error("Marvel Multiverse | Could not create the concentration marker.", error);
  }

  const effect = createdEffects?.[0] ?? null;
  if (!Array.isArray(createdEffects) || createdEffects.length !== 1 || !getEffectId(effect)) {
    const issues = [{
      code: "CONCENTRATION_MARKER_UNCONFIRMED",
      message: `Concentration could not start because its marker was not confirmed${markerError?.message ? `: ${markerError.message}` : "."} Inspect the character for an unexpected marker before retrying.`,
    }];
    issues.push(...await removeConcentrationStatuses(statusEffectRefs));
    globalThis.ui?.notifications?.warn?.(issues.map((issue) => issue.message).join(" "));
    return { success: false, issues };
  }
  const nextState = {
    active: true,
    version: CONCENTRATION_VERSION,
    effectId: getEffectId(effect),
    startedAt: Date.now(),
    itemUuid: options.itemUuid ?? null,
    itemName: options.itemName ?? null,
    targetUuids: Array.isArray(options.targetUuids) ? [...options.targetUuids] : [],
    statusTransactionIds: Array.isArray(options.statusTransactionIds) ? [...options.statusTransactionIds] : [],
    statusEffectRefs,
    regionUuids: [...regionUuids],
    messageUuid: options.message?.uuid ?? options.message?.id ?? null,
    source: options.source ?? null,
    maintenance: options.maintenance ?? null,
    areaMaintenance: options.areaMaintenance ?? null,
    startedCombatBoundary: getCombatBoundary(globalThis.game?.combat),
    history: Array.isArray(currentState.history) ? [...currentState.history] : [],
  };

  await writeConcentrationFlags(actor, nextState);
  Hooks.callAll("marvel-multiverse.concentrationStarted", actor, options);
  return { success: true, effectId: nextState.effectId, state: nextState };
}

export async function endConcentration(actor, options = {}) {
  if (!actor) return { success: false, issues: [{ code: "CONCENTRATION_NO_ACTOR", message: "No actor was provided." }] };
  const actorKey = actor.uuid ?? actor.id;
  if (actorKey && ENDING_ACTORS.has(actorKey)) return { success: true, skipped: true, reason: "already-ending" };
  if (actorKey) ENDING_ACTORS.add(actorKey);

  try {
    const currentState = getConcentrationFlags(actor) ?? {};
    const message = resolveConcentrationMessage(currentState.messageUuid);
    if (!options.skipOutcomeUndo && currentState.messageUuid && !message
      && (currentState.source === "power-outcome" || currentState.statusTransactionIds?.length)) {
      const issue = { code: "CONCENTRATION_MESSAGE_UNAVAILABLE", message: "Concentration cleanup could not find its chat message. Restore the message or resolve its effects manually before retrying." };
      globalThis.ui?.notifications?.warn?.(issue.message);
      return { success: false, issues: [issue], state: currentState };
    }
    if (message && !options.skipOutcomeUndo) {
      const cleanup = await undoPowerOutcomeTransactions(message, {
        transactionIds: currentState.statusTransactionIds,
        durationType: "concentration",
        reason: options.reason ?? "concentration-ended",
      });
      if (cleanup.issues?.length) {
        globalThis.ui?.notifications?.warn?.(`Concentration cleanup is incomplete: ${cleanup.issues.map((issue) => issue.message).join(" ")}`);
        return { success: false, issues: cleanup.issues, state: currentState };
      }
    }
    const entry = {
      endedAt: Date.now(),
      reason: options.reason ?? null,
      itemName: currentState.itemName ?? null,
      itemUuid: currentState.itemUuid ?? null,
    };

    const history = Array.isArray(currentState.history) ? [...currentState.history] : [];
    if (currentState.active) history.push(entry);

    const nextState = {
      ...currentState,
      active: null,
      endedAt: Date.now(),
      endedReason: options.reason ?? null,
      history,
      effectId: null,
      statusEffectRefs: [],
      regionUuids: [],
    };

    const statusIssues = await removeConcentrationStatuses(currentState.statusEffectRefs);
    if (statusIssues.length) {
      globalThis.ui?.notifications?.warn?.(`Concentration cleanup is incomplete: ${statusIssues.map((issue) => issue.message).join(" ")}`);
      return { success: false, issues: statusIssues, state: currentState };
    }
    if (currentState.effectId && !options.skipMarkerRemoval) {
      if (!await removeConcentrationEffect(actor, currentState.effectId)) {
        return { success: false, issues: [reportMarkerCleanupFailure()], state: currentState };
      }
    }
    if (!options.skipRegionRemoval) {
      const regionIssues = await removeConcentrationRegions(currentState.regionUuids);
      if (regionIssues.length) {
        globalThis.ui?.notifications?.warn?.(`Concentration cleanup is incomplete: ${regionIssues.map((issue) => issue.message).join(" ")}`);
        return { success: false, issues: regionIssues, state: currentState };
      }
    }

    await writeConcentrationFlags(actor, nextState);
    Hooks.callAll("marvel-multiverse.concentrationEnded", actor, { ...options, message });
    return { success: true, state: nextState };
  } finally {
    if (actorKey) ENDING_ACTORS.delete(actorKey);
  }
}

function resolveConcentrationMessage(messageUuid) {
  if (!messageUuid) return null;
  const resolved = typeof globalThis.fromUuidSync === "function" ? globalThis.fromUuidSync(messageUuid) : null;
  if (resolved) return resolved;
  const messageId = String(messageUuid).split(".").at(-1);
  return globalThis.game?.messages?.get?.(messageId) ?? null;
}

export async function handleConcentrationMarkerDeleted(effect, userId) {
  if (!isConcentrationMarker(effect)) return { handled: false };
  if (!userId || userId !== globalThis.game?.user?.id) return { handled: false };
  const actor = effect?.parent;
  const actorKey = actor?.uuid ?? actor?.id;
  if (!actor || (actorKey && ENDING_ACTORS.has(actorKey))) return { handled: false };
  const state = getConcentrationFlags(actor);
  if (!state?.active || state.effectId !== getEffectId(effect)) return { handled: false };
  const result = await endConcentration(actor, { reason: "marker-deleted", skipMarkerRemoval: true });
  return { handled: Boolean(result?.success), result };
}

function getCombatBoundary(combat) {
  if (!combat?.id || !combat?.combatant?.id) return null;
  return `${combat.id}:${combat.round ?? 0}:${combat.turn ?? 0}:${combat.combatant.id}`;
}

function isMaintenanceAuthority() {
  const activeGM = globalThis.game?.users?.activeGM;
  if (activeGM) return activeGM.id === globalThis.game?.user?.id;
  return globalThis.game?.user?.isGM === true;
}

function getTokenPoint(token, canvas = globalThis.canvas) {
  const document = token?.document ?? token;
  const gridSize = Number(canvas?.grid?.size);
  const x = Number(document?.x);
  const y = Number(document?.y);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(gridSize) || gridSize <= 0) return null;
  return {
    x: x + (Number(document?.width ?? 1) * gridSize) / 2,
    y: y + (Number(document?.height ?? 1) * gridSize) / 2,
    elevation: Number(document?.elevation ?? 0) || 0,
  };
}

function getRegionPoint(region) {
  const document = region?.document ?? region;
  const shape = document?.shapes?.[0];
  const x = Number(shape?.x);
  const y = Number(shape?.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return {
    x,
    y,
    elevation: Number(document?.elevation?.bottom ?? 0) || 0,
  };
}

export function evaluateConcentrationAreaBoundary(state, options = {}) {
  const maintenance = state?.areaMaintenance;
  if (!state?.active || !maintenance) return { handled: false, maintained: true };
  const sourceToken = options.sourceToken;
  const region = options.region;
  const sourcePoint = getTokenPoint(sourceToken, options.canvas);
  const regionPoint = getRegionPoint(region);
  if (!sourcePoint || !regionPoint) return { handled: false, maintained: true, reason: "boundary-unavailable" };

  const maximum = Number(maintenance.range);
  if (Number.isFinite(maximum) && maximum > 0) {
    const canvas = options.canvas ?? globalThis.canvas;
    const sceneCellDistance = Number(canvas?.scene?.grid?.distance);
    const measured = canvas?.grid?.measurePath?.([sourcePoint, regionPoint]);
    const measuredDistance = Number(measured?.distance);
    const gridSize = Number(canvas?.grid?.size);
    const distance = Number.isFinite(measuredDistance) && Number.isFinite(sceneCellDistance) && sceneCellDistance > 0
      ? measuredDistance / sceneCellDistance
      : Number.isFinite(gridSize) && gridSize > 0
        ? Math.hypot(regionPoint.x - sourcePoint.x, regionPoint.y - sourcePoint.y) / gridSize
        : null;
    if (Number.isFinite(distance) && distance > maximum + 0.001) {
      return { handled: true, maintained: false, reason: "area-maintenance-range", distance, maximum };
    }
  }

  if (maintenance.requiresLineOfSight) {
    const testLineOfSight = options.testLineOfSight;
    const blocked = typeof testLineOfSight === "function"
      ? !testLineOfSight(sourcePoint, regionPoint)
      : globalThis.CONFIG?.Canvas?.polygonBackends?.sight?.testCollision?.(
        sourcePoint,
        regionPoint,
        { type: "sight", mode: "any" },
      ) === true;
    if (blocked) return { handled: true, maintained: false, reason: "area-maintenance-line-of-sight" };
  }
  return { handled: true, maintained: true };
}

function getMaintainedAreaActors() {
  const actors = [
    ...Array.from(globalThis.game?.actors ?? []),
    ...(globalThis.canvas?.tokens?.placeables ?? []).map((token) => token?.actor),
  ].filter(Boolean);
  return [...new Map(actors.map((actor) => [actor.uuid ?? actor.id, actor])).values()];
}

function resolveMaintainedAreaDocuments(actor, state, options = {}) {
  const canvas = options.canvas ?? globalThis.canvas;
  const sourceTokenUuid = state?.areaMaintenance?.sourceTokenUuid;
  const regionUuid = state?.areaMaintenance?.regionUuid ?? state?.regionUuids?.[0];
  const sourceToken = options.sourceToken
    ?? (canvas?.tokens?.placeables ?? []).find((token) => (token?.document?.uuid ?? token?.uuid) === sourceTokenUuid);
  const region = options.region
    ?? Array.from(canvas?.scene?.regions ?? []).find((entry) => (entry?.document?.uuid ?? entry?.uuid) === regionUuid);
  return { actor, sourceToken, region };
}

export async function handleConcentrationAreaBoundaryChange(document, options = {}) {
  if (!isMaintenanceAuthority()) return { handled: false, reason: "not-authority" };
  const documentUuid = document?.document?.uuid ?? document?.uuid;
  const tokenActor = document?.actor ?? document?.document?.actor;
  const candidates = tokenActor ? [tokenActor] : getMaintainedAreaActors();

  for (const actor of candidates) {
    if (ENDING_ACTORS.has(actor.uuid ?? actor.id)) continue;
    const state = getConcentrationFlags(actor);
    if (!state?.active || !state.areaMaintenance) continue;
    const sourceTokenUuid = state.areaMaintenance.sourceTokenUuid;
    const regionUuid = state.areaMaintenance.regionUuid ?? state.regionUuids?.[0];
    if (documentUuid && documentUuid !== sourceTokenUuid && documentUuid !== regionUuid) continue;
    if (options.deleted && documentUuid === regionUuid) {
      const result = await endConcentration(actor, { reason: "maintained-area-deleted" });
      return { handled: true, maintained: false, reason: "maintained-area-deleted", result };
    }
    const resolved = resolveMaintainedAreaDocuments(actor, state, {
      ...options,
      sourceToken: documentUuid === sourceTokenUuid ? document : options.sourceToken,
      region: documentUuid === regionUuid ? document : options.region,
    });
    const boundary = evaluateConcentrationAreaBoundary(state, { ...options, ...resolved });
    if (!boundary.handled || boundary.maintained) return boundary;
    const result = await endConcentration(actor, { reason: boundary.reason });
    if (result.success) globalThis.ui?.notifications?.warn?.(`${actor.name} stopped concentrating because ${state.itemName ?? "the maintained area"} crossed its ${boundary.reason === "area-maintenance-range" ? "range" : "line-of-sight"} boundary.`);
    return { ...boundary, result };
  }
  return { handled: false, maintained: true };
}

export async function sweepConcentrationMaintenance(combat) {
  if (!combat?.combatant?.actor || !isMaintenanceAuthority()) return { handled: false };
  const actor = combat.combatant.actor;
  const state = getConcentrationFlags(actor);
  const maintenance = state?.maintenance;
  if (!state?.active || maintenance?.resource !== "focus" || maintenance?.cadence !== "turn") return { handled: false };

  const boundary = getCombatBoundary(combat);
  if (!boundary || boundary === state.startedCombatBoundary || boundary === maintenance.lastBoundary) {
    return { handled: false, skipped: true };
  }

  const spend = await spendActorFocus(actor, maintenance.amount);
  if (!spend?.success) {
    const result = await endConcentration(actor, { reason: "maintenance-unpaid" });
    if (result.success) globalThis.ui?.notifications?.warn?.(`${actor.name} could not pay ${maintenance.amount} Focus and stopped concentrating.`);
    return { handled: true, paid: false, result };
  }

  const nextState = {
    ...state,
    maintenance: { ...maintenance, lastBoundary: boundary, lastPaidAt: Date.now() },
  };
  await writeConcentrationFlags(actor, nextState);
  globalThis.ui?.notifications?.info?.(`${actor.name} paid ${maintenance.amount} Focus to maintain ${state.itemName ?? "concentration"}.`);
  return { handled: true, paid: true, spend, state: nextState };
}

export function prepareActorStatusDisplay(actor) {
  const effects = actor?.allApplicableEffects?.() ?? actor?.effects?.contents ?? [];
  const effectEntries = Array.isArray(effects) ? effects : [...effects];
  const statuses = [];
  const otherEffects = [];
  const concentrationState = getConcentrationFlags(actor) ?? {};

  for (const effect of effectEntries) {
    if (!effect) continue;
    if (isConcentrationMarker(effect)) continue;
    if (effect.disabled) continue;

    const entry = {
      id: getEffectId(effect),
      name: getEffectLabel(effect),
      img: effect.img ?? null,
      sourceName: effect.sourceName ?? effect.parent?.name ?? null,
      statuses: Array.isArray(effect.statuses) ? effect.statuses : [],
      isTemporary: Boolean(effect.isTemporary),
      durationLabel: effect.duration?.label ?? null,
    };

    if (entry.statuses.length) statuses.push(entry);
    else otherEffects.push(entry);
  }

  return {
    statuses,
    otherEffects,
    concentration: {
      active: Boolean(concentrationState.active),
      itemName: concentrationState.itemName ?? null,
      itemUuid: concentrationState.itemUuid ?? null,
      startedAt: concentrationState.startedAt ?? null,
      targetUuids: Array.isArray(concentrationState.targetUuids) ? concentrationState.targetUuids : [],
      statusTransactionIds: Array.isArray(concentrationState.statusTransactionIds) ? concentrationState.statusTransactionIds : [],
      statusEffectRefs: Array.isArray(concentrationState.statusEffectRefs) ? concentrationState.statusEffectRefs : [],
      regionUuids: Array.isArray(concentrationState.regionUuids) ? concentrationState.regionUuids : [],
    },
  };
}
