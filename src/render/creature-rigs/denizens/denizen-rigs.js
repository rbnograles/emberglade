import { Vox } from '../../engine/voxel.js';
import { EYE, BONE, WHITE, coat, pair, part } from '../../characters/animals.js';
import { beast, giant, bird, serpent, wing, limb, tones, bellied, sbox, shade } from '../shared.js';

// The denizens of the countries (see DENIZEN_ROWS in game/mythics.js), sculpted with the same five
// bodies as the mythical creatures, then given the one thing each is known by: the boar's thorns,
// the cat's sabres, the mare's horn, the stag's rack of ice. Three are one-offs: the angler, the
// spider and the scarab. All face +x and are symmetric about z = 0.
const HOT = 0xffd05a, FIRE = 0xff7a2a, ICE = 0x8fe6ff, BOLT = 0xfff27a;

const partsOf = (rig, kind) => rig.parts.filter((p) => p.kind === kind).map((p) => p.v);
// the height of the highest voxel in a column of a sculpture, or null where it has none
const topAt = (v, x, z) => {
  let top = null;
  for (const [vx, vy, vz] of v.m.values()) if (vx === x && vz === z && (top === null || vy > top)) top = vy;
  return top;
};
// where beast() puts a head, for those that wear something on it: its back and front columns and its
// bottom and top rows (as beast works them out from the same options)
const beastHead = (o) => {
  const { rx = 4.4, ry = 2.6, leg = 4, neck = 0 } = o, [hl, hh] = o.head ?? [4, 4];
  const hx = Math.floor(rx - 0.5) - 1 + Math.ceil(neck / 2), hy = Math.round(leg + ry - 0.4) - 1 + neck;
  return { hx, xf: hx + hl - 1, hy, yT: hy + hh };
};
// a pair of wings on a giant, from its shoulders: yT and tz as giant() takes them from torso and leg
const wingsOn = (rig, yT, tz, span, c, edge) => {
  for (const side of [0, 1]) rig.parts.push(wing(side, yT - 1, tz, span, c, edge));
  return rig;
};

// thornback boar: a heavy brown boar with long tusks and a hedge of bramble growing out of its back
function thornback() {
  const rig = beast({ c: 0x7a5a3a, seed: 170, thick: true, rx: 4.8, ry: 2.8, rz: 2.8, leg: 3, head: [4, 4, 4], tusks: 2, snoutC: 0xc9a184, ears: 1, eye: 0xff5a3a, foot: 0x2a1c14, belly: 0x9a7a5a, size: 0.17 });
  for (let x = -4; x <= 3; x++) {
    for (const z of [-2, -1, 0, 1]) {
      if ((x + z) % 2) continue;
      const y = topAt(rig.body, x, z), tall = (x + 4) % 3 === 0 ? 2 : 1;
      if (y !== null) rig.body.box(x, y + 1, z, x, y + tall, z, 0x4f7a2a).set(x, y + tall + 1, z, z === 1 || z === -2 ? 0xd8443c : 0xe8e0c8); // stems, thorns and berries
    }
  }
  return rig;
}

// moonmoth: a soft lilac moth on wide wings edged in gold, with feathered feelers
function moonmoth() {
  const rig = bird({ c: 0xb89ad8, seed: 171, face: 0xd8c8f0, beak: 0x6a4a9a, wing: 0x8a6ac0, wingEdge: 0xffe27a, span: 10, belly: 0xe8dcf8, legC: 0x4a3a6a, rx: 3, ry: 2.6, rz: 2.4, leg: 3, neck: 1, eye: EYE, plume: 0xe8dcf8, size: 0.16, glow: 0x2a1a40 });
  const [head] = partsOf(rig, 'head');
  let x0 = Infinity, y1 = -Infinity;
  for (const [x, y] of head.m.values()) {
    x0 = Math.min(x0, x);
    y1 = Math.max(y1, y);
  }
  pair(head, x0 + 2, y1 + 1, 1, x0 + 2, y1 + 2, 1, 0x4a3a6a); // feelers
  pair(head, x0 + 3, y1 + 3, 1, x0 + 4, y1 + 3, 2, 0xf2efe6); // and their feathered tips
  return rig;
}

// strawwight: a scarecrow in a patched blue shirt and a wide hat, with a pitchfork
function strawwight() {
  const leg = 5, [th, tw] = [6, 6], yT = leg + th, tz = tw / 2;
  const rig = giant({ c: 0xd9b46a, seed: 172, face: 0xc9a06a, dark: 0x6a4a2a, eye: EYE, mouth: 0x3a2a1a, hair: 0xe8cc7a, accent: 0x8a3a2a, belly: 0x5a7a9a, club: 0x6b4a2c, fist: 0xe8cc7a, torso: [th, tw], head: [3, 4], leg, size: 0.19, glow: 0x2a2010 });
  const [head] = partsOf(rig, 'head'), top = yT + 3, hat = 0x5a3a22;
  head.box(-2, top + 1, -3, 2, top + 1, 2, hat).box(-1, top + 2, -2, 1, top + 3, 1, hat).box(-1, top + 2, -2, 1, top + 2, 1, 0x8a3a2a); // a brim, a crown and a band
  const [fork] = partsOf(rig, 'arm');
  const metal = 0xb8c0c8;
  fork.box(3, yT, tz + 1, 3, yT, tz + 2, 0x6b4a2c).box(3, yT + 1, tz, 3, yT + 1, tz + 3, metal); // the handle's end and the crossbar
  for (const z of [tz, tz + 3]) fork.box(3, yT + 2, z, 3, yT + 4, z, metal); // two tines
  return rig;
}

// hookbeak bear: a great brown bear with a pale owl's face, a hooked beak, ear tufts and a feather ruff
const hookbeak = () => beast({ c: 0x6a5040, seed: 173, face: 0xe8dcc4, beak: 0x4a4a4a, mane: 0x8a6a4a, thick: true, hump: true, rx: 5, ry: 3.2, rz: 3.2, leg: 4, head: [4, 5, 6], ears: 2, claws: true, eye: 0xffb02e, foot: 0x2a1c14, belly: 0x8a7058, size: 0.18 });

// dune vulture: a sooty bird on long wings, its bald pink head on a bare neck above a white ruff
function dunevulture() {
  const rig = bird({ c: 0x3a2e2e, seed: 174, face: 0xd8a0a0, wing: 0x2a2020, wingEdge: 0x8a7a6a, span: 10, beak: 0xe8dcc4, legC: 0x9a8a7a, belly: 0x5a4a44, rx: 4, ry: 3, rz: 2.8, leg: 4, neck: 3, eye: 0xff5a3a, size: 0.17 });
  const [head] = partsOf(rig, 'head');
  let x0 = Infinity, y0 = Infinity;
  for (const [x, y] of head.m.values()) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
  }
  head.box(x0 - 1, y0, -2, x0 + 2, y0 + 1, 1, 0xf2efe6); // the ruff at the foot of the neck
  return rig;
}

// sabrecat: a striped orange cat, long and low, with two sabre fangs past its jaw
function sabrecat() {
  const rig = beast({ c: 0xd98a4a, seed: 175, stripes: 0x4a2a1a, belly: 0xf2dcc0, snoutC: 0xf2dcc0, fangs: true, tail: 'long', tip: 0x4a2a1a, ears: 1, rx: 4.8, ry: 2.4, rz: 2.4, leg: 4, head: [4, 4, 4], claws: true, eye: 0x9ad84a, dark: 0x6a3a1a, size: 0.17 });
  const [head] = partsOf(rig, 'head');
  for (const [x, y, z, c] of [...head.m.values()]) if (c === WHITE) head.box(x, y - 2, z, x, y - 1, z, WHITE);
  return rig;
}

// gargoyle: a hunched grey stone figure with horns, claws, red eyes, moss on its shoulders and stone wings
function gargoyle() {
  const leg = 4, [th, tw] = [6, 6];
  const rig = giant({ c: 0x7d838a, seed: 176, dark: 0x4f555c, eye: 0xff5a3a, horns: 'bull', hornC: 0x5f656c, arms: 'claw', clawC: 0x3f454c, mouth: 0x2a2e33, accent: 0x6f8a5a, torso: [th, tw], head: [3, 4], leg, size: 0.19, glow: 0x101418 });
  return wingsOn(rig, leg + th, tw / 2, 8, 0x5f656c, 0x3f454c);
}

/**
 * How: Sculpt a lightning-shaped horn, layered silver mane and bands over the hooves.
 * Why: The airborne silhouette needs to read from below as well as on the ground.
 * Benefits: The new detail rides on the head and leg joints during flight and gallops.
 * @returns {Object} Stormmare voxel rig.
 */
function stormmare() {
  const o = { c: 0x4a5a8a, seed: 177, mane: 0xe8f0ff, wings: 0x8a9ac8, wingEdge: BOLT, span: 9, leg: 6, rx: 4.6, ry: 2.4, rz: 2.2, head: [4, 4, 4], snout: 2, snoutC: 0x6a7aa8, tail: 'bush', tailC: 0xe8f0ff, tip: BOLT, eye: BOLT, belly: 0x6a7aa8, ears: 1, size: 0.17, glow: 0x1a2040 };
  const rig = beast(o), { hx, xf, hy, yT } = beastHead(o), [head] = partsOf(rig, 'head');
  head.box(xf - 1, yT, -1, xf - 1, yT + 2, 0, 0xf2c94c)
    .box(xf - 1, yT + 2, -1, xf, yT + 3, 0, 0xf2c94c)
    .box(xf, yT + 4, -1, xf + 1, yT + 4, 0, BOLT);
  pair(head, hx - 2, hy - 1, 2, hx - 1, hy + 2, 2, 0xa7bbdc);
  pair(head, hx - 2, hy + 1, 3, hx - 1, hy + 1, 3, WHITE);
  for (const leg of partsOf(rig, 'leg')) {
    for (const [x, y, z] of leg.m.values()) {
      if (y === 1) leg.set(x, y, z, 0x9badd0);
    }
  }
  return rig;
}

// qilin: a jade-scaled stag with a golden mane, golden horns and a flame-gold tail
const qilin = () => beast({ c: 0x5fb89a, seed: 178, mane: 0xf2c94c, horns: 'up', hornC: 0xf2c94c, spikes: 0xf2c94c, stripes: 0x3f8a70, belly: 0xe8f0d8, tail: 'bush', tailC: 0xf2c94c, tip: 0xfff0a0, leg: 5, rx: 4.4, ry: 2.4, rz: 2.4, eye: 0xff5a3a, snout: 2, claws: true, foot: 0x2a3a30, size: 0.17, glow: 0x14302a });

// harvest wraith: a ragged brown robe with a lit pumpkin for a head, and a scythe
function harvestwraith() {
  const leg = 4, [th, tw] = [6, 6], yT = leg + th, tz = tw / 2;
  const rig = giant({ c: 0x6a4a2a, seed: 179, robe: true, face: 0xff8a2a, eye: 0xffe27a, mouth: 0xffe27a, horns: 'flame', hornC: 0x5f8a3a, arms: 'claw', clawC: 0x3a2a1a, accent: 0xb84a1a, club: 0x4a3420, torso: [th, tw], head: [4, 6], leg, size: 0.19, glow: 0x3a1a08 });
  const [head] = partsOf(rig, 'head');
  head.box(1, yT + 1, -2, 1, yT + 1, 1, 0xffe27a).set(1, yT + 2, -2, 0xffe27a).set(1, yT + 2, 1, 0xffe27a); // a wide carved grin
  for (const z of [-3, 2]) head.box(1, yT + 1, z, 1, yT + 4, z, 0xd8641a); // the ridges of the pumpkin
  const [scythe] = partsOf(rig, 'arm');
  scythe.box(3, yT, tz + 1, 7, yT, tz + 1, 0xc9d4da).box(8, yT - 2, tz + 1, 8, yT - 1, tz + 1, 0xc9d4da); // the blade, curving down
  return rig;
}

// hailstag: a tall white stag with a great rack of ice antlers and frost along its back
function hailstag() {
  const o = { c: 0xe2eef6, seed: 180, horns: 'antler', hornC: ICE, belly: WHITE, leg: 6, rx: 4.4, ry: 2.4, rz: 2.2, head: [4, 4, 4], snout: 2, snoutC: 0xb8d0e0, tail: 'short', eye: 0x3f8fd0, spikes: ICE, dark: 0x8aa0b0, size: 0.17, glow: 0x1c3040 };
  const rig = beast(o), { hx, yT } = beastHead(o), [head] = partsOf(rig, 'head');
  pair(head, hx - 1, yT + 4, 3, hx - 1, yT + 6, 3, ICE);
  pair(head, hx + 2, yT + 5, 3, hx + 2, yT + 7, 3, ICE);
  pair(head, hx - 2, yT + 6, 4, hx - 2, yT + 8, 4, 0xe8fbff);
  pair(head, hx, yT + 7, 3, hx + 1, yT + 7, 4, 0xe8fbff);
  return rig;
}

// angler king: a dark fish that is mostly head and mouth, with a lamp hung on a rod before its face
function anglerking() {
  const c = 0x2a3a4a, dark = 0x16202a, lamp = 0xfff27a;
  const body = new Vox().blob(-3, 4.5, 0, 4.2, 3.4, 3.2, bellied(c, 181, 0x6a7a8a, 2), 0.15, 181);
  for (const x of [-6, -4, -2]) body.box(x, 7, -1, x, 8 + (x === -4 ? 1 : 0), 0, dark); // a ragged crest of spines
  pair(body, -2, 2, 3, 0, 3, 4, dark); // side fins
  const head = new Vox().box(0, 3, -4, 5, 8, 3, tones(c, 182));
  pair(head, 4, 7, 3, 4, 7, 3, 0xd8f0ff); // small pale eyes, high on the sides
  for (let z = -4; z <= 3; z++) head.set(5, 3, z, z % 2 ? WHITE : 0xc9d4da); // a fringe of teeth
  head.box(1, 9, -1, 2, 10, 0, dark).box(3, 11, -1, 5, 11, 0, dark).box(6, 10, -1, 6, 11, 0, dark); // the rod, arched forward
  head.box(6, 8, -1, 7, 9, 0, lamp).set(7, 10, -1, lamp).set(7, 10, 0, 0xffffff); // and the lamp on its end
  const jaw = new Vox().box(0, 0, -4, 6, 2, 3, shade(c, 1.4)).box(1, 2, -3, 5, 2, 2, 0x8a1f2a);
  for (let z = -4; z <= 3; z += 2) jaw.set(6, 3, z, WHITE);
  const tail = new Vox().box(-8, 3, -1, -7, 5, 0, dark).box(-10, 1, -1, -9, 7, 0, dark);
  return { size: 0.2, gait: 'swim', glow: 0x2a2408, body, parts: [part('head', [0, 5, 0], head), part('jaw', [0, 2, 0], jaw), part('tail', [-7, 4, 0], tail)] };
}

// webmother: a black spider with a swollen body marked in red, a cluster of red eyes and eight high-kneed legs
function webmother() {
  const c = 0x2e2a36, dark = 0x16141a, mark = 0xd8443c, eye = 0xff5a3a, hair = 0x4a4452;
  const body = new Vox().blob(1, 4.5, 0, 2.6, 2, 2.4, tones(c, 183), 0.12, 183);
  body.blob(-4.5, 6, 0, 4, 3.4, 3.6, coat([c, hair, shade(c, 1.15)], 184), 0.15, 184); // the great swollen body behind
  for (const [x, z] of [[-6, -1], [-6, 0], [-5, -2], [-5, 1], [-4, -1], [-4, 0], [-3, -1], [-3, 0], [-2, -2], [-2, 1]]) {
    const y = topAt(body, x, z);
    if (y !== null) body.set(x, y, z, mark); // the red hourglass on its back
  }
  const head = new Vox().box(3, 3, -2, 5, 6, 1, tones(c, 185));
  pair(head, 5, 5, 0, 5, 6, 0, eye); // a cluster of eyes
  pair(head, 5, 6, 1, 5, 6, 1, eye);
  pair(head, 4, 7, 0, 4, 7, 0, eye);
  const jaw = new Vox();
  pair(jaw, 6, 2, 1, 6, 4, 1, dark); // the fangs
  pair(jaw, 6, 1, 1, 6, 1, 1, BONE);
  const parts = [part('head', [3, 4.5, 0], head), part('jaw', [5.5, 4, 0], jaw)];
  for (const side of [0, 1]) {
    [3, 1, -1, -3].forEach((x, i) => {
      const dx = [2, 1, -1, -2][i], v = new Vox();
      sbox(v, side, x, 5, 2, x, 5, 3, dark); // out from the body
      sbox(v, side, x, 6, 4, x, 7, 4, dark); // up to the knee
      sbox(v, side, Math.min(x, x + dx), 8, 5, Math.max(x, x + dx), 8, 5, hair); // the knee, high over the body
      sbox(v, side, x + dx, 1, 6, x + dx, 7, 6, dark); // and down to the ground, splayed
      sbox(v, side, x + dx, 0, 6, x + dx, 0, 7, mark);
      parts.push(limb('leg', (i + side) % 2 ? 1 : -1, [x + 0.5, 5.5, side ? -2.5 : 2.5], v));
    });
  }
  return { size: 0.18, gait: 'scuttle', glow: 0x2a0c0c, body, parts };
}

// sun scarab: a domed beetle of gold with a turquoise sun on its back and a great horn on its head
function sunscarab() {
  const gold = 0xd9a53a, dark = 0x3a2a12, seam = 0x5a3a12, gem = 0x3fd0c8;
  const body = new Vox().blob(-1, 4.5, 0, 4.6, 3, 3.6, coat([gold, shade(gold, 0.88), shade(gold, 1.1)], 186), 0.08, 186);
  for (let x = -5; x <= 3; x++) for (const z of [-1, 0]) {
    const y = topAt(body, x, z);
    if (y !== null) body.set(x, y, z, seam); // the split between the wing-cases
  }
  for (const [x, z] of [[-2, -3], [-2, 2], [-3, -2], [-3, 1], [-1, -2], [-1, 1]]) {
    const y = topAt(body, x, z);
    if (y !== null) body.set(x, y, z, gem); // a turquoise sun on each wing-case
  }
  const head = new Vox().box(3, 2, -2, 5, 4, 1, coat([0x8a6a2a, 0x7a5a24], 187));
  pair(head, 5, 4, 1, 5, 4, 1, 0xff5a3a);
  head.box(6, 3, -1, 7, 4, 0, gold).box(8, 4, -1, 8, 6, 0, gold).box(9, 7, -1, 9, 8, 0, shade(gold, 1.15)); // the horn, sweeping up
  const parts = [part('head', [3.5, 3, 0], head)];
  for (const side of [0, 1]) {
    [-3, -1, 1].forEach((x, i) => {
      const v = sbox(sbox(new Vox(), side, x, 2, 3, x, 2, 5, dark), side, x, 0, 6, x, 1, 6, dark);
      parts.push(limb('leg', (i + side) % 2 ? 1 : -1, [x + 0.5, 2.5, side ? -3 : 3], v));
    });
  }
  return { size: 0.18, gait: 'scuttle', glow: 0x3a2808, body, parts };
}

// rime wyrm: a long pale-blue serpent with a crest of ice and two great frosted wings
function rimewyrm() {
  const rig = serpent({ c: 0x9fc8e0, seed: 188, crest: 0xe8fbff, belly: 0xf2fbff, dark: 0x5f9fc0, len: 12, t: 6, eye: 0x3f8fd0, size: 0.2, glow: 0x1c3a4a });
  for (const side of [0, 1]) rig.parts.push(wing(side, 6, 3, 9, 0xd8f3fb, 0x5f9fc0));
  return rig;
}

// grave drake: a bone-white dragon with dark ribs showing, black wings, and green fire in its eyes
const gravedrake = () => beast({ c: 0xd8d0c0, seed: 187, dark: 0x3a3440, neck: 4, wings: 0x3a3440, wingEdge: 0xd8d0c0, span: 9, horns: 'back', hornC: 0xf2efe6, spikes: 0xf2efe6, stripes: 0x3a3440, tail: 'long', tip: 0xd8d0c0, belly: 0x5a5060, eye: 0x8af25a, fangs: true, snout: 3, head: [5, 4, 4], rx: 5, ry: 2.8, rz: 2.8, size: 0.18, glow: 0x1a3a10 });

// mesa colossus: a giant of red sandstone in pale strata, crowned with rock, with fists like boulders
function mesacolossus() {
  const leg = 6, [th, tw] = [8, 8], tz = tw / 2;
  const rig = giant({ c: 0xb8643a, seed: 189, dark: 0x7a3f22, belly: 0xd98a5a, fist: 0x8a4a2a, horns: 'crown', hornC: 0x7a3f22, eye: 0xffd05a, brow: 0x7a3f22, mouth: 0x3a1a10, torso: [th, tw], head: [4, 6], leg, size: 0.21 });
  for (const y of [leg + 2, leg + 5, leg + th - 1]) rig.body.box(-1, y, -tz, 1, y, tz - 1, 0xe0a070); // the strata
  rig.body.box(-1, leg + th + 1, -tz, 0, leg + th + 1, -tz + 1, 0x6f8a3a).box(0, leg + th + 1, tz - 2, 1, leg + th + 1, tz - 1, 0x6f8a3a); // scrub on its shoulders
  return rig;
}

// cinder wyrm: a long black serpent of cooled crust, banded with molten seams, its belly glowing
const cinderwyrm = () => serpent({ c: 0x3a2422, seed: 190, belly: FIRE, crest: HOT, dark: 0xe0562a, len: 13, t: 6, eye: HOT, size: 0.2, glow: 0x24100a });

// storm giant: the tallest giant, in deep indigo with a white beard and hair, lightning in hand and a bag at its belt
function stormgiant() {
  const leg = 6, [th, tw] = [8, 8], yT = leg + th, tz = tw / 2;
  const rig = giant({ c: 0x3a3f6a, seed: 191, beard: 0xe8f0ff, hair: 0xe8f0ff, accent: BOLT, eye: BOLT, belly: 0x2a2e50, club: BOLT, fist: 0x2a2e50, torso: [th, tw], head: [4, 6], leg, dark: 0x1f2340, size: 0.21, glow: 0x1a2240 });
  rig.body.box(2, leg + 1, 1, 2, leg + 3, 2, 0x6b4a2c).box(2, leg + 4, 1, 2, leg + 4, 2, BOLT); // the bag of thunder, tied with gold
  const [hand] = partsOf(rig, 'arm');
  hand.box(5, yT, tz + 1, 5, yT, tz + 2, BOLT).box(4, yT + 1, tz + 1, 4, yT + 1, tz + 2, BOLT).box(5, yT + 2, tz + 1, 5, yT + 2, tz + 2, 0xffffff); // the bolt's crooked tip
  return rig;
}

// ashen archon: a soot-black giant with clawed hands, horns of gold, a crown of embers and black wings edged in fire
function archon() {
  const leg = 6, [th, tw] = [8, 8], [hh, hw] = [4, 6], top = leg + th + hh;
  const rig = giant({ c: 0x2e2a33, seed: 192, accent: FIRE, belly: 0x4a2a2a, horns: 'bull', hornC: HOT, eye: HOT, mouth: FIRE, brow: FIRE, arms: 'claw', clawC: FIRE, torso: [th, tw], head: [hh, hw], leg, dark: 0x16141a, size: 0.21, glow: 0x1e0c08 });
  const [head] = partsOf(rig, 'head');
  for (let z = -hw / 2; z < hw / 2; z++) head.box(0, top + 1, z, 0, top + 1 + (z % 2 ? 1 : 0), z, z % 2 ? HOT : FIRE); // the crown of embers
  return wingsOn(rig, leg + th, tw / 2, 10, 0x1a161e, FIRE);
}

export const DENIZEN_RIGS = {
  thornback: thornback(), moonmoth: moonmoth(), strawwight: strawwight(), hookbeak: hookbeak(), dunevulture: dunevulture(),
  sabrecat: sabrecat(), gargoyle: gargoyle(), stormmare: stormmare(), qilin: qilin(), harvestwraith: harvestwraith(),
  hailstag: hailstag(), anglerking: anglerking(), webmother: webmother(), sunscarab: sunscarab(), rimewyrm: rimewyrm(),
  gravedrake: gravedrake(), mesacolossus: mesacolossus(), cinderwyrm: cinderwyrm(), stormgiant: stormgiant(), archon: archon(),
};
