// Assigns Foundry-bundled icons (the CC-licensed game-icons.net set that core ships
// under public/icons) to power records that still use the generic super-powers.svg.
//
// Strategy, deterministic and reviewable:
//   1. Name-token match against icon filenames inside a whitelisted set of themed
//      families (longest token wins; ties broken by a stable hash of the power name).
//   2. Element match (system.element / defaultElement) via a curated folder map.
//   3. Power-set fallback folder.
// The pick within a candidate pool uses a stable hash so reruns never churn.
//
// Local-only tool: reads the icon inventory from the Foundry app install
// (FOUNDRY_APP_PATH env var or the default install path). The generated img paths
// ("icons/...") are served by every Foundry installation, so the committed output
// works everywhere even though the tool itself needs a local install.
//
// Usage: node scripts/assign-power-icons.mjs [--dry-run]

import fs from "node:fs";
import path from "node:path";

const DRY_RUN = process.argv.includes("--dry-run");
const GENERIC_ICON = "systems/marvel-multiverse/icons/super-powers.svg";
const PACK_ROOT = "packs/_source/powers";

function resolveIconRoot() {
  const candidates = [
    process.env.FOUNDRY_APP_PATH ? path.join(process.env.FOUNDRY_APP_PATH, "resources", "app", "public", "icons") : null,
    "D:/Foundry Virtual Tabletop/resources/app/public/icons",
    "C:/Program Files/Foundry Virtual Tabletop/resources/app/public/icons",
  ].filter(Boolean);
  return candidates.find((candidate) => fs.existsSync(candidate)) ?? null;
}

// Only icon families whose imagery suits super-power concepts.
const FAMILY_WHITELIST = [
  "magic", "skills", "weapons", "creatures", "equipment/shield", "equipment/chest", "sundries/gaming",
  "sundries/books", "sundries/scrolls", "sundries/flags", "tools/medical", "commodities/tech",
];

const ELEMENT_FOLDERS = {
  air: "magic/air",
  chemical: "magic/acid",
  cold: "magic/water",
  earth: "magic/earth",
  electricity: "magic/lightning",
  energy: "magic/light",
  fire: "magic/fire",
  force: "magic/control",
  hellfire: "magic/unholy",
  ice: "magic/water",
  iron: "commodities/metal",
  light: "magic/light",
  sound: "magic/sonic",
  swarm: "creatures/invertebrates",
  toxin: "skills/toxins",
  water: "magic/water",
};

const POWER_SET_FOLDERS = {
  "Basic": "magic/symbols",
  "Elemental Control": "magic/control",
  "Healing": "magic/life",
  "Illusion": "magic/light",
  "Luck": "sundries/gaming",
  "Magic": "magic/symbols",
  "Martial Arts": "skills/melee",
  "Melee Weapons": "weapons/swords",
  "Narrative": "magic/time",
  "Omniversal Travel": "magic/movement",
  "Phasing": "magic/movement",
  "Placticity": "creatures/slimes",
  "Plasticity": "creatures/slimes",
  "Power Control": "magic/control",
  "Ranged Weapons": "weapons/guns",
  "Resize": "magic/control",
  "Shield Bearer": "equipment/shield",
  "Sixth Sense": "magic/perception",
  "Spider-Powers": "creatures/webs",
  "Super-Speed": "skills/movement",
  "Super-Strength": "weapons/fist",
  "Tactics": "sundries/flags",
  "Telekinesis": "magic/control",
  "Telepathy": "magic/perception",
  "Teleportation": "magic/movement",
  "Translation": "sundries/books",
  "Weather Control": "magic/lightning",
  "Stunts": "skills/melee",
  "Iconic Item": "commodities/tech",
};

// Name tokens that would match the wrong imagery too eagerly.
const TOKEN_STOPLIST = new Set([
  "with", "from", "into", "over", "your", "self", "other", "group", "grand",
  "power", "powers", "control", "attack", "strike", "check", "action", "elemental",
  "this", "that", "them", "they", "there", "when", "will", "around", "stick",
]);

// Curated concept -> folder mappings, consulted before filename token matching.
const CURATED_FOLDERS = [
  [/accuracy/, "skills/targeting"],
  [/\bmighty\b/, "weapons/fist"],
  [/sturdy/, "equipment/chest"],
  [/brilliance|wisdom/, "sundries/books"],
  [/discipline|uncanny/, "magic/perception"],
  [/inspiration|rally/, "sundries/flags"],
  [/brawling/, "weapons/fist"],
  [/integrity/, "magic/defensive"],
];

function stableHash(text) {
  let hash = 5381;
  for (const char of text) hash = ((hash << 5) + hash + char.charCodeAt(0)) >>> 0;
  return hash;
}

function listIcons(iconRoot) {
  const inventory = [];
  const walk = (dir, rel) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const absolute = path.join(dir, entry.name);
      const relative = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(absolute, relative);
      else if (/\.(webp|svg)$/i.test(entry.name)) inventory.push(relative.replaceAll("\\", "/"));
    }
  };
  walk(iconRoot, "");
  return inventory.filter((relativePath) => FAMILY_WHITELIST.some((family) => relativePath.startsWith(`${family}/`)));
}

function pickStable(pool, seed) {
  return pool[stableHash(seed) % pool.length];
}

function chooseIcon(power, inventory, byFolder) {
  const name = String(power.name ?? "");
  const lower = name.toLowerCase();
  for (const [pattern, folder] of CURATED_FOLDERS) {
    if (pattern.test(lower) && byFolder.get(folder)?.length) {
      return { icon: pickStable(byFolder.get(folder), name), via: `curated:${folder}` };
    }
  }
  const tokens = lower.replace(/[^a-z0-9 ]/g, " ").split(/\s+/)
    .filter((token) => token.length >= 4 && !TOKEN_STOPLIST.has(token))
    .sort((left, right) => right.length - left.length);
  for (const token of tokens) {
    const matches = inventory.filter((icon) => path.basename(icon).includes(token));
    if (matches.length) return { icon: pickStable(matches, name), via: `token:${token}` };
  }
  const element = power.system?.element ?? power.system?.defaultElement ?? null;
  if (element && ELEMENT_FOLDERS[element] && byFolder.get(ELEMENT_FOLDERS[element])?.length) {
    return { icon: pickStable(byFolder.get(ELEMENT_FOLDERS[element]), name), via: `element:${element}` };
  }
  const powerSet = power.system?.powerSet ?? null;
  const folder = POWER_SET_FOLDERS[powerSet];
  if (folder && byFolder.get(folder)?.length) {
    return { icon: pickStable(byFolder.get(folder), name), via: `set:${powerSet}` };
  }
  return null;
}

const iconRoot = resolveIconRoot();
if (!iconRoot) {
  console.warn("Foundry icon library not found; set FOUNDRY_APP_PATH. Nothing changed.");
  process.exit(0);
}

const inventory = listIcons(iconRoot);
const byFolder = new Map();
for (const icon of inventory) {
  const folder = icon.split("/").slice(0, -1).join("/");
  if (!byFolder.has(folder)) byFolder.set(folder, []);
  byFolder.get(folder).push(icon);
}

let assigned = 0;
let skipped = 0;
const report = [];
for (const family of fs.readdirSync(PACK_ROOT, { withFileTypes: true }).filter((entry) => entry.isDirectory())) {
  for (const fileName of fs.readdirSync(path.join(PACK_ROOT, family.name)).filter((f) => f.endsWith(".json") && f !== "_folder.json")) {
    const filePath = path.join(PACK_ROOT, family.name, fileName);
    const raw = fs.readFileSync(filePath, "utf8");
    const record = JSON.parse(raw);
    if (record.img && record.img !== GENERIC_ICON) { skipped += 1; continue; }
    const choice = chooseIcon(record, inventory, byFolder);
    if (!choice) { report.push(`UNMATCHED ${family.name}/${fileName}`); continue; }
    record.img = `icons/${choice.icon}`;
    report.push(`${family.name}/${record.name} -> icons/${choice.icon}  (${choice.via})`);
    assigned += 1;
    if (!DRY_RUN) {
      let out = JSON.stringify(record, null, 2);
      if (raw.includes("\r\n")) out = out.replace(/\n/g, "\r\n");
      if (/\r?\n$/.test(raw)) out += raw.includes("\r\n") ? "\r\n" : "\n";
      fs.writeFileSync(filePath, out);
    }
  }
}

console.log(report.join("\n"));
console.log(`\n${DRY_RUN ? "[dry-run] " : ""}assigned: ${assigned}, kept custom: ${skipped}, icon pool: ${inventory.length}`);
