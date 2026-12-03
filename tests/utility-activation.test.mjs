import test from "node:test";
import assert from "node:assert/strict";

const {
  activateUtilityPower,
  resolveConcentrationStatusActorUuids,
  resolveLatestDamageReactionContext,
  resolveUtilityTargetLimits,
  resolveUtilityFocusAmount
} = await import("../lib/services/utility-activation.mjs");
const { resolveReactionAllowance, resolveReactionTarget } = await import("../lib/services/reaction-context.mjs");

test("actor-only reaction targets are wrapped for action targeting", () => {
  const previousFromUuidSync = globalThis.fromUuidSync;
  const actor = { uuid: "Actor.attacker", name: "Attacker", documentName: "Actor" };
  globalThis.fromUuidSync = () => actor;
  try {
    const target = resolveReactionTarget({ targetActorUuid: actor.uuid });
    assert.equal(target.actor, actor);
    assert.equal(target.raw.actor, actor);
  } finally {
    globalThis.fromUuidSync = previousFromUuidSync;
  }
});

test("utility concentration statuses resolve direct Actor targets", () => {
  const source = { uuid: "Actor.source", documentName: "Actor" };
  const target = { uuid: "Actor.target", documentName: "Actor" };
  const wrapped = { actor: { uuid: "Actor.wrapped" } };

  assert.deepEqual(
    resolveConcentrationStatusActorUuids(source, [target, wrapped], true),
    ["Actor.source", "Actor.target", "Actor.wrapped"],
  );
});

test("required utility targets use a minimum of one without an explicit targeting block", () => {
  const limits = resolveUtilityTargetLimits({
    system: {
      activation: {
        mode: "utility",
        target: "required",
        maxTargets: 1
      }
    }
  }, {});

  assert.equal(limits.minimum, 1);
  assert.equal(limits.maximum, 1);
});

test("explicit target maximum takes precedence over an unavailable ability cap", () => {
  const limits = resolveUtilityTargetLimits({
    system: { activation: { target: "required", maxTargets: 2, maxTargetsAbility: "vig.value" } }
  }, {});
  assert.equal(limits.maximum, 2);
  assert.equal(limits.invalidAbilityMaximum, false);
});

test("variable utility Focus accepts a selected amount within actor limits", async () => {
  const source = {
    name: "Do This All Day",
    system: {
      cost: "5 or more Focus"
    }
  };
  const actor = {
    system: {
      focus: {
        value: 12
      }
    }
  };

  assert.deepEqual(
    await resolveUtilityFocusAmount(source, actor, 7),
    { success: true, amount: 7 }
  );
});

test("variable utility Focus rejects values outside the allowed range", async () => {
  const source = {
    name: "Do This All Day",
    system: {
      cost: "5 or more Focus"
    }
  };
  const actor = {
    system: {
      focus: {
        value: 12
      }
    }
  };

  assert.deepEqual(
    await resolveUtilityFocusAmount(source, actor, 4),
    { success: false, reason: "invalid-focus-amount" }
  );
  assert.deepEqual(
    await resolveUtilityFocusAmount(source, actor, 13),
    { success: false, reason: "invalid-focus-amount" }
  );
});

test("utility activation rechecks captured targets after Focus selection", async () => {
  const previous = { game: globalThis.game, foundry: globalThis.foundry, canvas: globalThis.canvas, CONFIG: globalThis.CONFIG, ui: globalThis.ui, fromUuidSync: globalThis.fromUuidSync, ChatMessage: globalThis.ChatMessage };
  try {
    for (const change of ["deleted", "replaced", "actor", "document-actor", "range", "sight", "prerequisite", "disposition", "cap", "retarget", "unchanged"]) {
      const actor = {
        uuid: "Actor.source", isOwner: true, effects: [],
        system: { focus: { value: 20 }, abilities: { vig: { value: 2 } } },
        async update(changes) { this.system.focus.value = changes.system.focus.value; },
      };
      const targetActor = { uuid: "Actor.target", statuses: new Set(["prone"]) };
      const sourceToken = { x: 0, y: 0, width: 1, height: 1, actor, disposition: 1 };
      const document = { uuid: "Scene.test.Token.target", documentName: "Token", x: 100, y: 0, width: 1, height: 1, actor: targetActor, disposition: 1 };
      const target = { document, actor: targetActor };
      const source = {
        name: "Test utility", system: {
          cost: "5 or more Focus",
          activation: { target: "required", maxTargetsAbility: "vig.value" },
          targeting: { required: true, targetFilter: "allies", range: 2, requiresLineOfSight: true, prerequisites: [{ type: "status", value: "prone" }] },
        },
      };
      let resolved = document;
      let blocked = false;
      globalThis.fromUuidSync = () => resolved;
      globalThis.canvas = { grid: { size: 100 } };
      globalThis.CONFIG = { Canvas: { polygonBackends: { sight: { testCollision: () => blocked } } } };
      globalThis.ui = { notifications: { warn() {} } };
      globalThis.game = { user: { isGM: true, targets: new Set([target]) }, settings: { get: () => false } };
      globalThis.ChatMessage = undefined;
      globalThis.foundry = { applications: { api: { DialogV2: {
        async prompt() {
          if (change === "deleted") resolved = null;
          if (change === "replaced") resolved = { ...document };
          if (change === "actor") target.actor = { uuid: "Actor.other" };
          if (change === "document-actor") document.actor = { uuid: "Actor.other" };
          if (change === "range") document.x = 500;
          if (change === "sight") blocked = true;
          if (change === "prerequisite") targetActor.statuses.clear();
          if (change === "disposition") document.disposition = -1;
          if (change === "cap") actor.system.abilities.vig.value = 0;
          if (change === "retarget") globalThis.game.user.targets = new Set();
          return 5;
        },
      } } } };
      const result = await activateUtilityPower({ actor, token: sourceToken, source, targets: [target], effectsEnabled: false });
      if (change === "unchanged" || change === "retarget") {
        assert.equal(result.cancelled, false, change);
        assert.equal(actor.system.focus.value, 15, change);
      } else {
        assert.equal(result.error, "target-state-changed", change);
        assert.equal(actor.system.focus.value, 20, change);
      }
    }
  } finally {
    Object.assign(globalThis, previous);
  }
});

test("Fast Hands grants one additional Ranged Weapons reaction", () => {
  const effect = {
    id: "fast-hands",
    origin: "Item.fast-hands",
    transfer: true,
    flags: {
      "marvel-multiverse": {
        reactionAllowance: {
          count: 1,
          powerSet: "Ranged Weapons"
        }
      }
    }
  };
  const actor = {
    effects: [effect],
    items: [{ effects: [effect] }]
  };

  assert.deepEqual(
    resolveReactionAllowance(actor, "Ranged Weapons"),
    { base: 1, additional: 1, total: 2, powerSet: "Ranged Weapons" }
  );
  assert.deepEqual(
    resolveReactionAllowance(actor, "Martial Arts"),
    { base: 1, additional: 0, total: 1, powerSet: "Martial Arts" }
  );
});

test("Brace for Impact resolves only the latest unused physical Health damage", () => {
  const actor = { uuid: "Actor.defender" };
  const source = {
    system: {
      activation: {
        reactionType: "incoming-physical-damage"
      }
    }
  };
  const createMessage = (id, flags) => ({
    id,
    uuid: `ChatMessage.${id}`,
    getFlag: (_scope, key) => flags[key] ?? null
  });

  const physicalDamage = createMessage("physical", {
    rollContext: { element: null },
    actionDamage: {
      targetUuid: actor.uuid,
      damage: { damageType: "health" },
      apply: { success: true, appliedDamage: 8, previousValue: 30 }
    }
  });
  const elementalDamage = createMessage("elemental", {
    rollContext: { element: "fire" },
    actionDamage: {
      targetUuid: actor.uuid,
      damage: { damageType: "health" },
      apply: { success: true, appliedDamage: 12, previousValue: 30 }
    }
  });

  assert.deepEqual(
    resolveLatestDamageReactionContext(actor, source, [physicalDamage, elementalDamage]),
    {
      type: "incoming-physical-damage",
      sourceDamageMessageUuid: "ChatMessage.physical",
      appliedDamage: 8,
      previousValue: 30,
      targetActorUuid: actor.uuid
    }
  );

  const reactionMessage = createMessage("reaction", {
    reactionContext: { sourceDamageMessageUuid: "ChatMessage.physical" },
    resolution: { eventTransactions: [{ undone: false }] }
  });
  assert.equal(
    resolveLatestDamageReactionContext(actor, source, [physicalDamage, reactionMessage]),
    null
  );
});

test("Elemental Reinforcement captures incoming Health damage without adding a target", () => {
  const actor = { uuid: "Actor.defender" };
  const source = { system: { activation: { reactionType: "incoming-health-damage" } } };
  const message = {
    uuid: "ChatMessage.damage",
    getFlag: (_scope, key) => ({
      rollContext: { element: "fire" },
      actionDamage: {
        targetUuid: actor.uuid,
        damage: { damageType: "health" },
        apply: { success: true, appliedDamage: 12, previousValue: 30 },
      },
    })[key] ?? null,
  };

  assert.deepEqual(resolveLatestDamageReactionContext(actor, source, [message]), {
    type: "incoming-health-damage",
    sourceDamageMessageUuid: "ChatMessage.damage",
    appliedDamage: 12,
    previousValue: 30,
    targetActorUuid: null,
    responseDamage: 12,
  });
});

test("Return Fire targets the attacker from the latest incoming attack", () => {
  const actor = { uuid: "Actor.defender" };
  const source = {
    system: {
      activation: {
        reactionType: "incoming-attack"
      }
    }
  };
  const attackMessage = {
    id: "incoming-attack",
    uuid: "ChatMessage.incoming-attack",
    getFlag: (_scope, key) => ({
      rollContext: {
        actorUuid: "Actor.attacker",
        tokenUuid: "Scene.scene.Token.attacker",
        targetUuids: [actor.uuid]
      },
      actionRoll: {
        request: { target: { actorUuid: actor.uuid } },
        result: { isSuccess: false }
      }
    })[key] ?? null
  };

  assert.deepEqual(
    resolveLatestDamageReactionContext(actor, source, [attackMessage]),
    {
      type: "incoming-attack",
      sourceDamageMessageUuid: "ChatMessage.incoming-attack",
      targetActorUuid: "Actor.attacker",
      targetUuid: "Scene.scene.Token.attacker"
    }
  );
});

test("Point-Blank Parry targets the attacker from the latest incoming miss", () => {
  const actor = { uuid: "Actor.defender" };
  const source = {
    system: {
      activation: {
        reactionType: "incoming-attack-miss"
      }
    }
  };
  const createAttackMessage = (id, isSuccess) => ({
    id,
    uuid: `ChatMessage.${id}`,
    getFlag: (_scope, key) => ({
      rollContext: {
        actorUuid: "Actor.attacker",
        tokenUuid: "Scene.scene.Token.attacker",
        targetUuids: [actor.uuid]
      },
      actionRoll: {
        request: { target: { actorUuid: actor.uuid } },
        result: { isSuccess }
      }
    })[key] ?? null
  });

  assert.deepEqual(
    resolveLatestDamageReactionContext(actor, source, [
      createAttackMessage("miss", false),
      createAttackMessage("hit", true)
    ]),
    {
      type: "incoming-attack-miss",
      sourceDamageMessageUuid: "ChatMessage.miss",
      targetActorUuid: "Actor.attacker",
      targetUuid: "Scene.scene.Token.attacker"
    }
  );

  const miss = createAttackMessage("reserved-miss", false);
  const reaction = {
    id: "reaction",
    uuid: "ChatMessage.reaction",
    getFlag: (_scope, key) => ({
      reactionContext: { sourceDamageMessageUuid: miss.uuid },
      damageApplications: [{ undone: false }]
    })[key] ?? null
  };
  assert.equal(resolveLatestDamageReactionContext(actor, source, [miss, reaction]), null);
});

test("Counterstrike Technique requires Attack Stance and uses half regular close damage", () => {
  const actor = {
    uuid: "Actor.defender",
    effects: [{
      flags: {
        "marvel-multiverse": {
          powerStance: "attack"
        }
      }
    }]
  };
  const source = {
    system: {
      activation: {
        reactionType: "incoming-close-damage",
        requiredStance: "attack"
      }
    }
  };
  const damageMessage = {
    id: "close-damage",
    uuid: "ChatMessage.close-damage",
    getFlag: (_scope, key) => ({
      rollContext: { attackKind: "close" },
      actionDamage: {
        attackerUuid: "Actor.attacker",
        targetUuid: actor.uuid,
        damage: { damageType: "health", baseDamage: 21 },
        apply: { success: true, appliedDamage: 42, previousValue: 90 }
      }
    })[key] ?? null
  };

  assert.deepEqual(
    resolveLatestDamageReactionContext(actor, source, [damageMessage]),
    {
      type: "incoming-close-damage",
      sourceDamageMessageUuid: "ChatMessage.close-damage",
      appliedDamage: 42,
      previousValue: 90,
      targetActorUuid: "Actor.attacker",
      responseDamage: 10
    }
  );

  actor.effects = [];
  assert.equal(resolveLatestDamageReactionContext(actor, source, [damageMessage]), null);
});

test("Reverse-Momentum Throw requires Defense Stance and uses half hypothetical miss damage", () => {
  const actor = {
    uuid: "Actor.defender",
    effects: [{
      flags: {
        "marvel-multiverse": {
          powerStance: "defense"
        }
      }
    }]
  };
  const source = {
    system: {
      activation: {
        reactionType: "incoming-close-miss",
        requiredStance: "defense"
      }
    }
  };
  const missMessage = {
    id: "close-miss",
    uuid: "ChatMessage.close-miss",
    getFlag: (_scope, key) => ({
      rollContext: {
        actorUuid: "Actor.attacker",
        attackKind: "close",
        targetUuids: [actor.uuid]
      },
      actionRoll: {
        request: { target: { actorUuid: actor.uuid } },
        result: { isSuccess: false }
      },
      damageContext: {
        finalDamage: 19
      }
    })[key] ?? null
  };

  assert.deepEqual(
    resolveLatestDamageReactionContext(actor, source, [missMessage]),
    {
      type: "incoming-close-miss",
      sourceDamageMessageUuid: "ChatMessage.close-miss",
      targetActorUuid: "Actor.attacker",
      responseDamage: 9,
      hypotheticalDamage: 19
    }
  );
});

test("Riposte accepts a close miss even when the missed attack had no positive hypothetical damage", () => {
  const actor = { uuid: "Actor.defender", effects: [] };
  const source = {
    system: {
      attack: true,
      activation: {
        reactionType: "incoming-close-miss"
      }
    }
  };
  const missMessage = {
    id: "close-miss",
    uuid: "ChatMessage.close-miss",
    getFlag: (_scope, key) => ({
      rollContext: {
        actorUuid: "Actor.attacker",
        tokenUuid: "Scene.scene.Token.attacker",
        attackKind: "close",
        targetUuids: [actor.uuid]
      },
      actionRoll: {
        request: { target: { actorUuid: actor.uuid } },
        result: { isSuccess: false }
      },
      damageContext: {
        finalDamage: -3
      }
    })[key] ?? null
  };

  assert.deepEqual(
    resolveLatestDamageReactionContext(actor, source, [missMessage]),
    {
      type: "incoming-close-miss",
      sourceDamageMessageUuid: "ChatMessage.close-miss",
      targetActorUuid: "Actor.attacker",
      targetUuid: "Scene.scene.Token.attacker",
      responseDamage: 0,
      hypotheticalDamage: -3
    }
  );
});

test("Exploit binds to the latest outgoing Fantastic weapon damage", () => {
  const actor = { uuid: "Actor.attacker" };
  const source = {
    system: {
      activation: {
        reactionType: "outgoing-weapon-fantastic-damage"
      }
    }
  };
  const previousFromUuidSync = globalThis.fromUuidSync;
  globalThis.fromUuidSync = () => ({
    type: "power",
    system: { powerSet: "Melee Weapons" }
  });
  const damageMessage = {
    id: "fantastic-damage",
    uuid: "ChatMessage.fantastic-damage",
    getFlag: (_scope, key) => ({
      rollContext: {
        actorUuid: actor.uuid,
        itemUuid: "Item.vicious-attack",
        targetUuids: ["Token.target"]
      },
      actionRoll: {
        result: { isFantastic: true }
      },
      actionDamage: {
        attackerUuid: actor.uuid,
        targetUuid: "Actor.target",
        apply: { success: true, appliedDamage: 18 }
      }
    })[key] ?? null
  };

  try {
    assert.deepEqual(
      resolveLatestDamageReactionContext(actor, source, [damageMessage]),
      {
        type: "outgoing-weapon-fantastic-damage",
        sourceDamageMessageUuid: "ChatMessage.fantastic-damage",
        targetActorUuid: "Actor.target",
        targetUuid: "Token.target",
        appliedDamage: 18
      }
    );
  } finally {
    globalThis.fromUuidSync = previousFromUuidSync;
  }
});
