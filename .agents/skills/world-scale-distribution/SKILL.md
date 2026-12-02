---
name: world-scale-distribution
description: >-
  Enforces Emberglade's true continental world scale (~60,000 x 30,000 tiles) when placing dungeons,
  landmarks, boss sites, settlements, and map pins, plus physical 3D playability and live-browser
  visual verification. Activate whenever adding or modifying worldgen structures, dungeons, map
  markers, boss territories, or spatial distribution grids in Emberglade.
---

# World-Scale Distribution & 3D Feel Guide (Emberglade)

## Core Lessons Learned

### 1. Respect the True World Scale (`~60,000 × 30,000` tiles)
Emberglade's overworld spans **tens of thousands of tiles across multiple continents and oceans** (visible at zoomed-out BigMap scales up to `61,440 × 29,344` tiles).
- **NEVER** pack fixed landmarks, dungeons, or bosses into a small `160–3,800` tile radius around origin — on the zoomed-out World Map, that creates an ugly, unreadable pile of overlapping markers on one island while leaving 95% of the continents empty!
- **ALWAYS** distribute fixed world sites (such as the **4 Known Dungeons** and **12 Calamity Dungeons**) across distinct **compass sectors and outer continents**:
  - **4 Known Dungeons**: Placed in 4 distinct quadrants (`NE, NW, SE, SW`) from near-midland (`~900–2,000` tiles) out to mid-continents (`~5,000–12,000` tiles), with pairwise separation `>= 3,000` tiles.
  - **12 Calamity Dungeons**: Distributed evenly around 12 angular sectors (`30°` apart) across the **entire world** (`~3,500` to `24,000+` tiles across outer continents and harsh regions), with pairwise separation `>= 4,500` tiles so every continent hosts epic endgame challenges!

### 2. Keep Regional Procedural Grids Sparse & Zoom-Aware on the Map
- Regional procedural structures (such as regional/uncharted dungeons) MUST use wide grid cells (`DCELL >= 1600`, chance `<= 0.35`) so they feel like rare, rewarding discoveries rather than dense spam.
- On `BigMap`:
  - When zoomed far out (`scale < 0.25`), show **global landmark markers** (the 4 Known Dungeons, 12 Calamity Dungeons, and any player-discovered Uncharted dungeons waiting to be reported) — **NEVER** query and dump 50+ regional grid pins into a tiny circle around the camera!
  - Reveal regional Guild-managed dungeon pins only when zoomed closer (`scale >= 0.2`) and within the visible viewport bounds.
- When updating fixed landmark spread rules, include a `layoutVersion` bump in saved site metadata so existing saves automatically re-spread cramped coordinates instead of staying stuck in an old cluster.

### 3. Real Walkable 3D Structures & Cave-Style Exploration
- Dungeons and major sites must be **real 3D walkable structures** on the overworld that players physically enter on foot, descending floor-by-floor into real 3D underground cave spaces with real-time 3D movement, combat, pickaxe mining, BossBar, and cave radar — never turn-based dialog menus.

### 4. Always Visually Verify the Feel in the Live Game
Before finishing any world-placement, map, or 3D structure change:
1. Run unit tests (`vitest run`) and `npm run build`.
2. Open the live game in the browser, inspect the **zoomed-out World Map (`M`)** to verify clean continental spread with zero marker piles, AND walk into the **3D structure / underground cave floor** to verify camera, lighting, stairs, monsters, ores, and HUD feel!
