import test from "node:test";
import assert from "node:assert/strict";

const { updateChatMessageFlags } = await import("../lib/chat-message-state.mjs");
const { undoMessageDamage } = await import("../lib/damage-application.mjs");

test("damage undo persists a new ledger without mutating document flags before update", async () => {
  const previousGame = globalThis.game;
  const previousFromUuidSync = globalThis.fromUuidSync;
  const previousFoundry = globalThis.foundry;
  const previousHooks = globalThis.Hooks;
  const actor = {
    documentName: "Actor",
    uuid: "Actor.target",
    system: { health: { value: 72 } },
    update: async (data) => { actor.system.health.value = data.system.health.value; }
  };
  globalThis.game = { user: { id: "gm", isGM: true } };
  globalThis.fromUuidSync = () => actor;
  globalThis.foundry = { utils: { getProperty: (object, path) => path.split(".").reduce((value, key) => value?.[key], object) } };
  globalThis.Hooks = { callAll: () => {} };
  const transactions = [{
    id: "damage-test",
    undone: false,
    targets: [{ targetUuid: actor.uuid, resourcePath: "system.health.value", previousValue: 100, newValue: 72 }]
  }];
  const scopeFlags = { damageApplications: transactions };
  let persistedFlags;
  const message = {
    getFlag: (_scope, key) => key ? scopeFlags[key] : scopeFlags,
    update: async (payload) => { persistedFlags = structuredClone(payload.flags["marvel-multiverse"]); }
  };
  try {
    const result = await undoMessageDamage(message);
    assert.equal(result.success, true);
    assert.equal(actor.system.health.value, 100);
    assert.equal(transactions[0].undone, false);
    assert.equal(persistedFlags.damageApplications[0].undone, true);
  } finally {
    globalThis.game = previousGame;
    globalThis.fromUuidSync = previousFromUuidSync;
    globalThis.foundry = previousFoundry;
    globalThis.Hooks = previousHooks;
  }
});

test("concurrent updates preserve sibling resolution fields", async () => {
  const message = {
    flags: { "marvel-multiverse": {} },
    getFlag(scope, key) {
      return this.flags?.[scope]?.[key];
    },
    async update(payload) {
      await new Promise((resolve) => setTimeout(resolve, 5));
      this.flags = structuredClone(payload.flags);
      return this;
    }
  };

  await Promise.all([
    updateChatMessageFlags(message, {
      "marvel-multiverse": {
        resolution: {
          evaluatedEvents: [{ eventId: "fantastic-reminder" }]
        }
      }
    }),
    updateChatMessageFlags(message, {
      "marvel-multiverse": {
        resolution: {
          damageTransactions: [{ id: "damage-transaction" }]
        }
      }
    })
  ]);

  assert.deepEqual(
    message.flags["marvel-multiverse"].resolution.evaluatedEvents,
    [{ eventId: "fantastic-reminder" }]
  );
  assert.deepEqual(
    message.flags["marvel-multiverse"].resolution.damageTransactions,
    [{ id: "damage-transaction" }]
  );
});
