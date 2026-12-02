# Combat, Weapons, Keepers, Bosses, The Twelve, Raids & Disasters Rules

Source modules: `src/game/` (`weapons.js`, `melee.js`, `archery.js`, `keepers.js`, `encounters.js`, `mythics.js`, `bossfight.js`, `giants.js`, `twelve.js`, `territories.js`, `raids.js`, `disasters.js`), `src/world/twelve.js`.

---

## 1. Weapons, Melee & Archery / Staff Aiming

- **Weapons (`weapons.js`):** 25 `WEAPON_ITEMS` + `WEAPON_RECIPES` (16 standard + 9 `questUnlock`-gated). Includes 12 `dungeonExclusive` weapons (`dungeonTier: 1..6`), Guild rank weapons (`B`..`EX`), and 7 relic/apex craftables (`vein_breaker`, `world_feller`, `harvest_scythe`, `dawnbreaker_blade`, `astral_weaver_staff`, `starfall_bow`, `titan_crusher`).
  - `rollCreatureWeaponDrop` prioritizes unowned weapons; `rollNpcWeaponDrop` drops by archer/rank/role (`0.35` to `0.9` at `king`).
- **Melee Targeting (`melee.js`):**
  - `REACH = 2.8`, `DEPTH = 2.2`, `CURSOR_REACH = 1.5`, `PICK_PERSON = 0.7`.
  - **Peaceful NPC Protection Invariant:** Calm villagers (`!game.law.hostile(v)`) are **never** hit by assisted `facing` aim — only when `aimed === v` (direct crosshair) or `fromCursor <= 0.7` (with `+0.3` score penalty so monsters win priority).
- **Archery & Staff Aim (`archery.js`):**
  - `GRAVITY = 9`, `ARROW_LIFE = 4`, `STUCK_SECONDS = 60`, `MAX_STUCK = 48`, `ASSIST_RANGE = 24`, `ASSIST_CONE = 0.9`.
  - Crossbows (`reload`) fire at `d = 1`; bows scale `damage * (0.25 + 0.75 * d)` and `speed * (0.4 + 0.6 * d)`.
  - `staffTarget` priority: manual drag (`> 14px`, magnetic snap `2.8`) -> sticky `locked` target -> forward cone (`0.95` rad) / 360° fighters / animals -> chest-height forward point. `leadAimPoint` clamps lead to `3` tiles (`maxLead = 0.55`s).

---

## 2. Keepers (`keepers.js`, `encounters.js`)

- **12 Fixed Keepers (`KEEPERS`):** 3 `stone` (`POWER: 3`), 3 `copper` (`POWER: 5`), 6 `iron` (`POWER: 7`, requiring `diving_mask`, `fur_coat`, or `heat_suit`).
- **Wound Gate (`canWound`):** Takes damage **only** if `toolPower >= POWER[k.tier]` **and** `k.gear` (if any) is worn in `game.armor.slots`.
- **Combat Flow:** `DISCOVERY = 20` (despawns `> 24`), melee staggers `0.3`s (arrows `0` stagger). Telegraphed hit checks `|p.y - b.y| <= 2.5` (`2` dmg stone/copper, `3` dmg iron); timer accelerates from `1.35`s to `0.75`s below 50% HP.

---

## 3. Creature Tiers, Mythics & Great Bosses

- **7 Tiers (`TIERS` in `mythics.js`):** `common`, `rare`, `unique`, `legendary` (I–III), `mythical` (I–V), `abomination`, `absolute`. `isGreat(tier)` covers `legendary` through `absolute`.
- **Scaling:** `mightAt(level)` exponentially scales Lv `1..1000`; `greatToughness(level)` eases from `6×` (Lv 1) to `1×` (Lv 550+).
- **Lineup:**
  - **The Twelve (`TWELVE_ORDER`):** `griffin` (50) .. `dragon` (940), all `mythical` (`GUARDIAN_MIGHT: 2× hp, 1.5× hit`).
  - **24 Biome Bosses:** `legendary` (Lv `36..915`).
  - **Wanderers:** `mosshound` (common), `stormcrow` (rare), `glasswalker` (unique), `hydra` (legendary, Lv 150), `behemoth` (abomination, Lv 980), `titan` (absolute, Lv 1000). Only common/rare/unique roam ambiently.
  - **20 Denizens:** 7 roaming Unique (`ROAM_BELOW = 30`), 10 Legendary territory denizens, 3 Abomination (`cinderwyrm` 950, `stormgiant` 960, `archon` 970).
- **Great Boss Fight Rules (`bossfight.js`):**
  - `HIT_CEILING`: `{ legendary: 0.08, mythical: 0.05, abomination: 0.04, absolute: 0.03 }` of `spec.hp` per blow (`BURN_CEILING = 0.25`/s for DoTs).
  - **Phase Gates:** `GATES = [2/3, 1/3]` clamp crossing blows at the gate HP and trigger a `2.5`s rally (`0.2×` dmg taken) + roar (`ROAR_REACH = 7`), except `e.disaster` which skips gates/rallies. Rage scales `furyPace` (`-15%`/gate) and `furySpeed` (`+12%`/gate).
  - **4-Skill Cycle (`nextBossSkill`):** `slam`/`barrage` -> `charge`/`line` -> `nova` (donut `2.6..8.2` + `NOVA_VOLLEY = 6`) -> `cataclysm` (4 elemental strikes, `0.28`s stagger).
- **Giants (`giants.js`):**
  - `isGiant = !spec.sea && isGreat(spec.tier)`, `GIANT_STEP = { up: 3, down: 6 }`, `TREMOR_RANGE = 42`.
  - **Terrain Integrity Invariant:** `giantAttackBreakLandscape` and `rampage` crush foliage and `smashable` props, **never** cutting ground elevation (`cutGround`) or breaking chests with items, `lostbag`, hoards, or caches.

---

## 4. The Twelve & Territories (`twelve.js`, `territories.js`)

- **Twelve Sites (`world/twelve.js`, `game/twelve.js`):** Land `SITE_RADIUS = 4` (9×9) / Sea `SEA_RADIUS = 3` (7×7), clearances `TWELVE_CLEAR`. `TWELVE_REVEAL = 60`, `TWELVE_WAKE = 32`. Once `slain.has(id)`, never respawns; `seal_stone` moves `lit` -> `open` -> `dark`. Wounds reset at dawn (`newDay()`).
- **Territories (`territories.js`):** `TERRITORY_CELL = 256`, `TERRITORY_RADIUS = 25`, `TERRITORY_WAKE = 32`, `CLEAR_OF_SETTLEMENTS = 60`, `CLEAR_OF_ORIGIN = 150`. Enforces `allowsTerritoryLevel(biome, level)` (`abomination` 5% only in `ash`/`volcano`). `seaBasinAt` spans `TERRITORY_RADIUS + 14 = 39`. Respawn `RETURN_DAYS`: `5 / 10 / 15 / 20`.

---

## 5. Creature Raids vs. Monthly Breakouts & World Crumble (`raids.js`, `disasters.js`)

- **3-Day Creature Raids (`raids.js`):** Every `RAID_EVERY = 3` days (`FIRST_RAID = 3`), warns 1 day prior, attacks at `RAID_DUSK = 0.56` for `120`s. Repelling pays `10 + total * 3` coins and `25 + total * 10` XP.
  - **Critical Invariant:** Standard raid `breach()` does **not** increment `raids.breaks`.
- **30-Day Breakouts / Disasters (`disasters.js`):** Every `BREAKOUT_EVERY = 30` days (`FIRST_DISASTER = 30`, warns 3 days prior), a Great Creature marches on a village/castle (`MARCH_SHARE = 0.75`, `DEFENDER_SHARE = 0.2` NPC damage). Stopping it (`share >= 0.1` or `stood >= 30`s) pardons castle law and grants `KING_GOLD[tier]`. Failing (`goHome()`) calls `raids.recordBreak(1, 'disaster')` (`REBUILD_DAYS = 3` unless player built there).
- **World Crumble (`breaks >= MAX_RAID_BREAKS = 20`):** `triggerCrumble()` lifts territory limits (`e.unleashed = true`), spawns up to 4 unleashed great creatures within 160 tiles + ambient mobs every 12s day & night, shakes the ground every 10s, and triggers permanent `Game Over` after `CRUMBLE_DAYS = 3` days.
