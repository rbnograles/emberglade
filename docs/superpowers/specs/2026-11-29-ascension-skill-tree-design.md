# Ascension: Level 1000, Eight Stats, Mana and a 128-Node Skill Tree

## Intent

The great creatures (Legendary, Mythical, Absolute) should be the long endgame of Emberglade. The player needs far more room to grow to face them: a level cap of 1000, stronger stats, a much bigger skill tree with passives that are always on, and active skills cast with mana from a skill bar. The great creatures are re-tuned so that the Unmade Titan is a hard but winnable fight for a strong level-1000 character.

## Decisions made with the user (2026-11-29)

- Endgame feel: **hard but winnable**. A maxed character with good gear beats the Titan using their actives; Mythicals are a fair fight around level 300 and comfortable by 500.
- Lots of active skills; the player **chooses 6** for a skill bar. Passives are always in force.
- Actives cost **mana** (a new bar, with its own stat) and have **cooldowns**.
- The tree is **branches with level tiers**.
- Approach: bigger numbers and a recommended level per creature (not a hidden level-gap modifier).

## 1. Levels and experience

- `MAX_LEVEL = 1000`.
- Experience to the next level: `20 + 10·L` for levels below 100 (unchanged), then `1020 + 3·(L − 100)`.
- A kill pays experience by the creature's tier, in place of today's flat 8:

| Tier | Experience |
|---|---|
| Common | 8 |
| Rare | 30 |
| Unique | 400 |
| Legendary | 4,000 |
| Mythical | 12,000 (Behemoth 25,000) |
| Absolute | 60,000 |

- Great hunt bounties pay experience in step: `BOUNTY` experience becomes Common 30, Rare 60, Unique 300, Legendary 2,000, Mythical 6,000, Absolute 30,000.
- Every level gives **one stat point and one skill point** (skill points were one every third level).
- The world's experience rule (0.5–3×) still applies.

## 2. Stats

Eight stats. One stat point per level, plus the class's 3, plus Ascendant *Transcend*. Each stat has its own cap; caps total about 1,590 against about 1,000 points.

| Stat | Per point | Cap |
|---|---|---|
| Vitality | +1 max health (was +0.5) | 300 |
| Endurance | +1 max energy (was +0.5) | 200 |
| Hardiness | Hunger and thirst come 2% slower | 30 |
| Strength | +4% damage | 300 |
| Agility | +1% movement speed | 60 |
| Fortitude (new) | 0.2% less damage from every blow | 200 |
| Spirit (new) | +2 max mana and +1% power of active skills | 300 |
| Precision (new) | +0.25% chance of a critical hit (double damage) | 200 |

Ascendant *Limit break* raises every cap by 20 per rank. Saved points are kept; caps only rose.

## 3. Mana

- A new bar, **Mana**, under Energy. Max mana = `(20 + 2·Spirit) × (1 + mana%)`.
- It refills fully in 30 seconds, faster with mana regeneration passives. It is saved with the player.
- Active skills cost mana and have a cooldown each; cooldown reductions are capped at 50%, cost reductions at 60%.

## 4. Harm and healing in tenths of max health

The HUD always draws health as ten segments. Everything that is not a creature's blow now counts in those segments, a "heart" being a tenth of max health: falls, drowning, suffocation, frost and heat, starving, natural healing, and food or drink that heals. A new character (10 health) sees no change. Creature blows stay absolute numbers.

## 5. The skill tree

Eight branches. Seven open their tiers at levels **1, 25, 75, 150, 300, 500, 700, 900**; Ascendant at **300, 400, 500, 600, 700, 800, 900, 1000**. Each tier has two nodes. A rank costs the tier's price: **1, 1, 2, 2, 3, 3, 4, 5** points (Ascendant **3, 3, 4, 4, 5, 5, 6, 8**). The whole tree costs about 1,380 points, so a level-1000 character holds about 72% of it.

A node can be learned when the character has reached its tier's level and holds at least one rank of a node in the tier below, in the same branch (tier I needs nothing). Passives have 1–5 ranks; actives have 3. The twelve skills of the old tree keep their ids, so saves keep them.

**Reset skills** in the sheet returns every skill point for `2 × level` coins and empties the skill bar.

Percentages below are per rank.

### Survivor (healing and living off the land)
| Tier | Node | Ranks | Effect |
|---|---|---|---|
| I | Bountiful `forager` | 1 | 20% chance of one extra from anything gathered |
| I | Hearty meals `iron_stomach` | 1 | Food fills 25% more |
| II | Second wind `second_wind` | 1 | Energy returns 40% faster |
| II | Mender `mender` | 1 | Natural healing twice as fast |
| III | **Mend** `mend` | 3 | Active: heal 25 / 30 / 35% of max health. 25 mana, 14 s |
| III | Thick blood `thick_blood` | 5 | +4% max health |
| IV | **Rally** `rally` | 3 | Active: heal 40 / 50 / 60% over 8 s and refill energy. 45 mana, 40 s |
| IV | Survivalist `survivalist` | 4 | Hunger and thirst 5% slower |
| V | Field medic `field_medic` | 5 | Healing from skills and food +10% |
| V | Iron will `iron_will` | 5 | Below 30% health, take 6% less damage |
| VI | **Phoenix heart** `phoenix_heart` | 3 | Active: for 30 s, a blow that would make you faint instead leaves you at 40 / 55 / 70%. 60 mana, 180 s |
| VI | Undying `undying` | 4 | Natural healing +25% |
| VII | Vigour `vigour` | 5 | +5% max health |
| VII | Evergreen `evergreen` | 5 | Heal 0.2% of max health every second, fed or not |
| VIII | Heart of the wild `wild_heart` | 1 | +15% max health and +25% healing |
| VIII | Deathless `deathless` | 1 | Once every 5 minutes, a blow that would make you faint leaves you at one heart |

### Explorer (movement and the elements)
| Tier | Node | Ranks | Effect |
|---|---|---|---|
| I | Deep lungs `deep_lungs` | 1 | Hold your breath 50% longer |
| I | **Dash** `dash` | 3 | Active: dash 6 / 7 / 8 tiles, untouchable while dashing. 10 mana, 5 s |
| II | Strong swimmer `swimmer` | 1 | Swimming tires you 40% slower |
| II | Fleet foot `fleet_foot` | 5 | +3% movement speed |
| III | Weatherproof `weatherproof` | 1 | Frost and heat wear you 35% slower |
| III | Pathfinder `pathfinder` | 1 | Sprinting costs 30% less energy |
| IV | **Wind walk** `wind_walk` | 3 | Active: +50% speed and free sprinting for 8 / 10 / 12 s. 25 mana, 30 s |
| IV | Long stride `long_stride` | 5 | +8% max energy |
| V | Light landing `light_landing` | 5 | Falls hurt 20% less |
| V | Evasion `evasion` | 5 | +2% chance to dodge a blow |
| VI | **Blink** `blink` | 3 | Active: step to the cursor, up to 10 / 13 / 16 tiles. 35 mana, 15 s |
| VI | Wanderer's luck `wanderers_luck` | 5 | +8% chance of extra creature loot |
| VII | Untouchable `untouchable` | 5 | +2% chance to dodge |
| VII | Windrunner `windrunner` | 5 | Energy returns 15% faster |
| VIII | Horizon `horizon` | 1 | +10% speed and +5% dodge |
| VIII | Shadowstep `shadowstep` | 1 | Cooldowns 10% shorter and +3% dodge |

### Warrior (melee)
| Tier | Node | Ranks | Effect |
|---|---|---|---|
| I | Tough hide `tough_hide` | 1 | +1 armor |
| I | Heavy hand `heavy_hand` | 5 | +5% melee damage |
| II | Keen edge `keen_edge` | 1 | +15% damage |
| II | **Whirlwind** `whirlwind` | 3 | Active: strike everything within 3 tiles for 180 / 220 / 260%. 15 mana, 6 s |
| III | Tool care `tool_care` | 1 | Tools and weapons wear 35% slower |
| III | Quick hands `quick_hands` | 5 | +4% attack speed |
| IV | Giant slayer `giant_slayer` | 1 | +30% damage to keepers |
| IV | **Ground slam** `ground_slam` | 3 | Active: everything within 4.5 tiles takes 250 / 300 / 350% and is stunned 2 / 2.5 / 3 s. 30 mana, 14 s |
| V | Cleave `cleave` | 5 | Melee blows hit others within 2.5 tiles for 10% |
| V | Bloodthirst `bloodthirst` | 5 | Every blow or arrow that lands heals 0.2% of max health |
| VI | Executioner `executioner` | 5 | +10% damage to creatures below 30% health |
| VI | Brutal blows `brutal` | 5 | Critical hits +20% damage |
| VII | **Titan breaker** `titan_breaker` | 3 | Active: one blow to the creature in front for 1200 / 1500 / 1800%, doubled against great creatures. 60 mana, 30 s |
| VII | Warlord `warlord` | 5 | +8% melee damage |
| VIII | Berserker `berserker` | 1 | +1% damage for every 2% of health missing |
| VIII | Master of arms `master_of_arms` | 1 | +15% attack speed and +5% critical chance |

### Hunter (bows and crossbows)
| Tier | Node | Ranks | Effect |
|---|---|---|---|
| I | Steady aim `steady_aim` | 5 | +6% arrow damage |
| I | Fletcher `fletcher` | 5 | 8% chance an arrow is not used up |
| II | **Volley** `volley` | 3 | Active: loose 5 / 7 / 9 arrows in a fan at full draw for the price of one. Needs a bow. 15 mana, 8 s |
| II | Quick draw `quick_draw` | 5 | Draw 8% faster |
| III | Eagle eye `eagle_eye` | 5 | +2% critical chance |
| III | Sharpshooter `sharpshooter` | 5 | Critical hits +15% damage |
| IV | Skirmisher `skirmisher` | 5 | +3% speed and +1% dodge |
| IV | Deadeye `deadeye` | 5 | +8% arrow damage |
| V | **Hail of arrows** `arrow_rain` | 3 | Active: arrows fall on the cursor for 4 s, 4 tiles across, 60 / 75 / 90% every 0.4 s. 40 mana, 20 s |
| V | Predator `predator` | 5 | +10% damage to creatures below 30% health |
| VI | Fleet quiver `fleet_quiver` | 5 | Draw 10% faster |
| VI | Hunter's patience `patience` | 5 | +2% critical chance |
| VII | **Piercing shot** `piercing_shot` | 3 | Active: a shot through everything in a line, 30 tiles, for 800 / 1000 / 1200%. 50 mana, 18 s |
| VII | Marksman `marksman` | 5 | +10% arrow damage |
| VIII | Endless quiver `endless_quiver` | 1 | Arrows are never used up |
| VIII | Kill shot `kill_shot` | 1 | +5% critical chance and critical hits +50% |

### Guardian (defence)
| Tier | Node | Ranks | Effect |
|---|---|---|---|
| I | Stout `stout` | 5 | +5% max health |
| I | Plated `plated` | 3 | +1 armor |
| II | **Iron skin** `iron_skin` | 3 | Active: take 40 / 50 / 60% less damage for 6 s. 20 mana, 20 s |
| II | Steadfast `steadfast` | 5 | Take 2% less damage |
| III | Thorns `thorns` | 5 | 10% of each blow taken is dealt back |
| III | Recovery `recovery` | 5 | Natural healing +20% |
| IV | **Bulwark** `bulwark` | 3 | Active: a ward that soaks up 30 / 40 / 50% of max health for 10 s. 35 mana, 30 s |
| IV | Bastion `bastion` | 5 | +1 armor |
| V | Great shield `great_shield` | 5 | Take 4% less damage from great creatures |
| V | Stalwart `stalwart` | 5 | +6% max health |
| VI | Retribution `retribution` | 5 | 15% more of each blow is dealt back |
| VI | Unshaken `unshaken` | 5 | Take 3% less damage |
| VII | Colossus `colossus` | 5 | +8% max health |
| VII | Aegis `aegis` | 5 | +2 armor |
| VIII | **Unbreakable** `unbreakable` | 3 | Active: no harm at all for 3 / 4 / 5 s. 80 mana, 120 s |
| VIII | Immortal bastion `immortal_bastion` | 1 | Take 10% less damage and +20% max health |

### Arcanist (mana and the elements)
| Tier | Node | Ranks | Effect |
|---|---|---|---|
| I | **Fireball** `fireball` | 3 | Active: a fireball that bursts 2.5 tiles across for 200 / 240 / 280% and sets alight. 12 mana, 3 s |
| I | Deep well `deep_well` | 5 | +8% max mana |
| II | Attunement `attunement` | 5 | Mana returns 10% faster |
| II | Spellcraft `spellcraft` | 5 | +6% skill power |
| III | **Frost nova** `frost_nova` | 3 | Active: everything within 5 tiles takes 120 / 150 / 180% and is slowed 4 / 5 / 6 s. 25 mana, 12 s |
| III | Focus `focus` | 5 | Cooldowns 3% shorter |
| IV | Efficiency `efficiency` | 5 | Skills cost 5% less mana |
| IV | Elemental mastery `elemental_mastery` | 5 | +8% skill power |
| V | **Chain lightning** `chain_lightning` | 3 | Active: lightning strikes the creature nearest the cursor and leaps to 4 / 5 / 6 more, 220 / 260 / 300% each. 40 mana, 10 s |
| V | Arcane flow `arcane_flow` | 5 | Mana returns 15% faster |
| VI | Overcharge `overcharge` | 5 | +2% critical chance |
| VI | Mana shield `mana_shield` | 5 | 6% of harm taken is paid from mana instead |
| VII | Archmage `archmage` | 5 | +10% skill power |
| VII | Quickening `quickening` | 5 | Cooldowns 4% shorter |
| VIII | **Meteor** `meteor` | 3 | Active: a meteor lands on the cursor after 1.2 s: 1500 / 1900 / 2300% within 5 tiles, and sets alight. 90 mana, 45 s |
| VIII | Limitless `limitless` | 1 | +30% max mana and skills cost 15% less |

### Beastslayer (the great creatures)
| Tier | Node | Ranks | Effect |
|---|---|---|---|
| I | Monster lore `monster_lore` | 5 | +4% damage to great creatures |
| I | Trophy hunter `trophy_hunter` | 5 | +6% chance of extra creature loot |
| II | **Hunter's mark** `hunters_mark` | 3 | Active: the creature nearest the cursor takes 20 / 25 / 30% more from you for 15 s. 15 mana, 12 s |
| II | Weakpoint `weakpoint` | 5 | Hitting a creature's weakness counts for 10% more |
| III | Hide of the beast `beast_hide` | 5 | Take 3% less damage from great creatures |
| III | Bounty `bounty` | 5 | +4% experience |
| IV | Giant's bane `giants_bane` | 5 | +5% damage to great creatures |
| IV | Unflinching `unflinching` | 5 | Knocked back 20% less |
| V | **Expose weakness** `expose_weakness` | 3 | Active: for 10 / 12 / 14 s every blow strikes the creature's weakness. 40 mana, 35 s |
| V | Legend killer `legend_killer` | 5 | +6% damage to great creatures |
| VI | Dragon hide `dragon_hide` | 5 | Take 4% less damage from great creatures |
| VI | Relentless `relentless` | 5 | Every blow or arrow that lands heals 0.2% of max health |
| VII | Mythbreaker `mythbreaker` | 5 | +8% damage to great creatures |
| VII | Scavenger `scavenger` | 5 | +10% chance of extra creature loot |
| VIII | **Slayer's oath** `slayers_oath` | 3 | Active: for 12 s, +60 / 80 / 100% damage to great creatures, and every blow heals 0.5 / 0.75 / 1% of max health. 70 mana, 75 s |
| VIII | Godslayer `godslayer` | 1 | +20% damage to great creatures and take 10% less from them |

### Ascendant (levels 300 to 1000)
| Tier (level) | Node | Ranks | Effect |
|---|---|---|---|
| I (300) | Transcend `transcend` | 5 | +10 stat points |
| I (300) | Limit break `limit_break` | 3 | Every stat's cap +20 |
| II (400) | Ascendant might `asc_might` | 5 | +5% damage |
| II (400) | Ascendant body `asc_body` | 5 | +5% max health |
| III (500) | **Avatar** `avatar` | 3 | Active: for 12 / 14 / 16 s, +40 / 50 / 60% damage and take 30 / 35 / 40% less. 100 mana, 120 s |
| III (500) | Ascendant mind `asc_mind` | 5 | +10% max mana and +5% skill power |
| IV (600) | Eternal `eternal` | 5 | Heal 0.2% of max health every second |
| IV (600) | Inevitability `inevitability` | 5 | +2% critical chance |
| V (700) | Worldbreaker `worldbreaker` | 5 | +6% damage to great creatures |
| V (700) | Celestial ward `celestial_ward` | 5 | Take 3% less damage |
| VI (800) | **Stillness** `stillness` | 3 | Active: every creature within 20 tiles is held still for 2 / 2.5 / 3 s. 120 mana, 90 s |
| VI (800) | Timeless `timeless` | 5 | Cooldowns 4% shorter |
| VII (900) | Apotheosis `apotheosis` | 3 | +10% damage and +10% max health |
| VII (900) | Second sun `second_sun` | 5 | +10% skill power |
| VIII (1000) | **Starfall** `starfall` | 3 | Active: for 6 s a star strikes a creature within 12 tiles every 0.25 s for 600 / 750 / 900%. 150 mana, 120 s |
| VIII (1000) | Equal of the Unmade `unmade_equal` | 1 | +25% damage, +25% max health and take 15% less damage |

### Limits on stacking
- Fortitude and the tree's "take less damage" (`guard`, `greatGuard`, `lowGuard`) share one pool of at most 60%, which multiplies with armor; an active's "take less" multiplies on top (at most 75%).
- Dodge chance at most 35%. Critical chance at most 75%. Cooldown reduction at most 50%. Mana cost reduction at most 60%.

## 6. Active skills

- **Skill power** for an active: `max(8, weapon base + edge bonus) × damage scale × (1 + Spirit% + skill power%)`. An active's percentage is of that. Arrow skills use the arrow damage bonuses too.
- **Aim**: the point under the cursor on the ground when there is one, otherwise a point in front of the character (in first person, along the view).
- **Skill bar**: 6 slots, on keys **Z, G, H, B, N, Y** (rebindable in Controls). The sheet assigns learned actives to slots. Each slot shows its key, the skill's mark, a cooldown sweep, and is dimmed when there is not enough mana. On touch screens the slots are tapped.
- Effect kinds: `burst` (around you), `strike` (the creature in front), `bolt` (a projectile), `chain`, `zone` (ground at the cursor over time), `buff`, `heal`, `ward`, `dash`, `blink`, `mark`, `volley`.
- Casting is refused (with a toast) when the skill is cooling down, mana is short, the character is fainted, in a vehicle that is not a mount, or a bow skill is used without a bow or arrows.

## 7. Great creatures

Each tier has a recommended level, shown on the hover tip and in the journal (`Lv 300`). Health and blows are multiplied:

| Tier | Recommended level | Health × | Blow × |
|---|---|---|---|
| Common | 1 | 1 | 1 |
| Rare | 10 | 1 | 1 |
| Unique | 60 | 5 | 5 |
| Legendary | 150 | 16 | 14 |
| Mythical | 300 | 35 | 30 |
| Behemoth (Mythical) | 500 | 220 | 80 |
| Absolute | 1000 | 2600 | 250 |

These were tuned with a fight simulator (the real game loop, a strong build of the level, closing in and swinging, casting actives as a player would). Results: a level-300 build beats a Mythical in about 22–30 s with its actives, dropping to 15–40% health, and loses with the sword alone; at level 500 the same Mythical is an easy fight. A level-500 build beats the Behemoth in about 28 s with actives. A level-1000 build beats the Titan in about 87 s with actives, never below half health, and faints within 10 s without them.

- The blow multiplier (`might`) applies only to the player, never to villagers or buildings during disasters.
- A great creature's blow goes through half of the armor it would otherwise turn aside.
- Fortitude and every "take less damage" from the tree form one pool, capped at 60%; an active's "take less" (Iron skin, Avatar) multiplies on top, up to 75%.
- A great creature shrugs off the stagger of ordinary blows (a fifth as long, a fifth the shove), so fast swings cannot keep it from striking back. Skill stuns are halved against it instead.
- Life drain (Bloodthirst, Relentless, Slayer's oath) heals a share of max health for every blow or arrow that lands, not a share of the damage, so it cannot outgrow the health pool.
- The Glasswalker (Unique wanderer) does not come by chance to a character below level 30.
- Great hunts and disasters pick a creature whose recommended level is at most 50 above the player's when there is one, and otherwise the lowest there is.

## 8. Code layout

- `src/game/skilltree.js` (new): branches, tiers, nodes, rank effects, actives' numbers. Data only.
- `src/game/progress.js`: level cap, curve, stats and caps, ranks, learning, the skill bar, reset, passive modifiers (`mods`), save migration.
- `src/game/actives.js` (new): casting, mana, cooldowns, buffs, wards, zones, skill shots; pure enough to test with a Game.
- `src/game/mythics.js`: recommended levels and the great-tier multipliers.
- `src/game/game.js`: small hooks only (getters, `hurt`, `attack`, `woundEnemy`, `gainXp`, hazards).
- `src/ui/sheet.js`: tabs for Stats and Skills, branch tabs, tier ladder, skill bar assignment, reset.
- `src/ui/skillbar.js` (new), `src/ui/hud.js`: mana bar and skill bar.
- `src/render/skillfx.js` (new): rings, bursts, bolts, meteors and stars.
- `src/settings.js`, `src/main.js`: six skill keys and casting.

## Non-goals

- New creatures, new gear tiers or mana potions.
- Enemies scaling with the player's level.
- Allies or summons.

## Testing

- Progress: the curve, caps, points per level, tier gates, ranks, prerequisites, save round trip and old saves keeping their skills, reset.
- Game: stats feed health, mana, damage, crits, guard and dodge; hazards scale with max health; tier kill experience.
- Actives: costs and cooldowns, each effect kind hits what it should, buffs and wards expire, phoenix and deathless revive.
- Balance: a simulated level-1000 build beats the Titan in 60–150 seconds when it uses its actives, and loses without them; a level-300 build beats a Mythical in 20–60 seconds.
