/**
 * Teacher definitions for data-driven progression paths.
 *
 * How: Stores identity, placement bands, level gates, appearance, and dialogue copy independently
 * from NPC spawning and DOM presentation.
 * Why: Phase 2 can add teachers without branching the runtime around individual names.
 * Benefits:
 * - One canonical lookup for questlines, worldgen, NPCs, maps, and dialog.
 */
export const TEACHERS = Object.freeze([
  Object.freeze({
    id: 'teacher_unbound',
    pathId: 'invocations',
    name: 'Master Kaien Arashi',
    title: 'the Kindled Blade',
    roleTitle: 'Retired Master',
    lore: 'A retired hero who once fought beside the Twelve’s wardens. He laid down his sword and now trains only those who reach him.',
    level: 1000,
    minLevel: 100,
    tiers: Object.freeze(['autumn', 'pine']),
    look: Object.freeze({ skin: 3, hair: 11, beard: 5, outfit: 'wanderer_robes', color: 0x4b294f, accent: 0xd9b45f }),
  }),
  Object.freeze({
    id: 'teacher_forge',
    pathId: 'forge',
    name: 'Mistress Orelda Emberforge',
    title: 'the Forge-Mother',
    lore: 'A retired armory master who once stoked the great forges of the realm; she now teaches only smiths who prove the fire in their own blood.',
    level: 320,
    minLevel: 20,
    tiers: Object.freeze(['autumn', 'pine']),
    look: Object.freeze({ skin: 1, hair: 7, beard: 0, outfit: 'smith_apron', color: 0x8b4513, accent: 0xf4a460 }),
  }),
  Object.freeze({
    id: 'teacher_artisan',
    pathId: 'artisan',
    name: 'Matriarch Sable Threadweaver',
    title: 'the Loom-Mistress',
    lore: 'A master weaver and runescribe who spun the court silks of a fallen dynasty; she trains those who can read the thread of magic in cloth.',
    level: 280,
    minLevel: 36,
    tiers: Object.freeze(['blossom', 'meadow']),
    look: Object.freeze({ skin: 2, hair: 14, beard: 0, outfit: 'robes_silk', color: 0x6b3fa0, accent: 0xd98be0 }),
  }),
  Object.freeze({
    id: 'teacher_hunter',
    pathId: 'hunter',
    name: 'Warden Thorne Greystalk',
    title: 'the Beast Warden',
    lore: 'A veteran monster hunter who tracked the Thornback Boar to its den; he teaches tracking, marksmanship, and the respect owed to every beast.',
    level: 420,
    minLevel: 60,
    tiers: Object.freeze(['pine', 'mountain']),
    look: Object.freeze({ skin: 4, hair: 3, beard: 6, outfit: 'ranger_cloak', color: 0x3d5a3d, accent: 0xc9a24a }),
  }),
  Object.freeze({
    id: 'teacher_arcanist',
    pathId: 'arcanist',
    name: 'Archmage Ottilie Starweave',
    title: 'the Arcane Master',
    lore: 'A former court evoker who wove storm and starlight into spellcraft; she teaches disciplined magic to those who can channel without burning out.',
    level: 520,
    minLevel: 96,
    tiers: Object.freeze(['blossom', 'autumn']),
    look: Object.freeze({ skin: 2, hair: 11, beard: 0, outfit: 'archmage_robes', color: 0x5a3d9a, accent: 0xa87dff }),
  }),
  Object.freeze({
    id: 'teacher_vanguard',
    pathId: 'vanguard',
    name: 'Commander Rael Ironward',
    title: 'the Vanguard Captain',
    lore: 'A retired Adventurers\' Guild officer who led warbands into the frontier; he teaches leadership, guild duty, and the weight of command.',
    level: 620,
    minLevel: 161,
    tiers: Object.freeze(['mountain', 'canyon']),
    look: Object.freeze({ skin: 4, hair: 1, beard: 7, outfit: 'officer_coat', color: 0x2f5d8a, accent: 0x56b4e9 }),
  }),
  Object.freeze({
    id: 'teacher_sovereign',
    pathId: 'sovereign',
    name: 'Ex-Marshal Caelen Highwall',
    title: 'the Retired Marshal',
    lore: 'A former realm marshal who earned both the Hero and King titles; he teaches authority, retinue command, and how to unite a fractious land.',
    level: 720,
    minLevel: 250,
    tiers: Object.freeze(['canyon', 'mountain']),
    look: Object.freeze({ skin: 3, hair: 5, beard: 8, outfit: 'marshal_uniform', color: 0x8b4513, accent: 0xf2c94c }),
  }),
  Object.freeze({
    id: 'teacher_hearths',
    pathId: 'hearths',
    name: 'Keeper Elowen Mossmantle',
    title: 'the Hearth-Keeper',
    lore: 'An ancient keeper of the Keeper hearths who walked all twelve regions; she teaches exploration, restoration, and the old elemental pacts.',
    level: 820,
    minLevel: 100,
    tiers: Object.freeze(['meadow', 'blossom', 'pine']),
    look: Object.freeze({ skin: 1, hair: 16, beard: 0, outfit: 'keeper_robes', color: 0x4a7c59, accent: 0x66c978 }),
  }),
]);

/**
 * Finds the teacher responsible for one progression path.
 *
 * How: Performs a small immutable-table lookup by `pathId`.
 * Why: Callers should not duplicate teacher IDs or names.
 * Benefits:
 * - Generic labels and placement logic remain data-driven.
 *
 * @param {string} pathId - Questline identifier.
 * @returns {Object|null} Matching teacher definition or `null`.
 */
export function teacherForPath(pathId) {
  return TEACHERS.find((teacher) => teacher.pathId === pathId) ?? null;
}

/**
 * Finds a teacher by stable NPC identifier.
 *
 * How: Performs a small immutable-table lookup by `id`.
 * Why: Saved NPC and dialog actions carry teacher IDs rather than object references.
 * Benefits:
 * - Save restoration remains stable when table order changes.
 *
 * @param {string} id - Stable teacher identifier.
 * @returns {Object|null} Matching teacher definition or `null`.
 */
export function teacherById(id) {
  return TEACHERS.find((teacher) => teacher.id === id) ?? null;
}
