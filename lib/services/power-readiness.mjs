const PLACEHOLDER_DESCRIPTIONS = new Set([
  "Expansion combat stunt. Structured mechanics pending verification against the owned sourcebook.",
  "Iconic-item power. Structured mechanics pending verification against the owned sourcebook.",
  "Expansion power. Structured mechanics pending verification against the owned sourcebook.",
]);

export function isPendingPower(source) {
  if (!source || (source.type && source.type !== "power")) return false;
  const system = source.system ?? source;
  return system.implementationPending === true || PLACEHOLDER_DESCRIPTIONS.has(system.description);
}

export function notifyPendingPower(source) {
  if (!isPendingPower(source)) return false;
  const key = "MARVEL_MULTIVERSE.Item.Power.PendingNotice";
  const translated = globalThis.game?.i18n?.localize?.(key);
  const message = translated && translated !== key
    ? translated
    : "Pending rules verification: this power cannot be used until its mechanics are implemented.";
  globalThis.ui?.notifications?.warn?.(message);
  console.warn(`Marvel Multiverse | Pending power activation blocked: ${source.name ?? "Unnamed power"}`);
  return true;
}
