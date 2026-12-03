# Changelog

All notable changes to the Marvel Multiverse Foundry system should be documented in this file.

## [Unreleased]

## [3.38.0] - 2026-12-02

### Fixed
- Concentration-marker deletion cleanup now runs only on the client that deleted the marker, preventing other connected clients from attempting duplicate cleanup without permission.

## [3.37.0] - 2026-12-02

### Fixed
- Applying or undoing condition outcomes now checks recipient permissions, reports document errors, and preserves pending undo transactions for retry. Players can ask the GM to operate outcomes for recipients they do not own.

## [3.36.0] - 2026-12-02

### Fixed
- Utility powers recheck captured targets after interactive placement or Focus selection and before spending Focus. Deleted or replaced tokens, changed recipients, targeting limits, eligibility, range, line of sight, or prerequisites cancel the activation instead of affecting stale targets.

## [3.35.0] - 2026-12-02

### Fixed
- Undo and lifecycle cleanup of experimental resource changes, movement, and resizing now report missing documents, failed or unconfirmed updates, and invalid snapshots instead of marking them undone. Transactions remain pending for retry.

## [3.34.0] - 2026-12-02

### Fixed
- Power outcome undo and lifecycle cleanup retain pending transactions and report effect-deletion failures, including partial or no-op deletions, so they can be retried.
- Removed an unused bootstrap variable without changing the initialization context, leaving lint clean.

## [3.33.0] - 2026-12-02

### Fixed
- Concentration cleanup detects markers and owned statuses that remain after an attempted deletion, keeping their state available for retry.
- Maintained Region lookup or deletion failures are reported and preserve concentration for retry; deleting one maintained Region also cleans up any other linked Regions. Optional visual cleanup errors do not prevent rules cleanup.

## [3.32.0] - 2026-12-02

### Fixed
- Concentration remains available for retry and reports an error when its marker cannot be removed, rather than silently claiming cleanup succeeded. Already-removed markers remain safe to clean up.

## [3.31.0] - 2026-12-02

### Fixed
- Ability-based utility target caps now respect zero or negative abilities and reject unavailable ability values before spending Focus. This prevents Battle Plan and Rally on Me from affecting an ally when the character's Vigilance allows none.

## [3.30.0] - 2026-12-02

### Fixed
- Concentration status creation now fails explicitly if any recipient cannot receive its status, rolling back earlier statuses when possible. Cleanup failures are reported, and concentration remains available for retry when an existing status cannot be removed.

## [3.29.0] - 2026-12-02

### Fixed
- Concentration no longer starts without a confirmed marker. Marker creation failures are reported, newly created concentration statuses are removed when possible, and incomplete cleanup is identified for manual recovery.

## [3.28.0] - 2026-12-02

### Fixed
- When concentration fails to start for power outcomes, roll back the newly applied concentration outcomes without touching older transactions. Incomplete rollback is reported for manual recovery.

## [3.27.0] - 2026-12-02

### Fixed
- Concentration cleanup reports unavailable linked recipients or chat messages, preserves the existing state for retry, and blocks replacement until cleanup succeeds. If a new power outcome was already applied when concentration could not start, inspect and undo it before retrying.

## [3.26.0] - 2026-12-02

### Fixed
- Undo and expiration no longer mark created effects as removed when the recipient or effect-deletion API is unavailable; the transaction remains available for retry.

## [3.25.0] - 2026-12-02

### Fixed
- Power outcomes no longer claim a condition or Active Effect was applied when its creation cannot be confirmed with an effect ID. The failure is reported and can be retried after checking the recipient.

## [3.24.0] - 2026-12-02

### Fixed
- Action-roll confirmation now rejects captured tokens deleted or replaced while the dialog is open, before Focus is spent or dice are rolled.

## [3.23.0] - 2026-12-02

### Fixed
- Action rolls recheck captured targets after the configuration dialog and cancel before spending Focus if their defense or eligibility changed, or if range, line of sight, or other target requirements no longer pass. Changing the user's selected targets still requires reopening the action.

## [3.22.0] - 2026-12-02

### Fixed
- Chat flag serialization preserves repeated shared values instead of replacing later occurrences with null, while still breaking circular references.

## [3.21.0] - 2026-12-02

### Fixed
- Operations Center's Edge now expires at the source's next turn or when concentration ends, whichever comes first. Movement-action concentration breaks still require Narrator action. Refresh existing embedded power copies from the compendium.
- Preserve duration metadata for every target in a multi-target outcome and clean up all linked concentration outcomes when one is manually undone.

## [3.20.0] - 2026-12-02

### Fixed
- Basic power Inspiration now grants its Edge through the active action-roll modifier workflow instead of unused ability fields. Existing embedded power copies must be refreshed from the updated compendium.

## [3.19.0] - 2026-12-02

### Fixed
- Power-outcome undo restores newly removed condition effects, including their original IDs and metadata. Conflicting conditions and older transactions without saved snapshots warn instead of silently claiming success; undo also checks message/actor permissions.

## [3.18.0] - 2026-12-02

### Fixed
- Prevent failed power outcomes from being recorded as applied; report failures even when other outcomes succeed. Tactics condition removal now reports an unsupported recipient instead of claiming the condition was removed.

## [3.17.4] - 2026-12-02

### Added
- Added a GM-only Starter Adventures journal compendium containing the original Last Stop rescue, player briefing, and rank 2–6 campaign guide, with a link to Marvel's free Enter: Hydra PDF.

## [3.17.3] - 2026-12-02

### Changed
- Added localized roll-configuration and unresolved-check guidance, visible labels on primary chat actions, and explicit explanations for manual damage overrides and separate damage/condition/Focus undo controls.
- Labeled optional opposed-roll comparison as unverified, Narrator-adjudicated automation.
- Hide Undo Damage until damage has actually been applied.

### Fixed
- Reject blank, nonnumeric, and fractional difficulty/opponent totals instead of coercing missing input to zero. Explicit zero remains valid.
- Remove obsolete Set Difficulty guidance after a check is resolved, including opposed ties.
- Persist damage and power-outcome undo transactions without mutating document flags before the save, so undone states survive reload and chat controls refresh correctly.
- Translate power-outcome success/failure notifications in all four supported locales.

## [3.17.2] - 2026-12-02

### Added
- Scaffolded 90 expansion candidates from public-index metadata into three new compendium folders (Stunts, Iconic Item, Unverified Expansion) with original placeholder text, inferred power-set assignments, and themed icons; source attribution and structured mechanics require book-by-book verification.
- Added `scripts/scaffold-expansion-powers.mjs` (rerun-safe scaffolder) and `scripts/assign-power-icons.mjs`, which deterministically assigns paths to themed Foundry bundled icons, using curated concept rules, name-token matching, element mapping, and power-set fallbacks. No icon files are copied from Demiplane.

### Changed
- Updated expansion coverage to distinguish the 384 existing powers from the 90 blocked candidates and reflect the implemented generic frameworks.
- Marked all 90 expansion placeholders as pending rules verification. Item rolls, sheet formula clicks, action-roll APIs, utility activation, and the quick-actions HUD block their use before any gameplay side effects. Existing imported placeholders are recognized during data migration.
- Replaced the generic shared power icon on 233 compendium powers with themed Foundry core icons (fire, webs, shields, crosshairs, flight, and so on); the 151 powers that already had custom icons are untouched.

### Fixed
- Restricted Foundry sync to runtime build files and built compendiums, excluding private research and development files. Missing build entries stop sync before the installed system is replaced.
- Kept action-roll result banners synchronized after repeated resolution changes, including opposed ties: labels, accessible text, tone, and icons now update together instead of retaining stale results.

### Validation
- Passed 328 automated tests, full build, release metadata checks, semantic effect validation, and all 210 Sequencer database references. Foundry 14.365 boots with the installed 3.17.2 build.
- Live-verified Focus spending/refund, healing/undo, damage plus bleeding/undo, duplicate-damage rejection, pending-power blocking, and narrow/wide chat-card layout using disposable test data.
- Full per-power/player-GM/visual gates and stale world-profile cleanup remain outstanding; see `BACKLOG.md` for the live-test caveats.

## [3.17.1] - 2026-12-02

### Fixed
- Fixed resolved roll cards showing a stale "Result: Unresolved" banner next to the resolved outcome: the static flavor banner is now refreshed to the resolved tone and label when a check or attack resolution exists.

## [3.17.0] - 2026-11-06

### Added
- Added `npm run validate:sequencer`, which checks every effect-manifest Sequencer database key against the locally installed JB2A free-tier and PSFX databases, including array-index addressing.
- Added a GM-only world-ready audit that reports unknown live `effectProfiles` references across world items, actor items, and unlinked token items before they reach gameplay.
- Added the missing Spanish, French, and French (Canada) translations for Karma actions, chat controls, attack outcomes, and diagnostic/theme settings, bringing all locales to full key parity with English.
- Added semantic effect profiles to Levitation, Regain Focus, Flexible Fingers, Rubberneck, and Immovable using existing generic manifest entries.
- Added regression tests for automation-preset merging, `damage.enabled: false` overrides, Focus spend/refund transactions, large-token nearest-cell range measurement, unlinked-token embedded items, and duplicate-status prevention.
- Added an expansion coverage audit for X-Men, Spider-Verse, Avengers, and Secret Wars features, including verified system gaps and a recommended implementation order.
- Added a first-class structured Gear Item type for equipment, Iconic Items, Battle Suits, Narrative Items, gadgets, and vehicle mounts.
- Added Gear fields for equip state, uniqueness, reliance, requirements, grants, protection, durability, and mount configuration while preserving legacy generic items.
- Added structured Gear authoring documentation and regression coverage.
- Added reversible Cosmetic Change, Power Down, and Power Swap records with explicit appearance, statistic, ability, and movement overrides.
- Added exact alternate-form snapshots so deactivation restores only the fields changed during activation.
- Added an explicit Rank X actor mode with a separately authored numerical scale and backward-compatible legacy-rank fallback.
- Routed rank-scaled damage, movement, Karma recovery, targeting, areas, and utility activations through the shared Rank X resolver.
- Added operable vehicle and starship metadata to NPC-backed profiles, including category, scale, operational state, crew, passengers, operator, handling, speed, stations, and cargo.
- Added permission-checked boarding and leaving transactions with capacity enforcement while preserving existing destructible vehicle behavior.
- Added a first-class, distributable Headquarters Item with ownership and team metadata, Scene and Actor UUID links, scale, location, resources, defenses, facilities, and upgrades.
- Added a Headquarters sheet workflow for resource adjustments, feature management, and opening linked Foundry documents, plus focused authoring guidance and tests.
- Added generic hero, villain, neutral, and unrestricted team-maneuver alignment while preserving the legacy maneuver type and level fields.
- Added participant UUIDs, individual and pooled resource costs, eligibility checks, declarative duration/effect metadata, persistent transactions, and drift-safe undo.
- Added reusable Actor team-resource pools, owner-checked resource management APIs, public maneuver hooks, focused tests, and authoring documentation.
- Added reusable Campaign Framework Items for responsibilities, bounded plot resources, general or mutant reputation, schooling and progression, henchmen groups, and large-battle state.
- Added permission-checked campaign mutations, transaction history, drift-safe undo, Actor and Scene linkage, authoring sheets, public APIs and hooks, focused tests, and distribution guidance.
- Added an ignored `.private-content/` boundary and guidance for personal sourcebook-derived records that must remain outside public packs and Git history.

### Changed
- Declared Actor and Item document types in `system.json` (`documentTypes`) and removed the deprecated `template.json` ahead of its Foundry V16 removal.
- Localized the previously hardcoded Marvel-die tooltip labels on the character sheet and damage-roll dialog.

### Fixed
- Fixed world initialization failing with a localization error: the init-hook context relay dropped the Campaign Framework document class, registering an undefined Item data model. The full context is now forwarded and a regression test locks the chain.
- Fixed missing English localization keys (`Initiative`, `Issues`, `Wiki`, `TargetRequired`, `ActionRoll.FocusCost`, `ActionRoll.AreaTargetRequired`) that could render as raw `MARVEL_MULTIVERSE.*` text.
- Fixed the undo-conditions chat handler referencing an out-of-scope variable in its failure message path.
- Fixed a duplicate `runspeed` key in movement normalization and made the full ESLint run clean, baselining the unloaded legacy `module/` tree.

## [3.16.0] - 2026-11-04

### Added
- Added a readable comic-book theme for Foundry Journal windows, text pages, and page editors.
- Added documented `mm-journal-*` authoring classes for read-aloud text, callouts, checks, responsive cards, and statistic summaries.

### Changed
- Improved Journal typography, navigation, tables, links, secrets, images, editor spacing, focus states, and narrow-window behavior without styling unrelated Foundry or module applications.

## [3.15.0] - 2026-11-03

### Added
- Added non-combat ability checks, initiative, power search, collapsible power-set categories, and per-power concentration controls to Quick Actions.
- Added a compact, consistent icon language for abilities, power-set categories, resources, action timing, and Focus costs without requiring unique artwork for every power.

### Changed
- Reduced the Quick Actions footprint while preserving readable names, values, action types, and costs.
- Widened the white Damage formula containers by five pixels to align their right inset with the surrounding comic-sheet panel.

## [3.14.0] - 2026-11-03

### Added
- Added the standard `npm test` command so the complete native regression suite is available to development, CI, and release workflows.
- Added regression coverage for Foundry 14 roll-message mode normalization.

### Changed
- Updated roll chat creation to use Foundry 14 `messageMode` without changing the system's existing public, GM, blind, or self-roll behavior.
- Made the comic character sheet switch to a stacked dashboard when its window is narrowed, preventing clipped statistics and damage controls.
- Raised the quick actions HUD above ordinary application windows while ensuring its roll dialogs remain unobstructed.

## [3.13.0] - 2026-11-02

### Changed
- Removed the experimental resource-restoration API introduced only for native Wall destruction and returned the public mutation boundary to the stable 3.11.0 surface.
- Supersedes 3.12.0 without changing power automation, animation semantics, destructible Actor profiles, or existing world data.

## [3.11.0] - 2026-11-02

### Added
- Verified Free/Patreon JB2A curse and ice profiles for explicitly cursed and frozen power outcomes.
- Regression coverage that rejects misleading animation assignments for passive traits, temporal effects, absorption, taunts, DNA transformation, and power copying or suppression.

### Changed
- Specialized Flames of the Faltine, Icy Tendrils, Jinx, Hex Bolt, Probability Manipulation Hex, and Penance Stare with behavior-appropriate fire, ice, curse, fortune, and psychic profiles.
- Removed visible animations from powers whose passive, temporal, absorptive, verbal, biological, copying, or suppression behavior has no appropriate installed JB2A asset.
- Reduced semantic animation references from 534 to 460 by preferring no visual over a misleading generic effect.

## [3.10.0] - 2026-11-02

### Added
- Twelve distinct original system-owned SVG portraits and prototype-token images for Wooden Door, Reinforced Door, Brick Wall Section, Streetlight, Fire Hydrant, Dumpster, Motorcycle, Car, Truck, Small Building Section, Large Building Section, and Reinforced Concrete Wall.
- Regression coverage requiring every destructible profile to use a unique readable SVG and matching portrait/token artwork.

### Changed
- Replaced the four shared category placeholders so destructible objects are immediately distinguishable on the canvas and in the Actor compendium.

## [3.9.0] - 2026-11-02

### Added
- Persistent Webtrapping Regions with explicit one-to-five connected-space placement, entry and turn-start Agility checks, non-duplicating paralysis, Melee escape checks, undo support, and active-owner/GM execution.
- Explicit Spider-Pheromones circumstance choices for the applicable Ego (Intimidation) or Ego (Persuasion) Edge without inferring attraction, gender, or proximity.
- Concentration-owned anchor Regions for Darkness, Silence Area, Static Illusion, Animated Illusion, and Grand Illusion, including objective placement, maintenance-range, line-of-sight, replacement, deletion, and undo handling.
- Regression coverage for persistent-area triggers, escape metadata, pheromone choice scoping, maintained Illusion anchors, and linked and unlinked Tokens.

### Changed
- Arbitrary web placement, sensory mutation, illusion geometry, perception, interaction, movement, and reveal adjudication remain explicit player or Narrator decisions rather than unsafe scene mutation.
- The remaining persistent web, aura, maintained-effect, and deterministic prose-condition migration is complete.

## [3.8.0] - 2026-11-02

### Added
- Structured family metadata, passive tiers, utility activation, reaction outcomes, safe manual boundaries, and semantic animation profiles for all forty-six Basic powers.
- Automatic alternate-defense selection for Brawling, Evasion, Integrity, and Wisdom.
- Energy Absorption damage restoration and Focus conversion capped at twice maximum Focus, Resilience-based Healing Factor recovery, Group Flight targeting, Inspiration's all-check edge, Slow-Motion Dodge defense trouble, and complete Wisecracker damage and status automation.
- Fourteen semantic Basic animation aliases and regression coverage for every Basic record, tier, transferred effect, event schema, target limit, defense substitution, conversion cap, manual boundary, and animation alias.

### Changed
- Anger's dynamic ability changes, Combat Trickery's die replacement, disguises, iconic weapons, chosen environmental protections, heightened-sense interpretation, Group Flight token movement, and Shape-Shift forms remain explicit where automatic actor or scene mutation would be unsafe.
- The Item DataModel now preserves Basic family metadata on imported and embedded powers.

### Fixed
- Corrected Discipline 2's printed bonus, Mighty 1's self-prerequisite, Mighty 2's lifting progression, and Flight's malformed movement calculation effects.
- Removed Energy Absorption's copied trigger and Focus cost from Environmental Protection.
- Corrected malformed punctuation, wording, and OCR errors across Accuracy 1 and 4, Additional Limbs, Brawling, Brilliance 4, Disguise, Evasion, Healing Factor, Heightened Senses, Reinforced Skeleton, Shape-Shift, Wisdom, and Wisecracker.

## [3.7.0] - 2026-11-02

### Added
- Structured activation, targeting, damage, concentration, family metadata, and safe manual boundaries for all twenty-eight Magic powers.
- Exact automation for variable-Focus Bolts of Balthakk, Fantastic-only Flare damage, Magic conditions, grabbed-target drains, zero-Focus Possession eligibility, dual-mode Vapors of Valtorr, and Rank-scaled ranges and areas.
- Declarative target-tag damage scaling, used by Penance Stare to halve automatic Focus damage against Heroic targets.
- Nine semantic Magic animation aliases for astral projection, attacks, impacts, bindings, hexes, mist, portals, sensing, and shields.
- Regression coverage for every Magic record, event schema, attack configuration, condition duration, utility target limit, manual boundary, animation alias, and Heroic damage scale.

### Changed
- Concentration-breaking choices, possession behavior, illusory duplicate control, vehicle mutation, simulated powers, dynamic defenses, environmental restrictions, portal placement, and subjective supernatural interpretation remain explicit rather than mutating actors or scenes unsafely.
- The Item DataModel now preserves Magic family metadata on imported and embedded powers.

### Fixed
- Corrected copied summaries for Brain Drain, Hex Bolt, and Sense Supernatural, plus malformed Astral Form, Bolts of Balthakk, Flames of the Faltine, and Flare wording.
- Corrected Bolts of Balthakk to use a ranged Ego attack with Agility-based damage, Flare to deal regular rather than half damage on a Fantastic success, and Mists of Morpheus to replace stunned with unconscious on a Fantastic success.
- Corrected Penance Stare's Rank-scaled range and Heroic half-damage handling, Winds of Watoomb's Ego defense contest, and Possess Vehicle's Rank-based damage and control range.

## [3.6.0] - 2026-11-02

### Added
- Structured family metadata, event outcomes, safe manual boundaries, and semantic animation profiles for all three Narrative powers.
- Permanent Corrupting Touch markers gated by a successful damaging Melee hit, with explicit Heroic/Villainous, Karma, domination, and escape reminders.
- Optional self/one-target DNA Manipulation activation and replaceable Magic Mask wearer markers with complete capability metadata.
- Regression coverage for Narrative targeting, source corrections, event schemas, semantic aliases, and universal action-roll damage events.

### Fixed
- Corrected Magic Masks' invalid leading-space document ID, copied Corrupting Touch summary, and missing punctuation.
- Corrected DNA Manipulation's malformed sentence.
- Universal action-roll damage now emits the canonical damage-applied hook and records both Token and Actor identities, allowing damage-gated power events to resolve against their actual hit target.

## [3.5.0] - 2026-11-02

### Added
- Structured activation, targeting, damage, concentration, family metadata, and semantic animation profiles for all eighteen Elemental Control powers.
- Conditional Elemental Protection absorption that preserves the protection at or below its threshold, breaks it above the threshold, and applies only excess Health damage.
- Tier-derived 5-Focus choices for Elemental Sphere and Elemental Prison, plus exact Health-to-Focus transfer and undo for Elemental Reinforcement.
- Regression coverage for elemental attacks, areas, grabs, suffocation, protection tiers, Focus scaling, Reinforcement, and safe manual boundaries.

### Changed
- Elemental special effects remain explicit reminders because their outcome depends on the element configured on each actor-owned power.
- Elemental Sphere, Prison, Barrier, Infusion, and Protection effects now use concentration-owned markers and cleanup.

### Fixed
- Corrected Elemental Protection 4 to require Elemental Protection 3 and Rank 5, cost 20 Focus, and absorb 40 damage.
- Corrected Elemental Push's missing 1-space-per-Rank movement value and malformed punctuation.
- Corrected Elemental Ricochet's display name, copied typos, cumulative range reminder, and Fantastic repeat boundary.
- Prevented hydrated empty tier metadata from capping unrelated variable-Focus powers at zero.
- Corrected unlimited Focus-scaling dialog text so it no longer displays a `null` limit.

## [3.4.0] - 2026-11-02

### Added
- Structured activation, targeting, Focus, event, family metadata, and semantic animation profiles for all sixteen Omniversal Travel powers.
- Regression coverage for self, together, other, portal, Time-Out, and Instant Replay workflows.
- Variable Focus support for costs paid in fixed per-round increments, including exact 15-Focus Time-Out round blocks.

### Changed
- Dimensional, Multiversal, and Time travel destinations remain Narrator-controlled rather than moving tokens across scenes, universes, or timelines automatically.
- Time-Out variants create reversible manual-duration markers without freezing every world Actor or changing combat turns automatically.

### Fixed
- Corrected Time Travel's copied reaction trigger and malformed effect text to use its intended standard-or-movement travel workflow.
- Preserved Omniversal Travel family metadata when powers are imported or embedded on actors.

## [3.3.0] - 2026-11-02

### Added
- Structured automation and semantic effect-profile aliases for the Plasticity power family.
- Regression tests for Plasticity targeting, concentration effects, damage, conditions, and manual-rule boundaries.
- Structured Power Control activation and attack workflows with safe manual resolution for copied, boosted, dampened, stolen, and swapped abilities.
- A Destructible Objects Actor compendium with twelve neutral NPC-backed token profiles for walls, doors, street objects, vehicles, and building sections.
- Original system-owned token artwork and regression coverage for destructible profile Health, Damage Reduction, defenses, token bars, and manifest registration.

### Fixed
- Body Sheet and Stilt Steps now grant concentration-owned effects rather than permanent transferred effects.
- Corrected Rubberneck's copied description and Flexible Fingers' description typo.
- Restored legacy weapon damage inference when Foundry hydrates optional damage configuration to an empty object.
- Preserved Plasticity and Power Control family metadata when powers are imported or embedded on actors.
- Bumped the system and package version from 3.2.1 to 3.3.0; release validation now keeps the Foundry manifest, package metadata, lockfile, and download URL in sync.

## [3.2.1] - 2026-10-08

### Changed
- Consolidated the canonical system repository, issue tracker, manifest, releases, and documentation under `DeadEzrah` on GitHub.
- Replaced GitLab package publishing with a repository-owned GitHub Release script.

## [3.2.0] - 2026-10-08

### Added
- Condition automation for 18 additional power records, including escape-based grabs and webs, damage-gated stuns, and previously incomplete attack metadata.
- Regression coverage proving damage-gated conditions require positive matching damage and preserve Fantastic-hit requirements.
- Public `applyDamage` and `applyStatus` system APIs for encounter-authored Health damage, Focus damage, and actor conditions.
- Regression coverage for direct damage reduction, invalid damage rejection, condition aliasing, deduplication, and removal.

## [3.1.0] - 2026-10-08

### Added
- Native Basic, Darkvision, Light Amplification, Monochromatic, and Tremorsense/Radar Sense token vision controls, plus five-foot personal vision and Torch/Flashlight lighting in the Token HUD.
- CI validation for semantic effect profiles declared by compendium sources, embedded granted items, and automation presets.
- Structured condition outcomes for 22 additional powers, including target, source, and self-and-target recipients.
- Recipient regression coverage for source deduplication and self-and-target condition application.

### Changed
- Source outcomes now apply once per event regardless of selected target count.
- Self-and-target outcomes now create separate source and target applications.

### Fixed
- Corrected the setup artwork filename used by the Foundry system manifest.
- Preserved the structure-collapse effect-profile fallback during semantic validation.

## [3.0.0] - 2026-08-02

### Added
- Structured and expanded condition automation tracking and audit documentation.
- Blinded token sight automation with reversible undo behavior.
- Shared mutation permission preflight helper.
- Multiplayer GM/player smoke-test script artifacts and expanded result templates.
- Circumstance tagging support for condition modifier evaluation across item, sheet, and macro roll entry points.

### Changed
- Condition application target eligibility now strictly uses hit/fantastic-hit targets when attack outcomes are resolved.
- Readiness and compliance documentation updated to reflect current implementation state and pending authority lock items.

### Notes
- Official condition timing/eligibility authority lock remains in progress pending page-level citation extraction from official rules PDFs.
