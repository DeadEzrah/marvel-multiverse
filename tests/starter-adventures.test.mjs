import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";

test("starter journals are portable and private by default", async () => {
  const system = JSON.parse(await readFile(new URL("../system.json", import.meta.url), "utf8"));
  const pack = system.packs.find((entry) => entry.name === "starter-adventures");
  assert.equal(pack.type, "JournalEntry");
  assert.equal(pack.private, true);
  assert.equal(pack.ownership.PLAYER, "NONE");

  const dir = new URL("../packs/_source/starter-adventures/", import.meta.url);
  const files = (await readdir(dir)).filter((name) => name.endsWith(".json"));
  assert.equal(files.length, 3);
  const journals = await Promise.all(files.map(async (file) =>
    JSON.parse(await readFile(new URL(file, dir), "utf8"))));
  assert.deepEqual(journals.map((journal) => journal.pages.length).sort(), [1, 4, 5]);
  for (const journal of journals) {
    assert.equal(journal.ownership.default, 0);
    assert.deepEqual(Object.keys(journal.ownership), ["default"]);
    assert.equal(journal.folder, null);
    assert.equal(journal._key, `!journal!${journal._id}`);
    for (const page of journal.pages) {
      assert.equal(page._key, `!journal.pages!${journal._id}.${page._id}`);
      assert.equal(page.ownership.default, -1);
      assert.doesNotMatch(page.text.content, /@UUID\[(?:Scene|JournalEntry)\./u);
    }
  }
  const guide = journals.find((journal) => journal.name.includes("Campaign Guide"));
  assert.match(guide.pages[0].text.content, /https:\/\/cdn\.marvel\.com\/.*\.pdf/u);
  assert.match(guide.pages[0].text.content, /rank 3-4/u);
});
