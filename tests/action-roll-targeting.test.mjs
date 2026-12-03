import test from "node:test";
import assert from "node:assert/strict";

const {
  applyPostAttackDefensivePowers,
  buildActionRollRequest,
  requestRoll,
  expireTargetDefensiveRollModifiers,
  resolveActorEffectRollModifiers,
  resolveDefensiveTargetResults,
  resolveTargetDefensiveRollModifiers,
  resolveTargetingConfig
} = await import("../lib/services/action-roll.mjs");

test("roll confirmation rechecks captured targets before spending Focus without retargeting", async () => {
  const previous = { game: globalThis.game, foundry: globalThis.foundry, canvas: globalThis.canvas, ui: globalThis.ui, CONFIG: globalThis.CONFIG, fromUuidSync: globalThis.fromUuidSync };
  try {
    for (const change of ["range", "defense", "sight", "prerequisite", "deleted", "replaced", "retarget", "unlinked", "unlinked-deleted"]) {
      const sourceActor = {
        uuid: "Actor.source", name: "Source",
        system: { abilities: { mle: { value: 3 } }, focus: { value: 20 } },
        items: [], effects: [],
        async update() { throw new Error("Focus must not be spent for changed targets"); },
      };
      const targetActor = { uuid: change.startsWith("unlinked") ? "Scene.test.Token.target.Actor.synthetic" : "Actor.target", name: "Target", system: { abilities: { mle: { defense: 13 } } }, statuses: new Set(["prone"]) };
      const sourceToken = { x: 0, y: 0, width: 1, height: 1, actor: sourceActor };
      const targetDocument = { uuid: "Scene.test.Token.target", documentName: "Token", x: 100, y: 0, width: 1, height: 1, actor: targetActor };
      const target = { document: targetDocument, actor: targetActor };
      const replacement = { x: 100, y: 0, width: 1, height: 1, actor: { ...targetActor, uuid: "Actor.other" } };
      let resolvedTarget = targetDocument;
      globalThis.fromUuidSync = (uuid) => uuid === targetDocument.uuid ? resolvedTarget : null;
      let rolls = 0;
      class TestRoll {
        constructor() { rolls += 1; this.total = 15; this.dice = []; this._evaluated = true; }
      }
      let blockedSight = false;
      globalThis.CONFIG = { Dice: { MarvelMultiverseRoll: TestRoll }, Canvas: { polygonBackends: { sight: { testCollision: () => blockedSight } } } };
      globalThis.canvas = { grid: { size: 100 } };
      globalThis.ui = { notifications: { warn() {}, error() {} } };
      globalThis.game = { user: { targets: new Set([target]) }, settings: { get: () => false } };
      globalThis.foundry = { applications: { api: { DialogV2: {
        async wait() {
          if (change === "range") targetDocument.x = 500;
          if (change === "defense") targetActor.system.abilities.mle.defense = 15;
          if (change === "sight") blockedSight = true;
          if (change === "prerequisite") targetActor.statuses.clear();
          if (change === "deleted" || change === "unlinked-deleted") resolvedTarget = null;
          if (change === "replaced") resolvedTarget = { ...targetDocument };
          if (change === "retarget") globalThis.game.user.targets = new Set([replacement]);
          return { confirmed: true };
        },
      } } } };
      const source = {
        name: "Test attack", type: "power",
        system: { ability: "mle", attack: true, attackTarget: "mle", cost: ["retarget", "unlinked"].includes(change) ? "" : "5 Focus", targeting: { required: true, count: 1, range: 2, requiresLineOfSight: true, prerequisites: [{ type: "status", value: "prone" }] } },
      };
      const result = await requestRoll({ actor: sourceActor, token: sourceToken, source, postMessage: false, effectsEnabled: false });
      if (change === "retarget" || change === "unlinked") {
        assert.equal(result.cancelled, false);
        assert.equal(result.request.target.actorUuid, targetActor.uuid);
        assert.equal(rolls, 1);
      } else {
        assert.equal(result.error, "target-state-changed", change);
        assert.equal(result.cancelled, true);
        assert.equal(sourceActor.system.focus.value, 20);
        assert.equal(rolls, 0);
      }
    }
  } finally {
    Object.assign(globalThis, previous);
  }
});

function luckModifierEffect(overrides = {}) {
  return {
    id: "luck-effect",
    uuid: "Actor.lucky.ActiveEffect.luck-effect",
    name: "Lucky Me",
    flags: {
      "marvel-multiverse": {
        actionRollModifier: {
          mode: "edge",
          count: 1,
          nonStacking: true,
          ...overrides,
        },
      },
    },
  };
}

test("Untouchable Position applies after an attack without stacking", async () => {
  const created = [];
  const actor = {
    id: "defender",
    uuid: "Actor.defender",
    items: [{ flags: { "marvel-multiverse": { passiveAutomation: "untouchable-position" } } }],
    effects: [],
    async createEmbeddedDocuments(_type, documents) {
      const effect = { ...documents[0], id: "untouchable-effect" };
      this.effects.push(effect);
      created.push(effect);
      return [effect];
    },
  };
  const combat = {
    id: "combat",
    combatants: [{ id: "defender-combatant", actor }],
  };
  const targets = [{ actor }];

  const first = await applyPostAttackDefensivePowers(targets, { combat });
  const second = await applyPostAttackDefensivePowers(targets, { combat });
  const modifiers = resolveTargetDefensiveRollModifiers(targets, { attackKind: "close" });

  assert.equal(first.success, true);
  assert.equal(second.success, true);
  assert.equal(second.applied[0].skipped, true);
  assert.equal(created.length, 1);
  assert.equal(modifiers.length, 1);
  assert.equal(modifiers[0].count, 1);
});

test("explicit targeting supports a minimum below the target cap", () => {
  const item = {
    name: "Fast Strikes",
    system: {
      attack: true,
      ability: "mle",
      attackTarget: "mle",
      targeting: {
        required: true,
        count: 2,
        minCount: 1
      }
    }
  };

  const targeting = resolveTargetingConfig(item);

  assert.equal(targeting.count, 2);
  assert.equal(targeting.minCount, 1);
});

test("minimum targets are capped at the declared maximum", () => {
  const item = {
    system: {
      attack: true,
      targeting: {
        required: true,
        count: 2,
        minCount: 3
      }
    }
  };

  const targeting = resolveTargetingConfig(item);

  assert.equal(targeting.count, 2);
  assert.equal(targeting.minCount, 2);
});

test("Kill Zone requires line of sight to an enemy", () => {
  const targeting = resolveTargetingConfig({
    system: {
      targeting: {
        required: true,
        count: 1,
        defense: "agl",
        requiresLineOfSight: true,
        targetFilter: "enemies"
      }
    }
  });

  assert.equal(targeting.requiresLineOfSight, true);
  assert.equal(targeting.targetFilter, "enemies");
});

test("roll requests flag too few selected targets", () => {
  const request = buildActionRollRequest({
    actor: {
      system: {
        abilities: {
          mle: { value: 0 }
        }
      }
    },
    source: {
      name: "Flying Double Kick",
      system: {
        attack: true,
        ability: "mle",
        attackTarget: "mle",
        targeting: {
          required: true,
          count: 2,
          minCount: 2
        }
      }
    },
    targets: []
  });

  assert.equal(request.validTargetCount, 0);
  assert.equal(request.insufficientTargetsWarning, true);
});

test("fixed-TN powers prefill an editable target number", () => {
  const target = {
    documentName: "Actor",
    uuid: "Actor.patient",
    name: "Patient",
  };
  const request = buildActionRollRequest({
    actor: {
      system: {
        abilities: {
          ego: { value: 4 }
        }
      }
    },
    source: {
      name: "Cure-All",
      system: {
        ability: "ego",
        targetNumber: 12,
        targeting: {
          required: true,
          count: 1
        }
      }
    },
    targets: [target]
  });

  assert.equal(request.targetNumber, 12);
  assert.equal(request.autoPopulatedTargetNumber, true);
});

test("Luck support applies universal non-stacking actor modifiers", () => {
  const actor = {
    uuid: "Actor.lucky",
    system: { abilities: { ego: { value: 4 } } },
    effects: [luckModifierEffect()],
    items: [],
  };

  const alone = buildActionRollRequest({ actor, ability: "ego" });
  const withExistingEdge = buildActionRollRequest({ actor, ability: "ego", edgeCount: 1 });

  assert.equal(alone.edge, 1);
  assert.equal(withExistingEdge.edge, 1);
  assert.deepEqual(alone.rollModifierReasons, ["Lucky Me"]);
});

test("Charmed Life is optional and unavailable after use in the current round", () => {
  const actor = {
    uuid: "Actor.lucky",
    effects: [luckModifierEffect({
      label: "Charmed Life",
      selection: "optional",
      oncePerRound: true,
    })],
    items: [],
  };
  const combatContext = { combatId: "Combat.test", round: 2 };
  const available = resolveActorEffectRollModifiers(actor, { combatContext, messages: [] });
  const used = resolveActorEffectRollModifiers(actor, {
    combatContext,
    messages: [{
      flags: {
        "marvel-multiverse": {
          rollContext: { actorUuid: actor.uuid, combatContext },
          actionRoll: {
            request: {
              selectedCircumstanceModifierIds: ["Actor.lucky.ActiveEffect.luck-effect"],
            },
          },
        },
      },
    }],
  });

  assert.equal(available.length, 1);
  assert.equal(available[0].selected, false);
  assert.equal(used.length, 0);
});

test("Defense Stance adds Trouble only to close attacks", () => {
  const targetActor = {
    uuid: "Actor.defender",
    effects: [{
      id: "defense-stance",
      flags: {
        "marvel-multiverse": {
          defensiveRollModifier: {
            mode: "trouble",
            count: 1,
            attackKinds: ["close"],
            endConcentrationOnSuccessfulAttack: true
          }
        }
      }
    }]
  };
  const targets = [{ actor: targetActor, actorUuid: targetActor.uuid }];

  const close = resolveTargetDefensiveRollModifiers(targets, { attackKind: "close" });
  const ranged = resolveTargetDefensiveRollModifiers(targets, { attackKind: "ranged" });

  assert.equal(close.length, 1);
  assert.equal(close[0].mode, "trouble");
  assert.equal(close[0].count, 1);
  assert.equal(ranged.length, 0);
});

test("Slow-Motion Shoot-Dodge adds Trouble only to attacks against Agility defense", () => {
  const targetActor = {
    uuid: "Actor.defender",
    effects: [{
      id: "slow-motion",
      flags: {
        "marvel-multiverse": {
          defensiveRollModifier: {
            mode: "trouble",
            count: 1,
            defenses: ["agl"]
          }
        }
      }
    }],
    items: []
  };
  const targets = [{ actor: targetActor, actorUuid: targetActor.uuid }];

  assert.equal(resolveTargetDefensiveRollModifiers(targets, { attackTarget: "agl" }).length, 1);
  assert.equal(resolveTargetDefensiveRollModifiers(targets, { attackTarget: "mle" }).length, 0);
});

test("Real Jinx applies non-stacking Trouble only to attacks", () => {
  const targetActor = {
    uuid: "Actor.jinx",
    effects: [{
      id: "real-jinx",
      flags: {
        "marvel-multiverse": {
          defensiveRollModifier: {
            mode: "trouble",
            count: 1,
            nonStacking: true,
            requiresAttack: true,
          },
        },
      },
    }],
    items: [],
  };
  const targets = [{ actor: targetActor, actorUuid: targetActor.uuid }];

  assert.equal(resolveTargetDefensiveRollModifiers(targets, { isAttack: true }).length, 1);
  assert.equal(resolveTargetDefensiveRollModifiers(targets, { isAttack: false }).length, 0);
});

test("Unflappable Poise stacks with Defense Stance for double Trouble", () => {
  const targetActor = {
    uuid: "Actor.defender",
    effects: [
      {
        id: "defense-stance",
        flags: {
          "marvel-multiverse": {
            defensiveRollModifier: {
              mode: "trouble",
              count: 1,
              attackKinds: ["close"],
              endConcentrationOnSuccessfulAttack: true
            }
          }
        }
      }
    ],
    items: [{
      effects: [
      {
        id: "unflappable-poise",
        transfer: true,
        flags: {
          "marvel-multiverse": {
            defensiveRollModifier: {
              mode: "trouble",
              count: 1,
              attackKinds: ["close"]
            }
          }
        }
      }
      ]
    }]
  };

  const modifiers = resolveTargetDefensiveRollModifiers(
    [{ actor: targetActor, actorUuid: targetActor.uuid }],
    { attackKind: "close" }
  );

  assert.equal(modifiers.length, 2);
  assert.equal(modifiers.reduce((total, modifier) => total + modifier.count, 0), 2);
});

test("Defense Stance expires after a successful close attack but not a miss", async () => {
  const actor = { uuid: "Actor.defender" };
  const modifier = {
    targetIndex: 0,
    targetActor: actor,
    targetActorUuid: actor.uuid,
    endConcentrationOnSuccessfulAttack: true
  };
  const ended = [];
  const endConcentration = async (target, options) => ended.push({ target, options });

  const missed = await expireTargetDefensiveRollModifiers([modifier], [{ isSuccess: false }], { endConcentration });
  const hit = await expireTargetDefensiveRollModifiers([modifier], [{ isSuccess: true }], { endConcentration });

  assert.equal(missed.success, true);
  assert.deepEqual(missed.expiredActorUuids, []);
  assert.equal(hit.success, true);
  assert.deepEqual(hit.expiredActorUuids, [actor.uuid]);
  assert.equal(ended.length, 1);
  assert.equal(ended[0].target, actor);
  assert.equal(ended[0].options.reason, "successful-close-attack");
});

test("Defense Stance uses the overall result for legacy single-target attacks", () => {
  const result = { isSuccess: true, targetResults: [] };

  assert.equal(resolveDefensiveTargetResults(result, 1)[0], result);
  assert.equal(resolveDefensiveTargetResults(result, 2)[1].isSuccess, false);
});
