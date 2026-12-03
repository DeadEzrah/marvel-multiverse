import test from "node:test";
import assert from "node:assert/strict";

globalThis.game = {
  user: { id: "gm", isGM: true },
  settings: {
    get: () => false
  }
};

const {
  applyPowerOutcomes,
  previewPowerOutcomes,
  sweepActorTurnDefensiveEffects,
  sweepExpiredPowerEffects,
  undoPowerOutcomeTransactions,
  undoPowerOutcomes,
  validatePowerEvents
} = await import("../lib/services/power-events.mjs");

test("Untouchable Position expires at the start of the defender's next turn", async () => {
  const deleted = [];
  const effect = {
    id: "untouchable-effect",
    flags: {
      "marvel-multiverse": {
        untouchablePosition: {
          active: true,
          combatId: "combat",
          combatantId: "defender-combatant"
        }
      }
    }
  };
  const actor = {
    effects: [effect],
    async deleteEmbeddedDocuments(_type, ids) {
      deleted.push(...ids);
    }
  };
  const previousGame = globalThis.game;
  globalThis.game = {
    ...previousGame,
    actors: [actor],
    user: { id: "gm", isGM: true },
    users: { activeGM: { id: "gm" } }
  };

  try {
    const wrongTurn = await sweepActorTurnDefensiveEffects(
      { id: "combat" },
      { boundary: "start", combatantId: "other-combatant" }
    );
    const nextTurn = await sweepActorTurnDefensiveEffects(
      { id: "combat" },
      { boundary: "start", combatantId: "defender-combatant" }
    );

    assert.equal(wrongTurn.sweptCount, 0);
    assert.equal(nextTurn.sweptCount, 1);
    assert.deepEqual(deleted, ["untouchable-effect"]);
  } finally {
    globalThis.game = previousGame;
  }
});

function createMessage({ targets, damageContext = { targets: [] }, damageApplications = [] }) {
  const flags = {
    rollContext: {
      actorUuid: "Actor.source",
      itemUuid: "Item.power"
    },
    attackResolution: {
      targets
    },
    damageContext,
    damageApplications
  };

  return {
    getFlag: (_scope, key) => flags[key] ?? null
  };
}

test("unconfirmed condition and active effect creation is reported and can be retried", async () => {
  const previousGame = globalThis.game;
  const previousFromUuidSync = globalThis.fromUuidSync;
  try {
    for (const [type, response] of [["status", []], ["active-effect", [{}]]]) {
      let creationResult = response;
      const target = {
        uuid: "Actor.target", documentName: "Actor", effects: [],
        async createEmbeddedDocuments() { return creationResult; }
      };
      const source = { uuid: "Actor.source", documentName: "Actor" };
      const outcome = type === "status"
        ? { id: "outcome", type, statusId: "prone" }
        : { id: "outcome", type, effect: { name: "Test", changes: [], statuses: [] }, duration: { type: "concentration" } };
      const item = { system: { events: [{ id: "event", trigger: "action-declared", recipient: "target", outcomes: [outcome] }] } };
      const message = {
        flags: { "marvel-multiverse": { rollContext: { actorUuid: "Actor.source", targetUuids: [target.uuid] } } },
        getFlag(scope, key) { return key ? this.flags[scope][key] : this.flags[scope]; },
        async update(payload) { this.flags = structuredClone(payload.flags); }
      };
      globalThis.game = { user: { id: "gm", isGM: true }, settings: { get: () => false } };
      globalThis.fromUuidSync = (uuid) => uuid === target.uuid ? target : uuid === source.uuid ? source : null;
      let concentrationCalls = 0;
      const options = { item, triggers: ["action-declared"], startConcentration: async () => { concentrationCalls += 1; return { success: true }; } };
      const failed = await applyPowerOutcomes(message, options);
      assert.equal(failed.success, false, type);
      assert.equal(failed.applied.length, 0, type);
      assert.equal(failed.issues.some((issue) => issue.code === "EVENT_OUTCOME_APPLY_FAILED" && issue.reason === "effect-creation-unconfirmed"), true, type);
      assert.equal(message.flags["marvel-multiverse"].resolution, undefined, type);
      assert.equal(concentrationCalls, 0, type);
      creationResult = [{ id: "effect-created" }];
      const retried = await applyPowerOutcomes(message, options);
      assert.equal(retried.applied.length, 1, type);
      assert.deepEqual(retried.applied[0].createdEffectIds, ["effect-created"], type);
      assert.equal(concentrationCalls, type === "active-effect" ? 1 : 0, type);
    }
  } finally {
    globalThis.game = previousGame;
    globalThis.fromUuidSync = previousFromUuidSync;
  }
});

test("power outcome application rolls back only new outcomes when concentration fails", async () => {
  const previousFromUuidSync = globalThis.fromUuidSync;
  const effects = new Map([["old", { id: "old" }]]);
  const actor = {
    uuid: "Actor.source", documentName: "Actor", effects,
    async createEmbeddedDocuments() { const effect = { id: "created" }; effects.set(effect.id, effect); return [effect]; },
    async deleteEmbeddedDocuments(_type, ids) { for (const id of ids) effects.delete(id); }
  };
  const item = { system: { events: [{
    id: "event", trigger: "action-declared", recipient: "source",
    outcomes: [{ id: "effect", type: "active-effect", effect: { name: "Test", changes: [], statuses: [] }, duration: { type: "concentration" } }]
  }] } };
  const message = {
    flags: { "marvel-multiverse": {
      rollContext: { actorUuid: actor.uuid },
      resolution: { eventTransactions: [{
        id: "old-transaction", targetActorUuid: actor.uuid, createdEffectIds: ["old"], duration: { type: "concentration" }, undone: false
      }] }
    } },
    getFlag(scope, key) { return key ? this.flags[scope][key] : this.flags[scope]; },
    async update(payload) { this.flags = structuredClone(payload.flags); }
  };
  globalThis.fromUuidSync = (uuid) => uuid === actor.uuid ? actor : null;
  try {
    const result = await applyPowerOutcomes(message, {
      item, triggers: ["action-declared"],
      startConcentration: async () => ({ success: false, issues: [{ code: "OLD_CLEANUP_FAILED", message: "Previous effect remains." }] })
    });
    assert.equal(result.success, false);
    assert.equal(result.applied.length, 0);
    assert.equal(result.issues.some((issue) => issue.code === "EVENT_CONCENTRATION_START_FAILED"), true);
    assert.equal(result.issues.some((issue) => issue.code === "OLD_CLEANUP_FAILED"), true);
    const transactions = message.flags["marvel-multiverse"].resolution.eventTransactions;
    assert.equal(transactions[0].undone, false);
    assert.equal(transactions[1].undone, true);
    assert.deepEqual([...effects.keys()], ["old"]);
    actor.deleteEmbeddedDocuments = undefined;
    const rollbackFailed = await applyPowerOutcomes(message, {
      item, triggers: ["action-declared"],
      startConcentration: async () => ({ success: false, issues: [] })
    });
    assert.equal(rollbackFailed.success, false);
    assert.equal(rollbackFailed.issues.some((issue) => issue.code === "EVENT_CONCENTRATION_ROLLBACK_FAILED"), true);
    assert.equal(message.flags["marvel-multiverse"].resolution.eventTransactions.at(-1).undone, false);
  } finally {
    globalThis.fromUuidSync = previousFromUuidSync;
  }
});

test("source outcomes appear once regardless of target count", () => {
  const item = {
    system: {
      events: [{
        id: "source-prone",
        trigger: "target-fantastic-hit",
        recipient: "source",
        outcomes: [{
          id: "apply-source-prone",
          type: "status",
          statusId: "prone"
        }]
      }]
    }
  };
  const message = createMessage({
    targets: [
      { uuid: "Actor.target-1", actorUuid: "Actor.target-1", name: "Target 1", outcome: "fantastic-hit" },
      { uuid: "Actor.target-2", actorUuid: "Actor.target-2", name: "Target 2", outcome: "fantastic-hit" }
    ]
  });

  const preview = previewPowerOutcomes(message, {
    item,
    triggers: ["target-fantastic-hit"],
    sourceName: "Source"
  });

  assert.equal(preview.targets.length, 1);
  assert.equal(preview.targets[0].targetUuid, null);
  assert.equal(preview.targets[0].name, "Source");
  assert.equal(preview.targets[0].outcomes.length, 1);
});

test("target utility outcomes resolve actors from roll-context target UUIDs", () => {
  const originalFromUuidSync = globalThis.fromUuidSync;
  globalThis.fromUuidSync = (uuid) => uuid === "Actor.target"
    ? { uuid, name: "Reaction Target", documentName: "Actor" }
    : null;
  const item = {
    system: {
      events: [{
        id: "utility-target-damage",
        trigger: "action-declared",
        recipient: "target",
        outcomes: [{
          id: "damage-target",
          type: "damage",
          amount: 5
        }]
      }]
    }
  };
  const message = {
    getFlag: (_scope, key) => key === "rollContext"
      ? { actorUuid: "Actor.source", itemUuid: "Item.power", targetUuids: ["Actor.target"] }
      : null
  };

  try {
    const preview = previewPowerOutcomes(message, {
      item,
      triggers: ["action-declared"]
    });

    assert.equal(preview.targets.length, 1);
    assert.equal(preview.targets[0].targetUuid, "Actor.target");
    assert.equal(preview.targets[0].name, "Reaction Target");
  } finally {
    globalThis.fromUuidSync = originalFromUuidSync;
  }
});

test("fixed-TN action results drive source success events", () => {
  const originalFromUuidSync = globalThis.fromUuidSync;
  const target = { uuid: "Actor.patient", name: "Patient", documentName: "Actor" };
  globalThis.fromUuidSync = (uuid) => uuid === target.uuid ? target : null;
  const item = {
    system: {
      events: [{
        id: "cure-success",
        trigger: "source-success",
        recipient: "target",
        outcomes: [{
          id: "remove-poison",
          type: "remove-status",
          statusId: "poisoned"
        }]
      }]
    }
  };
  const flags = {
    rollContext: {
      actorUuid: "Actor.healer",
      itemUuid: "Item.cure-all",
      targetUuids: [target.uuid],
      isFantastic: false
    },
    actionRoll: {
      request: {
        targets: [{ actorUuid: target.uuid, name: target.name }]
      },
      result: {
        outcome: "success",
        targetResults: []
      }
    }
  };
  const message = {
    getFlag: (_scope, key) => flags[key] ?? null
  };

  try {
    const preview = previewPowerOutcomes(message, {
      item,
      triggers: ["source-success"]
    });

    assert.equal(preview.targets.length, 1);
    assert.equal(preview.targets[0].targetUuid, target.uuid);
    assert.equal(preview.targets[0].outcomes[0].eventId, "cure-success");
  } finally {
    globalThis.fromUuidSync = originalFromUuidSync;
  }
});

test("source-only fixed-TN checks drive success events without a target", () => {
  const item = {
    system: {
      events: [{
        id: "translation-understood",
        trigger: "source-success",
        recipient: "source",
        outcomes: [{ id: "record-language", type: "manual", label: "Record the language." }],
      }],
    },
  };
  const message = {
    getFlag: (_scope, key) => ({
      rollContext: { actorUuid: "Actor.translator", itemUuid: "Item.translation" },
      actionRoll: {
        request: { targets: [] },
        result: { outcome: "success", targetResults: [] },
      },
    })[key] ?? null,
  };

  const result = previewPowerOutcomes(message, { item, triggers: ["source-success"] });

  assert.equal(result.targets.length, 1);
  assert.equal(result.targets[0].outcomes[0].eventId, "translation-understood");
});

test("resource formulas can use the activation Focus spend", async () => {
  const originalGame = globalThis.game;
  const originalFoundry = globalThis.foundry;
  const originalFromUuidSync = globalThis.fromUuidSync;
  const originalRoll = globalThis.Roll;
  const target = {
    uuid: "Actor.patient",
    documentName: "Actor",
    system: { focus: { value: 2, max: 20 } },
    getRollData() {
      return this.system;
    },
    async update(changes) {
      this.system.focus.value = changes["system.focus.value"];
    }
  };
  const item = {
    uuid: "Item.soothing-touch",
    system: {
      events: [{
        id: "restore-focus",
        trigger: "action-declared",
        recipient: "target",
        outcomes: [{
          id: "restore-spent-focus",
          type: "resource-change",
          resource: "focus",
          formula: "@powerEvent.focusSpent"
        }]
      }]
    }
  };
  const flags = {
    rollContext: {
      actorUuid: "Actor.healer",
      itemUuid: item.uuid,
      targetUuids: [target.uuid]
    },
    actionFocus: {
      amount: 14
    }
  };
  const message = {
    uuid: "ChatMessage.soothing-touch",
    getFlag: (_scope, key) => flags[key] ?? null,
    async update() {}
  };
  globalThis.game = {
    ...originalGame,
    user: { id: "gm", isGM: true },
    users: { activeGM: { id: "gm" } },
    settings: {
      get: (_scope, key) => key === "enableExperimentalPowerOutcomes"
    }
  };
  globalThis.foundry = {
    utils: {
      getProperty: (object, path) => path.split(".").reduce((value, key) => value?.[key], object)
    }
  };
  globalThis.fromUuidSync = (uuid) => {
    if (uuid === target.uuid) return target;
    if (uuid === item.uuid) return item;
    return null;
  };
  globalThis.Roll = class {
    constructor(formula, data) {
      this.formula = formula;
      this.data = data;
    }
    async evaluate() {
      this.total = this.data.powerEvent.focusSpent;
      return this;
    }
  };

  try {
    const result = await applyPowerOutcomes(message, {
      item,
      eventIds: ["restore-focus"],
      triggers: ["action-declared"]
    });

    assert.equal(result.success, true);
    assert.equal(target.system.focus.value, 16);
  } finally {
    globalThis.game = originalGame;
    globalThis.foundry = originalFoundry;
    globalThis.fromUuidSync = originalFromUuidSync;
    globalThis.Roll = originalRoll;
  }
});

test("status removal supports Foundry Set status collections", async () => {
  const originalGame = globalThis.game;
  const originalFromUuidSync = globalThis.fromUuidSync;
  const deleted = [];
  const target = {
    uuid: "Actor.patient",
    documentName: "Actor",
    effects: {
      contents: [{
        id: "poisoned-effect",
        statuses: new Set(["poisoned"])
      }]
    },
    async deleteEmbeddedDocuments(_type, ids) {
      deleted.push(...ids);
    }
  };
  const item = {
    uuid: "Item.cure-all",
    system: {
      events: [{
        id: "remove-poison",
        trigger: "action-declared",
        recipient: "target",
        outcomes: [{
          id: "remove-poisoned",
          type: "remove-status",
          statusId: "poisoned"
        }]
      }]
    }
  };
  const flags = {
    rollContext: {
      actorUuid: "Actor.healer",
      itemUuid: item.uuid,
      targetUuids: [target.uuid]
    }
  };
  const message = {
    uuid: "ChatMessage.cure-all",
    getFlag: (_scope, key) => flags[key] ?? null,
    async update() {}
  };
  globalThis.game = {
    ...originalGame,
    user: { id: "gm", isGM: true },
    users: { activeGM: { id: "gm" } }
  };
  globalThis.fromUuidSync = (uuid) => {
    if (uuid === target.uuid) return target;
    if (uuid === item.uuid) return item;
    return null;
  };

  try {
    const result = await applyPowerOutcomes(message, {
      item,
      eventIds: ["remove-poison"],
      triggers: ["action-declared"]
    });

    assert.equal(result.success, true);
    assert.deepEqual(deleted, ["poisoned-effect"]);
  } finally {
    globalThis.game = originalGame;
    globalThis.fromUuidSync = originalFromUuidSync;
  }
});

test("self-and-target outcomes include source and the hit target", () => {
  const item = {
    system: {
      events: [{
        id: "both-prone",
        trigger: "target-hit",
        recipient: "self-and-target",
        outcomes: [{
          id: "apply-both-prone",
          type: "status",
          statusId: "prone"
        }]
      }]
    }
  };
  const message = createMessage({
    targets: [
      { uuid: "Actor.target", actorUuid: "Actor.target", name: "Target", outcome: "hit" }
    ]
  });

  const preview = previewPowerOutcomes(message, {
    item,
    triggers: ["target-hit"],
    sourceName: "Source"
  });

  assert.deepEqual(
    preview.targets.map((entry) => entry.targetUuid),
    [null, "Actor.target"]
  );
  assert.equal(preview.targets[0].outcomes[0].recipientRole, "self-and-target");
  assert.equal(preview.targets[1].outcomes[0].recipientRole, "self-and-target");
});

test("after-roll source reminders appear after a hit or miss", () => {
  const item = {
    system: {
      events: [{
        id: "regain-reaction",
        trigger: "after-roll",
        recipient: "source",
        outcomes: [{
          id: "regain-reaction-reminder",
          type: "manual",
          label: "Regain the reaction spent on this attack."
        }]
      }]
    }
  };
  const message = createMessage({
    targets: [{
      uuid: "Actor.target",
      actorUuid: "Actor.target",
      name: "Target",
      outcome: "miss"
    }]
  });

  const preview = previewPowerOutcomes(message, {
    item,
    triggers: ["after-roll"],
    sourceName: "Source"
  });

  assert.equal(preview.targets.length, 1);
  assert.equal(preview.targets[0].targetUuid, null);
  assert.equal(preview.targets[0].outcomes[0].outcome.label, "Regain the reaction spent on this attack.");
});

test("damage-gated conditions require positive matching damage and any declared hit requirement", () => {
  const fantasticDamageItem = {
    system: {
      events: [{
        id: "fantastic-health-stun",
        trigger: "health-damage-applied",
        recipient: "target",
        requirements: [{
          type: "target-fantastic-hit"
        }],
        outcomes: [{
          id: "apply-stunned",
          type: "status",
          statusId: "stunned"
        }]
      }]
    }
  };
  const anyDamageItem = {
    system: {
      events: [{
        id: "health-stun",
        trigger: "health-damage-applied",
        recipient: "target",
        outcomes: [{
          id: "apply-stunned",
          type: "status",
          statusId: "stunned"
        }]
      }]
    }
  };
  const createDamageMessage = ({ outcome, finalDamage, previousValue = 10, newValue = previousValue - finalDamage }) => createMessage({
    targets: [{
      uuid: "Token.target",
      actor: { uuid: "Actor.target", name: "Target" },
      outcome
    }],
    damageContext: {
      damageType: "health",
      targets: [{
        targetUuid: "Token.target",
        finalDamage
      }]
    },
    damageApplications: [{
      undone: false,
      targets: [{
        targetUuid: "Token.target",
        actorUuid: "Actor.target",
        appliedDamage: finalDamage,
        previousValue,
        newValue
      }]
    }]
  });

  const fantasticDamage = previewPowerOutcomes(
    createDamageMessage({ outcome: "fantastic-hit", finalDamage: 1 }),
    { item: fantasticDamageItem, triggers: ["health-damage-applied"] }
  );
  const zeroDamage = previewPowerOutcomes(
    createDamageMessage({ outcome: "fantastic-hit", finalDamage: 0 }),
    { item: fantasticDamageItem, triggers: ["health-damage-applied"] }
  );
  const ordinaryDamage = previewPowerOutcomes(
    createDamageMessage({ outcome: "hit", finalDamage: 1 }),
    { item: fantasticDamageItem, triggers: ["health-damage-applied"] }
  );
  const noResourceLoss = previewPowerOutcomes(
    createDamageMessage({ outcome: "fantastic-hit", finalDamage: 1, previousValue: 0, newValue: 0 }),
    { item: fantasticDamageItem, triggers: ["health-damage-applied"] }
  );
  const headshotDamage = previewPowerOutcomes(
    createDamageMessage({ outcome: "hit", finalDamage: 1 }),
    { item: anyDamageItem, triggers: ["health-damage-applied"] }
  );

  assert.equal(fantasticDamage.targets.length, 1);
  assert.equal(zeroDamage.targets.length, 0);
  assert.equal(ordinaryDamage.targets.length, 0);
  assert.equal(noResourceLoss.targets.length, 0);
  assert.equal(headshotDamage.targets.length, 1);
});

test("resource changes accept actor-data formulas", () => {
  const validation = validatePowerEvents([{
    id: "regain-focus",
    trigger: "action-declared",
    recipient: "source",
    outcomes: [{
      id: "restore-focus",
      type: "resource-change",
      resource: "focus",
      formula: "@vig.value"
    }]
  }]);

  assert.equal(validation.valid, true);
  assert.deepEqual(validation.issues, []);
});

test("undo without a transaction id reverses every applied target outcome", async () => {
  const transactions = [
    {
      id: "target-a",
      targetActorUuid: "Actor.target-a",
      createdEffectIds: ["effect-a"],
      undone: false
    },
    {
      id: "target-b",
      targetActorUuid: "Actor.target-b",
      createdEffectIds: ["effect-b"],
      undone: false
    }
  ];
  const deleted = [];
  const actors = new Map([
    ["Actor.target-a", {
      documentName: "Actor",
      deleteEmbeddedDocuments: async (_type, ids) => deleted.push(...ids)
    }],
    ["Actor.target-b", {
      documentName: "Actor",
      deleteEmbeddedDocuments: async (_type, ids) => deleted.push(...ids)
    }]
  ]);
  const originalFromUuidSync = globalThis.fromUuidSync;
  globalThis.fromUuidSync = (uuid) => actors.get(uuid) ?? null;
  const scopeFlags = { resolution: { eventTransactions: transactions } };
  let persistedFlags;
  const message = {
    getFlag: (_scope, key) => key ? scopeFlags[key] : scopeFlags,
    update: async (payload) => { persistedFlags = structuredClone(payload.flags["marvel-multiverse"]); }
  };

  try {
    const result = await undoPowerOutcomes(message);

    assert.equal(result.success, true);
    assert.equal(result.transactions.length, 2);
    assert.deepEqual(deleted.sort(), ["effect-a", "effect-b"]);
    assert.equal(transactions.every((entry) => !entry.undone), true);
    assert.equal(persistedFlags.resolution.eventTransactions.every((entry) => entry.undone), true);
  } finally {
    globalThis.fromUuidSync = originalFromUuidSync;
  }
});

test("undo keeps created effects pending when the recipient or deletion API is unavailable", async () => {
  const previousFromUuidSync = globalThis.fromUuidSync;
  const effects = [{ id: "effect-a" }];
  const actor = { documentName: "Actor", effects };
  let recipient = null;
  const message = {
    flags: { "marvel-multiverse": { resolution: { eventTransactions: [{
      id: "pending-effect", targetActorUuid: "Actor.target", createdEffectIds: ["effect-a"], undone: false
    }] } } },
    getFlag(scope, key) { return key ? this.flags[scope][key] : this.flags[scope]; },
    async update(payload) { this.flags = structuredClone(payload.flags); }
  };
  globalThis.fromUuidSync = () => recipient;
  try {
    for (const available of [null, actor]) {
      recipient = available;
      const result = await undoPowerOutcomes(message);
      assert.equal(result.success, false);
      assert.equal(result.issues[0].code, "EVENT_UNDO_RECIPIENT_UNAVAILABLE");
      assert.equal(message.flags["marvel-multiverse"].resolution.eventTransactions[0].undone, false);
    }
    actor.deleteEmbeddedDocuments = async () => {};
    let failed = await undoPowerOutcomes(message);
    assert.equal(failed.issues[0].code, "EVENT_UNDO_EFFECT_CLEANUP_FAILED");
    assert.equal(message.flags["marvel-multiverse"].resolution.eventTransactions[0].undone, false);
    actor.deleteEmbeddedDocuments = async () => { throw new Error("Permission denied"); };
    failed = await undoPowerOutcomes(message);
    assert.equal(failed.issues[0].code, "EVENT_UNDO_EFFECT_CLEANUP_FAILED");
    assert.equal(message.flags["marvel-multiverse"].resolution.eventTransactions[0].undone, false);
    actor.deleteEmbeddedDocuments = async (_type, ids) => {
      for (const id of ids) effects.splice(effects.findIndex((effect) => effect.id === id), 1);
    };
    const retried = await undoPowerOutcomes(message);
    assert.equal(retried.success, true);
    assert.equal(effects.length, 0);
    assert.equal(message.flags["marvel-multiverse"].resolution.eventTransactions[0].undone, true);
  } finally {
    globalThis.fromUuidSync = previousFromUuidSync;
  }
});

test("lifecycle cleanup retries partially deleted effect transactions", async () => {
  const previousFromUuidSync = globalThis.fromUuidSync;
  const effects = new Map([["first", { id: "first" }], ["second", { id: "second" }]]);
  const actor = {
    documentName: "Actor", effects,
    async deleteEmbeddedDocuments(_type, ids) { effects.delete(ids[0]); }
  };
  const message = {
    flags: { "marvel-multiverse": { resolution: { eventTransactions: [{
      id: "linked", targetActorUuid: "Actor.target", createdEffectIds: ["first", "second"],
      duration: { type: "concentration" }, undone: false
    }] } } },
    getFlag(scope, key) { return key ? this.flags[scope][key] : this.flags[scope]; },
    async update(payload) { this.flags = structuredClone(payload.flags); }
  };
  globalThis.fromUuidSync = () => actor;
  try {
    const failed = await undoPowerOutcomeTransactions(message, { durationType: "concentration" });
    assert.equal(failed.issues[0].code, "EVENT_UNDO_EFFECT_CLEANUP_FAILED");
    assert.equal(message.flags["marvel-multiverse"].resolution.eventTransactions[0].undone, false);
    assert.deepEqual([...effects.keys()], ["second"]);
    const retried = await undoPowerOutcomeTransactions(message, { durationType: "concentration" });
    assert.equal(retried.success, true);
    assert.equal(effects.size, 0);
    assert.equal(message.flags["marvel-multiverse"].resolution.eventTransactions[0].undone, true);
  } finally {
    globalThis.fromUuidSync = previousFromUuidSync;
  }
});

test("resource and token snapshot undo reports failures and retries without losing transactions", async () => {
  const previous = { fromUuidSync: globalThis.fromUuidSync, foundry: globalThis.foundry };
  const cases = [
    { snapshot: { kind: "resource", actorUuid: "Actor.target", path: "system.focus.value", previousValue: 9 }, document: { documentName: "Actor", system: { focus: { value: 3 } } } },
    { snapshot: { kind: "token-position", tokenUuid: "Scene.test.Token.target", previousX: 10, previousY: 20 }, document: { x: 30, y: 40 } },
    { snapshot: { kind: "token-size", tokenUuid: "Scene.test.Token.target", previousWidth: 1, previousHeight: 2 }, document: { width: 3, height: 4 } }
  ];
  globalThis.foundry = { utils: { getProperty: (object, path) => path.split(".").reduce((value, key) => value?.[key], object) } };
  try {
    for (const { snapshot, document } of cases) {
      let available = null;
      globalThis.fromUuidSync = () => available;
      const message = {
        flags: { "marvel-multiverse": { resolution: { eventTransactions: [{
          id: "snapshot", restoreState: snapshot, duration: { type: "concentration" }, undone: false
        }] } } },
        getFlag(scope, key) { return key ? this.flags[scope][key] : this.flags[scope]; },
        async update(payload) { this.flags = structuredClone(payload.flags); }
      };
      for (const mode of ["missing", "unsupported", "throws", "no-op"]) {
        available = mode === "missing" ? null : document;
        if (mode === "unsupported") delete document.update;
        if (mode === "throws") document.update = async () => { throw new Error("Permission denied"); };
        if (mode === "no-op") document.update = async () => {};
        const result = await undoPowerOutcomeTransactions(message, { durationType: "concentration" });
        assert.equal(result.issues[0].code, "EVENT_UNDO_SNAPSHOT_RESTORE_FAILED", `${snapshot.kind}: ${mode}`);
        assert.equal(message.flags["marvel-multiverse"].resolution.eventTransactions[0].undone, false);
      }
      document.update = async (changes) => {
        for (const [path, value] of Object.entries(changes)) {
          if (path === "system.focus.value") document.system.focus.value = value;
          else document[path] = value;
        }
      };
      const result = await undoPowerOutcomes(message);
      assert.equal(result.success, true, snapshot.kind);
      assert.equal(message.flags["marvel-multiverse"].resolution.eventTransactions[0].undone, true);
    }
    const invalid = {
      flags: { "marvel-multiverse": { resolution: { eventTransactions: [{
        id: "invalid", restoreState: { kind: "resource", actorUuid: "Actor.target", path: "system.other", previousValue: 3 }, undone: false
      }] } } },
      getFlag(scope, key) { return key ? this.flags[scope][key] : this.flags[scope]; },
      async update(payload) { this.flags = structuredClone(payload.flags); }
    };
    const failed = await undoPowerOutcomes(invalid);
    assert.equal(failed.issues[0].code, "EVENT_UNDO_SNAPSHOT_RESTORE_FAILED");
    assert.equal(invalid.flags["marvel-multiverse"].resolution.eventTransactions[0].undone, false);
  } finally {
    Object.assign(globalThis, previous);
  }
});

test("concurrent duration sweeps delete an expired effect only once", async () => {
  const transaction = {
    id: "timed-status",
    targetActorUuid: "Actor.target",
    createdEffectIds: ["effect-a"],
    duration: { type: "rounds", value: 1 },
    expiration: { combatId: "combat", round: 1 },
    undone: false
  };
  const deleted = [];
  const actor = {
    documentName: "Actor",
    effects: new Map([["effect-a", { id: "effect-a" }]]),
    deleteEmbeddedDocuments: async (_type, ids) => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      deleted.push(...ids);
      for (const id of ids) actor.effects.delete(id);
    }
  };
  const message = {
    flags: { "marvel-multiverse": { resolution: { eventTransactions: [transaction] } } },
    getFlag(scope, key) { return key ? this.flags[scope][key] : this.flags[scope]; },
    async update(payload) { this.flags = structuredClone(payload.flags); }
  };
  const originalGame = globalThis.game;
  const originalFromUuidSync = globalThis.fromUuidSync;
  globalThis.game = {
    ...originalGame,
    messages: [message],
    actors: [],
    user: { id: "gm", isGM: true },
    users: { activeGM: { id: "gm" } }
  };
  globalThis.fromUuidSync = (uuid) => uuid === "Actor.target" ? actor : null;

  try {
    const results = await Promise.all([
      sweepExpiredPowerEffects({ id: "combat", round: 2 }),
      sweepExpiredPowerEffects({ id: "combat", round: 2 }, { boundary: "start", combatantId: "target" })
    ]);

    assert.deepEqual(deleted, ["effect-a"]);
    assert.equal(transaction.undone, false);
    assert.equal(message.flags["marvel-multiverse"].resolution.eventTransactions[0].undone, true);
    assert.equal(results[0].sweptCount + results[1].sweptCount, 1);
  } finally {
    globalThis.game = originalGame;
    globalThis.fromUuidSync = originalFromUuidSync;
  }
});

test("duration sweeps close stale transactions whose effects are already gone", async () => {
  const transaction = {
    id: "stale-status",
    targetActorUuid: "Actor.target",
    createdEffectIds: ["missing-effect"],
    duration: { type: "rounds", value: 1 },
    expiration: { combatId: "combat", round: 1 },
    undone: false
  };
  let deleteCalls = 0;
  const actor = {
    documentName: "Actor",
    effects: new Map(),
    deleteEmbeddedDocuments: async () => {
      deleteCalls += 1;
    }
  };
  const message = {
    flags: { "marvel-multiverse": { resolution: { eventTransactions: [transaction] } } },
    getFlag(scope, key) { return key ? this.flags[scope][key] : this.flags[scope]; },
    async update(payload) { this.flags = structuredClone(payload.flags); }
  };
  const originalGame = globalThis.game;
  const originalFromUuidSync = globalThis.fromUuidSync;
  globalThis.game = {
    ...originalGame,
    messages: [message],
    actors: [],
    user: { id: "gm", isGM: true },
    users: { activeGM: { id: "gm" } }
  };
  globalThis.fromUuidSync = (uuid) => uuid === "Actor.target" ? actor : null;

  try {
    const result = await sweepExpiredPowerEffects({ id: "combat", round: 2 });

    assert.equal(result.sweptCount, 1);
    assert.equal(deleteCalls, 0);
    assert.equal(transaction.undone, false);
    assert.equal(message.flags["marvel-multiverse"].resolution.eventTransactions[0].undone, true);
  } finally {
    globalThis.game = originalGame;
    globalThis.fromUuidSync = originalFromUuidSync;
  }
});

test("default stacking skips a status the target already has", async () => {
  const originalGame = globalThis.game;
  const originalFromUuidSync = globalThis.fromUuidSync;
  const created = [];
  const stunnedTarget = {
    uuid: "Actor.already-stunned",
    documentName: "Actor",
    effects: [{ id: "existing-stun", statuses: new Set(["stunned"]) }],
    async createEmbeddedDocuments(_type, data) {
      created.push(...data);
      return data.map((entry, index) => ({ ...entry, id: `created-${index}` }));
    }
  };
  const freshTarget = {
    uuid: "Actor.fresh",
    documentName: "Actor",
    statuses: new Set(),
    effects: [],
    async createEmbeddedDocuments(_type, data) {
      created.push(...data);
      return data.map((entry, index) => ({ ...entry, id: `created-fresh-${index}` }));
    }
  };
  const item = {
    uuid: "Item.stunning-blow",
    system: {
      events: [{
        id: "stun-on-hit",
        trigger: "target-hit",
        recipient: "target",
        outcomes: [{
          id: "apply-stunned",
          type: "status",
          statusId: "stunned"
        }]
      }]
    }
  };
  const flags = {
    rollContext: {
      actorUuid: "Actor.attacker",
      itemUuid: item.uuid
    },
    attackResolution: {
      targets: [
        { uuid: stunnedTarget.uuid, actorUuid: stunnedTarget.uuid, name: "Already Stunned", outcome: "hit" },
        { uuid: freshTarget.uuid, actorUuid: freshTarget.uuid, name: "Fresh", outcome: "hit" }
      ]
    }
  };
  const message = {
    uuid: "ChatMessage.stunning-blow",
    getFlag: (_scope, key) => flags[key] ?? null,
    async update() {}
  };
  globalThis.game = {
    ...originalGame,
    user: { id: "gm", isGM: true },
    users: { activeGM: { id: "gm" } }
  };
  globalThis.fromUuidSync = (uuid) => {
    if (uuid === stunnedTarget.uuid) return stunnedTarget;
    if (uuid === freshTarget.uuid) return freshTarget;
    if (uuid === item.uuid) return item;
    return null;
  };

  try {
    const result = await applyPowerOutcomes(message, {
      item,
      eventIds: ["stun-on-hit"],
      triggers: ["target-hit"]
    });

    assert.equal(result.success, true);
    // Only the target without the status receives a new effect; the duplicate is skipped.
    assert.equal(created.length, 1);
    assert.equal(created[0].statuses.includes("stunned"), true);
  } finally {
    globalThis.game = originalGame;
    globalThis.fromUuidSync = originalFromUuidSync;
  }
});
