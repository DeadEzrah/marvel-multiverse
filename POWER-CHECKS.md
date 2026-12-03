# Power checks

This is an inventory of the 474 power records in the source compendium, not a
claim that every power is fully tested. Each entry is identified by its source
folder and Foundry ID because some powers share names. The research JSON is not
a power record and is excluded.

## What has passed

On December 3, 2026, the existing automated suite passed 362 tests. Those tests
cover many power families and shared workflows, but a passing suite does not
establish that every power has passed every live gate.

The following are **documented partial live checks**, not complete per-power
certifications. Some are described as a batch rather than a separate result for
each power. The linked backlog and automation records describe the exact steps,
versions, and limitations:

- [Martial Arts checks](./BACKLOG.md#validation-and-test-coverage):
  Banging Heads, Do This All Day, Regain Focus, Attack Stance, Defense Stance,
  Brace for Impact, Counterstrike Technique, Reverse-Momentum Throw,
  Unflappable Poise, and Untouchable Position.
- [Melee Weapons checks](./BACKLOG.md#validation-and-test-coverage):
  Vicious Attack, Fast Attacks, Whirling Frenzy, Furious Attacks, Focused Fury,
  Exploit, Riposte, Hit n Run, and Unstoppable Assault.
- [Power follow-up checks](./BACKLOG.md#power-family-follow-up-3180):
  Inspiration, Keep Moving, and Operations Center. Inspiration's actual Melee
  dialog and roll were also checked on the hidden GM page, with the Roll
  button invoked programmatically. Operations Center's timed sweep was invoked
  directly, not by a real combat turn.
- [Other power checks](./BACKLOG.md#validation-and-test-coverage):
  Deafen, Double Tap, Weapons Blazing, Snap Shooting, Stopping Power,
  Covering Fire, Return Fire, Suppressive Fire, Point-Blank Parry, Kill Zone,
  Dance of Death, Orchestra of Overkill, Headshot, Sniping, Slow-Motion
  Shoot-Dodge, Fast Hands, Group Flight, and Energy Absorption.
- [Razorwebs](./BACKLOG.md#roll-ui-safety-pass-3173) has documented damage
  and undo checks; [Combat Trickery](./BACKLOG.md#effects-and-assets) was
  checked with optional effects disabled.
- [Telepathy checks](./BACKLOG.md#next-session): Memory Blip and Orders.
- [Elemental Barrier checks](./BACKLOG.md#elemental-barrier): placement,
  targeting, concentration, and cleanup.
- [Documented automation live gates](./AUTOMATION.md): Webtrapping,
  Spider-Pheromones, Static Illusion, Mental Shelter, Telepathy's Astral Form,
  Copy Psyche, Edit Memory, and Telepathic Possession. Manual boundaries remain
  where documented.
- [Additional documented live gates](./AUTOMATION.md) include:
  - Healing Hands; Elemental Blast, Burst, Barrage, Grab, Suffocation, Push,
    Reinforcement, and Supernova; Venom Burst; Thunder; Telekinetic Barrier;
    Ground-Shaking Stomp; Hellfire Chains; Vapors of Valtorr; and both Flare
    records. The initial list states these passed local and live gates without
    detailing every step for each one; the later family summaries describe
    additional specific checks.
  - Brawling, Evasion, Integrity, Wisdom, and Wisecracker: alternate defenses
    or Fantastic damage and stun in the Basic installed gates.
  - Telepathic Link: forced and willing link gates; Cloak and Cloak Group:
    concealment effect application and concentration cleanup.
  - Phase Self: activation, concentration effect, visual state, and cleanup.
  - Blink Barrage, Teleportal, Teleport Other, and Swap Places: the specific
    spending, cleanup, rejection, or opposed-check gates recorded in the
    Teleportation installed matrix.
  - Blur, Speed Blast, and Catch Bullets: Focus/effect/undo, Fantastic
    conditions/undo, and reaction target-number binding respectively.
  - Battle Plan, Change of Plans, and Focus Fire: Edge or concentration gates.
  - Levitation, Group Levitation, Telekinetic Protection 2, Telekinetic Grab,
    Telekinetic Sphere, and Telekinetic Toss: movement, targeting, marker,
    threshold, or damage-contract gates as individually described there.
  - Spider-Dodge, Venom Sword, Webgliding, and Webslinging: Trouble, Focus and
    bonus/undo, or movement calculations respectively.
  - Body Sheet, Body Sphere, Bounce Back, and Reverse Punch: Focus and
    concentration, condition removal, or attack outcome gates.
  - Corrupting Touch, DNA Manipulation, and Magic Masks: damage/marker/undo,
    target counts, or marker apply/undo respectively.
  - Summon Portal: Focus spend and concentration apply/undo.
  - Cure-All, Restore, and Resurrect: installed fixed target numbers; the
    Healing batch also reports broader shared restoration and undo gates.
  - Shrinking Dodge and Shield Wall: one-use Trouble or concentration-owned
    defensive Trouble in their respective installed matrices.
  - Danger Sense, Cosmic Awareness, and Detect Supers: transferred metadata
    or concentration in the Sixth Sense installed matrix.
- [Martial Arts stance gate](./BACKLOG.md#validation-and-test-coverage):
  Chain Strikes damage was checked with Attack Stance active.
- [Translation installed matrix](./BACKLOG.md#validation-and-test-coverage):
  all six comprehension checks, Detect Lie, and Indecipherable's coupled
  telepathic immunities were included in the documented family gates.

## What remains open

- Every non-pending entry below still needs the applicable per-power live
  matrix: source and rules review, targeting, success/failure/Fantastic,
  resources, application and undo, permission-sensitive player/GM paths,
  chat controls, optional effects and cleanup. Not every gate applies to every
  power; document why any gate is not applicable.
- **Partial evidence** means the power appears in the documented checks above;
  it is not a full pass. **Family-level evidence** means its family has
  documented migration and regression coverage, but this reconciliation has
  not established an individual live result for that power. Neither status
  certifies the entire matrix. Follow the family links below for the scope of
  the tests.
- The 90 **deferred: pending rules** entries are blocked scaffolds, not
  playable implementations. The user has identified these candidates as
  Secret Wars work and deferred them for now. Keep the existing safety block;
  verify the relevant owned source before implementing their rules later.
- For each batch, record the exact checks and limitations in the backlog,
  update this inventory, use tracked disposable world data, and verify cleanup.
  Do not overwrite existing embedded copies solely by matching their names.

## Power inventory

Family-level evidence is grouped by source folder and linked to its regression
test below. Family test coverage does not mean every listed power or every
gameplay path was individually exercised. The source folder `Placticity` is
the existing spelling of Plasticity.


### Basic

[Family regression tests](./tests/basic.test.mjs) | [Migration and live-gate summary](./BACKLOG.md#validation-and-test-coverage)

| Power | Foundry ID | Status |
| --- | --- | --- |
| [Accuracy 1](<./packs/_source/powers/Basic/accuracy-1.json>) | `PGSginCgCb9Jh5ev` | Open: family-level evidence only |
| [Accuracy 2](<./packs/_source/powers/Basic/accuracy-2.json>) | `KleJpemhmxJs6r7b` | Open: family-level evidence only |
| [Accuracy 3](<./packs/_source/powers/Basic/accuracy-3.json>) | `npV8Dk1lFzYww3mB` | Open: family-level evidence only |
| [Accuracy 4](<./packs/_source/powers/Basic/accuracy-4.json>) | `vvAff82Tqkg2SS1q` | Open: family-level evidence only |
| [Additional Limbs](<./packs/_source/powers/Basic/additional-limbs.json>) | `909yho4GgMb4QRlE` | Open: family-level evidence only |
| [Anger](<./packs/_source/powers/Basic/anger.json>) | `3BRcvFKqGlgbnabc` | Open: family-level evidence only |
| [Brawling](<./packs/_source/powers/Basic/brawling.json>) | `oNOWEQjs8ThfNr6O` | Open: partial evidence above |
| [Brilliance 1](<./packs/_source/powers/Basic/brilliance-1.json>) | `QMYbS40FNhofS1D0` | Open: family-level evidence only |
| [Brilliance 2](<./packs/_source/powers/Basic/brilliance-2.json>) | `Zae5MjyYaVokGTn4` | Open: family-level evidence only |
| [Brilliance 3](<./packs/_source/powers/Basic/brilliance-3.json>) | `w2wEPeluup9C303u` | Open: family-level evidence only |
| [Brilliance 4](<./packs/_source/powers/Basic/brilliance-4.json>) | `BoVI1rgKdF3yztsf` | Open: family-level evidence only |
| [Combat Trickery](<./packs/_source/powers/Basic/combat-trickery.json>) | `4zdHtVusW1bpoMQR` | Open: partial evidence above |
| [Discipline 1](<./packs/_source/powers/Basic/discipline-1.json>) | `DJXEOEEiYV7HT5Xa` | Open: family-level evidence only |
| [Discipline 2](<./packs/_source/powers/Basic/discipline-2.json>) | `jQxFaFlCQFdLe6Ru` | Open: family-level evidence only |
| [Discipline 3](<./packs/_source/powers/Basic/discipline-3.json>) | `UheHIZDWRzg9fHF4` | Open: family-level evidence only |
| [Discipline 4](<./packs/_source/powers/Basic/discipline-4.json>) | `NHFzyWIjdD24fZ1Q` | Open: family-level evidence only |
| [Disguise](<./packs/_source/powers/Basic/disguise.json>) | `ody1G0sSPcvPumiu` | Open: family-level evidence only |
| [Energy Absorption](<./packs/_source/powers/Basic/energy-absorption.json>) | `9M3g5S4KjZZ7X5dO` | Open: partial evidence above |
| [Environmental Protection](<./packs/_source/powers/Basic/environmental-protection.json>) | `hMqJO6IadE92wPVq` | Open: family-level evidence only |
| [Evasion](<./packs/_source/powers/Basic/evasion.json>) | `DEpW2tZg8a68twPH` | Open: partial evidence above |
| [Flight 1](<./packs/_source/powers/Basic/flight-1.json>) | `kIOp1OxUy6vh0hXV` | Open: family-level evidence only |
| [Flight 2](<./packs/_source/powers/Basic/flight-2.json>) | `fXqNhRTCpKGO9qyx` | Open: family-level evidence only |
| [Group Flight](<./packs/_source/powers/Basic/group-flight.json>) | `40tLCuK4uHYERhs3` | Open: partial evidence above |
| [Healing Factor](<./packs/_source/powers/Basic/healing-factor.json>) | `w0JXTcF5QKfGbpYA` | Open: family-level evidence only |
| [Heightened Senses 1](<./packs/_source/powers/Basic/heightened-senses-1.json>) | `tqrL9HjOYeRX1IXh` | Open: family-level evidence only |
| [Heightened Senses 2](<./packs/_source/powers/Basic/heightened-senses-2.json>) | `IJYTfpo7A0tahxPO` | Open: family-level evidence only |
| [Iconic Weapon](<./packs/_source/powers/Basic/iconic-weapon.json>) | `fignqKXlBvAnD4xy` | Open: family-level evidence only |
| [Inspiration](<./packs/_source/powers/Basic/inspiration.json>) | `2R91cvYJiOvcpkgy` | Open: partial evidence above |
| [Integrity](<./packs/_source/powers/Basic/integrity.json>) | `PGRJz0tbu73b76as` | Open: partial evidence above |
| [Mighty 1](<./packs/_source/powers/Basic/mighty-1.json>) | `2jcIdwe70jBOLfL3` | Open: family-level evidence only |
| [Mighty 2](<./packs/_source/powers/Basic/mighty-2.json>) | `b0XDPnQWiTLz4HPz` | Open: family-level evidence only |
| [Mighty 3](<./packs/_source/powers/Basic/mighty-3.json>) | `TLVyh39jd2cunceY` | Open: family-level evidence only |
| [Mighty 4](<./packs/_source/powers/Basic/mighty-4.json>) | `EXNGCYscdDNqIEzl` | Open: family-level evidence only |
| [Reinforced Skeleton](<./packs/_source/powers/Basic/reinforced-skeleton.json>) | `RBtcoWM0U10doVoW` | Open: family-level evidence only |
| [Shape-Shift](<./packs/_source/powers/Basic/shape-shift.json>) | `OsAk3mhZAtvGrl4e` | Open: family-level evidence only |
| [Slow-Motion Dodge](<./packs/_source/powers/Basic/slow-motion-dodge.json>) | `7baXplrfXa9PmJAf` | Open: family-level evidence only |
| [Sturdy 1](<./packs/_source/powers/Basic/sturdy-1.json>) | `P7n1zCUzTaosWBS1` | Open: family-level evidence only |
| [Sturdy 2](<./packs/_source/powers/Basic/sturdy-2.json>) | `hsnCEEZan02fsZBy` | Open: family-level evidence only |
| [Sturdy 3](<./packs/_source/powers/Basic/sturdy-3.json>) | `V0U97kSFgUq7CHgz` | Open: family-level evidence only |
| [Sturdy 4](<./packs/_source/powers/Basic/sturdy-4.json>) | `LYbCFkz7lIQNPEGX` | Open: family-level evidence only |
| [Uncanny 1](<./packs/_source/powers/Basic/uncanny-1.json>) | `qJAahZYu0b5RQUoJ` | Open: family-level evidence only |
| [Uncanny 2](<./packs/_source/powers/Basic/uncanny-2.json>) | `kmR7R6dAh8LBoSzC` | Open: family-level evidence only |
| [Uncanny 3](<./packs/_source/powers/Basic/uncanny-3.json>) | `JzAWnye5xj2y98y1` | Open: family-level evidence only |
| [Uncanny 4](<./packs/_source/powers/Basic/uncanny-4.json>) | `s1RvyuAo0EEJON2X` | Open: family-level evidence only |
| [Wisdom](<./packs/_source/powers/Basic/wisdom.json>) | `IHiJS6dFPLqNbLrl` | Open: partial evidence above |
| [Wisecracker](<./packs/_source/powers/Basic/wisecracker.json>) | `EeGxUE2qC2D2xw4W` | Open: partial evidence above |

### Elemental Control

[Family regression tests](./tests/elemental-control.test.mjs) | [Migration and live-gate summary](./BACKLOG.md#validation-and-test-coverage)

| Power | Foundry ID | Status |
| --- | --- | --- |
| [Elemental Barrage](<./packs/_source/powers/Elemental Control/elemental-barrage.json>) | `x5OfOd7ILzUlNNyJ` | Open: partial evidence above |
| [Elemental Barrier](<./packs/_source/powers/Elemental Control/elemental-barrier.json>) | `zkVX8zOw5qfMYfD9` | Open: partial evidence above |
| [Elemental Blast](<./packs/_source/powers/Elemental Control/elemental-blast.json>) | `Cz7c9k885Re44lpo` | Open: partial evidence above |
| [Elemental Burst](<./packs/_source/powers/Elemental Control/elemental-burst.json>) | `JHf4TJL7ALLgVN3l` | Open: partial evidence above |
| [Elemental Form](<./packs/_source/powers/Elemental Control/elemental-form.json>) | `uekaqx26OJ4VwJGO` | Open: family-level evidence only |
| [Elemental Grab](<./packs/_source/powers/Elemental Control/elemental-grab.json>) | `mWXeEvjajUtWX39E` | Open: partial evidence above |
| [Elemental Infusion](<./packs/_source/powers/Elemental Control/elemental-infusion.json>) | `Xt9J2unG1w68nsdG` | Open: family-level evidence only |
| [Elemental Prison](<./packs/_source/powers/Elemental Control/elemental-prison.json>) | `lr3rThthGHpix0tv` | Open: family-level evidence only |
| [Elemental Protection 1](<./packs/_source/powers/Elemental Control/elemental-protection-1.json>) | `uAoyI1Aq2lNWhYLG` | Open: family-level evidence only |
| [Elemental Protection 2](<./packs/_source/powers/Elemental Control/elemental-protection-2.json>) | `uAHD0MlhlyVNnT7J` | Open: family-level evidence only |
| [Elemental Protection 3](<./packs/_source/powers/Elemental Control/elemental-protection-3.json>) | `kLIU9Me8SZFWsOeG` | Open: family-level evidence only |
| [Elemental Protection 4](<./packs/_source/powers/Elemental Control/elemental-protection-4.json>) | `n28rLuFVkYSp5csC` | Open: family-level evidence only |
| [Elemental Push](<./packs/_source/powers/Elemental Control/elemental-push.json>) | `KOGbtsAQoEHQm7gg` | Open: partial evidence above |
| [Elemental Reinforcement](<./packs/_source/powers/Elemental Control/elemental-reinforcement.json>) | `nyKscEr5uelrWgB7` | Open: partial evidence above |
| [Elemental Ricochet](<./packs/_source/powers/Elemental Control/elemental-richochet.json>) | `ZzRySxUQjMJ6rZ7S` | Open: family-level evidence only |
| [Elemental Sphere](<./packs/_source/powers/Elemental Control/elemental-sphere.json>) | `qKhobZEaQVw29cpQ` | Open: family-level evidence only |
| [Elemental Suffocation](<./packs/_source/powers/Elemental Control/elemental-suffocation.json>) | `a5rTPgLh7aQov52M` | Open: partial evidence above |
| [Supernova](<./packs/_source/powers/Elemental Control/supernova.json>) | `SijZLH7oqfXV2XmU` | Open: partial evidence above |

### Healing

[Family regression tests](./tests/healing.test.mjs) | [Migration and live-gate summary](./BACKLOG.md#validation-and-test-coverage)

| Power | Foundry ID | Status |
| --- | --- | --- |
| [Cure-All](<./packs/_source/powers/Healing/cure-all.json>) | `6goSiNmcwFHgClky` | Open: partial evidence above |
| [Healing Hands](<./packs/_source/powers/Healing/healing-hands.json>) | `v4wnQsxkb32CNQay` | Open: partial evidence above |
| [Let's Go](<./packs/_source/powers/Healing/lets-go.json>) | `SFcAMa7qxFfSbeaG` | Open: family-level evidence only |
| [Never Surrender](<./packs/_source/powers/Healing/never-surrender.json>) | `NckTxGoxDB7CAQTN` | Open: family-level evidence only |
| [Restore](<./packs/_source/powers/Healing/restore.json>) | `z976UT36V8Bl8Raw` | Open: partial evidence above |
| [Resurrect](<./packs/_source/powers/Healing/resurrect.json>) | `bYUfeVm2l1Bru6Zs` | Open: partial evidence above |
| [Soothing Touch](<./packs/_source/powers/Healing/soothing-touch.json>) | `9I9DWkokKaIbn5Z6` | Open: family-level evidence only |

### Iconic Item

| Power | Foundry ID | Status |
| --- | --- | --- |
| [Adamantium](<./packs/_source/powers/Iconic Item/adamantium.json>) | `lCJPoQiUTKEM3ndQ` | Deferred: pending rules |
| [Allspeak](<./packs/_source/powers/Iconic Item/allspeak.json>) | `DNHPCSmP9RUnVXTN` | Deferred: pending rules |
| [Anti-Gravity Disc](<./packs/_source/powers/Iconic Item/anti-gravity-disc.json>) | `H4e6hlZ2eHcVSvpr` | Deferred: pending rules |
| [Anti-Metal](<./packs/_source/powers/Iconic Item/anti-metal.json>) | `CYh5qVHLqAzud8l1` | Deferred: pending rules |
| [Asgardian Transformation](<./packs/_source/powers/Iconic Item/asgardian-transformation.json>) | `KwrnhnXOlOX41M4B` | Deferred: pending rules |
| [Attunable](<./packs/_source/powers/Iconic Item/attunable.json>) | `3rpm8DnGzUMI3lWE` | Deferred: pending rules |
| [Bandaging](<./packs/_source/powers/Iconic Item/bandaging.json>) | `4EZIiZCHK5LnO2kE` | Deferred: pending rules |
| [Constructable](<./packs/_source/powers/Iconic Item/constructable.json>) | `AgJwznUCjKsGrvhG` | Deferred: pending rules |
| [Damage Switch](<./packs/_source/powers/Iconic Item/damage-switch.json>) | `LVAzTOdfQW8NOPPk` | Deferred: pending rules |
| [Darkforce Attack](<./packs/_source/powers/Iconic Item/darkforce-attack.json>) | `Pr9vffBG0XGLxoHv` | Deferred: pending rules |
| [Effect Options](<./packs/_source/powers/Iconic Item/effect-options.json>) | `wX8Qfa95RAwy9Hts` | Deferred: pending rules |
| [Entangled](<./packs/_source/powers/Iconic Item/entangled.json>) | `2Df8PR5jTlRfwE18` | Deferred: pending rules |
| [Glider](<./packs/_source/powers/Iconic Item/glider.json>) | `YckqXg4oXXTncw8f` | Deferred: pending rules |
| [Godkiller](<./packs/_source/powers/Iconic Item/godkiller.json>) | `II0PpYlbXoOU67yg` | Deferred: pending rules |
| [Iconic Item](<./packs/_source/powers/Iconic Item/iconic-item.json>) | `jJj6p6HYMrp5o7vE` | Deferred: pending rules |
| [Mysterium](<./packs/_source/powers/Iconic Item/mysterium.json>) | `7Sop8JGSyeKz6B6K` | Deferred: pending rules |
| [Neganite](<./packs/_source/powers/Iconic Item/neganite.json>) | `3Cl5WK35vtCSXhJw` | Deferred: pending rules |
| [Nuform](<./packs/_source/powers/Iconic Item/nuform.json>) | `wLe6OOgrCb2FdWz0` | Deferred: pending rules |
| [Psychic Link](<./packs/_source/powers/Iconic Item/psychic-link.json>) | `wbqFb7BIp1aBjLVm` | Deferred: pending rules |
| [Ranged](<./packs/_source/powers/Iconic Item/ranged.json>) | `3X4PxleGIiU5ar8H` | Deferred: pending rules |
| [Reduced Focus](<./packs/_source/powers/Iconic Item/reduced-focus.json>) | `Wdm5B62r5YlWzNdL` | Deferred: pending rules |
| [Returns When Thrown](<./packs/_source/powers/Iconic Item/returns-when-thrown.json>) | `zvUfGz9lfuwdCVoy` | Deferred: pending rules |
| [Reverbium](<./packs/_source/powers/Iconic Item/reverbium.json>) | `U5W3Pzr9itpqOycr` | Deferred: pending rules |
| [Sacrifice](<./packs/_source/powers/Iconic Item/sacrifice.json>) | `hkGYwqDYG48SUV2T` | Deferred: pending rules |
| [Salvation](<./packs/_source/powers/Iconic Item/salvation.json>) | `zX3EuElTCrJLR4uD` | Deferred: pending rules |
| [Stackable](<./packs/_source/powers/Iconic Item/stackable.json>) | `N4WSrc6kZ0PHFXRA` | Deferred: pending rules |
| [Summonable](<./packs/_source/powers/Iconic Item/summonable.json>) | `iaIpPAaQEQCMIEgd` | Deferred: pending rules |
| [Swingline](<./packs/_source/powers/Iconic Item/swingline.json>) | `dSQPxFP2rMfepDzQ` | Deferred: pending rules |
| [Toolkit](<./packs/_source/powers/Iconic Item/toolkit.json>) | `dZb1VuGk3UVzw3EV` | Deferred: pending rules |
| [Unkillable](<./packs/_source/powers/Iconic Item/unkillable.json>) | `RkFbgYRV3V9p7PfO` | Deferred: pending rules |
| [Unmovable](<./packs/_source/powers/Iconic Item/unmovable.json>) | `KwI8l1MKuUDk87xE` | Deferred: pending rules |
| [Uru](<./packs/_source/powers/Iconic Item/uru.json>) | `SR77LTgkEGNUsjKf` | Deferred: pending rules |
| [Vibranium](<./packs/_source/powers/Iconic Item/vibranium.json>) | `ppx7eDL905Lx0cyQ` | Deferred: pending rules |
| [Warp Portal](<./packs/_source/powers/Iconic Item/warp-portal.json>) | `8cNYBkPtNMNvh0Fk` | Deferred: pending rules |
| [Weapon](<./packs/_source/powers/Iconic Item/weapon.json>) | `LbrQ5aHQ38xTa8Oh` | Deferred: pending rules |

### Illusion

[Family regression tests](./tests/illusion.test.mjs) | [Migration and live-gate summary](./BACKLOG.md#validation-and-test-coverage)

| Power | Foundry ID | Status |
| --- | --- | --- |
| [Animated Illusion](<./packs/_source/powers/Illusion/animated-illusion.json>) | `z6HFnRaGe5Ai9Gcj` | Open: family-level evidence only |
| [Darkness](<./packs/_source/powers/Illusion/darkness.json>) | `KAYwjTeGE8UK1X26` | Open: family-level evidence only |
| [Dazzle](<./packs/_source/powers/Illusion/dazzle.json>) | `g8gZYnqqAaNwBQid` | Open: family-level evidence only |
| [Deafen](<./packs/_source/powers/Illusion/deafen.json>) | `H8Y7u4G1KHFGsNIo` | Open: partial evidence above |
| [Extend Invisibility](<./packs/_source/powers/Illusion/extend-invisibility.json>) | `UbhhYpzKg4XTis2V` | Open: family-level evidence only |
| [Flare](<./packs/_source/powers/Illusion/flare.json>) | `d0SzUJAfpWMwyj4i` | Open: partial evidence above |
| [Grand Illusion](<./packs/_source/powers/Illusion/grand-illusion.json>) | `UQG3sZnzI8JvK34o` | Open: family-level evidence only |
| [Group Invisibility](<./packs/_source/powers/Illusion/group-invisiblity.json>) | `QmqlPEAYZPyx37fQ` | Open: family-level evidence only |
| [Illumination](<./packs/_source/powers/Illusion/illumination.json>) | `MogcilX99AUMJlqJ` | Open: family-level evidence only |
| [Invisibility](<./packs/_source/powers/Illusion/invisiblity.json>) | `nTfvYGskLZUrx4yv` | Open: family-level evidence only |
| [Mirror Images](<./packs/_source/powers/Illusion/mirror-images.json>) | `IBkz80gRi2Kq3Tgt` | Open: family-level evidence only |
| [Silence Area](<./packs/_source/powers/Illusion/silence-area.json>) | `kpLyMXpRNWinP9Qc` | Open: family-level evidence only |
| [Silence Self](<./packs/_source/powers/Illusion/silence-self.json>) | `k7TZTHQgTxF8JZOl` | Open: family-level evidence only |
| [Static Illusion](<./packs/_source/powers/Illusion/static-illusion.json>) | `amZjw9TfD60MXrdb` | Open: partial evidence above |

### Luck

[Family regression tests](./tests/luck.test.mjs) | [Migration and live-gate summary](./BACKLOG.md#validation-and-test-coverage)

| Power | Foundry ID | Status |
| --- | --- | --- |
| [Charmed Life](<./packs/_source/powers/Luck/charmed-life.json>) | `XGaRTk8xwYBUUYdo` | Open: family-level evidence only |
| [Evil Eye](<./packs/_source/powers/Luck/evil-eye.json>) | `zFthXeiXzdI646hT` | Open: family-level evidence only |
| [Jinx You](<./packs/_source/powers/Luck/jinx-you.json>) | `c2t2WUvH8Bx4Qnzi` | Open: family-level evidence only |
| [Jinx You All](<./packs/_source/powers/Luck/jinx-you-all.json>) | `5BtL6zSWMG42soLy` | Open: family-level evidence only |
| [Lucky Me](<./packs/_source/powers/Luck/lucky-me.json>) | `UZ4cyX6vkKsp2qKU` | Open: family-level evidence only |
| [Lucky Us](<./packs/_source/powers/Luck/lucky-us.json>) | `MfC05kdl2BW3ql4R` | Open: family-level evidence only |
| [Lucky You](<./packs/_source/powers/Luck/lucky-you.json>) | `aDQAA9CNtLbW8OoP` | Open: family-level evidence only |
| [Real Jinx](<./packs/_source/powers/Luck/real-jinx.json>) | `melmQel0EKI6x1Dz` | Open: family-level evidence only |
| [Wish You Luck](<./packs/_source/powers/Luck/wish-you-luck.json>) | `ZG9F6lSg6MlALFvP` | Open: family-level evidence only |

### Magic

[Family regression tests](./tests/magic.test.mjs) | [Migration and live-gate summary](./BACKLOG.md#validation-and-test-coverage)

| Power | Foundry ID | Status |
| --- | --- | --- |
| [Astral Form](<./packs/_source/powers/Magic/astral-form.json>) | `pvg1QjA30yjezvdo` | Open: family-level evidence only |
| [Bolts of Balthakk](<./packs/_source/powers/Magic/bolts-of-balthakk.json>) | `GhjxXA8ABH7x1jxK` | Open: family-level evidence only |
| [Brain Drain](<./packs/_source/powers/Magic/brain-drain.json>) | `uVAbi9P9RYp53tbd` | Open: family-level evidence only |
| [Crimson Bands of Cyttorak](<./packs/_source/powers/Magic/crimson-bands-of-cyttorak.json>) | `OI0s6FeixVS32Ldd` | Open: family-level evidence only |
| [Dispel Spell](<./packs/_source/powers/Magic/dispel spell.json>) | `YLFowRuCN6RmwFJT` | Open: family-level evidence only |
| [Exorcism](<./packs/_source/powers/Magic/exorcism.json>) | `xrEfjEK7oB1VA4fD` | Open: family-level evidence only |
| [Flames of the Faltine](<./packs/_source/powers/Magic/flames-of-the-faltine.json>) | `RfsCKQU8tWB5Rk4Z` | Open: family-level evidence only |
| [Flare](<./packs/_source/powers/Magic/flare.json>) | `2aQHQOVeiUExVcAE` | Open: partial evidence above |
| [Hellfire Chains](<./packs/_source/powers/Magic/hellfire-chains.json>) | `AhaKZGaOmEqkh4G9` | Open: partial evidence above |
| [Hex Bolt](<./packs/_source/powers/Magic/hex-bolt.json>) | `PqMGbwWoHM2H0rfK` | Open: family-level evidence only |
| [Icy Tendrils of Ikthalon](<./packs/_source/powers/Magic/icy-tendrils-of-ikthalon.json>) | `NsfZ2oporYhr2IT8` | Open: family-level evidence only |
| [Images of Ikonn](<./packs/_source/powers/Magic/images-of-ikonn.json>) | `anaDtpKD08igwRnw` | Open: family-level evidence only |
| [Jinx](<./packs/_source/powers/Magic/jinx.json>) | `Eo5QSSdqjtr42x2A` | Open: family-level evidence only |
| [Leech Life](<./packs/_source/powers/Magic/leech-life.json>) | `ESdydSYhUDvegH7Z` | Open: family-level evidence only |
| [Mists of Morpheus](<./packs/_source/powers/Magic/mists-of-morpheus.json>) | `mPOPW6GvHs9VHJnN` | Open: family-level evidence only |
| [Mists of Munnopor](<./packs/_source/powers/Magic/mists-of-munnopor.json>) | `YwsMZGbuxOUNl2rP` | Open: family-level evidence only |
| [Penance Stare](<./packs/_source/powers/Magic/penance-stare.json>) | `2dQaSNXwxLgCCc7l` | Open: family-level evidence only |
| [Possess Vehicle](<./packs/_source/powers/Magic/possess-vehicle.json>) | `SCLpSbnaqoJtL78c` | Open: family-level evidence only |
| [Possession](<./packs/_source/powers/Magic/possession.json>) | `dtxJjb9n0ZGigoO3` | Open: family-level evidence only |
| [Powerful Hex](<./packs/_source/powers/Magic/powerful-hex.json>) | `qWDa0D8ya0WxGWXK` | Open: family-level evidence only |
| [Probability Manipulation Hex](<./packs/_source/powers/Magic/probability-manipulation-hex.json>) | `RQB2iJt50ZNhVT7P` | Open: family-level evidence only |
| [Protection Hex](<./packs/_source/powers/Magic/protection-hex.json>) | `O22d9LoXeOo1EUFQ` | Open: family-level evidence only |
| [Sense Sins](<./packs/_source/powers/Magic/sense-sins.json>) | `Bi5fPElJhdu9DXLM` | Open: family-level evidence only |
| [Sense Supernatural](<./packs/_source/powers/Magic/sense-supernatural.json>) | `OmF9FVy0G4rBW6tB` | Open: family-level evidence only |
| [Shield of the Seraphim](<./packs/_source/powers/Magic/shield-of-the-seraphim.json>) | `DZvKe6d55tlqfQoJ` | Open: family-level evidence only |
| [Summon Portal](<./packs/_source/powers/Magic/summon-portal.json>) | `81NFpoxl6jVRUsPq` | Open: partial evidence above |
| [Vapors of Valtorr](<./packs/_source/powers/Magic/vapors-of-valtorr.json>) | `Jmvdg1hkbsm4nmat` | Open: partial evidence above |
| [Winds of Watoomb](<./packs/_source/powers/Magic/winds-of-watoomb.json>) | `uIsFufDuPY3G5MA2` | Open: family-level evidence only |

### Martial Arts

[Family regression tests](./tests/martial-arts-damage.test.mjs) | [Migration and live-gate summary](./BACKLOG.md#validation-and-test-coverage)

| Power | Foundry ID | Status |
| --- | --- | --- |
| [Always Ready](<./packs/_source/powers/Martial Arts/always-ready.json>) | `8MaB6fHzANxJzpbq` | Open: family-level evidence only |
| [Attack Stance](<./packs/_source/powers/Martial Arts/attack-stance.json>) | `cCVjyNL1fTcyAq9g` | Open: partial evidence above |
| [Banging Heads](<./packs/_source/powers/Martial Arts/banging-heads.json>) | `3YPAuV8JaTpZ0cEy` | Open: partial evidence above |
| [Brace for Impact](<./packs/_source/powers/Martial Arts/brace-for-impact.json>) | `0Q2XBi8YlDhDtZFu` | Open: partial evidence above |
| [Chain Strikes](<./packs/_source/powers/Martial Arts/chain-strikes.json>) | `VgnrsJpoaA3ysnyT` | Open: partial evidence above |
| [Counterstrike Technique](<./packs/_source/powers/Martial Arts/counterstrike-technique.json>) | `Z2bM6AFg0F0jtzm3` | Open: partial evidence above |
| [Crushing Grip](<./packs/_source/powers/Martial Arts/crushing-grip.json>) | `uWguE3aZGX6ZuHYv` | Open: family-level evidence only |
| [Defense Stance](<./packs/_source/powers/Martial Arts/defense-stance.json>) | `UiskRuZdy6bbwGEx` | Open: partial evidence above |
| [Do This All Day](<./packs/_source/powers/Martial Arts/do-this-all-day.json>) | `Ppt16p6K3tw1hz9e` | Open: partial evidence above |
| [Fast Strikes](<./packs/_source/powers/Martial Arts/fast-strikes.json>) | `dWG6wJa9DP1iEFxK` | Open: family-level evidence only |
| [Flying Double Kick](<./packs/_source/powers/Martial Arts/flying-double-kick.json>) | `zwMNsvxAe63Xdw8S` | Open: family-level evidence only |
| [Focused Strike](<./packs/_source/powers/Martial Arts/focused-strike.json>) | `aUO9Rmlx2HWYGUJM` | Open: family-level evidence only |
| [Grappling Technique](<./packs/_source/powers/Martial Arts/grappling-technique.json>) | `0f6fOwThDIGLrbxE` | Open: family-level evidence only |
| [Leaping Leglock](<./packs/_source/powers/Martial Arts/leaping-leglock.json>) | `fOFxcjAdSKeQZus0` | Open: family-level evidence only |
| [Leg Sweep](<./packs/_source/powers/Martial Arts/leg-sweep.json>) | `fM2OkLfs31Qs3pVv` | Open: family-level evidence only |
| [Regain Focus](<./packs/_source/powers/Martial Arts/regain-focus.json>) | `3KXG7PwIAMA1msUn` | Open: partial evidence above |
| [Reverse-Momentum Throw](<./packs/_source/powers/Martial Arts/reverse-momentum-throw.json>) | `GEmxVDGmNMFNgsnP` | Open: partial evidence above |
| [Spin & Throw](<./packs/_source/powers/Martial Arts/spin-n-throw.json>) | `JEItlxBepX3mNGdp` | Open: family-level evidence only |
| [Unflappable Poise](<./packs/_source/powers/Martial Arts/unflappable-poise.json>) | `TAhre265tkdXG3fu` | Open: partial evidence above |
| [Untouchable Position](<./packs/_source/powers/Martial Arts/untouchable-position.json>) | `owsgvdOSYAkIY3Ip` | Open: partial evidence above |

### Melee Weapons

[Family regression tests](./tests/melee-weapons-damage.test.mjs) | [Migration and live-gate summary](./BACKLOG.md#validation-and-test-coverage)

| Power | Foundry ID | Status |
| --- | --- | --- |
| [Exploit](<./packs/_source/powers/Melee Weapons/exploit.json>) | `f1IE064VUilnDSXd` | Open: partial evidence above |
| [Fast Attacks](<./packs/_source/powers/Melee Weapons/fast-attacks.json>) | `oHdjIgnfjQUQYAlS` | Open: partial evidence above |
| [Focused Fury](<./packs/_source/powers/Melee Weapons/focused-fury.json>) | `8DvKqA6FlcJxPMl3` | Open: partial evidence above |
| [Furious Attacks](<./packs/_source/powers/Melee Weapons/furious-attacks.json>) | `Tk0OXCyok6Xa7eaG` | Open: partial evidence above |
| [Hit n Run](<./packs/_source/powers/Melee Weapons/hit-n-run.json>) | `lhbm38sUTPjW0FuB` | Open: partial evidence above |
| [Riposte](<./packs/_source/powers/Melee Weapons/riposte.json>) | `HAHFUMq6WfsIo18p` | Open: partial evidence above |
| [Unstoppable Assault](<./packs/_source/powers/Melee Weapons/unstoppable-assault.json>) | `7S1bp3kpzzuaQSue` | Open: partial evidence above |
| [Vicious Attack](<./packs/_source/powers/Melee Weapons/vicious-attack.json>) | `wJyB7ojAhEU1JsPL` | Open: partial evidence above |
| [Whirling Frenzy](<./packs/_source/powers/Melee Weapons/whirling-frenzy.json>) | `3M1lf4tmhqJFOo9x` | Open: partial evidence above |

### Narrative

[Family regression tests](./tests/narrative.test.mjs) | [Migration and live-gate summary](./BACKLOG.md#validation-and-test-coverage)

| Power | Foundry ID | Status |
| --- | --- | --- |
| [Corrupting Touch](<./packs/_source/powers/Narrative/corrupting-touch.json>) | `LYuNh3JICumqoLIN` | Open: partial evidence above |
| [DNA Manipulation](<./packs/_source/powers/Narrative/dna-manipulation.json>) | `9RDhSNtOACNty7s5` | Open: partial evidence above |
| [Magic Masks](<./packs/_source/powers/Narrative/magic-masks.json>) | `nHXeCawCzySFFV1b` | Open: partial evidence above |

### Omniversal Travel

[Family regression tests](./tests/omniversal-travel.test.mjs) | [Migration and live-gate summary](./BACKLOG.md#validation-and-test-coverage)

| Power | Foundry ID | Status |
| --- | --- | --- |
| [Dimensional Portal](<./packs/_source/powers/Omniversal Travel/dimensional-portal.json>) | `exSy6CSOqsIgiIV6` | Open: family-level evidence only |
| [Dimensional Travel](<./packs/_source/powers/Omniversal Travel/dimensional-travel.json>) | `7IKeclR3HmLlg8PJ` | Open: family-level evidence only |
| [Dimensional Travel Other](<./packs/_source/powers/Omniversal Travel/dimensional-travel-other.json>) | `BuQKwpyjSMKrfTjY` | Open: family-level evidence only |
| [Dimensional Travel Together](<./packs/_source/powers/Omniversal Travel/dimensional-travel-together.json>) | `NuM6rfHJ5GI71FpS` | Open: family-level evidence only |
| [Instant Replay](<./packs/_source/powers/Omniversal Travel/instant-replay.json>) | `ZXQR48EbU8BaYp7p` | Open: family-level evidence only |
| [Multiversal Portal](<./packs/_source/powers/Omniversal Travel/multiversal-portal.json>) | `tdVRXcfzF7ngk0yH` | Open: family-level evidence only |
| [Multiversal Travel](<./packs/_source/powers/Omniversal Travel/multiversal-travel.json>) | `B7tDFbEKePc4fgpi` | Open: family-level evidence only |
| [Multiversal Travel Other](<./packs/_source/powers/Omniversal Travel/multiversal-travel-other.json>) | `TVbUIZRvpwJm2WuY` | Open: family-level evidence only |
| [Multiversal Travel Together](<./packs/_source/powers/Omniversal Travel/multiversal-travel-together.json>) | `2xVCQXkWTJWUm32H` | Open: family-level evidence only |
| [Time Portal](<./packs/_source/powers/Omniversal Travel/time-portal.json>) | `bX9xalyCyUliIzhM` | Open: family-level evidence only |
| [Time Travel](<./packs/_source/powers/Omniversal Travel/time-travel.json>) | `8s2Ntjrl8l9cgkEX` | Open: family-level evidence only |
| [Time Travel Other](<./packs/_source/powers/Omniversal Travel/time-travel-other.json>) | `80YxXbHUg3oHXmYR` | Open: family-level evidence only |
| [Time Travel Together](<./packs/_source/powers/Omniversal Travel/time-travel-together.json>) | `sqv4wwNdSNqcHjK1` | Open: family-level evidence only |
| [Time-Out](<./packs/_source/powers/Omniversal Travel/time-out.json>) | `ZtXgGjw7sDJsXGre` | Open: family-level evidence only |
| [Time-Out Bubble](<./packs/_source/powers/Omniversal Travel/time-out-bubble.json>) | `XFnYlW1pW0WM0E13` | Open: family-level evidence only |
| [Time-Out Tag](<./packs/_source/powers/Omniversal Travel/time-out-tag.json>) | `x0GttbkC39eimJvU` | Open: family-level evidence only |

### Phasing

[Family regression tests](./tests/phasing.test.mjs) | [Migration and live-gate summary](./BACKLOG.md#validation-and-test-coverage)

| Power | Foundry ID | Status |
| --- | --- | --- |
| [Disrupt Electronics](<./packs/_source/powers/Phasing/disrupt-electronics.json>) | `UG62Wp4Zf4UpJ2Bu` | Open: family-level evidence only |
| [Disrupt Nerves](<./packs/_source/powers/Phasing/disrupt-nerves.json>) | `BVJ5suzFGQxWOsNy` | Open: family-level evidence only |
| [Disrupt Person](<./packs/_source/powers/Phasing/disrupt-person.json>) | `A70FXgxaGzAv5AcS` | Open: family-level evidence only |
| [Partial Phase](<./packs/_source/powers/Phasing/partial-phase.json>) | `JoThmu1ngxpU6xbz` | Open: family-level evidence only |
| [Phase Object](<./packs/_source/powers/Phasing/phase-object.json>) | `oI7dXbod4ih0ea83` | Open: family-level evidence only |
| [Phase Other](<./packs/_source/powers/Phasing/phase-other.json>) | `GamVyogzOr61l04W` | Open: family-level evidence only |
| [Phase Self](<./packs/_source/powers/Phasing/phase-self.json>) | `al7lhotKjUYoRVeZ` | Open: partial evidence above |
| [Phase Walk](<./packs/_source/powers/Phasing/phase-walk.json>) | `RrvwzQqdCGu2SQJ7` | Open: family-level evidence only |
| [Quick Phase](<./packs/_source/powers/Phasing/quick-phase.json>) | `lNwrLtAxYuauivLT` | Open: family-level evidence only |

### Placticity

[Family regression tests](./tests/plasticity.test.mjs) | [Migration and live-gate summary](./BACKLOG.md#validation-and-test-coverage)

| Power | Foundry ID | Status |
| --- | --- | --- |
| [Body Sheet](<./packs/_source/powers/Placticity/body-sheet.json>) | `R128rlNSkXlJSpx4` | Open: partial evidence above |
| [Body Sphere](<./packs/_source/powers/Placticity/body-sphere.json>) | `BYuRscd9D6akdwkr` | Open: partial evidence above |
| [Bounce Back](<./packs/_source/powers/Placticity/bounce-back.json>) | `WnQEnG1uzvEYQqJJ` | Open: partial evidence above |
| [Coiling Crush](<./packs/_source/powers/Placticity/coiling-crush.json>) | `RYfaKNoA6JPVpTEc` | Open: family-level evidence only |
| [Extended Reach 1](<./packs/_source/powers/Placticity/extended-reach-1.json>) | `UxgMUMU0XKHyujjv` | Open: family-level evidence only |
| [Extended Reach 2](<./packs/_source/powers/Placticity/extended-reach-2.json>) | `U05Ab1iyXVoqifyw` | Open: family-level evidence only |
| [Flexible Bones 1](<./packs/_source/powers/Placticity/flexible-bones-1.json>) | `BSwvmn7hr3cMkOJA` | Open: family-level evidence only |
| [Flexible Bones 2](<./packs/_source/powers/Placticity/flexible-bones-2.json>) | `tdZP26lpAxILt7kG` | Open: family-level evidence only |
| [Flexible Fingers](<./packs/_source/powers/Placticity/flexible-fingers.json>) | `IIO8sNoSsyZbmq6h` | Open: family-level evidence only |
| [Reverse Punch](<./packs/_source/powers/Placticity/reverse-punch.json>) | `6Q33kB176ofDFybB` | Open: partial evidence above |
| [Rubberneck](<./packs/_source/powers/Placticity/rubberneck.json>) | `nMTDO07M0v0MOjph` | Open: family-level evidence only |
| [Slip Free](<./packs/_source/powers/Placticity/slip-free.json>) | `9XnFJOgVAcoROUip` | Open: family-level evidence only |
| [Stilt Steps](<./packs/_source/powers/Placticity/stilt-steps.json>) | `TECXR5BEZFzL5Tmo` | Open: family-level evidence only |

### Power Control

[Family regression tests](./tests/power-control.test.mjs) | [Migration and live-gate summary](./BACKLOG.md#validation-and-test-coverage)

| Power | Foundry ID | Status |
| --- | --- | --- |
| [Boost Powers](<./packs/_source/powers/Power Control/boost-powers.json>) | `V29Yrxdf0uiGQgMF` | Open: family-level evidence only |
| [Bump Power](<./packs/_source/powers/Power Control/bump-power.json>) | `CdzRWVpRIkIE0q4l` | Open: family-level evidence only |
| [Clone Moves](<./packs/_source/powers/Power Control/clone-moves.json>) | `R0p4cCKaDpzuT5rg` | Open: family-level evidence only |
| [Clone Powers](<./packs/_source/powers/Power Control/clone-powers.json>) | `BxhBgaYU4kYyj8kw` | Open: family-level evidence only |
| [Copy Ability](<./packs/_source/powers/Power Control/copy-ability.json>) | `70iVIHunMilPC6X6` | Open: family-level evidence only |
| [Copy Power](<./packs/_source/powers/Power Control/copy-power.json>) | `Nxyy9AWiSUua6qcs` | Open: family-level evidence only |
| [Copy Trait](<./packs/_source/powers/Power Control/copy-trait.json>) | `OREzBrmLivjDM1Dn` | Open: family-level evidence only |
| [Dampen Power](<./packs/_source/powers/Power Control/dampen-power.json>) | `mCxCY7qZZw1XlEST` | Open: family-level evidence only |
| [Power Slider](<./packs/_source/powers/Power Control/power-slider.json>) | `bE7scjHAROnD6dwa` | Open: family-level evidence only |
| [Shut Down Powers](<./packs/_source/powers/Power Control/shut-down-powers.json>) | `Hy1zEysfam1HDWSZ` | Open: family-level evidence only |
| [Steal Powers](<./packs/_source/powers/Power Control/steal-powers.json>) | `wjsSba5So0Ym1Rvu` | Open: family-level evidence only |
| [Swap Powers](<./packs/_source/powers/Power Control/swap-powers.json>) | `FAIIYAtKJfNikdSj` | Open: family-level evidence only |
| [Swipe Power](<./packs/_source/powers/Power Control/swipe-power.json>) | `nnmvCBn8OGU03QvH` | Open: family-level evidence only |

### Ranged Weapons

[Family regression tests](./tests/ranged-weapons-damage.test.mjs) | [Migration and live-gate summary](./BACKLOG.md#validation-and-test-coverage)

| Power | Foundry ID | Status |
| --- | --- | --- |
| [Covering Fire](<./packs/_source/powers/Ranged Weapons/covering-fire.json>) | `XtA2YAaGIAKjObvj` | Open: partial evidence above |
| [Dance of Death](<./packs/_source/powers/Ranged Weapons/dance-of-death.json>) | `491xrGpqoQAbGdGo` | Open: partial evidence above |
| [Double Tap](<./packs/_source/powers/Ranged Weapons/double-tap.json>) | `Lx9D5wFvpmUAGt5U` | Open: partial evidence above |
| [Fast Hands](<./packs/_source/powers/Ranged Weapons/fast-hands.json>) | `Qm24O1PO8Lyd8eB9` | Open: partial evidence above |
| [Headshot](<./packs/_source/powers/Ranged Weapons/headshot.json>) | `ktORqNBc2M6xdogx` | Open: partial evidence above |
| [Kill Zone](<./packs/_source/powers/Ranged Weapons/kill-zone.json>) | `K6nJnrQ41nJ4w0e4` | Open: partial evidence above |
| [Orchestra of Overkill](<./packs/_source/powers/Ranged Weapons/orchestra-of-overkill.json>) | `LZGpOUPnHc7wRNKe` | Open: partial evidence above |
| [Point-Blank Parry](<./packs/_source/powers/Ranged Weapons/point-blank-parry.json>) | `wFTyQv5mjVnEk97k` | Open: partial evidence above |
| [Return Fire](<./packs/_source/powers/Ranged Weapons/return-fire.json>) | `fd3AyzufIQFe4TqS` | Open: partial evidence above |
| [Slow-Motion Shoot-Dodge](<./packs/_source/powers/Ranged Weapons/slow-motion-shoot-dodge.json>) | `mXIb03zwBJSJ2IAW` | Open: partial evidence above |
| [Snap Shooting](<./packs/_source/powers/Ranged Weapons/snap-shooting.json>) | `UTTdPifPgsvPH09T` | Open: partial evidence above |
| [Sniping](<./packs/_source/powers/Ranged Weapons/sniping.json>) | `PvXIGZdzrBsLyW6g` | Open: partial evidence above |
| [Stopping Power](<./packs/_source/powers/Ranged Weapons/stopping-power.json>) | `hwp96jSC9kAeqdLK` | Open: partial evidence above |
| [Suppressive Fire](<./packs/_source/powers/Ranged Weapons/suppressive-fire.json>) | `PGzLVF1dCQPTILej` | Open: partial evidence above |
| [Weapons Blazing](<./packs/_source/powers/Ranged Weapons/weapons-blazing.json>) | `4ngchITUUlOsBT09` | Open: partial evidence above |

### Resize

[Family regression tests](./tests/resize.test.mjs) | [Migration and live-gate summary](./BACKLOG.md#validation-and-test-coverage)

| Power | Foundry ID | Status |
| --- | --- | --- |
| [Grow 1](<./packs/_source/powers/Resize/grow-1.json>) | `ARp7PZPZOSmO8GS7` | Open: family-level evidence only |
| [Grow 2](<./packs/_source/powers/Resize/grow-2.json>) | `uXEh42PCsVE2X8Po` | Open: family-level evidence only |
| [Grow 3](<./packs/_source/powers/Resize/grow-3.json>) | `wzdmGXQ3MfhVfHcr` | Open: family-level evidence only |
| [Grow 4](<./packs/_source/powers/Resize/grow-4.json>) | `xU0g0C5AEocqXkXq` | Open: family-level evidence only |
| [Growing Attack](<./packs/_source/powers/Resize/growing-attack.json>) | `REycjx8WtqE07N5m` | Open: family-level evidence only |
| [Macrodimensional Travel](<./packs/_source/powers/Resize/macrodimensional-travel.json>) | `yDjT5y2nWEFyhGSd` | Open: family-level evidence only |
| [Microdimensional Travel](<./packs/_source/powers/Resize/microdimensional-travel.json>) | `UGQBRqF1E9Fu4VLy` | Open: family-level evidence only |
| [Resize Object](<./packs/_source/powers/Resize/resize-object.json>) | `fIYIWtQcvFzwnjNg` | Open: family-level evidence only |
| [Resize Other](<./packs/_source/powers/Resize/resize-other.json>) | `JowNvBE3za7LGiV4` | Open: family-level evidence only |
| [Shrink 1](<./packs/_source/powers/Resize/shrink-1.json>) | `WbQIqHF2MLbVn47W` | Open: family-level evidence only |
| [Shrink 2](<./packs/_source/powers/Resize/shrink-2.json>) | `UvENT4K4L5O6J5R8` | Open: family-level evidence only |
| [Shrink 3](<./packs/_source/powers/Resize/shrink-3.json>) | `AoEtrRpFspT01MwY` | Open: family-level evidence only |
| [Shrink 4](<./packs/_source/powers/Resize/shrink-4.json>) | `2T19iEyEyNMNmhHB` | Open: family-level evidence only |
| [Shrinking Dodge](<./packs/_source/powers/Resize/shrinking-dodge.json>) | `AgfTMeLAADgDBA6K` | Open: partial evidence above |

### Shield Bearer

[Family regression tests](./tests/shield-bearer.test.mjs) | [Migration and live-gate summary](./BACKLOG.md#validation-and-test-coverage)

| Power | Foundry ID | Status |
| --- | --- | --- |
| [Brace for Impact](<./packs/_source/powers/Shield Bearer/brace-for-impact.json>) | `xUoaVAtKTKsv8gir` | Open: family-level evidence only |
| [Do This All Day](<./packs/_source/powers/Shield Bearer/do-this-all-day.json>) | `MCGRVGvWxnwQYHgB` | Open: family-level evidence only |
| [Hurled Shield Bash](<./packs/_source/powers/Shield Bearer/hurled-shield-bash.json>) | `7dDgUbWjmIsdI6G8` | Open: family-level evidence only |
| [Hurled Shield Block](<./packs/_source/powers/Shield Bearer/hurled-shield-block.json>) | `327efF8NUh544gW0` | Open: family-level evidence only |
| [Hurled Shield Deflection](<./packs/_source/powers/Shield Bearer/hurled-shield-deflection.json>) | `KNjS0hnwRaOYE8ts` | Open: family-level evidence only |
| [Immovable](<./packs/_source/powers/Shield Bearer/immovable.json>) | `VAJojgNi07Vetb6r` | Open: family-level evidence only |
| [Rico-Shield](<./packs/_source/powers/Shield Bearer/rico-shield.json>) | `wLM3trea4fzYsw8Q` | Open: family-level evidence only |
| [Shield 1](<./packs/_source/powers/Shield Bearer/shield-1.json>) | `t5xTGiK55gOYF9BL` | Open: family-level evidence only |
| [Shield 2](<./packs/_source/powers/Shield Bearer/shield-2.json>) | `5a1NiKj7riqEuMlH` | Open: family-level evidence only |
| [Shield 3](<./packs/_source/powers/Shield Bearer/shield-3.json>) | `GF7lJpFuhHF2EpRS` | Open: family-level evidence only |
| [Shield 4](<./packs/_source/powers/Shield Bearer/shield-4.json>) | `aXtJVLJTC69Hk3Hb` | Open: family-level evidence only |
| [Shield Bash](<./packs/_source/powers/Shield Bearer/shield-bash.json>) | `LawMsb09eUEiG8FE` | Open: family-level evidence only |
| [Shield Deflection](<./packs/_source/powers/Shield Bearer/shield-deflection.json>) | `eibjarClZ2FAwEl8` | Open: family-level evidence only |
| [Shield Wall](<./packs/_source/powers/Shield Bearer/shield-wall.json>) | `LF3gjytfeigeXwOJ` | Open: partial evidence above |

### Sixth Sense

[Family regression tests](./tests/sixth-sense.test.mjs) | [Migration and live-gate summary](./BACKLOG.md#validation-and-test-coverage)

| Power | Foundry ID | Status |
| --- | --- | --- |
| [Cosmic Awareness](<./packs/_source/powers/Sixth Sense/cosmic-awareness.json>) | `YknqhTMOfiRP7aZX` | Open: partial evidence above |
| [Danger Sense](<./packs/_source/powers/Sixth Sense/danger-sense.json>) | `KdVAEjrKMnvmyfIV` | Open: partial evidence above |
| [Detect Supers](<./packs/_source/powers/Sixth Sense/detect-supers.json>) | `LITXsmWgnP5DJTGu` | Open: partial evidence above |
| [Intuition](<./packs/_source/powers/Sixth Sense/intuition.json>) | `KiIx9xjnYJpANPim` | Open: family-level evidence only |
| [Microscopic Awareness](<./packs/_source/powers/Sixth Sense/microscopic-awareness.json>) | `JBu06embsS2ngWgY` | Open: family-level evidence only |
| [Postcognition 1](<./packs/_source/powers/Sixth Sense/postcognition-1.json>) | `ZiB55TNRRltPNFLi` | Open: family-level evidence only |
| [Postcognition 2](<./packs/_source/powers/Sixth Sense/postcognition-2.json>) | `WUKnnYcEInYLJBfp` | Open: family-level evidence only |
| [Postcognition 3](<./packs/_source/powers/Sixth Sense/postcognition-3.json>) | `VLbgw5shFgAQcYDI` | Open: family-level evidence only |
| [Postcognition 4](<./packs/_source/powers/Sixth Sense/postcognition-4.json>) | `6PApDX5qMnMqgRa3` | Open: family-level evidence only |
| [Precognition 1](<./packs/_source/powers/Sixth Sense/precognition-1.json>) | `FstckWSfAHGeKgrv` | Open: family-level evidence only |
| [Precognition 2](<./packs/_source/powers/Sixth Sense/precognition-2.json>) | `AlShbSf6zh5Ggb74` | Open: family-level evidence only |
| [Precognition 3](<./packs/_source/powers/Sixth Sense/precognition-3.json>) | `iEWHhcouN1guY3TE` | Open: family-level evidence only |
| [Precognition 4](<./packs/_source/powers/Sixth Sense/precognition-4.json>) | `3ssNC4EFVH7xFL6N` | Open: family-level evidence only |

### Spider-Powers

[Family regression tests](./tests/spider-powers.test.mjs) | [Migration and live-gate summary](./BACKLOG.md#validation-and-test-coverage)

| Power | Foundry ID | Status |
| --- | --- | --- |
| [Jump 1](<./packs/_source/powers/Spider-Powers/jump-1.json>) | `7FP7kE6VVzbJYeCy` | Open: family-level evidence only |
| [Jump 2](<./packs/_source/powers/Spider-Powers/jump-2.json>) | `bomm8Jlthfh9RQju` | Open: family-level evidence only |
| [Jump 3](<./packs/_source/powers/Spider-Powers/jump-3.json>) | `YJHm4A0kJqEr2f6A` | Open: family-level evidence only |
| [Razorwebs](<./packs/_source/powers/Spider-Powers/razorwebs.json>) | `8b6b6w1QGZ5LUYJ7` | Open: partial evidence above |
| [Repulse](<./packs/_source/powers/Spider-Powers/repulse.json>) | `gBhSkCzvoUozsRf4` | Open: family-level evidence only |
| [Spider Sense](<./packs/_source/powers/Spider-Powers/spider-sense.json>) | `InUekWyvSZpy4TCE` | Open: family-level evidence only |
| [Spider-Dodge](<./packs/_source/powers/Spider-Powers/spider-dodge.json>) | `xcAIS7tsxb4uo29Z` | Open: partial evidence above |
| [Spider-Pheromones](<./packs/_source/powers/Spider-Powers/spider-pheromones.json>) | `aJK1lFLcA37cZC5u` | Open: partial evidence above |
| [Spider-Strike](<./packs/_source/powers/Spider-Powers/spider-strike.json>) | `awztSZyX0TbL3rZt` | Open: family-level evidence only |
| [Stick Around](<./packs/_source/powers/Spider-Powers/stick-around.json>) | `SQnYnTVUIBMLnCyP` | Open: family-level evidence only |
| [Venom Bash](<./packs/_source/powers/Spider-Powers/venom-bash.json>) | `BxD7F1yfUKtqWdUV` | Open: family-level evidence only |
| [Venom Blast](<./packs/_source/powers/Spider-Powers/venom-blast.json>) | `Ox7pFCX1oOzG2lcl` | Open: family-level evidence only |
| [Venom Burst](<./packs/_source/powers/Spider-Powers/venom-burst.json>) | `KQxISBVt5QDnkh6C` | Open: partial evidence above |
| [Venom Sword](<./packs/_source/powers/Spider-Powers/venom-sword.json>) | `jfISSBuNO0LIlRpT` | Open: partial evidence above |
| [Wallcrawling](<./packs/_source/powers/Spider-Powers/wallcrawling.json>) | `lPOjxlvu0CXXalJ1` | Open: family-level evidence only |
| [Webcasting](<./packs/_source/powers/Spider-Powers/webcasting.json>) | `yKJfBUm62kFOAY2U` | Open: family-level evidence only |
| [Webgliding](<./packs/_source/powers/Spider-Powers/webgliding.json>) | `U9a1HC2Pyw10QB6D` | Open: partial evidence above |
| [Webgrabbing](<./packs/_source/powers/Spider-Powers/webgrabbing.json>) | `4VONBF8NIzNb7KTd` | Open: family-level evidence only |
| [Webslinging](<./packs/_source/powers/Spider-Powers/webslinging.json>) | `OUnWsLp4rRXvnWvu` | Open: partial evidence above |
| [Webtrapping](<./packs/_source/powers/Spider-Powers/webtrapping.json>) | `o5RpcWtwpi2LDW4X` | Open: partial evidence above |

### Stunts

| Power | Foundry ID | Status |
| --- | --- | --- |
| [Arrow Pin](<./packs/_source/powers/Stunts/arrow-pin.json>) | `80Fv6Fe7Ysr9yDzO` | Deferred: pending rules |
| [Asgardian Pin](<./packs/_source/powers/Stunts/asgardian-pin.json>) | `4LLpwIuCTinoF12j` | Deferred: pending rules |
| [Cracking Skulls](<./packs/_source/powers/Stunts/cracking-skulls.json>) | `KWK9YKf1SSfOMPHX` | Deferred: pending rules |
| [Elemental Exploit](<./packs/_source/powers/Stunts/elemental-exploit.json>) | `v79Zq9kkSEbzS1N6` | Deferred: pending rules |
| [Elemental Rico-Back](<./packs/_source/powers/Stunts/elemental-rico-back.json>) | `LaOgPLHribn4IDaM` | Deferred: pending rules |
| [Face Claw](<./packs/_source/powers/Stunts/face-claw.json>) | `KPYSjEEClAeY0er9` | Deferred: pending rules |
| [Fists of Steel](<./packs/_source/powers/Stunts/fists-of-steel.json>) | `MUTSdIlayhGIgo4r` | Deferred: pending rules |
| [Growing Grab](<./packs/_source/powers/Stunts/growing-grab.json>) | `cC03ZlDmTRUFx5St` | Deferred: pending rules |
| [Instant Shield Return](<./packs/_source/powers/Stunts/instant-shield-return.json>) | `A3UcwypR0HbFxVlF` | Deferred: pending rules |
| [Jet-Ram](<./packs/_source/powers/Stunts/jet-ram.json>) | `AGyIECEhjkSuLUs8` | Deferred: pending rules |
| [Old One-Two](<./packs/_source/powers/Stunts/old-one-two.json>) | `kbazrgTV7zN4o7mj` | Deferred: pending rules |
| [Punch-Arrow](<./packs/_source/powers/Stunts/punch-arrow.json>) | `lRbik6GKvyCVsOOY` | Deferred: pending rules |
| [Quick Slam](<./packs/_source/powers/Stunts/quick-slam.json>) | `v9WmHEMO9HeEhMnx` | Deferred: pending rules |
| [Return to Sender](<./packs/_source/powers/Stunts/return-to-sender.json>) | `U0T1BSkAZdchNGYU` | Deferred: pending rules |
| [Rico-Shield-Back](<./packs/_source/powers/Stunts/rico-shield-back.json>) | `JPD4jItdmqFyrxCm` | Deferred: pending rules |
| [Shield Chop](<./packs/_source/powers/Stunts/shield-chop.json>) | `ymNrQmf15NR8DxCu` | Deferred: pending rules |
| [Spider-Cuffs](<./packs/_source/powers/Stunts/spider-cuffs.json>) | `Dzu7ehbgm8273niM` | Deferred: pending rules |
| [Spider-Gag](<./packs/_source/powers/Stunts/spider-gag.json>) | `V3S5ThjLrEnLath5` | Deferred: pending rules |
| [Spider-Pummel](<./packs/_source/powers/Stunts/spider-pummel.json>) | `t8mjx2089Yqnb2gx` | Deferred: pending rules |
| [Spider-Zap](<./packs/_source/powers/Stunts/spider-zap.json>) | `Z5bnDvf5tFoA9qMT` | Deferred: pending rules |
| [Spider-Zap Chain](<./packs/_source/powers/Stunts/spider-zap-chain.json>) | `Ewml5NHD2sNyvFSw` | Deferred: pending rules |
| [Spin & Slam](<./packs/_source/powers/Stunts/spin-and-slam.json>) | `NRu5oDMW1NjP1tWS` | Deferred: pending rules |
| [Symbiote Slash](<./packs/_source/powers/Stunts/symbiote-slash.json>) | `Ss5OpaY3vQTbm5QK` | Deferred: pending rules |
| [Thunderboom](<./packs/_source/powers/Stunts/thunderboom.json>) | `cQ8ZZUDOSnVWQerH` | Deferred: pending rules |
| [Thunderclap](<./packs/_source/powers/Stunts/thunderclap.json>) | `osC88vUxMv9eTAQ3` | Deferred: pending rules |
| [Venom Chain](<./packs/_source/powers/Stunts/venom-chain.json>) | `zC6VjBZXVjv81Uoi` | Deferred: pending rules |
| [Venom Stun](<./packs/_source/powers/Stunts/venom-stun.json>) | `qDZp5Az15rk2ukBG` | Deferred: pending rules |
| [Vex Bolt](<./packs/_source/powers/Stunts/vex-bolt.json>) | `cRGo8K6uxJEVKNl7` | Deferred: pending rules |
| [Web-Back-Atcha](<./packs/_source/powers/Stunts/web-back-atcha.json>) | `8aLcs10WXvyG4VqF` | Deferred: pending rules |

### Super-Speed

[Family regression tests](./tests/super-speed.test.mjs) | [Migration and live-gate summary](./BACKLOG.md#validation-and-test-coverage)

| Power | Foundry ID | Status |
| --- | --- | --- |
| [Blazing Fast Fists](<./packs/_source/powers/Super-Speed/blazing-fast-fists.json>) | `aJk0RuuAOQjkSWW7` | Open: family-level evidence only |
| [Blur](<./packs/_source/powers/Super-Speed/blur.json>) | `H3W9CEnugIldggLw` | Open: partial evidence above |
| [Catch Bullets](<./packs/_source/powers/Super-Speed/catch-bullets.json>) | `1bYpIpXW3Lh9TCyg` | Open: partial evidence above |
| [Lightning Actions](<./packs/_source/powers/Super-Speed/lightning-actions.json>) | `udQL9oQ3jtyI2Ypc` | Open: family-level evidence only |
| [Molecular Destabilization](<./packs/_source/powers/Super-Speed/molecular-destabilization.json>) | `S2XOLo1hmGeyPR8v` | Open: family-level evidence only |
| [Run on Water](<./packs/_source/powers/Super-Speed/run-on-water.json>) | `POmZq28ocIhnO6Hn` | Open: family-level evidence only |
| [Speed Blast](<./packs/_source/powers/Super-Speed/speed-blast.json>) | `iIdSnxWEbckUMfpE` | Open: partial evidence above |
| [Speed Run 1](<./packs/_source/powers/Super-Speed/speed-run-1.json>) | `gTqTm1ILivaMthLW` | Open: family-level evidence only |
| [Speed Run 2](<./packs/_source/powers/Super-Speed/speed-run-2.json>) | `RF4L6FVzbxDyPJRY` | Open: family-level evidence only |
| [Speed Swim](<./packs/_source/powers/Super-Speed/speed-swim.json>) | `2w1akyvVeKByYxYM` | Open: family-level evidence only |

### Super-Strength

[Family regression tests](./tests/super-strength.test.mjs) | [Migration and live-gate summary](./BACKLOG.md#validation-and-test-coverage)

| Power | Foundry ID | Status |
| --- | --- | --- |
| [Banging Heads](<./packs/_source/powers/Super-Strength/banging-heads.json>) | `m7vO6YxeKIWBYlXf` | Open: family-level evidence only |
| [Clobber](<./packs/_source/powers/Super-Strength/clobber.json>) | `dyJhq11QekwA3kIx` | Open: family-level evidence only |
| [Crushing Grip](<./packs/_source/powers/Super-Strength/crushing-grip.json>) | `8Mk2HIRbsMPreT33` | Open: family-level evidence only |
| [Ground-Shaking Stomp](<./packs/_source/powers/Super-Strength/ground-shaking-stomp.json>) | `x6SFDLzVRg3TuLvv` | Open: partial evidence above |
| [Immovable](<./packs/_source/powers/Super-Strength/immovable.json>) | `JYcVhAdPuGHwMl5o` | Open: family-level evidence only |
| [Jump 1](<./packs/_source/powers/Super-Strength/jump-1.json>) | `JMmHEYPPqXfKkwlB` | Open: family-level evidence only |
| [Jump 2](<./packs/_source/powers/Super-Strength/jump-2.json>) | `WpErC2aBVVJjvt7d` | Open: family-level evidence only |
| [Jump 3](<./packs/_source/powers/Super-Strength/jump-3.json>) | `7tD1eHitRB9sVZuw` | Open: family-level evidence only |
| [Quick Toss](<./packs/_source/powers/Super-Strength/quick-toss.json>) | `Jnw0TATiOPAOgRRM` | Open: family-level evidence only |
| [Smash](<./packs/_source/powers/Super-Strength/smash.json>) | `570XiJcPf8fOktGu` | Open: family-level evidence only |
| [Unrelenting Smash](<./packs/_source/powers/Super-Strength/unrelenting-smash.json>) | `XzTh6gejjmBpBDJk` | Open: family-level evidence only |

### Tactics

[Family regression tests](./tests/tactics.test.mjs) | [Migration and live-gate summary](./BACKLOG.md#validation-and-test-coverage)

| Power | Foundry ID | Status |
| --- | --- | --- |
| [Advance](<./packs/_source/powers/Tactics/advance.json>) | `mwPsFUHZIK5L4zYC` | Open: family-level evidence only |
| [Battle Plan](<./packs/_source/powers/Tactics/battle-plan.json>) | `bOANdTD4xJzT89Wh` | Open: partial evidence above |
| [Change of Plans](<./packs/_source/powers/Tactics/change-of-plans.json>) | `Iqikk9oo5YrtztBc` | Open: partial evidence above |
| [Combat Support](<./packs/_source/powers/Tactics/combat-support.json>) | `n7LkZDiJaeOk3ChY` | Open: family-level evidence only |
| [Focus Fire](<./packs/_source/powers/Tactics/focus-fire.json>) | `inK06lDXeL653TFf` | Open: partial evidence above |
| [Hit the Dirt](<./packs/_source/powers/Tactics/hit-the-dirt.json>) | `P98NrsKdIy43geOF` | Open: family-level evidence only |
| [Keep Moving](<./packs/_source/powers/Tactics/keep-moving.json>) | `OGG5E7tOsgNjYN9h` | Open: partial evidence above |
| [On Your Feet](<./packs/_source/powers/Tactics/on-your-feet.json>) | `cyTvEpX8ksmKkRRJ` | Open: family-level evidence only |
| [Operations Center](<./packs/_source/powers/Tactics/operations-center.json>) | `j9lS4vUptRActg2k` | Open: partial evidence above |
| [Rally on Me](<./packs/_source/powers/Tactics/rally-on-me.json>) | `cqeheSqQsI2QgOHA` | Open: family-level evidence only |
| [Scatter](<./packs/_source/powers/Tactics/scatter.json>) | `ZuG8VGoLf8zsQtGz` | Open: family-level evidence only |

### Telekinesis

[Family regression tests](./tests/telekinesis.test.mjs) | [Migration and live-gate summary](./BACKLOG.md#validation-and-test-coverage)

| Power | Foundry ID | Status |
| --- | --- | --- |
| [Group Levitation](<./packs/_source/powers/Telekinesis/group-levitation.json>) | `6mQt18XUIxGRbfWm` | Open: partial evidence above |
| [Levitation](<./packs/_source/powers/Telekinesis/levitation.json>) | `DttyfrVfrTR26qia` | Open: partial evidence above |
| [Telekinetic Attack](<./packs/_source/powers/Telekinesis/telekenetic-attack.json>) | `6aJOX52ZhA5PHJLR` | Open: family-level evidence only |
| [Telekinetic Barrier](<./packs/_source/powers/Telekinesis/telekenetic-barrier.json>) | `QLLyXfcYEKDwxuzt` | Open: partial evidence above |
| [Telekinetic Crush](<./packs/_source/powers/Telekinesis/telekenetic-crush.json>) | `8elilDtJsBDU3gBl` | Open: family-level evidence only |
| [Telekinetic Grab](<./packs/_source/powers/Telekinesis/telekenetic-grab.json>) | `wXQmhsbKLoRIs1j3` | Open: partial evidence above |
| [Telekinetic Manipulation](<./packs/_source/powers/Telekinesis/telekenetic-manipulation.json>) | `DBPKEf5bM5QhDNU3` | Open: family-level evidence only |
| [Telekinetic Protection 1](<./packs/_source/powers/Telekinesis/telekenetic-protection-1.json>) | `2zU8nX1Rp30iUvo5` | Open: family-level evidence only |
| [Telekinetic Protection 2](<./packs/_source/powers/Telekinesis/telekenetic-protection-2.json>) | `wV9HsaX8zr2U8ybW` | Open: partial evidence above |
| [Telekinetic Protection 3](<./packs/_source/powers/Telekinesis/telekenetic-protection-3.json>) | `UIyMJI4oUQfK2iEM` | Open: family-level evidence only |
| [Telekinetic Protection 4](<./packs/_source/powers/Telekinesis/telekenetic-protection-4.json>) | `AixXhTboaPGt1ZjM` | Open: family-level evidence only |
| [Telekinetic Reinforcement](<./packs/_source/powers/Telekinesis/telekenetic-reinforcement.json>) | `F5Gn0inlZrUXXYvR` | Open: family-level evidence only |
| [Telekinetic Sphere](<./packs/_source/powers/Telekinesis/telekenetic-sphere.json>) | `nUNd8X07l6V8s8Dj` | Open: partial evidence above |
| [Telekinetic Toss](<./packs/_source/powers/Telekinesis/telekenetic-toss.json>) | `jYTtyrixqZGXGbN7` | Open: partial evidence above |

### Telepathy

[Family regression tests](./tests/telepathy.test.mjs) | [Migration and live-gate summary](./BACKLOG.md#validation-and-test-coverage)

| Power | Foundry ID | Status |
| --- | --- | --- |
| [Animal Bond](<./packs/_source/powers/Telepathy/animal-bond.json>) | `NsZQLqH4WzCq0lux` | Open: family-level evidence only |
| [Animal Communication](<./packs/_source/powers/Telepathy/animal-communication.json>) | `jF9aCTHubhJIXwkb` | Open: family-level evidence only |
| [Astral Form](<./packs/_source/powers/Telepathy/astral-form.json>) | `PFBiZRmjgWY9PxMK` | Open: partial evidence above |
| [Borrow Senses](<./packs/_source/powers/Telepathy/borrow-senses.json>) | `XIwBfIWH8iVpZOfq` | Open: family-level evidence only |
| [Cloak](<./packs/_source/powers/Telepathy/cloak.json>) | `dQp3NFMSIRnb8Vqv` | Open: partial evidence above |
| [Cloak Group](<./packs/_source/powers/Telepathy/cloak-group.json>) | `6vBqlJymmuLoKMyk` | Open: partial evidence above |
| [Command](<./packs/_source/powers/Telepathy/command.json>) | `Omskaflo1U5WfALk` | Open: family-level evidence only |
| [Copy Psyche](<./packs/_source/powers/Telepathy/copy-psyche.json>) | `LftdGKbdZQqQXkoI` | Open: partial evidence above |
| [Domination](<./packs/_source/powers/Telepathy/domination.json>) | `iROA9RYQ5970rls2` | Open: family-level evidence only |
| [Edit Memory](<./packs/_source/powers/Telepathy/edit-memory.json>) | `5gMWbznecfi1IuYa` | Open: partial evidence above |
| [ESP](<./packs/_source/powers/Telepathy/esp.json>) | `lbIak9xp5RO0clFP` | Open: family-level evidence only |
| [Fool](<./packs/_source/powers/Telepathy/fool.json>) | `TiXc0q4DZHlp8UPc` | Open: family-level evidence only |
| [Grand Fool](<./packs/_source/powers/Telepathy/grand-fool.json>) | `EaL7zZSPtIiLsU6L` | Open: family-level evidence only |
| [Grand Mirage](<./packs/_source/powers/Telepathy/grand-mirage.json>) | `NczUFvLkm22WSzlq` | Open: family-level evidence only |
| [Information Upload](<./packs/_source/powers/Telepathy/Information-upload.json>) | `oWfZhXcWwdBn3bA8` | Open: family-level evidence only |
| [Machine Telepathy](<./packs/_source/powers/Telepathy/machine-telepathy.json>) | `SNtfVa6AmiTOSv9L` | Open: family-level evidence only |
| [Memory Blip](<./packs/_source/powers/Telepathy/memory-blip.json>) | `E5nhQvxxiBYriHHT` | Open: partial evidence above |
| [Mental Punch](<./packs/_source/powers/Telepathy/mental-punch.json>) | `gqEPne2OBGlUEjf4` | Open: family-level evidence only |
| [Mental Shelter](<./packs/_source/powers/Telepathy/mental-shelter.json>) | `2HhIRZ60mtFUcGKs` | Open: partial evidence above |
| [Mind Interrogation](<./packs/_source/powers/Telepathy/mind-interrogation.json>) | `IST753LyktCGARIi` | Open: family-level evidence only |
| [Mind Reading](<./packs/_source/powers/Telepathy/mind-reading.json>) | `EdyvYROMR3IP1T99` | Open: family-level evidence only |
| [Mirage](<./packs/_source/powers/Telepathy/mirage.json>) | `Ox3Tjne8x754MzIK` | Open: family-level evidence only |
| [Orders](<./packs/_source/powers/Telepathy/orders.json>) | `7lgGWVhxbNObX6qt` | Open: partial evidence above |
| [Telepathic Blast](<./packs/_source/powers/Telepathy/telepathic-blast.json>) | `addyb3GrdpUqjB1J` | Open: family-level evidence only |
| [Telepathic Link](<./packs/_source/powers/Telepathy/telepathic-link.json>) | `fACRzzePyGZk7Oj1` | Open: partial evidence above |
| [Telepathic Network](<./packs/_source/powers/Telepathy/telepathic-network.json>) | `6xMTrUYWuhTRP3Jq` | Open: family-level evidence only |
| [Telepathic Possession](<./packs/_source/powers/Telepathy/telepathic-possession.json>) | `QXYTu3fuIUaZlxRE` | Open: partial evidence above |

### Teleportation

[Family regression tests](./tests/teleportation.test.mjs) | [Migration and live-gate summary](./BACKLOG.md#validation-and-test-coverage)

| Power | Foundry ID | Status |
| --- | --- | --- |
| [Blink](<./packs/_source/powers/Teleportation/blink.json>) | `ZaZ10Yigd6WMpYUz` | Open: family-level evidence only |
| [Blink Barrage](<./packs/_source/powers/Teleportation/blink-barrage.json>) | `boc8qlPnZHs4dS1H` | Open: partial evidence above |
| [Blink Defense](<./packs/_source/powers/Teleportation/blink-defense.json>) | `uIJ1JmZb4EvA3mRv` | Open: family-level evidence only |
| [Swap Items](<./packs/_source/powers/Teleportation/swap-items.json>) | `0FLFnYMYHBzCVTtn` | Open: family-level evidence only |
| [Swap Places](<./packs/_source/powers/Teleportation/swap-places.json>) | `j4f23RdJcezEc4ny` | Open: partial evidence above |
| [Swap Status](<./packs/_source/powers/Teleportation/swap-status.json>) | `nk06JRiSPGiYgnI7` | Open: family-level evidence only |
| [Teleport 1](<./packs/_source/powers/Teleportation/teleport-1.json>) | `rYtGi1b1KbSc9JP6` | Open: family-level evidence only |
| [Teleport 2](<./packs/_source/powers/Teleportation/teleport-2.json>) | `83TVMRPxsiUOFHew` | Open: family-level evidence only |
| [Teleport Blind](<./packs/_source/powers/Teleportation/teleport-blind.json>) | `PKoTFUXu1YHRKHN8` | Open: family-level evidence only |
| [Teleport Object](<./packs/_source/powers/Teleportation/teleport-object.json>) | `nqWsBAIXvdT0fGUE` | Open: family-level evidence only |
| [Teleport Other](<./packs/_source/powers/Teleportation/teleport-other.json>) | `tRfzsQCMynVzJPjg` | Open: partial evidence above |
| [Teleport Together](<./packs/_source/powers/Teleportation/teleport-together.json>) | `CkqFsZADhKMOoezY` | Open: family-level evidence only |
| [Teleportal](<./packs/_source/powers/Teleportation/teleportal.json>) | `owKa3GbffVmJnHbS` | Open: partial evidence above |
| [Telespot](<./packs/_source/powers/Teleportation/telespot.json>) | `dZJ9Q6BqakCiVjGY` | Open: family-level evidence only |

### Translation

[Family regression tests](./tests/translation.test.mjs) | [Migration and live-gate summary](./BACKLOG.md#validation-and-test-coverage)

| Power | Foundry ID | Status |
| --- | --- | --- |
| [Detect Lie](<./packs/_source/powers/Translation/detect-lie.json>) | `ZughvwBl1xGSpx6Q` | Open: partial evidence above |
| [Indecipherable](<./packs/_source/powers/Translation/indecipherable.json>) | `2bWg8lf2ZwkyiKiB` | Open: partial evidence above |
| [Understand Body Language](<./packs/_source/powers/Translation/understand-body-language.json>) | `g74G4MepJ5yOxIec` | Open: partial evidence above |
| [Understand Code](<./packs/_source/powers/Translation/understand-code.json>) | `18oT9RRXIGyZnSiY` | Open: partial evidence above |
| [Understand Sign Language](<./packs/_source/powers/Translation/understand-sign-language.json>) | `gwPRnmAGd75Qlo3l` | Open: partial evidence above |
| [Understand Spoken Language](<./packs/_source/powers/Translation/understand-spoken-language.json>) | `8UD0MCKM7dyfKwIQ` | Open: partial evidence above |
| [Understand Unusual Communication](<./packs/_source/powers/Translation/understand-unusual-commuication.json>) | `eZtqCWG1xMol2wec` | Open: partial evidence above |
| [Understand Written Language](<./packs/_source/powers/Translation/understand-written-language.json>) | `0vQFCyPuXbDXZB3w` | Open: partial evidence above |

### Unverified Expansion

| Power | Foundry ID | Status |
| --- | --- | --- |
| [Absorption](<./packs/_source/powers/Unverified Expansion/absorption.json>) | `YkzzZ1HAJVPmTdWl` | Deferred: pending rules |
| [Cannot Lose](<./packs/_source/powers/Unverified Expansion/cannot-lose.json>) | `skywvE18Z8MHgyTS` | Deferred: pending rules |
| [Control Emotion](<./packs/_source/powers/Unverified Expansion/control-emotion.json>) | `nkAh6liSBsSLFV2r` | Deferred: pending rules |
| [Control Group Emotion](<./packs/_source/powers/Unverified Expansion/control-group-emotion.json>) | `w6iy7aCWFbdLbqhc` | Deferred: pending rules |
| [Create Herald](<./packs/_source/powers/Unverified Expansion/create-herald.json>) | `0ADoOeAbnm5unCoI` | Deferred: pending rules |
| [Disintegration Fields](<./packs/_source/powers/Unverified Expansion/disintegration-fields.json>) | `BHxOVG2ORvFewR5z` | Deferred: pending rules |
| [Duplicate Self](<./packs/_source/powers/Unverified Expansion/duplicate-self.json>) | `csdl7zqDgnWhU3PT` | Deferred: pending rules |
| [Eat Energy](<./packs/_source/powers/Unverified Expansion/eat-energy.json>) | `dRihoEYhcrjlMaXH` | Deferred: pending rules |
| [FTL Travel](<./packs/_source/powers/Unverified Expansion/ftl-travel.json>) | `hX9G6ouYbg0eMrAA` | Deferred: pending rules |
| [Hit & Run](<./packs/_source/powers/Unverified Expansion/hit-and-run.json>) | `jitFN3USG0h3D32f` | Deferred: pending rules |
| [Imbue Life](<./packs/_source/powers/Unverified Expansion/imbue-life.json>) | `TjQ3byWxBf1S7TGj` | Deferred: pending rules |
| [Immortality](<./packs/_source/powers/Unverified Expansion/immortality.json>) | `nYQ9IrVsBiHQ0Gv2` | Deferred: pending rules |
| [Instant Evolution](<./packs/_source/powers/Unverified Expansion/instant-evolution.json>) | `jmAZqkfIlOYKHZW1` | Deferred: pending rules |
| [Invulnerable Form](<./packs/_source/powers/Unverified Expansion/invulnerable-form.json>) | `II2aOvMDeymlyPwA` | Deferred: pending rules |
| [Invulnerable Mind](<./packs/_source/powers/Unverified Expansion/invulnerable-mind.json>) | `faqu2ZfeBNhI9A18` | Deferred: pending rules |
| [Living Energy](<./packs/_source/powers/Unverified Expansion/living-energy.json>) | `oJcXKQ2NeVtuEw2B` | Deferred: pending rules |
| [Manifestation](<./packs/_source/powers/Unverified Expansion/manifestation.json>) | `v5eympk6wBPb7jEy` | Deferred: pending rules |
| [Matter Manipulation](<./packs/_source/powers/Unverified Expansion/matter-manipulation.json>) | `BDm0hm3KHFvlCUNu` | Deferred: pending rules |
| [Multiversal](<./packs/_source/powers/Unverified Expansion/multiversal.json>) | `72COLvFkJk2SkSLs` | Deferred: pending rules |
| [Power Cosmic](<./packs/_source/powers/Unverified Expansion/power-cosmic.json>) | `bB8L3DWFTwLwwzYn` | Deferred: pending rules |
| [Reality Manipulation](<./packs/_source/powers/Unverified Expansion/reality-manipulation.json>) | `Y9zTZEVzNoKxBZKb` | Deferred: pending rules |
| [Restart](<./packs/_source/powers/Unverified Expansion/restart.json>) | `i7SJ0IgBbzln1Mc1` | Deferred: pending rules |
| [Sense Emotion](<./packs/_source/powers/Unverified Expansion/sense-emotion.json>) | `56aWZ6xnLyTyl8TF` | Deferred: pending rules |
| [Sway Emotion](<./packs/_source/powers/Unverified Expansion/sway-emotion.json>) | `QtzJ9L4GqDmfRaw6` | Deferred: pending rules |
| [Timeless](<./packs/_source/powers/Unverified Expansion/timeless.json>) | `byybbuPw4FzmmwDB` | Deferred: pending rules |
| [Universal Teleportation](<./packs/_source/powers/Unverified Expansion/universal-teleportation.json>) | `LAGK3GVT4HBBHdHR` | Deferred: pending rules |

### Weather Control

[Family regression tests](./tests/weather-control.test.mjs) | [Migration and live-gate summary](./BACKLOG.md#validation-and-test-coverage)

| Power | Foundry ID | Status |
| --- | --- | --- |
| [Control Fog](<./packs/_source/powers/Weather Control/control-fog.json>) | `Othed8thHWHpaI3o` | Open: family-level evidence only |
| [Control Weather 1](<./packs/_source/powers/Weather Control/control-weather-1.json>) | `vzDUZpppmO6hT1W5` | Open: family-level evidence only |
| [Control Weather 2](<./packs/_source/powers/Weather Control/control-weather-2.json>) | `jz2nCbcHIvpy40DM` | Open: family-level evidence only |
| [Control Weather 3](<./packs/_source/powers/Weather Control/control-weather-3.json>) | `nZpyTkt7a1Vk9Ahm` | Open: family-level evidence only |
| [Control Weather 4](<./packs/_source/powers/Weather Control/control-weather-4.json>) | `YD1Kh8r76gj5uTV0` | Open: family-level evidence only |
| [Thunder](<./packs/_source/powers/Weather Control/thunder.json>) | `GDF6EoLs3yPi1I6u` | Open: partial evidence above |
| [Weather Chill](<./packs/_source/powers/Weather Control/weather-chill.json>) | `x0PzSSxW01NIcGBS` | Open: family-level evidence only |
| [Weather Warm](<./packs/_source/powers/Weather Control/weather-warm.json>) | `AkwpcM4sApe8FTCX` | Open: family-level evidence only |
