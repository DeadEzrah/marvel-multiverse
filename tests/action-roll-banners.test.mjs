import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { buildActionRollFlavor, refreshActionRollResultBanners } from "../lib/services/action-roll.mjs";

function createBanner() {
  const classes = new Set(["difficulty-banner", "is-pending"]);
  const text = { textContent: "Unresolved" };
  const icon = { className: "fas fa-question" };
  const attributes = {};
  return {
    classes, text, icon, attributes,
    classList: {
      remove: (...names) => names.forEach((name) => classes.delete(name)),
      add: (name) => classes.add(name),
    },
    setAttribute: (name, value) => { attributes[name] = value; },
    querySelector: (selector) => ({
      ".difficulty-banner__text": text,
      ".difficulty-banner__icon i": icon,
    })[selector] ?? null,
  };
}

test("result banners synchronize label, tone, icon, and accessible text on every update", () => {
  const banners = [createBanner(), createBanner()];
  const root = {
    querySelectorAll(selector) {
      if (selector === ".action-roll-next-step") return [];
      assert.equal(selector, ".action-roll-card .difficulty-banner");
      return banners;
    },
  };
  for (const [tone, label, icon] of [
    ["success", "Success", "fa-check"],
    ["failure", "Failure", "fa-xmark"],
    ["fantastic", "Fantastic Success", "fa-star"],
    ["pending", "Tied", "fa-question"],
    ["pending", "Unresolved", "fa-question"],
  ]) {
    refreshActionRollResultBanners(root, { tone, label });
    for (const banner of banners) {
      assert.deepEqual([...banner.classes], ["difficulty-banner", `is-${tone}`]);
      assert.equal(banner.text.textContent, label);
      assert.equal(banner.icon.className, `fas ${icon}`);
      assert.equal(banner.attributes["aria-label"], `Result: ${label}`);
    }
  }
});

test("missing outcomes leave original flavor untouched and optional elements are safe", () => {
  refreshActionRollResultBanners(null, null);
  const banner = createBanner();
  banner.querySelector = () => null;
  refreshActionRollResultBanners({ querySelectorAll: (selector) => selector === ".action-roll-next-step" ? [] : [banner] }, { tone: "failure", label: "Miss" });
  assert.equal(banner.attributes["aria-label"], "Result: Miss");
});

test("chat enrichment refreshes the whole message, including header flavor", async () => {
  const entry = await readFile(new URL("../marvel-multiverse.mjs", import.meta.url), "utf8");
  assert.match(entry, /refreshActionRollResultBanners\(html, outcomeStatus\);/u);
  assert.doesNotMatch(entry, /difficulty-banner\.is-pending/u);
});

test("unresolved checks explain the next step without directing attacks to Set Difficulty", () => {
  const request = { actionName: "Test", ability: "mle", baseModifier: 0, situationalModifier: 0, edge: 0, trouble: 0 };
  const result = { outcome: "unresolved", total: 10 };
  const check = buildActionRollFlavor(request, result);
  assert.match(check, /action-roll-next-step/u);
  assert.match(check, /no reroll is needed/u);
  assert.doesNotMatch(buildActionRollFlavor({ ...request, isAttack: true }, result), /action-roll-next-step/u);
  assert.doesNotMatch(buildActionRollFlavor(request, { ...result, outcome: "success" }), /action-roll-next-step/u);
});

test("resolved outcomes and opposed ties remove obsolete next-step guidance", () => {
  for (const tone of ["success", "failure", "fantastic", "pending"]) {
    let removed = false;
    refreshActionRollResultBanners({
      querySelectorAll: (selector) => selector === ".action-roll-next-step"
        ? [{ remove() { removed = true; } }] : [],
    }, { tone, label: tone === "pending" ? "Tied" : "Resolved" });
    assert.equal(removed, true);
  }
});

test("compiled primary-action labels target the button itself, not a nested button", async () => {
  const css = await readFile(new URL("../css/marvel-multiverse.css", import.meta.url), "utf8");
  assert.match(css, /\.marvel-multiverse\.action-panel \.action-button\[data-action=setDifficulty\] span/u);
  assert.doesNotMatch(css, /\.action-button \.action-button\[data-action=/u);
});

test("power-outcome notifications are translated in every supported locale", async () => {
  for (const locale of ["en", "es", "fr", "fr-CA"]) {
    const translations = JSON.parse(await readFile(new URL(`../lang/${locale}.json`, import.meta.url), "utf8"));
    for (const key of ["PowerOutcomesApplied", "PowerOutcomesUndone", "PowerOutcomesApplyFailed", "PowerOutcomesUndoFailed"]) {
      assert.equal(typeof translations.MARVEL_MULTIVERSE[key], "string", `${locale}: ${key}`);
      assert.ok(translations.MARVEL_MULTIVERSE[key].trim(), `${locale}: ${key}`);
    }
  }
});
