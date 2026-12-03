import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const { activateUtilityPower, resolveUtilityTargetLimits } = await import("../lib/services/utility-activation.mjs");
const {
  grantFutureRollModifier,
  resolveFutureRollModifiers,
} = await import("../lib/services/future-roll-modifiers.mjs");
const { applyPowerOutcomes, sweepExpiredPowerEffects, undoPowerOutcomes, validatePowerEvents } = await import("../lib/services/power-events.mjs");
const { startConcentration, endConcentration } = await import("../lib/concentration.mjs");

async function loadPower(fileName) {
  const url = new URL(`../packs/_source/powers/Tactics/${fileName}`, import.meta.url);
  return JSON.parse(await readFile(url, "utf8"));
}

const files = [
  "advance.json",
  "battle-plan.json",
  "change-of-plans.json",
  "combat-support.json",
  "focus-fire.json",
  "hit-the-dirt.json",
  "keep-moving.json",
  "on-your-feet.json",
  "operations-center.json",
  "rally-on-me.json",
  "scatter.json",
];
const powers = Object.fromEntries(await Promise.all(
  files.map(async (fileName) => [fileName, await loadPower(fileName)])
));

function actorWithAbilities() {
  return {
    system: {
      attributes: { rank: { value: 4 } },
      abilities: {
        ego: { value: 3, defense: 13 },
        vig: { value: 5, defense: 15 },
      },
    },
  };
}

test("Tactics utility caps use the exact Rank, ability, or defense value", () => {
  const actor = actorWithAbilities();

  assert.equal(resolveUtilityTargetLimits(powers["advance.json"], actor).maximum, 13);
  assert.equal(resolveUtilityTargetLimits(powers["battle-plan.json"], actor).maximum, 5);
  assert.equal(resolveUtilityTargetLimits(powers["operations-center.json"], actor).maximum, 15);
  assert.equal(resolveUtilityTargetLimits(powers["rally-on-me.json"], actor).maximum, 5);
  assert.equal(resolveUtilityTargetLimits(powers["scatter.json"], actor).maximum, 4);
});

test("Battle Plan and Rally on Me reject zero or unavailable Vigilance before Focus is spent", async () => {
  const previousUi = globalThis.ui;
  const warnings = [];
  globalThis.ui = { notifications: { warn: (message) => warnings.push(message) } };
  try {
    for (const file of ["battle-plan.json", "rally-on-me.json"]) {
      for (const value of [0, -1, undefined]) {
        const actor = actorWithAbilities();
        actor.system.abilities.vig.value = value;
        actor.system.focus = { value: 30 };
        actor.update = async () => { throw new Error("Focus should not be spent"); };
        const target = { actor: { uuid: "Actor.ally" } };
        const limits = resolveUtilityTargetLimits(powers[file], actor);
        assert.equal(limits.invalidAbilityMaximum, value === undefined);
        if (value !== undefined) assert.equal(limits.maximum, 0);
        const result = await activateUtilityPower({ actor, source: powers[file], targets: [target] });
        assert.equal(result.cancelled, true);
        assert.equal(result.error, value === undefined ? "target-cap-unavailable" : "invalid-target-count");
        assert.equal(actor.system.focus.value, 30);
      }
    }
    assert.ok(warnings.some((message) => message.includes("cannot affect any targets")));
    assert.ok(warnings.some((message) => message.includes("could not be calculated")));
  } finally {
    globalThis.ui = previousUi;
  }
});

test("Battle Plan and Operations Center grant universal non-stacking Edge", () => {
  for (const fileName of ["battle-plan.json", "operations-center.json"]) {
    const outcome = powers[fileName].system.events[0].outcomes[0];
    const modifier = outcome.effect.flags["marvel-multiverse"].actionRollModifier;

    assert.equal(modifier.mode, "edge");
    assert.equal(modifier.selection, "automatic");
    assert.equal(modifier.nonStacking, true);
  }
  assert.deepEqual(
    powers["battle-plan.json"].system.events[0].outcomes[0].duration,
    { type: "start-of-source-turn" },
  );
  assert.deepEqual(
    powers["operations-center.json"].system.events[0].outcomes[0].duration,
    { type: "start-of-source-turn", requiresConcentration: true },
  );
  const invalid = structuredClone(powers["operations-center.json"].system.events);
  invalid[0].outcomes[0].duration.requiresConcentration = "true";
  assert.equal(validatePowerEvents(invalid).valid, false);
});

test("Operations Center Edge expires on the source turn or when concentration ends", async () => {
  const previous = { game: globalThis.game, fromUuidSync: globalThis.fromUuidSync, Hooks: globalThis.Hooks };
  try {
    for (const ending of ["turn", "concentration", "undo"]) {
      let nextId = 0;
      const makeActor = (uuid) => ({
        uuid, documentName: "Actor", name: uuid, flags: {}, effects: new Map(),
        async createEmbeddedDocuments(_type, documents) {
          return documents.map((data) => {
            const effect = { ...structuredClone(data), id: `effect-${++nextId}` };
            this.effects.set(effect.id, effect);
            return effect;
          });
        },
        async deleteEmbeddedDocuments(_type, ids) {
          for (const id of ids) this.effects.delete(id);
        },
      });
      const source = makeActor("Actor.source");
      const allies = [makeActor("Actor.one"), makeActor("Actor.two")];
      const item = { ...powers["operations-center.json"], uuid: "Item.operations" };
      const combat = {
        id: "combat", active: true, round: 1, turn: 0,
        combatants: [{ id: "source-turn", actor: source }, ...allies.map((actor) => ({ id: actor.uuid, actor }))],
      };
      const message = {
        uuid: "ChatMessage.operations",
        flags: { "marvel-multiverse": { rollContext: { actorUuid: source.uuid, itemUuid: item.uuid, targetUuids: allies.map((actor) => actor.uuid) } } },
        getFlag(scope, key) { return key ? this.flags[scope][key] : this.flags[scope]; },
        async update(payload) { this.flags = structuredClone(payload.flags); },
      };
      const documents = new Map([source, ...allies, item, message].map((document) => [document.uuid, document]));
      globalThis.fromUuidSync = (uuid) => documents.get(uuid) ?? null;
      globalThis.Hooks = { callAll() {} };
      globalThis.game = {
        user: { id: "gm", isGM: true }, users: { activeGM: { id: "gm" } },
        settings: { get: () => false }, combat, messages: [message], actors: [source, ...allies],
        marvelMultiverse: { startConcentration, endConcentration },
      };
      const result = await applyPowerOutcomes(message, {
        item, triggers: ["action-declared"], eventIds: ["operations-center-edge"],
      });
      assert.equal(result.success, true, ending);
      assert.equal(result.applied.length, 2, ending);
      assert.equal(source.flags["marvel-multiverse"].concentration.active, true, ending);
      assert.equal(source.flags["marvel-multiverse"].concentration.statusTransactionIds.length, 2, ending);
      assert.deepEqual(allies.map((actor) => actor.effects.size), [1, 1], ending);
      if (ending === "turn") {
        assert.equal((await sweepExpiredPowerEffects(combat, { boundary: "start", combatantId: "Actor.one" })).sweptCount, 0);
        assert.equal((await sweepExpiredPowerEffects({ ...combat, round: 2 }, { boundary: "start", combatantId: "source-turn" })).sweptCount, 2, JSON.stringify(message.flags["marvel-multiverse"].resolution.eventTransactions));
      } else if (ending === "concentration") {
        await endConcentration(source, { reason: "movement" });
      } else {
        assert.equal((await undoPowerOutcomes(message, { transactionId: result.applied[0].id })).success, true);
      }
      assert.deepEqual(allies.map((actor) => actor.effects.size), [0, 0], ending);
      assert.equal(message.flags["marvel-multiverse"].resolution.eventTransactions.every((entry) => entry.undone), true, ending);
      if (ending !== "turn") assert.equal(source.flags["marvel-multiverse"].concentration.active, null, ending);
    }
  } finally {
    globalThis.game = previous.game;
    globalThis.fromUuidSync = previous.fromUuidSync;
    globalThis.Hooks = previous.Hooks;
  }
});

test("Change of Plans grants a source-independent one-use Edge", async () => {
  const created = [];
  const actor = {
    uuid: "Actor.ally",
    effects: created,
    async createEmbeddedDocuments(_type, documents) {
      const effects = documents.map((document, index) => ({ ...document, id: `effect-${index}` }));
      created.push(...effects);
      return effects;
    },
  };
  const outcome = powers["change-of-plans.json"].system.events[0].outcomes[0];
  const result = await grantFutureRollModifier(actor, outcome, {
    sourceItem: { uuid: "Item.change-of-plans", name: "Change of Plans" },
    targetActorUuid: actor.uuid,
  });

  assert.equal(result.success, true);
  assert.equal(created[0].flags["marvel-multiverse"].futureRollModifier.sourceItemUuid, null);
  assert.equal(created[0].flags["marvel-multiverse"].futureRollModifier.targetActorUuid, null);
  assert.equal(resolveFutureRollModifiers(actor, {
    source: { uuid: "Item.unrelated-check" },
    targets: [],
  }).length, 1);
});

test("condition-response powers mutate only the selected allies", () => {
  const keepMoving = powers["keep-moving.json"].system.events[0].outcomes;
  assert.deepEqual(
    keepMoving.map((outcome) => [outcome.type, outcome.statusId]),
    [["remove-status", "demoralized"], ["remove-status", "stunned"]],
  );
  assert.equal(powers["on-your-feet.json"].system.events[0].outcomes[0].statusId, "prone");
  assert.equal(powers["hit-the-dirt.json"].system.events[0].outcomes[0].statusId, "prone");
  assert.equal(powers["scatter.json"].system.events[0].outcomes[0].statusId, "prone");
});

test("Keep Moving reports failed condition removal without recording a false transaction", async () => {
  const previousGame = globalThis.game;
  const previousFromUuidSync = globalThis.fromUuidSync;
  const target = {
    uuid: "Actor.ally",
    documentName: "Actor",
    effects: [{ id: "stunned-effect", statuses: new Set(["stunned"]) }],
  };
  const item = powers["keep-moving.json"];
  const flags = { rollContext: { actorUuid: "Actor.source", targetUuids: [target.uuid] } };
  const message = {
    getFlag: (_scope, key) => key ? flags[key] : flags,
    async update(payload) { Object.assign(flags, structuredClone(payload.flags["marvel-multiverse"])); },
  };
  globalThis.game = { user: { id: "gm", isGM: true }, settings: { get: () => false } };
  globalThis.fromUuidSync = (uuid) => uuid === target.uuid ? target : null;
  try {
    const result = await applyPowerOutcomes(message, {
      item,
      eventIds: ["keep-moving-recovery"],
      triggers: ["action-declared"],
    });
    assert.equal(result.issues.some((issue) => issue.code === "EVENT_OUTCOME_APPLY_FAILED"
      && issue.reason === "actor-unsupported"), true);
    assert.equal(result.applied.some((entry) => entry.outcomeType === "remove-status"
      && entry.removedEffectIds.includes("stunned-effect")), false);
    assert.equal(flags.resolution.eventTransactions.length, 1);
    const onlyStunned = structuredClone(item);
    onlyStunned.system.events[0].outcomes = [onlyStunned.system.events[0].outcomes[1]];
    const failed = await applyPowerOutcomes(message, {
      item: onlyStunned,
      eventIds: ["keep-moving-recovery"],
      triggers: ["action-declared"],
    });
    assert.equal(failed.success, false);
    assert.equal(failed.applied.length, 0);
    assert.equal(flags.resolution.eventTransactions.length, 1);
  } finally {
    globalThis.game = previousGame;
    globalThis.fromUuidSync = previousFromUuidSync;
  }
});

test("condition outcomes handle recipient permissions and deletion failures without losing partial work", async () => {
  const previous = { game: globalThis.game, fromUuidSync: globalThis.fromUuidSync };
  const source = { uuid: "Actor.source", documentName: "Actor", isOwner: true };
  const target = {
    uuid: "Scene.test.Token.ally.Actor.synthetic", documentName: "Actor", isOwner: false,
    effects: [{ id: "stun", statuses: new Set(["stunned"]) }],
    async deleteEmbeddedDocuments() { throw new Error("Permission denied"); },
  };
  const message = {
    isOwner: true,
    flags: { "marvel-multiverse": { rollContext: { actorUuid: source.uuid, targetUuids: [target.uuid] } } },
    getFlag(scope, key) { return key ? this.flags[scope][key] : this.flags[scope]; },
    async update(payload) { this.flags = structuredClone(payload.flags); },
  };
  globalThis.game = { user: { id: "player", isGM: false }, settings: { get: () => false } };
  globalThis.fromUuidSync = (uuid) => uuid === target.uuid ? target : uuid === source.uuid ? source : null;
  const options = { item: powers["keep-moving.json"], eventIds: ["keep-moving-recovery"], triggers: ["action-declared"] };
  try {
    const denied = await applyPowerOutcomes(message, options);
    assert.equal(denied.success, false);
    assert.equal(denied.issues.filter((issue) => issue.code === "EVENT_RECIPIENT_PERMISSION_DENIED").length, 2);
    assert.equal(message.flags["marvel-multiverse"].resolution, undefined);
    assert.equal(target.effects.length, 1);

    target.isOwner = true;
    const partial = await applyPowerOutcomes(message, options);
    assert.equal(partial.issues.some((issue) => issue.reason === "condition-update-failed"), true);
    assert.equal(partial.applied.length, 1);
    assert.equal(message.flags["marvel-multiverse"].resolution.eventTransactions.length, 1);
    assert.equal(target.effects.length, 1);

    target.deleteEmbeddedDocuments = async () => { target.effects.length = 0; };
    const applied = await applyPowerOutcomes(message, options);
    assert.equal(applied.applied.some((entry) => entry.removedEffectIds.includes("stun")), true);
    target.isOwner = false;
    const undo = await undoPowerOutcomes(message);
    assert.equal(undo.success, false);
    assert.equal(undo.issues.some((issue) => issue.code === "EVENT_UNDO_RECIPIENT_PERMISSION_DENIED"), true);
    assert.equal(message.flags["marvel-multiverse"].resolution.eventTransactions.find((entry) => entry.removedEffectIds.includes("stun")).undone, false);
    assert.equal(target.effects.length, 0);
    globalThis.game.user.isGM = true;
    target.createEmbeddedDocuments = async () => { throw new Error("Permission changed"); };
    const failedRestore = await undoPowerOutcomes(message);
    assert.equal(failedRestore.success, false);
    assert.equal(failedRestore.issues.some((issue) => issue.code === "EVENT_UNDO_RESTORE_INCOMPLETE"), true);
    assert.equal(message.flags["marvel-multiverse"].resolution.eventTransactions.find((entry) => entry.removedEffectIds.includes("stun")).undone, false);
    target.createEmbeddedDocuments = async (_type, data) => { target.effects.push(...data); return data; };
    assert.equal((await undoPowerOutcomes(message)).success, true);
    assert.equal(target.effects[0]._id, "stun");
  } finally {
    Object.assign(globalThis, previous);
  }
});

test("Keep Moving restores the original condition safely and persists undo", async () => {
  const previousGame = globalThis.game;
  const previousFromUuidSync = globalThis.fromUuidSync;
  const original = { _id: "stun1", name: "Stunned by blast", statuses: ["stunned"], flags: { custom: { source: "blast" } } };
  const effects = [structuredClone(original)];
  const actor = {
    uuid: "Actor.ally", documentName: "Actor", effects,
    async deleteEmbeddedDocuments(_type, ids) {
      for (const id of ids) effects.splice(effects.findIndex((effect) => effect._id === id), 1);
    },
    async createEmbeddedDocuments(_type, data, options) {
      assert.equal(options.keepId, true);
      effects.push(...structuredClone(data));
      return data;
    },
  };
  const flags = { rollContext: { actorUuid: "Actor.source", targetUuids: [actor.uuid] } };
  const message = {
    getFlag: (_scope, key) => key ? flags[key] : flags,
    async update(payload) { Object.assign(flags, structuredClone(payload.flags["marvel-multiverse"])); },
  };
  globalThis.game = { user: { id: "gm", isGM: true }, settings: { get: () => false } };
  globalThis.fromUuidSync = (uuid) => uuid === actor.uuid ? actor : null;
  try {
    const item = powers["keep-moving.json"];
    const applied = await applyPowerOutcomes(message, { item, eventIds: ["keep-moving-recovery"], triggers: ["action-declared"] });
    assert.equal(applied.success, true);
    assert.equal(effects.length, 0);
    effects.push({ _id: "new-stun", statuses: ["stunned"] });
    const conflict = await undoPowerOutcomes(message);
    assert.equal(conflict.success, false);
    assert.equal(conflict.issues.some((issue) => issue.code === "EVENT_UNDO_STATUS_CONFLICT"), true);
    assert.equal(flags.resolution.eventTransactions.find((entry) => entry.removedEffectIds.length).undone, false);
    effects.splice(0, 1);
    const undone = await undoPowerOutcomes(message);
    assert.equal(undone.success, true);
    assert.deepEqual(effects, [original]);
    assert.equal(flags.resolution.eventTransactions.every((entry) => entry.undone), true);
    assert.equal((await undoPowerOutcomes(message)).success, false);
  } finally {
    globalThis.game = previousGame;
    globalThis.fromUuidSync = previousFromUuidSync;
  }
});

test("legacy removal transactions without snapshots cannot claim a successful undo", async () => {
  const previousGame = globalThis.game;
  const previousFromUuidSync = globalThis.fromUuidSync;
  const flags = { resolution: { eventTransactions: [{ id: "old", outcomeType: "remove-status", targetActorUuid: "Actor.ally", removedEffectIds: ["old-effect"], undone: false }] } };
  const message = { getFlag: (_scope, key) => key ? flags[key] : flags, async update() {} };
  globalThis.game = { user: { id: "gm", isGM: true } };
  globalThis.fromUuidSync = () => ({ documentName: "Actor" });
  try {
    const result = await undoPowerOutcomes(message);
    assert.equal(result.success, false);
    assert.equal(result.issues[0].code, "EVENT_UNDO_SNAPSHOT_MISSING");
    assert.equal(flags.resolution.eventTransactions[0].undone, false);
  } finally {
    globalThis.game = previousGame;
    globalThis.fromUuidSync = previousFromUuidSync;
  }
});

test("players without message or actor permission cannot undo power outcomes", async () => {
  const previousGame = globalThis.game;
  const previousFromUuidSync = globalThis.fromUuidSync;
  const flags = { rollContext: { actorUuid: "Actor.source" }, resolution: { eventTransactions: [{ id: "transaction", undone: false }] } };
  const message = { isOwner: false, getFlag: (_scope, key) => key ? flags[key] : flags, async update() { throw new Error("unauthorized update"); } };
  globalThis.game = { user: { id: "player", isGM: false } };
  globalThis.fromUuidSync = () => ({ documentName: "Actor", isOwner: false });
  try {
    const result = await undoPowerOutcomes(message);
    assert.equal(result.success, false);
    assert.equal(result.issues[0].code, "EVENT_UNDO_PERMISSION_DENIED");
    assert.equal(flags.resolution.eventTransactions[0].undone, false);
  } finally {
    globalThis.game = previousGame;
    globalThis.fromUuidSync = previousFromUuidSync;
  }
});

test("unsupported Tactics rules remain explicit structured boundaries", () => {
  assert.equal(powers["combat-support.json"].system.tactics.oncePerBattle, true);
  assert.equal(powers["combat-support.json"].system.tactics.nextCheckMarvelDie, 1);
  assert.equal(powers["focus-fire.json"].system.tactics.edgeAgainstSelectedEnemy, true);
  assert.deepEqual(
    powers["focus-fire.json"].system.events[0].outcomes[0].duration,
    { type: "concentration" },
  );
  assert.equal(powers["rally-on-me.json"].system.tactics.focusRecoveryPerSourceRank, 5);
  assert.equal(powers["advance.json"].system.tactics.movementAction, "free");
  assert.equal(powers["operations-center.json"].system.tactics.breakConcentrationOnMovementAction, true);
});

test("all Tactics costs, events, and semantic profiles are valid", () => {
  const profiles = new Set([
    "tactics.command",
    "tactics.advance",
    "tactics.support",
    "tactics.focus-fire",
    "tactics.evade",
    "tactics.recover",
    "tactics.operations",
    "tactics.rally",
  ]);
  for (const [fileName, power] of Object.entries(powers)) {
    const validation = validatePowerEvents(power.system.events);
    assert.equal(validation.valid, true, `${fileName}: ${JSON.stringify(validation.issues)}`);
    assert.equal(/\bfocus\b/.test(power.system.cost), false, `${fileName}: normalize Focus capitalization`);
    for (const profile of Object.values(power.system.effectProfiles ?? {})) {
      assert.equal(profiles.has(profile), true, `${fileName}: ${profile}`);
    }
  }
});
