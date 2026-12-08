# Loot Drops, Chests, and Boss Rewards

Emberglade awards loot from treasure chests, fixed hoards, creature kills, boss fights, NPC garrisons, mercenaries, and dungeon clears.

## 1. How Drop Tables Roll

The `rollDrops()` helper in `src/game/simulation/game.js` evaluates each `[item, min, max, chance]` entry in a drop table.

- If an entry omits `chance`, the item drops with `100%` probability.
- Each roll picks a whole count between `min` and `max`.
- **Gather bonus:** If the player's `gather` modifier triggers, the first item in the table gains `+1` extra unit.
- **Trophy hunter bonus (`loot` mod):** On creature kills, the game checks `Math.random() < effectiveLootBonus(this.mod('loot'))`. If that check passes, the game rolls `LOOT[e.kind]` a second time.
- **Diminishing returns (`effectiveLootBonus`):** Raw loot modifiers scale asymptotically via `(1.0 * raw) / (1.0 + raw)` so stacked bonuses never reach 100% double-drop saturation.
- **Pity protection (`prdChance`):** Armor and creature weapon rolls track consecutive misses in `Progress.pity`. Drop chances increase after several misses. A creature without a weapon table has no weapon roll.

## 2. Treasure Chests and Hoards

### Chest Tiers

`CHEST_TIERS` in `src/world/features/chests.js` defines 7 chest tiers. World-generated chests pick a tier from a deterministic spatial hash (`chestTier(seed, x, z)`).

| Tier | Name | Weight | Hoard Scale | Extra Tier Drops (`[item, min, max, chance]`) |
| --- | --- | --- | --- | --- |
| 0 | Common | 55 | 1.0x | None |
| 1 | Uncommon | 25 | 1.3x | `copper_bar` (2–3), `silk_thread` (1–2, 45%) |
| 2 | Rare | 12 | 1.7x | `iron_bar` (2–3), `crystal` (1–2), `silk_thread` (2–3, 60%), `rune_vellum` (1, 35%) |
| 3 | Epic | 5 | 2.2x | `silver_bar` (2–3), `golem_core` (1, 50%), `sunweave_cloth` (1–2, 50%), `rune_vellum` (1–2, 55%) |
| 4 | Legendary | 2.2 | 3.0x | `gold_bar` (2–3), `large_bag` (1, 30%), `astral_thread` (1–2, 60%), `mythic_relic` (1, 20%) |
| 5 | Mythic | 0.65 | 4.0x | `diamond` (1–2), `huge_bag` (1, 25%), `astral_thread` (2–3, 75%), `mythic_relic` (1, 50%) |
| 6 | Celestial | 0.15 | 5.0x | `starmetal_bar` (1–2), `diamond` (2–3), `astral_thread` (3–4), `mythic_relic` (1–2, 100%) |

`chestLoot(hoard, tier)` multiplies each base hoard entry's `min` and `max` by `scale`, rounded to at least `1`. It scales optional drop chances with diminishing returns (`1 + raw / (1 + raw)` where `raw = tier * 0.35`, capped at `1`), then appends `extra`.

### Chest and Hoard Base Contents

`OBJECTS` in `src/world/features/objects.js` defines base hoard tables and daily caches.

| Object ID | Name | Type | Base Contents |
| --- | --- | --- | --- |
| `treasure_chest` | Treasure chest | Scaled chest (`opens` to `treasure_open`) | `coin` (6–12), `copper_bar` (2–4), `iron_bar` (1–2, 50%), `crystal` (1, 40%), `pearl` (1, 20%), `woven_bag` (1, 15%), `treasure_map` (1, 50%) |
| `sunken_chest` | Sunken chest | Scaled chest (`opens` to `treasure_open`) | `coin` (8–14), `pearl` (2–3), `iron_bar` (2–4), `coral` (2–4), `crystal` (1–2, 50%), `trail_pack` (1, 10%), `treasure_map` (1, 50%) |
| `royal_hoard` | Castle hoard | Fixed hoard | `coin` (12–20), `iron_bar` (4–6), `crystal` (2–3), `pearl` (1–2), `golem_core` (1, 50%) |
| `frost_hoard` | Frozen hoard | Fixed hoard | `rimeglass` (5–7), `iron_bar` (2–4), `crystal` (1–2), `pearl` (1, 50%) |
| `ember_hoard` | Ember hoard | Fixed hoard | `emberglass` (5–7), `iron_bar` (2–4), `crystal` (2–3), `coal` (3–6) |
| `weather_cairn` | Wayfarer cairn | Daily cache | `rimeglass` (2 per day) |
| `kiln_ruin` | Abandoned kiln | Daily cache | `emberglass` (2 per day) |

If your inventory is full when you open a chest or hoard, the remaining stacks stay inside the opened object (`18` slots).

### Where Chests Spawn

- **Biomes (`src/world/terrain/biomes.js`):** `treasure_chest` spawns rarely on land (`0.00012` per tile). `sunken_chest` spawns on mid (`0.00025`) and deep (`0.0004`) seabeds.
- **Structures and Landmarks (`src/world/geography/landmarks.js`, `src/world/settlements/fortresses.js`, `src/world/generation/worldgen.js`):** Landmarks place Tier 1 and Tier 2 chests. Fortresses place `royal_hoard` (Tier 4+) or `treasure_chest` (capped at Tier 4). Dungeon final chambers spawn a `treasure_chest` at `Math.min(4, dungeon.tier)`.

## 3. Creature and Boss Material Drops

When a non-trial creature falls (`killEnemy()` in `src/game/simulation/game.js`), the game awards material drops from `LOOT[e.kind]`.

### Base Creature Material Tables (`src/game/equipment/enhance.js`)

| Creature | Drops (`[item, min, max, chance]`) |
| --- | --- |
| `gloomling` | `gloom_shard` (1, 60%), `coal` (1, 40%), `silk_thread` (1, 25%) |
| `brute` | `brute_tusk` (1, 70%), `coal` (2), `copper_ore` (1, 50%) |
| `spitter` | `venom_sac` (1, 70%), `coal` (1, 60%), `silk_thread` (1, 30%) |
| `golem` | `stone` (3), `iron_ore` (2), `crystal` (1, 50%), `golem_core` (1, 35%) |
| `snapper` | `raw_fish` (2), `snapper_fang` (1, 60%), `pearl` (1, 25%), `tide_pearl` (1, 35%) |
| `frostprowler` | `rimeglass` (1), `hide` (1, 60%), `frost_heart` (1, 45%) |
| `kilncrab` | `emberglass` (1), `coal` (1–2, 60%), `ember_heart` (1, 45%) |

### Mythics, Bosses, Wanderers, Denizens, and Regionals (`src/game/creatures/mythics.js`)

`MYTHIC_LOOT`, `WANDERER_LOOT`, `DENIZEN_LOOT`, and `REGIONAL_LOOT` merge into `LOOT`. Each table keeps its first drop. `enrichEssenceDrops()` adds the defaults below when a creature has no existing entry for the item.

- **Sea creatures** (`megalodon`, `kraken`, `leviathan`, `anglerking`): `tide_pearl` (1–2 at 75%, or 1–3 at 100% for The Twelve). Use the base table for `snapper`.
- **Fire creatures** (`dragon`, `firedragon`, `phoenix`, `ifrit`, `cerberus`, `cinderwyrm`, `chimera`, `archon`, `unmade`): `ember_heart` (1–2 at 75%, or 1–3 at 100% for Twelve and Abomination).
- **Frost creatures** (`yeti`, `jotun`, `icedrake`, `mammoth`, `amarok`, `icewraith`, `hailstag`, `rimewyrm`, `whitedragon`): `frost_heart` (1–2 at 75%, or 1–3 at 100% for The Twelve).
- **Wind and winged creatures:** `stormcrow`, `griffin`, `roc`, `peryton`, `thunderbird`, `wyvern`, `dunevulture`, `stormmare`, `stormgiant`, `bluedragon`, `browndragon`, and `greendragon` drop `gale_feather` (1–2 at 75%). The Twelve and Abominations drop 1–3 at 100%.
- **Silk and spectral creatures** (`moonmoth`, `webmother`, `banshee`, `kitsune`, `bloomwyrm`, `strawwight`, `hookbeak`): `silk_thread` (1–2 at 80%, or 1–3 for Legendary).

| Tier or Group | Essence Drops |
| --- | --- |
| `unique` | `rune_vellum` (1, 45%) |
| `divine` regional | `rune_vellum` (1–2, 60%) |
| `secret` regional | `rune_vellum` (1–2, 100%), `astral_thread` (1, 50%) |
| `legendary` | `rune_vellum` (1–2, 75%) |
| `twelve` (Mythical) | `astral_thread` (2–3, 100%), `rune_vellum` (2, 100%), `mythic_relic` (1, 100%), `starmetal_ore` (1–2, 60% for late guardians) |
| `abomination` | `astral_thread` (2–3, 100%), `rune_vellum` (2, 100%), `mythic_relic` (1, 100%), `starmetal_ore` (1–3, 85%) |
| `absolute` | `astral_thread` (4–6, 100%), `rune_vellum` (2–3, 100%), `mythic_relic` (2, 100%), `starmetal_bar` (2–3, 100%) |

## 4. Creature-Tier Armor Set Drops

`rollTierArmorDrop()` in `src/game/equipment/armour.js` rolls a piece from the creature tier's 6-piece armor set.

- The game counts copies of each piece in the drop set. It checks the pack, equipped slots, and inventory cursor.
- If the counts differ, a successful drop has an 80% chance to select from the pieces with the fewest copies. Mythical and Absolute drops always favor pieces with zero copies.
- A species with a usual piece in `SPECIES_TIER_ARMOR_PART` drops 1 piece. Its usual piece takes priority if it ties for the fewest copies. When the roll skips the preference for scarce pieces, the species drops its usual piece.
- Species without a usual piece roll `dropCount` distinct pieces. When the roll skips the preference for scarce pieces, each available piece has the same chance.
- **Kraken special hoard:** Defeating `kraken` also calls `awardPoseidonArmorDrop()`, which grants all missing pieces of the `poseidon` armor set.

| Creature Tier | Armor Set Name | Drop Chance | Pieces Per Roll |
| --- | --- | --- | --- |
| `common` | Prowler | 8% | 1 |
| `uncommon` | Driftwood | 11% | 1 |
| `rare` | Wildblood | 14% | 1 |
| `unique` | Riftwalker | 28% | 1 |
| `divine` | Aetherwoven | 36% | 1 |
| `secret` | Veilclad | 42% | 1 |
| `legendary` | Sovereign | 45% | 1 |
| `mythical` | Sealbound | 100% | 1 |
| `abomination` | Dreadforged | 75% | 2 |
| `absolute` | Unmade | 100% | 2 |

## 5. Weapon Drops (Creatures and NPCs)

### Creature Weapon Drops (`CREATURE_WEAPON_DROPS` in `src/game/equipment/weapons.js`)

`rollCreatureWeaponDrop()` checks each creature's weapon list and drops at most `1` weapon per kill. It tests unowned weapons first so players discover new drops before repeats.

- Common and Rare creatures roll `8%` to `22%` chances for early weapons (such as `flint_dagger`, `iron_warhammer`, `frostbite_halberd`, or `ember_pike`).
- Regional bosses and Mythics roll `30%` to `80%` chances for signature gear (such as `watcher_longbow` from `griffin` or `tidal_trident` from `kraken`).
- **Apex bosses:** `behemoth` drops `titan_crusher` (85%), `titan_eclipse_edge` (60%), `cosmos_staff` (55%), or `nightbolt_katana` (35%). `titan` guarantees `titan_eclipse_edge` (100%) and can drop `blackhole_staff`, `dawnbreaker_blade`, or `astral_weaver_staff` (70% each). `unmade` has `100%` weight on those four weapons and drops the first unowned one.

### NPC and Castle Garrison Weapon Drops (`NPC_WEAPON_DROPS`)

Defeating hostile guards, soldiers, knights, or kings calls `rollNpcWeaponDrop()`, preferring unowned weapons.

| Role or Rank | Drop Chance | Candidate Weapons |
| --- | --- | --- |
| `militia`, `guard`, `hunter`, `smith` | 35% | Role gear (`flint_dagger`, `copper_spear`, `iron_sword`, `hunting_bow`, `recurve_bow`, `bone_bow`, `iron_warhammer`, `copper_sword`) |
| `soldier`, `archer` | 45% | `iron_sword`, `iron_warhammer`, `iron_battleaxe`, `hunting_bow`, `recurve_bow`, `longbow` |
| `elite` | 55% | `silver_sword`, `silver_rapier`, `crossbow` |
| `knight` | 70% | `diamond_sword`, `sunforged_claymore`, `frostbite_halberd` |
| `king` | 90% | `gold_sword`, `sunforged_claymore`, `dawnbreaker_blade` |

## 6. Mercenary and Dungeon Clear Rewards

### Mercenary and Guild Enforcer Drops (`src/game/settlements/mercenaries.js`)

Defeating a non-raider Mercenary or Guild Enforcer guarantees three items via `rollHunterLoot()`:

1. One primary material bundle from `TIER_LOOT[tier]` (scales from `iron_bar` at Tier 9 up to `starmetal_bar`, `diamond`, and `mythic_relic` at Tier 1).
2. One supply bundle from `TIER_SUPPLIES[tier]` (food, arrows, pearls, crystals, or relics).
3. The hunter's signature weapon on the first defeat (or any Tier 1–6 kill), or a `TIER_BONUS_WEAPONS` item on repeat Tier 7–9 kills.

### Dungeon Clear Bundles (`claimClearRewards()` in `src/game/simulation/dungeons.js`)

Clearing the Final Boss floor of a dungeon awards:

- **Dungeon-Exclusive Weapon:** Grants the next unowned weapon from `DUNGEON_TIERS[tier].weapons` (cycles on repeat clears).
- **Crafted Bars and Enchanting Materials:** Awards metal bars matching the dungeon tier, plus `astral_thread` and `rune_vellum`.
- **Boss Chamber Chest:** Places a physical `treasure_chest` of tier `Math.min(4, dungeon.tier)` at `layout.hoardSpot`.

| Dungeon Tier | Rank | Name | Exclusive Weapons |
| --- | --- | --- | --- |
| 1 | D | Iron Delve | `delver_fang`, `crypt_wand` |
| 2 | C | Silver Crypt | `silver_reaver`, `moonvault_bow` |
| 3 | B | Gilded Sanctum | `gilded_executioner`, `aurelia_scepter` |
| 4 | A | Obsidian Vault | `obsidian_cleaver`, `dreadvault_crossbow` |
| 5 | S | Abyssal Labyrinth | `abyss_reaper`, `voidheart_grimoire` |
| 6 | SSS | Sovereign Spire | `cataclysm_greatsword`, `chronicle_staff` |
