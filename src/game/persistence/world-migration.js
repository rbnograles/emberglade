import { WORLD_SEED } from '../../world/geography/worldtypes.js';

// Worlds made before regions (gen < REGION_GEN) cannot be loaded into the new world. Their hero travels:
// everything they are and carry comes along, and everything tied to the old land stays behind.
export const REGION_GEN = 8; // 7: the first region world (square); 8: the one wide world

// save fields that belong to the old land
const LAND_FIELDS = [
  'worldType', 'camp', 'beginningCity', 'exileCity', 'hearts', 'restored', 'world', 'floors', 'roofs', 'upper',
  'torches', 'ground', 'dug', 'livestock', 'markers', 'fortresses', 'fortressLayoutVersion', 'encounters',
  'territories', 'raids', 'disasters', 'law', 'quests', 'worldStory', 'shatteredGround', 'playerFloors',
  'playerRoofs', 'explored', 'rivers', 'landmarks', 'caves', 'roads', 'cliffCastles',
];
// player fields that are places in the old land
const PLAYER_PLACES = ['x', 'y', 'z', 'vy', 'spawn', 'bed', 'lost', 'riding', 'checkpoints', 'checkpointOrder'];

export function needsNewWorld(save) {
  return !!save?.player && !(Number(save.gen) >= REGION_GEN);
}

// A copy of an old save, ready to load as a new world: the one world's seed, the old land's fields gone,
// and the hero's places forgotten (the game starts them on the starter island).
export function migrateToNewWorld(save) {
  const out = JSON.parse(JSON.stringify(save));
  for (const k of LAND_FIELDS) delete out[k];
  for (const k of PLAYER_PLACES) delete out.player[k];
  if (out.twelve) delete out.twelve.sites;
  if (out.dungeons) delete out.dungeons.sites;
  if (out.mercenaries) {
    delete out.mercenaries.active; // hunters on the old land's roads
    for (const st of Object.values(out.mercenaries.rosterState ?? {})) { delete st.x; delete st.z; delete st.y; }
  }
  return { ...out, seed: WORLD_SEED, gen: REGION_GEN, migrated: true };
}
