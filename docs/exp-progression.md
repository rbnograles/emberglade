# EXP and Level Progression

Emberglade scales character levels from Level `1` to `MAX_LEVEL` (`1000`). Every level grants `1` stat point, `1` skill point, and full health and mana restoration.

## 1. Level Curve (`xpToNext`)

`src/game/progression/progress.js` ties level requirements directly to the XP of same-level regular creatures.

- **Level 1 to Level 2:** Fixed at `45` XP to pace Hesper's Prologue cleanly.
- **Level 2 to Level 1000:**
  - The target number of kills per level rises from `4.5` at level 1 to `16` at level 100. The early curve uses an exponent of `0.45`.
  - From level 100, the kill target rises at relative rates of `2:5:9`. The rate increases at levels 300 and 600.
  - The curve reaches a target of `36` kills at level 1000. The rate changes do not add sudden jumps to the kill target.
  - `xpToNext(level)` computes `LEVELLED_KILL_SHARE * mightAt(level).xp * killsPerLevel(level)` where `LEVELLED_KILL_SHARE = 0.45`.
  - The result rounds to the nearest `5` XP below Level `10` or nearest `10` XP from Level `10` upward, with a floor of `flatXpToNext(level)`.

Save version 3 keeps each character's level. The migration keeps the same share of XP toward the next level and rounds down to whole XP.

### `mightAt(level)` Anchor Curve (`src/game/creatures/mythics.js`)

`mightAt(level)` interpolates `hp`, `hit`, and `xp` exponentially between these anchors:

| Level | `hp` Multiplier | `hit` Multiplier | Base `xp` |
| --- | --- | --- | --- |
| 1 | 0.08 | 0.7 | 30 |
| 30 | 0.55 | 2.5 | 160 |
| 60 | 1.5 | 5 | 400 |
| 150 | 9 | 14 | 4,000 |
| 300 | 35 | 30 | 12,000 |
| 500 | 130 | 80 | 25,000 |
| 1000 | 2,600 | 250 | 60,000 |

## 2. Global XP Multipliers (`gainXp`)

All player XP passes through `Game.gainXp(n)` in `src/game/simulation/game.js`.

```text
scaled = n * rules.xp * (1 + mod('xp') + guild.xpBonus) + xpCarry
```

- `rules.xp`: World difficulty rule multiplier.
- `mod('xp')`: Skill tree XP bonuses (such as Bounty).
- `guild.xpBonus`: Guild rank bonus (`rankIndex * 0.05`, adding `+5%` per rank above F up to `+45%` at EX).
- `xpCarry`: Keeps fractional XP between awards and across saves. Older saves start with `0` carry.

## 3. Sources of Experience

### Game Actions (`xpFor` in `src/game/progression/progress.js`)

| Action Prefix | Base XP | Notes |
| --- | --- | --- |
| `keeper:restore` | 120 | Restoring a Keeper site |
| `keeper:found` | 25 | Discovering a Keeper site |
| `hoard` | 25 | Opening a treasure chest or hoard |
| `kill` | 12 | Base tick on every non-trial enemy kill |
| `enhance` | 8 | Enhancing gear |
| `sleep` | 4 | Sleeping in a bed |
| `goal` | 4 | Completing a guided goal |
| `hunt` | 4 | Hunting wildlife |
| `craft:`, `trade`, `plant`, `place:` | 0 | No passive XP from crafting, building, or farming |
| `dig`, `collect:`, `water` | 0 | No passive XP from digging, gathering, or watering |

Restoring a ruined tower also grants a flat `60` XP (`RUIN_XP` in `src/game/simulation/game.js`).

### Combat and Boss Kills (`killEnemy` in `src/game/simulation/game.js`)

Trial echoes (`e.trialFoe`) grant `0` XP. All other kills compute `baseXp`:

1. **Base tier XP (`KILL_XP`):**
   - `common`: `12`, `uncommon`: `18`, `rare`: `26`, `unique`: `400`, `divine`: `800`, `secret`: `1,500`, `legendary`: `4,000`, `mythical`: `25,000`, `abomination`: `40,000`, `absolute`: `60,000`.
   - Creatures with their own canonical level use `LEVEL_XP[kind]` (`mightAt(level).xp` times `REGIONAL_WORTH[tier]` for regionals, rounded to `10`).
2. **Scaled wild spawns:** If a non-dungeon enemy spawns above its base level, `baseXp` uses `Math.max(killXp, Math.round(mightAt(e.level).xp * 0.45))`.
3. **Great creature multiplier:** `legendary`, `mythical`, `abomination`, and `absolute` bosses multiply `baseXp` by `GREAT_KILL_XP` (`3`).
4. **Region XP taper (`regionXpScale` in `src/world/geography/regions.js`):**
   - Regular creatures pay `100%` XP up to `regionCap(biome) + 25` (`XP_GRACE_LEVELS`).
   - Beyond the grace band, XP tapers linearly over `150` levels (`XP_TAPER_SPAN`) down to `0.25` (`XP_TAPER_FLOOR`). The game rounds the multiplier to the nearest percentage point.
   - The Twelve, Abominations, and Absolute bosses never taper (`taper = 1`).
5. **Final payout:** `gainXp` awards `Math.max(0, Math.round(baseXp * taper) - 12)` on top of the `12` XP from `record('kill')`.

### Dungeons, Guild, Quests, Colosseum, Raids, and NPCs

- **Dungeon floors (`src/game/simulation/dungeons.js`):** Clearing a regular floor grants `Math.max(15, Math.round(might.xp * 0.45))` bonus XP. Boss floors grant `Math.max(50, Math.round(might.xp * 1.2))` (or `2.5x` on the Final Boss floor).
- **Dungeon Guild report & clear:** Reporting a dungeon pays `xpToNext(level) * reportXpShare * (0.8 + depthMult * 0.2)`. Clearing the final floor pays `xpToNext(level) * (firstClear ? 1.0 : 0.5) * (1 + tier * 0.18)`.
- **Guild contracts (`src/game/settlements/guild.js`):** Pays `xpToNext(clampedLevel) * share`, where `share` is `0.25` (fetch), `0.30` (deliver), `0.33` (slay), `0.50` (hunt or rank trial).
- **Progression Questlines (`src/game/story/questlines.js`):** Awards `Math.round(xpToNext(level) * r.xpLevels)`.
- **Colosseum (`src/game/simulation/colosseum.js`):** Each downed challenger pays their `h.xp` immediately. Winning the bout pays an extra `25%` of total bout XP.
- **Raids (`src/game/simulation/raids.js`):** Repelling a raid awards `25 + totalRaiders * 10` XP.
- **Castle Garrison (`soldierXp` in `src/game/settlements/garrison.js`):** Beating a soldier pays `Math.round(8 + level^2 * 0.12)` (doubled for a Castle King). Townsfolk pay `0` XP.

## 4. Regional Level Ladder (`src/world/geography/regions.js`)

| Order | Biome ID | Level Band | Tier | Guardian (The Twelve) |
| --- | --- | --- | --- | --- |
| 1 | `meadow` | 1–35 | Starter | `griffin` |
| 2 | `blossom` | 36–95 | Early | `kitsune` |
| 3 | `autumn` | 96–160 | Early-Mid | `leshy` |
| 4 | `pine` | 161–230 | Mid | `troll` |
| 5 | `sand` | 231–310 | Mid | `sphinx` |
| 6 | `canyon` | 311–400 | Mid-High | `minotaur` |
| 7 | `mountain` | 401–500 | High | `cyclops` |
| 8 | `ocean` | 501–600 | High | `kraken` |
| 9 | `snow` | 601–700 | Late | `jotun` |
| 10 | `winter` | 701–800 | Late | `mammoth` |
| 11 | `ash` | 801–880 | Endgame | `cerberus` |
| 12 | `volcano` | 881–940 | Endgame | `dragon` |

Abomination and Absolute territories (`Lv 950–1000`) spawn only in `ash` and `volcano`.

## 5. Level-Up Rewards, Stats, and Unlocks

### Feature Unlock Levels (`FEATURE_UNLOCK_LEVELS` in `src/game/progression/unlocks.js`)

| Level | Feature Unlocked |
| --- | --- |
| 2 | Stat allocation notification |
| 3 | Your Chronicle (Journal, `J`) |
| 5 | Skill Tree and active skills (`K`) |
| 7 | Mercenaries and Bounties |
| 15 | World Chronicles, also available after Act I Stage 3 |
| 100 | Calamity Dungeons (`CALAMITY_MIN_LEVEL`) |

Creature Breakouts unlock when you complete Act I.

### Character Stats (`STATS` in `src/game/progression/progress.js`)

Every point spent in any stat also adds `+1` max health (`HEALTH_PER_POINT`).

| Stat | Effect Per Point | Base Cap |
| --- | --- | --- |
| `vitality` | `+5` max health total | 300 |
| `endurance` | `+1` max energy | 200 |
| `hardiness` | `2%` slower hunger and thirst | 30 |
| `strength` | `+4%` damage | 300 |
| `agility` | `+0.25%` dodge chance, `+1%` speed scale | 60 |
| `fortitude` | `0.2%` less damage taken | 200 |
| `spirit` | `+2` max mana, `+1%` skill power | 300 |
| `precision` | `+0.25%` critical chance | 200 |

### Mercenary Companion Curve

Mercenaries do not use `xpToNext`. Instead, they level on `flatXpToNext(level)` in `src/game/progression/progress.js`: `20 + level * 10` below Level `100`, and `1020 + (level - 100) * 3` from Level `100` to `1000`.
