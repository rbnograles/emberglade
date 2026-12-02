# Character, Stats, Progression, Survival & Gear Rules

Source modules: `src/game/` (`looks.js`, `classes.js`, `progress.js`, `skilltree.js`, `actives.js`, `fear.js`, `survival.js`, `rules.js`, `gear.js`, `sets.js`, `armour.js`, `enhance.js`, `outfits.js`, `titles.js`, `titles-data.js`, `items.js`, `game.js`).

---

## 1. Character Looks & Classes

- **Character Schema (`looks.js`):** `normalizeCharacter(raw)` returns `{ name, cls, look }`. `cleanName` trims, collapses whitespace, and caps at **16 chars** (fallback `'Wanderer'`).
- **Look Schema (`DEFAULT_LOOK`):** Integer RGB colors (`skin`, `hair`, `eyes`, `shirt`, `pants`, `boots`, `accent`), `style` (14 hairstyles), `brows` (3), `beard` (5), `mark` (8), `build` (5), `height` (3), `accessory` (6), `cut` (6 starter cuts from `outfits.js`), and `outfit` (`null` or key in `OUTFITS`, cosmetic only).
- **7 Classes (`classes.js`):** Class is a head start (`CLASS_POINTS = 3` saved in `progress.bonus`, clamped `[0, 10]`), not a lock:
  - `forager` (`hardiness: 2, vitality: 1`), `warrior` (`strength: 2, vitality: 1`), `wayfarer` (`agility: 2, endurance: 1`), `mason` (`endurance: 2, strength: 1`), `farmer` (`endurance: 2, hardiness: 1`), `hunter` (`agility: 2, strength: 1`), `mariner` (`endurance: 2, agility: 1`).
  - **Passive:** `TREASURE_SIGHT = ['hunter', 'forager']` makes nearby treasure chests glow in tier color from afar.

---

## 2. Leveling, Stats & Derived Formulas

- **Leveling (`progress.js`):** `MAX_LEVEL = 1000`. XP to next level: `20 + level * 10` (`level < 100`), `1020 + (level - 100) * 3` (`level >= 100`). Leveling up refills `health = maxHealth` and `mana = maxMana`.
- **XP Scaling:** `Game.gainXp(n)` multiplies by `rules.xp * (1 + mod('xp') + (guild?.xpBonus ?? 0))` (fractional remainder stored in `xpCarry`). Regular kills in over-leveled regions are tapered by `regionXpScale` (`world/regions.js`).
- **Available Stat Points:** `(level - 1) + bonus + questStatPoints + (mods.statPoints ?? 0) - sum(progress.stats)`.
- **8 Stats (`STATS`) & Base Caps:**
  - `vitality` (cap `300`): `+5` max HP/pt (`VITALITY_HEALTH = 5`).
  - `endurance` (cap `200`): `+1` max stamina/pt.
  - `hardiness` (cap `30`): `-2%` hunger/thirst drain/pt.
  - `strength` (cap `300`): `+4%` damage/pt.
  - `agility` (cap `60`): `+1%` move speed/pt.
  - `fortitude` (cap `200`): `+0.2%` damage reduction/pt (capped at `0.4` from stat alone).
  - `spirit` (cap `300`): `+2` max mana and `+1%` skill power/pt.
  - `precision` (cap `200`): `+0.25%` crit chance/pt.
  - Every permanent point spent in any stat also grants `HEALTH_PER_POINT = 1` max HP.
- **Stat Cap Raising:** `progress.cap(id) = STATS[id].cap + (mods.statCap ?? 0)` (`limit_break` up to `+60`, `ex_limitless` `+100` -> max `+160`).
- **Architectural Invariant:** `Progress.stats` holds **only** spent permanent points. Gear, sets, physical outfits, and equipped titles are combined dynamically in `Game.effectiveStats`.
- **Derived Formulas (`game.js`):**
  - `maxHealth = (10 + progress.pointHealth + (effectiveStats.vitality - progress.stats.vitality) * 5) * (1 + mod('health'))` (`heart = maxHealth / 10`).
  - `maxStamina = (10 + effectiveStats.endurance) * (1 + mod('energy'))`.
  - `maxMana = (20 + effectiveStats.spirit * 2) * (1 + mod('mana'))`.
  - `needsScale = Math.max(0.2, 1 - effectiveStats.hardiness * 0.02 - (setPassive.needs ?? 0) - mod('needs'))`.
  - `damageScale = (1 + effectiveStats.strength * 0.04) * (1 + damageBonus())` (Berserker `fury` adds up to `+0.5` at 0 HP).
  - `armourBlock(defense)` (`items.js`): `defense <= 6 ? defense * 0.1 : 0.6 + (0.3 * (defense - 6)) / (defense + 6)` (halved vs `isGreat` creatures).
  - `Game.hurt()` order: dodge -> vehicle armor -> thorns -> `GUARD_POOL` (`0.6`, or `EX_GUARD_POOL = 0.85` when `lifted`) + `armourBlock` + active `guard` buff (max `0.75`) -> `actives.soak` ward -> `manaShield`.

---

## 3. Skill Tree, Modifiers, Actives & Fear Aura

- **Skill Tree (`skilltree.js`):**
  - **8 Main Branches** (`survivor`, `explorer`, `warrior`, `hunter`, `guardian`, `arcanist`, `beastslayer`, `ascendant`), 8 tiers × 2 nodes = **128 nodes** (`TREE_COST = 1363`). Standard tier levels `[1, 25, 75, 150, 300, 500, 700, 900]`, `ascendant` `[300..1000]`. Requires `level >= node.level` and `>= 1` rank in tier `t - 1` of the same branch.
  - **Invocations (`INVOCATIONS`, 9 nodes):** Learned with points at `tier: 0` (includes 6-rank `armament_haki` & `conquerors_haki`, plus 7 elemental area arts).
  - **Granted Arts (`cost: 0`, never saved in `ranks`):** `QUEST_ARTS` (9 Relic Arts from Questlines), `RANK_ARTS` (6 arts auto-granted at Guild `S`/`SS`/`SSS`), `EX_ARTS` (8 arts auto-granted at Guild `EX`).
  - **Skill Points:** `level + questSkillPoints - spentSkill`. Skill bar holds `SKILL_SLOTS = 9` unique IDs.
- **Modifier Caps (`MOD_LIMITS` vs `EX_LIMITS` via `ex_limitless`):**
  - `guard`/`greatGuard`: `0.6 -> 0.85`, `dodge`: `0.35 -> 0.6`, `crit`: `0.75 -> 1`, `cooldown`: `0.5 -> 0.75`, `manaCost`: `0.6 -> 0.9`, `weather`/`swim`/`sprintCost`: `0.8 -> 1`, `fall`: `0.9 -> 1`, `manaShield`: `0.5 -> 0.8`, `needs`: `0.6 -> 0.9`.
- **Active Skills (`actives.js`):**
  - `MANA_REFILL = 30`s base. `STRIKING` kinds (`strike`, `bolt`, `chain`, `zone`, `volley`, `burst`, `line`, `cone`) are blocked inside `game.inNeutralZone` (Velaris).
  - **Fainting Prevention Order (`saveFromFainting`):** (1) `Phoenix heart` buff -> (2) `ex_unbroken` (full HP, `60`s CD) -> (3) `deathless` (1 heart, `300`s CD).
  - **Conqueror's Haki (`AWE`):** `share = bodyLevel / (level * (1 + 0.15 * (rank - 1)))`. `<0.1` (`!great`) instant kill; `<0.35` stun; `<0.7` flee; `<1.0` weakened (`1.3×` taken, `0.7×` dealt); `>=1.0` enraged (`1.2×` dealt).
- **Fear Aura (`fear.js`):**
  - Awakens at `FEAR_AWAKEN = 5`, radius `FEAR_RADIUS = 100`. Cowed creatures (`!isGreat && kindLevel < playerLevel`) won't ambient-spawn nearby and flee (`1.5`s every `0.5`s). Uniques may defy (`5%–50%` chance). Exempts `quest`, `raid`, `home`, `disaster`, `keeper`, `unleashed`.

---

## 4. Survival & Difficulty Rules

- **Pools (`survival.js`):** `MAX_HEALTH = 10`, `MAX_HUNGER = 10`, `MAX_THIRST = 10`, `MAX_STAMINA = 10`.
- **Drain & Regen:** Hunger `52`s/pt, Thirst `44`s/pt (2× while sprinting). Starving/dehydrating drops health by `1 heart` per `8`s down to `1 heart` (`WEAK_HEALTH = 1`, never fatal). Regen requires `hunger >= 7 && thirst >= 3` (`1 heart / 6s`). Sprint drains `10 / 6.5` per s; winded until `stamina >= 3`.
- **Difficulty Presets (`rules.js`):** `peaceful`, `relaxed`, `standard`, `challenging`, `brutal`, plus `custom` clamped by `normalizeRules`. `keepPack: false` drops non-hotbar pack + 1 worn armor piece at `lostbag` on faint.

---

## 5. Armor, Sets, Enhancements, Outfits & Titles

- **7 Armor Slots (`ARMOR_SLOTS` in `items.js`):** Storage order `['head', 'body', 'feet', 'back', 'arms', 'legs', 'shoulders']` (UI `ARMOR_SHOWN` puts `shoulders` after `head`, `back` last).
- **Gear Stat Bonus & Upgrades (`gear.js`):** `value = def.tier + rank` (`MAX_GEAR_RANK = 3`, stored on slot as `u`). Upgrade costs: +1 (`copper_bar`, `crystal`), +2 (`iron_bar`×2, `golem_core`), +3 (`rimeglass`, `emberglass`, `golem_core`). Repairs (`repairCost`): `tier <= 2` uses `2 fiber`, `tier >= 3` uses `1 repair_kit`.
- **26 Armor Sets (`sets.js`, `armour.js`):** Every set has **6 pieces** (`head, shoulders, body, arms, legs, feet`). `3` pieces grant `part` stat; `6` pieces grant `full` stat + `passive` (`fly: 1` enables soaring on Guild `S+` and `mythical`/`abomination`/`absolute` creature sets).
  - 10 craftable families (`woven`..`starmetal`), 9 Guild Rank sets (`E` `fledgling`..`EX` `transcendent`, recraftable at workbench once unlocked), 7 Creature Tier drop sets (`common` `Prowler`..`absolute` `Unmade`).
- **13 Enhancements (`enhance.js`):** 1 `slot.e` per item. Weapon (`venom`, `ember`, `frost`, `gloom`, `heavy`, `keen`), Any (`swift`, `lasting` — also fits non-`back` armor for 50% wear skip), Armor (`plated`, `studded`, `furred`, `cooled`, `fleet`).
- **20 Outfits (`outfits.js`):** Cosmetic `look.outfit` (permanently unlocked once crafted) is independent of the physical `game.outfit` slot (`normal: +1` to `mythic: +6` stat perk).
- **619 Titles & Command Authority (`titles.js`, `titles-data.js`):**
  - Exported stats scale by rarity multiplier (`common/uncommon: 1`, `rare: 1.5`, `epic: 2.5`, `legendary: 5`, `mythical: 8`).
  - Up to `MAX_EQUIPPED_TITLES = 100` stack additively (`equipAll()` equips top 100 by power/rarity).
  - **Command Authority:** Must be **equipped** to grant `king` (NPC command, default cap `4`, up to `6`) or `hero` (Mercenary warband command, default cap `3`, up to `5`) authority.
