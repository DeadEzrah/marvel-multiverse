import test from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { isPendingPower } from "../lib/services/power-readiness.mjs";
import { requestRoll } from "../lib/services/action-roll.mjs";
import { activateUtilityPower } from "../lib/services/utility-activation.mjs";

class Field {
  constructor(options) { this.options = options; }
}
globalThis.foundry = {
  abstract: { TypeDataModel: class { static migrateData(source) { return source; } } },
  data: { fields: Object.fromEntries(
    ["StringField", "NumberField", "BooleanField", "ObjectField", "ArrayField", "SchemaField"]
      .map((name) => [name, Field]),
  ) },
};
globalThis.Item = class {};
globalThis.ActorSheet = class {};
globalThis.CONFIG = { MARVEL_MULTIVERSE: { reverseSetList: { Basic: "basic" }, abilities: {} } };
const warnings = [];
globalThis.ui = { notifications: { warn: (message) => warnings.push(message) } };
globalThis.game = { i18n: { localize: (key) => key } };

const { MarvelMultiverseItem, MarvelMultiversePower } = await import("../lib/documents.mjs");
const { MarvelMultiverseCharacterSheet, MarvelMultiverseNPCSheet } = await import("../lib/sheets.mjs");
const pending = { type: "power", name: "Unverified test power", system: { implementationPending: true } };

test("exactly 90 scaffolds are persistently marked pending with no effects", async () => {
  let total = 0;
  for (const [folder, expected] of [["Stunts", 29], ["Iconic Item", 35], ["Unverified Expansion", 26]]) {
    const directory = new URL(`../packs/_source/powers/${folder}/`, import.meta.url);
    const files = (await readdir(directory)).filter((name) => name.endsWith(".json") && name !== "_folder.json");
    assert.equal(files.length, expected, folder);
    for (const file of files) {
      const record = JSON.parse(await readFile(new URL(file, directory), "utf8"));
      assert.equal(record.system.implementationPending, true, file);
      assert.equal(isPendingPower(record), true, file);
      assert.deepEqual(record.effects, [], file);
      total += 1;
    }
  }
  assert.equal(total, 90);
});

test("legacy placeholders fail closed, while verified powers and other items remain enabled", () => {
  const description = "Expansion power. Structured mechanics pending verification against the owned sourcebook.";
  assert.equal(isPendingPower({ type: "power", system: { description } }), true);
  assert.equal(isPendingPower({ type: "power", system: { description, implementationPending: false } }), true);
  assert.equal(isPendingPower({ type: "power", system: { description: "Original verified summary." } }), false);
  assert.equal(isPendingPower({ type: "power", system: { implementationPending: false } }), false);
  assert.equal(isPendingPower({ type: "weapon", system: { implementationPending: true } }), false);
  assert.equal(isPendingPower(null), false);
});

test("power schema defaults to enabled and migrates old imported placeholders", () => {
  assert.equal(MarvelMultiversePower.defineSchema().implementationPending.options.initial, false);
  const legacy = { description: "Iconic-item power. Structured mechanics pending verification against the owned sourcebook." };
  assert.equal(MarvelMultiversePower.migrateData(legacy).implementationPending, true);
  assert.equal(MarvelMultiversePower.migrateData({ description: "Verified." }).implementationPending, undefined);
});

test("all execution entry points reject pending powers before accessing gameplay state", async () => {
  warnings.length = 0;
  const results = [
    await requestRoll({ source: pending }),
    await requestRoll({ item: pending }),
    await activateUtilityPower({ source: pending }),
    await MarvelMultiverseItem.prototype.roll.call(pending),
  ];
  for (const result of results) {
    assert.equal(result.cancelled, true);
    assert.equal(result.error, "power-pending");
    assert.equal(result.message, null);
  }
  assert.equal(warnings.length, results.length);
  assert.ok(warnings.every((message) => message.includes("cannot be used")));
});

test("both actor sheet formula handlers block pending powers before creating chat or dice", async () => {
  const event = {
    preventDefault() {},
    currentTarget: {
      dataset: { formula: "1d6", label: "mle" },
      closest: () => ({ dataset: { itemId: "pending" } }),
    },
  };
  const sheet = { actor: { items: new Map([["pending", pending]]) } };
  for (const Sheet of [MarvelMultiverseCharacterSheet, MarvelMultiverseNPCSheet]) {
    assert.equal((await Sheet.prototype._onRoll.call(sheet, event)).error, "power-pending");
  }
});
