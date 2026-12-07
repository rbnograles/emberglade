// The Unmade Titan's throne in the Caldera of the Unmade (docs/world-lore.md), in tiles. The hall built
// round it (world/caldera.js) and the Titan's seated pose (render/creature-rigs/special/titan-rig.js) both read these numbers, so
// the Titan sits on the seat it is drawn on.
//
// The seated Titan keeps its feet planted at its own origin (e.x, e.z, standing on the hall floor at e.y)
// and faces along e.dir. Its hips rest seatHeight above the floor, about a thigh's length behind its
// feet, on a seat whose front edge stands frontGap behind the origin.
export const THRONE = Object.freeze({
  seatHeight: 10, // floor to the top of the seat
  seatDepth: 9, // the seat, front edge to the backrest
  seatWidth: 14, // between the armrests
  armHeight: 6, // the armrests, above the seat
  backHeight: 30, // the backrest, above the seat
  frontGap: 1.5, // the Titan's origin (its planted feet) stands this far in front of the seat
});

// Seconds the Titan takes to rise from its throne once woken (game/finale.js advances e.rise over them).
export const RISE_TIME = 4;
