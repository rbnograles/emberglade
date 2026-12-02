# NPCs, Garrisons, Law, Mercenaries, Guild & Quests Rules

Source modules: `src/game/` (`villagers.js`, `garrison.js`, `command.js`, `law.js`, `mercenaries.js`, `mercenaries-data.js`, `guild.js`, `quests.js`, `questlines.js`, `story.js`).

---

## 1. Villagers & Garrisons

- **Villager Roles (`villagers.js`):**
  - 8 village trades (`ROLE_IDS`): `farmer`, `hunter`, `smith`, `trader`, `cook`, `carpenter`, `mechanic`, `tailor`.
  - Special roles: `guard`, `guildmaster`, `elder`, `wanderer` (Hesper, `calm: true, still: true`), `exile_broker` (High Arbiter Morvain, `calm: true`), `exile_merchant` (Quartermaster Cassia, `calm: true`), `exile_warden` (`calm: true`), `harbourmaster` (`still: true`).
  - Armed helper tools (`HELPERS`): `hunter` (`hunting_bow`), `smith` (`iron_pickaxe`), `carpenter` (`iron_axe`), `farmer` (`hoe`), `mechanic` (`shovel`).
- **Spawning & Range:** Active within `RANGE = 70` tiles (kept if `chase || commanded`). Downed NPCs record `day + 1` in `this.down` and respawn next day when `!g.isNight`.
- **AI & Protection Invariants:**
  - `VILLAGER_HP = 6` (base), `REGEN = 0.05`/s by day if not angry. `GUARD_SIGHT = 9`, `MILITIA_SIGHT = 15`, `ARCHER_SIGHT = 18` (`ARCHER_RELOAD = 1.8`s, `ARCHER_AT_PLAYER = 0.4`, skips sea creatures & flying vehicles).
  - `HUNT_SIGHT = 30`, `CHASE_LEASH = 90` (or `|p.y - v.y| > 6`). `ANGER = 30`s, `AIM_HOLD = 5`s (`aimedAt` ignores `v.calm`).
  - Villagers and guards deal `0.2×` damage to `isGreat` creatures.
  - `preyNear` and `FRIGHT = 6` skip `calm` NPCs; non-guard ground villagers flee creatures.
  - `trade()` blocks all merchants when `law.embargoed` **except** `exile_merchant`.
- **Castle Garrison (`garrison.js`):**
  - 5 ranks: `militia` (`[3,30]`, joins `Infinity`), `soldier` (`[5,100]`, joins `1`★), `elite` (`[60,200]`, joins `2`★), `knight` (`[120,260]`, joins `3`★), `king` (`[180,300]`, joins `4`★).
  - 16 garrison posts per castle (`1 king, 2 knights, 3 elite, 10 soldiers`), scaled by `castleMight` (`distFromSpawn / 3000` + seed hash) and `mightAt(level)`.

---

## 2. Command System (`src/game/command.js`)

- **Orders:** `COMMAND_ORDERS = ['follow', 'guard', 'attack']`.
- **King Authority (`canCommandNpcs`):** Unlocked by equipping a `king`/`both` title (`title_king: 4`, `title_high_king/world_saver/emperor: 6`). Excludes `calm`, `wanderer`, `exile_*`, `archer`, `angry > 0`, and `law.hostile(v)`. Grants `ROYAL_DAMAGE_BOOST = 1.25` and `0.05`/s regen (`NPC_RALLY_RANGE = 28`, `NPC_ATTACK_RANGE = 32`).
- **Hero Authority (`canCommandAllies`):** Unlocked by equipping a `hero`/`both` title (`title_hero: 3`, `title_grand_hero/legend/world_saver/emperor: 5`). Recruits from the 100-NPC `mercenaries.roster`. Parleys active hunters unless `bountyLevel >= EXTREME_AT (6)`. Grants `0.04`/s regen; scales damage to `isGreat` creatures by `0.45`.

---

## 3. Law, Bounty Escalation & Mercenaries

- **Law (`law.js`):**
  - Per-settlement `MAX_HEAT = 5`, global `MAX_BOUNTY = 8` (`min(8, infamy + sum(heat))`). Overflow past 5 local heat adds to `infamy` (max `3`). `FINE_PER_STAR = 40` coins; `CALM_PER_STAR = 45`s decay when unseen (`SEEN = 24`). `TOWERS_AT = 3`★ activates castle wall archers.
  - **Bounty Tiers (`BOUNTY_TIERS`):**
    - `0–5`: standard multipliers, `15%` Velaris ransom discount (`0.85×`), decay enabled.
    - `6` (`BLOOD OATH`, `extreme: true`): `1.25×` dmg, `1.12×` spd, `0.9×` cd, `2.0×` ransom, **Trade Embargo**, `6`s retrack.
    - `7` (`CRIMSON PURGE`): `1.45×` dmg, `1.2×` spd, `0.75×` cd, `3.0×` ransom, **Embargo + Guild Lock + No Decay**, `5`s retrack.
    - `8` (`APEX ANATHEMA`): `1.7×` dmg, `1.28×` spd, `0.65×` cd, `5.0×` ransom, **Embargo + Guild Lock + No Decay**, `4`s retrack.
  - **Payoff Invariants:** `canPayRemotely` is always `false`. `payBounty()` / `payExileRansom()` require standing inside Velaris (`inExileSanctuary`). Local `surrender(guard)` clears only that settlement's `40 * heat` fine. Fainting (`arrest()`) confiscates coins for seeing settlements / hunters.
- **100-NPC Mercenary & Enforcer Roster (`mercenaries.js`, `mercenaries-data.js`):**
  - 70 Free-Company Mercenaries (`merc:0..69`, Tiers `9..1`) + 30 Guild Enforcers (`guild_hunter:0..29`, Tiers `8..1`, Ranks `E..EX`), strictly level-banded (`TIER_LEVEL_BANDS`, `GUILD_RANK_LEVEL_BANDS`, e.g., E/T9 `[10,24]`, S/T4 `[300,480]`, EX `[980,1000]`).
  - Active pursuers = `min(8, bountyLevel)` (`0` when `rules.hostile === false`). `DISPATCH_DELAY = 3.5`s, `RETRACK_DIST = 115`.
  - **Sanctuary Peace Ward:** Hunters stop outside Velaris's perimeter (or step back out).
  - **Anti-Air Rule:** Against airborne vehicles, soaring players, or high elevation (`p.y - h.y > 2.5`), **all** hunters fire lead-aimed anti-air arrows/bolts and extend skill range (`>= 44` tiles).
  - **Traits:** `STRENGTHS` (`0.75` melee / `0.7` ranged / `0.7` skill) and non-conflicting `WEAKNESSES` (`1.35` specific / `1.2` `glass_guard`).

---

## 4. Adventurers' Guild, Quests, Questlines & Story

- **Guild Ranks (`guild.js`):** `F, E, D, C, B, A, S, SS, SSS, EX`. Each rank above `F` adds `+5%` XP (`XP_PER_RANK = 0.05`), unlocks rank armor sets, rewards exclusive weapons from `B` upward, and unlocks flight (`S+`) or `EX_ARTS` (`EX`).
  - Promotion gates (Level / Merit / Mythic Quests / Fee): `E` (`10 / 8 / 0 / 60`), `D` (`25 / 10 / 0 / 200`), `C` (`50 / 14 / 0 / 500`), `B` (`100 / 18 / 0 / 1200`), `A` (`175 / 22 / 0 / 3000`), `S` (`300 / 28 / 0 / 8000`), `SS` (`500 / 34 / 3 / 20000`), `SSS` (`800 / 42 / 6 / 50000`), `EX` (`1000 / 50 / 10 / 150000`).
  - Board size: `castle: 8`, `village: 5`. From rank `S` up, slots `1` and `4` force Mythical+ hunts (`mythic_relic` reward). Locked at Bounty Lv 7–8 (`law.guildLocked`).
- **Quests (`quests.js`):**
  - `MAX_QUESTS = 20` (guild trials excluded from cap). Villager jobs have 1/day cooldown (`rested[v.id] = day`); every 3rd villager job drops a role bonus item.
  - Great Hunt chains start at `CHAIN_FROM = ['legendary', 3]`, paying `1.5×` bounty + `infinite_bag` (`absolute`), `mythic_relic` (`mythical/abomination`), or `golem_core` (`legendary`).
- **Questlines (`questlines.js`):** 6 paths × 6 steps = 36 milestones (`forge`, `hunter`, `hearths`, `arcanist`, `vanguard`, `sovereign`). Claimed manually (`claim(id)` / `claimAll()`); auto-equips authority titles when claimed.
- **Story / Exploration (`story.js`):** `story` starts beside Hesper's camp (`STORY_START = 10`); `exploration` starts `300..700` tiles away. 3-day prologue leads into the 12 Seals chapter (`120` coins per seal / completion).
