// Chain quests: the stories a village Elder tells, each a run of linked steps (find a trail, see off
// creatures, bring something, carry a parcel, hunt). A chain is drawn from the seed, the Elder and how
// many chains they have already given, and is sized to the player's guild rank when it is offered.
// Its steps complete by themselves when done, but for those that ask for something to be brought,
// which are handed in to the Elder. Every step pays a little; the end pays well, with a piece of gear.
import { hash2 } from '../core/noise.js';
import { ITEMS } from './items.js';
import { TIER_NAMES } from './mythics.js';
import { ASKS, RANK, levelShare } from './guild.js';

export const STEP_SHARE = 0.15; // each step: this much of a level
export const END_SHARE = 2; // the end of the chain: two levels
export const END_PURSE = 5; // and the rank's purse five times over
// the gear the end of a chain gives, by the rank it was told at
export const GEAR = { F: 'copper_sword', E: 'iron_sword', D: 'iron_chestplate', C: 'silver_sword', B: 'gold_sword', A: 'diamond_sword', S: 'diamond_chestplate', SS: 'starmetal_sword', SSS: 'starmetal_chestplate', EX: 'starmetal_helmet' };

// The stories. Each step names a kind of step and the words that go with it; {place} is the Elder's village.
export const STORIES = [
  { id: 'caravan', title: 'The missing caravan', steps: [
    ['track', 'Find where the {place} caravan last made camp, marked on your map'],
    ['slay', 'Whatever took the caravan is still about'],
    ['fetch', 'Bring back what the caravan was carrying'],
    ['deliver', 'Take word of the caravan on to'],
  ] },
  { id: 'shadows', title: 'Shadows over {place}', steps: [
    ['slay', 'Something drives the creatures to our door'],
    ['track', 'Follow the trail they came by, marked on your map'],
    ['hunt', 'At the end of the trail waits'],
    ['fetch', 'Help mend what they broke'],
  ] },
  { id: 'masterwork', title: 'The smith\'s masterwork', steps: [
    ['fetch', 'The smith needs materials for a masterwork'],
    ['fetch', 'And something more to finish it'],
    ['hunt', 'The forge wants the heart of a fierce creature'],
    ['deliver', 'Carry the finished piece to'],
  ] },
  { id: 'oldroad', title: 'The old road', steps: [
    ['deliver', 'Carry a message along the old road to'],
    ['track', 'Find the old milestone on the way, marked on your map'],
    ['slay', 'The road is overrun'],
    ['track', 'Find the shrine at the road\'s end, marked on your map'],
    ['hunt', 'Its keeper will not let you pass:'],
  ] },
];

const number = (text) => {
  let h = 7;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return h;
};

// The chain an Elder has to tell (their round-th), sized to the player's rank: the whole job,
// standing at its first step. Steps that cannot be had here (no settlement to carry to, no creature
// to hunt) are left out, or a hunt becomes a slay.
export function makeChain(game, v, round) {
  const rank = game.guild.rank, key = number(v.id);
  const roll = (salt) => hash2(key, round * 29 + salt, game.seed + 740);
  const story = STORIES[(roll(1) * STORIES.length) | 0];
  const place = { key: v.id.slice(0, v.id.lastIndexOf(':')), name: v.village, x: v.home.x, z: v.home.z, kind: 'village' };
  const ask = ASKS[rank];
  const steps = [], asked = new Set(); // no two fetch steps of one story ask for the same thing
  story.steps.forEach(([kind, words], i) => {
    const r = (salt) => roll(100 + i * 10 + salt);
    const say = words.replace('{place}', v.village);
    let step = null;
    if (kind === 'track') {
      const a = r(1) * Math.PI * 2, far = 40 + r(2) * 80;
      const [x, z] = game.quests.groundNear(place.x + Math.cos(a) * far, place.z + Math.sin(a) * far);
      step = { type: 'track', n: 1, count: 0, x, z, text: say };
    } else if (kind === 'slay') {
      const [least, n] = ask.slay;
      step = { type: 'slay', least, n, count: 0, text: `${say}: slay ${n} creature${n === 1 ? '' : 's'}${least === 'common' ? '' : ` of the ${TIER_NAMES[least]} tier or above`}` };
    } else if (kind === 'fetch') {
      const from = (r(3) * ask.fetch.length) | 0;
      let k = 0;
      while (k < ask.fetch.length - 1 && asked.has(ask.fetch[(from + k) % ask.fetch.length][0])) k++;
      const [item, n] = ask.fetch[(from + k) % ask.fetch.length];
      asked.add(item);
      step = { type: 'fetch', item, n, text: `${say}: bring ${v.name} ${n} ${ITEMS[item].name.toLowerCase()}` };
    } else if (kind === 'deliver') {
      const d = game.guild.deliverFor(place, r);
      if (d) step = { ...d, text: `${say} ${d.toName}, and give it to anyone there` };
    } else if (kind === 'hunt') {
      const h = game.guild.huntFor(place, ask.hunt ?? { lair: 'common' }, r);
      if (h) step = { ...h, text: `${say} the ${h.name} (${TIER_NAMES[h.tier]}). ${h.territory ? 'Its territory' : 'Its lair'} is marked on your map` };
      else {
        const [least, n] = ask.slay;
        step = { type: 'slay', least, n, count: 0, text: `${say}: slay ${n} creature${n === 1 ? '' : 's'}${least === 'common' ? '' : ` of the ${TIER_NAMES[least]} tier or above`}` };
      }
    }
    if (step) steps.push(step);
  });
  const title = story.title.replace('{place}', v.village);
  return {
    ...steps[0], id: 'chain:' + v.id, elder: v.id, giver: v.name, role: 'elder', village: v.village, title, story: story.id, rank, round,
    coins: RANK[rank].purse * END_PURSE, xp: levelShare(game, rank, END_SHARE), stepXp: levelShare(game, rank, STEP_SHARE), bonus: [GEAR[rank], 1],
    chain: { at: 0, steps },
  };
}

