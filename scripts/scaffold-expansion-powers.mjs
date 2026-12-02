// Scaffolds pack records for expansion powers discovered in the public Demiplane
// index (.private-content/secret-wars/demiplane-powers-index.json). Creates
// name/power-set skeletons with original placeholder text only — no sourcebook
// prose. Mechanics are authored later, family by family, from the owned books.
//
// Buckets:
//   Stunts-T.png        -> packs/_source/powers/Stunts            (powerSet "Stunts")
//   iconic-item-T.png   -> packs/_source/powers/Iconic Item       (powerSet "Iconic Item")
//   everything else     -> packs/_source/powers/Unverified Expansion
//                          (powerSet from the listing's set thumbnail)
//
// Safe to rerun: existing files are never overwritten.

import fs from "node:fs";
import path from "node:path";

const INDEX = ".private-content/secret-wars/demiplane-powers-index.json";
const ROOT = "packs/_source/powers";

const SET_BY_ICON = {
  "Stunts-T.png": "Stunts",
  "iconic-item-T.png": "Iconic Item",
  "narrative-T.png": "Narrative",
  "Telepathy_Alt-t.png": "Telepathy",
  "Basic_Powers-T.png": "Basic",
  "Melee_Attack-T.png": "Melee Weapons",
};

const FOLDER_FOR_SET = (set) => set === "Stunts" ? "Stunts" : set === "Iconic Item" ? "Iconic Item" : "Unverified Expansion";

const PLACEHOLDER = {
  "Stunts": "Expansion combat stunt. Structured mechanics pending verification against the owned sourcebook.",
  "Iconic Item": "Iconic-item power. Structured mechanics pending verification against the owned sourcebook.",
  default: "Expansion power. Structured mechanics pending verification against the owned sourcebook.",
};

function randomId(length = 16) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let id = "";
  for (let i = 0; i < length; i += 1) id += alphabet[Math.floor(Math.random() * alphabet.length)];
  return id;
}

const norm = (value) => value.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, " ").trim();
const kebab = (value) => value.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// Current repo inventory (all families) to diff against.
const existing = new Set();
for (const family of fs.readdirSync(ROOT, { withFileTypes: true }).filter((entry) => entry.isDirectory())) {
  for (const file of fs.readdirSync(path.join(ROOT, family.name)).filter((f) => f.endsWith(".json") && f !== "_folder.json")) {
    const record = JSON.parse(fs.readFileSync(path.join(ROOT, family.name, file), "utf8"));
    if (record.name) existing.add(norm(record.name));
  }
}

const rows = JSON.parse(fs.readFileSync(INDEX, "utf8"));
// Skip the per-element Elemental Control explosion: the repo models those with a
// single record per base power plus an element field.
const candidates = rows.filter(([name, , icon]) => icon !== "Elemental_Control-T.png" && !existing.has(norm(name)));

// Resolve or create destination folders.
const folderIds = new Map();
let maxSort = 0;
for (const family of fs.readdirSync(ROOT, { withFileTypes: true }).filter((entry) => entry.isDirectory())) {
  const folderFile = path.join(ROOT, family.name, "_folder.json");
  if (fs.existsSync(folderFile)) {
    const folder = JSON.parse(fs.readFileSync(folderFile, "utf8"));
    folderIds.set(family.name, folder._id);
    maxSort = Math.max(maxSort, folder.sort ?? 0);
  }
}

const created = [];
for (const [name, slug, icon, action] of candidates) {
  const powerSet = SET_BY_ICON[icon] ?? "Narrative";
  const folderName = FOLDER_FOR_SET(powerSet);
  const directory = path.join(ROOT, folderName);
  if (!fs.existsSync(directory)) fs.mkdirSync(directory, { recursive: true });
  if (!folderIds.has(folderName)) {
    const folderId = randomId();
    maxSort += 100000;
    fs.writeFileSync(path.join(directory, "_folder.json"), JSON.stringify({
      name: folderName, type: "Item", _id: folderId, folder: null, sort: maxSort,
      flags: {}, color: "#7a4f9d", _key: `!folders!${folderId}`,
    }, null, 2) + "\n");
    folderIds.set(folderName, folderId);
  }
  const fileName = `${kebab(slug || name)}.json`;
  const filePath = path.join(directory, fileName);
  if (fs.existsSync(filePath)) continue;
  const id = randomId();
  const record = {
    _id: id,
    name,
    type: "power",
    system: {
      description: PLACEHOLDER[powerSet] ?? PLACEHOLDER.default,
      implementationPending: true,
      powerSet,
      prerequisites: "",
      action: action && action !== "--" ? action : "",
      trigger: "",
      duration: "",
      range: "",
      cost: "",
      effect: "",
    },
    flags: {},
    effects: [],
    folder: folderIds.get(folderName),
    _key: `!items!${id}`,
  };
  fs.writeFileSync(filePath, JSON.stringify(record, null, 2) + "\n");
  created.push(`${folderName}/${name}`);
}

console.log(created.join("\n"));
console.log(`\nscaffolded: ${created.length} (skipped existing: ${candidates.length - created.length})`);
