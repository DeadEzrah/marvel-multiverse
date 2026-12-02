import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { refreshActionRollResultBanners } from "../lib/services/action-roll.mjs";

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
  refreshActionRollResultBanners({ querySelectorAll: () => [banner] }, { tone: "failure", label: "Miss" });
  assert.equal(banner.attributes["aria-label"], "Result: Miss");
});

test("chat enrichment refreshes the whole message, including header flavor", async () => {
  const entry = await readFile(new URL("../marvel-multiverse.mjs", import.meta.url), "utf8");
  assert.match(entry, /refreshActionRollResultBanners\(html, outcomeStatus\);/u);
  assert.doesNotMatch(entry, /difficulty-banner\.is-pending/u);
});
