import { ENEMY_KINDS } from '../game/game.js';
import { LORE, MYTHICS_OF, DENIZENS_OF, isGreat, levelOf, tierName } from '../game/mythics.js';
import { BUILDABLE, VEHICLE_PIECES, vehicleFacts, madeFrom, placeFacts, mountFacts, underground, rockUnder, creatureSections, creatureWhere } from './journal-facts.js';
import { ENHANCEMENTS, LOOT } from '../game/enhance.js';
import { ITEMS } from '../game/items.js';
import { BIOMES } from '../world/biomes.js';
import { regionOf, regionBandText } from '../world/regions.js';
import { WILDLIFE } from '../game/wildlife.js';
import { iconURL } from './icons.js';
import { blowText } from './creature-tip.js';
import { chapterReader, PATH_ART, STORY_ART, STORY_ART_FALLBACKS } from './chronicle.js';

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

// What the journal says of each kind of country.
const PLACES = {
  meadow: 'Open grass, oaks and flowers. The gentlest country there is, and the best place to start a farm.',
  autumn: 'Woods in red and gold. Plenty of timber and sticks, and good hunting under the leaves.',
  blossom: 'Pink and purple trees over a carpet of flowers. Pretty, quiet, and not as empty as it looks.',
  pine: 'Tall dark pines standing close together. Rich in wood and coal, poor in clear lines of sight.',
  sand: 'Dry, flat and bare, but the rocks here carry more copper and coal than anywhere in the lowlands.',
  mountain: 'High grey rock where golems walk by day and night. Come for the ore and the crystal.',
  snow: 'The peaks above the mountains. Crystal lies thick here for anyone who can stand the cold.',
  winter: 'The frozen region. Without warm clothes the cold wears you down. Rime rock and old cairns are found here.',
  volcano: 'The burning mountain. Lava does not forgive a wrong step, and the heat needs gear of its own. Ember rock and iron.',
  ash: 'Grey land round the volcano, under falling ash. Dead trees, kiln ruins and buried hoards.',
  canyon: 'Red sandstone cut into deep walls and arches. Easy to get lost in, hard to climb out of.',
  ocean: 'Deep salt water. A boat keeps you safe from what swims in it; the seabed holds kelp, coral, clams and iron.',
};
// What the journal says of each animal.
const ANIMALS = {
  deer: 'Grazes in the open and bolts at the first sound. Good meat and hide, if you can get close.',
  hen: 'Scratches about the meadows and takes little notice of you. Penned and fed, it lays an egg most mornings.',
  ram: 'A woolly, stubborn thing of the hills. Penned and fed, it gives a fleece to shear.',
  hare: 'All ears and hind legs. Gone before you have finished noticing it.',
  ptarmigan: 'A white bird of the snow, hard to see until it moves. It lays in a pen like a hen does.',
  fox: 'Clever and wary, with a fine red coat. It will not be led and it will not be caught napping.',
  boar: 'Heavy, bristled and not easily frightened. The best meat in the woods comes on four short legs.',
  wild_horse: 'Runs in small herds on open ground and keeps its distance. Offer it a carrot, and once it is tame a saddle makes a mount of it.',
  wild_camel: 'Unhurried, and not much bothered by you or by anything. It likes wheat. Saddled, it is slow but walks up ledges a horse cannot.',
  wild_unicorn: 'White, shy and seldom seen, among the blossom trees. It will come to a flower held out. There is nothing faster to ride.',
  black_war_horse: 'Half as big again as any other horse, coal black, and in no hurry to be caught. A carrot wins it over in the end. Nothing on four legs is faster to ride but the unicorn, or harder to bring down.',
  white_war_horse: 'The white kind, seen on the snow and in the blossom woods. As big, as fast and as strong as the black, and just as rare.',
  wild_pegasus: 'A winged horse of the high rock and the snow. It can be won over with an apple. Saddled, it flies.',
  salamander: 'A little lizard with coals down its back. It lives where nothing else can, and carries emberglass.',
};
// How the world works, for a traveller new to it.
const NOTES = [
  ['Day and night', 'The night creatures come out after dark from the second night on, and daylight burns them away. Mountain, frozen and volcanic creatures keep no such hours.'],
  ['Fire and floors', 'Creatures will not step into the light of a campfire you have built, or onto a floor you have laid. Walls stop them, but they will walk round the end of one.'],
  ['Castles', 'Nothing hostile can enter a castle\'s walls, save a great creature come in a disaster. Ballistas on its towers and cannons over its gate turn on whatever comes near, and archers on the wall-walks shoot from the battlements. Climb any wall tower to walk the walls. The guards trade for what creatures drop.'],
  ['Villages', 'Villagers buy and sell for glade coins. At night creatures raid villages: the people run, the militia fight, and anyone hurt stays indoors until morning.'],
  ['Tiers', 'Every creature has a tier: Common, Rare, Unique, Legendary, Mythical or Absolute, and a level at which it is a fair fight: Unique 60, Legendary 150, Mythical 300 (the Behemoth 500) and the Absolute 1000. A creature\'s page shows both. The great ones hit far harder than anything else, and only a strong character with their skills can stand up to them.'],
  ['Mythical creatures', 'Each kind of country has three of them, three times the size of anything else there and with hundreds of times its health. They do not roam: each keeps a territory of its own.'],
  ['Skills', 'Every level brings a stat point and a skill point. Spend them in the character sheet (K): eight branches of passive skills, always in force, and active skills cast with mana from the nine keys of the skill bar.'],
  ['Aiming skills', 'Hold a skill\'s key to aim it: its area is drawn on the ground, a ring, a band for a line or a wedge for a cone, with a faint circle for how far it can be thrown. Let go to cast it. The right mouse button or Escape puts it away instead; on a phone, drag back onto the skill\'s button before letting go.'],
  ['Area skills', 'A skill that strikes an area catches everything in it: creatures, wild animals, and any villager of a lower level than you. Those of your level or above are left alone unless they are already fighting you. A village does not forgive its people being caught.'],
  ['Conqueror\'s Haki', 'Everything in its aura answers by its level against your will, which is your level and more with every rank. The far weaker fall where they stand; the weaker freeze in fear, or flee; those nearly your match are weakened, taking more and hitting softer. Anything as strong as you or stronger is not cowed at all: it is angered, hits harder, and comes for you. A great creature never simply falls.'],
  ['Giant-slaying weapons', 'The Siege arbalest, the Giantbane staff and the Meteor rod are made for the great creatures: their shots hit a Legendary, Mythical or Absolute creature two, two and a half and one and a half times as hard. The Invocations Earthsplitter and Meteor Fall do the same. Make them at a workbench.'],
  ['Wanderers', 'Three creatures keep to no country: the Mosshound, the Stormcrow and the Glasswalker cross your path anywhere. The greater three, the Hydra, the Behemoth and the Unmade Titan, keep territories like the mythical creatures.'],
  ['Territories', 'A Legendary, Mythical or Absolute creature keeps to its own ground and fights only those who come into it. Once you have seen a territory it is marked on your maps. One that is slain comes back after 5, 10 or 20 days, by its tier.'],
  ['Disasters', 'The great creatures keep to their territories, circles fifty tiles across, and knock down any tree or rock in their way. Once a month the field that holds them weakens, and one near you breaks loose at dusk to march on the castle nearest its home, wrecking every village in its path. You are warned three days ahead. Kill it for a bounty, or it batters the castle a while and goes home. What it broke is rebuilt three days later.'],
  ['The Adventurers\' Guild', 'Every castle\'s old barracks is a guild hall, and every village square has a guild board. Boards hold new quests each morning, sized to your rank, from F up to SSS and then EX; any board takes any guild quest in. Finish enough quests at your rank and reach the level, then take the guild master\'s trial and pay the fee to rise a rank. Every rank brings 5% more experience.'],
  ['Rank EX', 'Above SSS stands EX, the highest rank there is. It asks for level 1000, 25 SSS-rank quests, a trial against a creature of the Absolute tier and a fee of 100,000 coins. It grants the EX arts for good: Sovereign (double damage, health and mana), Limitless (skills past their usual limits), Unbroken (once a minute a fatal blow leaves you at full health), Boundless, Fortune, and three arts to cast: Decree of ending, The world stands still and Sovereign form. They have their own tab in the skill tree (K).'],
  ['Rank armour', 'Every promotion, from E to EX, comes with that rank\'s own armour set of five pieces: Fledgling, Pathfinder, Vanguard, Nightwarden, Champion, Paragon, Exalted, Mythbound and Transcendent. They cannot be crafted. Keep five places free in your pack when you go to be promoted. Three pieces of a set give its first bonus, all five its second.'],
  ['Flight', 'All five pieces of the Paragon, Exalted, Mythbound or Transcendent set let you fly. Jump, then press jump again while in the air to spread your wings. Hold jump to climb and the sprint key (Run on a phone) to sink. You land when you come down onto the ground or the water, or when a piece comes off.'],
  ['Elders', 'Every village has an Elder, marked with a gold !. Their stories are chains of several steps that finish by themselves as you go, all but the things to be brought back. The end of a story pays two levels\' worth of experience and a piece of gear for your rank.'],
  ['Jobs', 'Every villager has a job for you: something to bring, creatures to see off, a parcel to carry, or a great creature to hunt. Up to twenty can be carried, villagers\', Elders\' and the guild\'s together, and they are listed under your goal; the job menu (L, or All jobs over the list) filters and sorts them by rank. Click or tap a job there, or Where? in a window, to see on the world map where to go and what to look for. A light-blue beam and a compass mark then lead you to it.'],
  ['Great hunts', 'A hunt for a creature of the Mythical tier or above is a chain of jobs: follow its trail, bring what its weakness is made from, then face it in its territory. The Absolute has a herald to be killed first.'],
  ['Treasure', 'Now and then a chest lies out in the wild or sunk on the seabed. Each opens once. Castles and the harsh regions hide richer hoards. A treasure map, read, opens the world map on the nearest chest still buried by a landmark, and marks it with a gold beam.'],
  ['Farming', 'Seven crops grow on tilled, watered soil: wheat, turnip, pumpkin, carrot, potato, corn and tomato. Seeds turn up in tall grass and at the farmer\'s. Most are better cooked.'],
  ['Digging down', 'Every block of ground can be mined, and the deeper you go the richer the rock: coal first, then copper, iron, silver, gold, diamond and starmetal just above the bedrock. Mountains, peaks, canyons and volcanoes carry nearly twice the ore. The Underground list below gives the depth of each.'],
  ['Better gear', 'Each new ore makes a better set of tools, a sword and a suit of armour: silver, then gold, diamond and starmetal. Armour past a full copper suit still helps, but less with every piece, and never stops more than three blows in four.'],
  ['Fuel', 'Everything with an engine burns fuel as it goes, and stops dead when the tank is empty. Fill an empty canister with coal at a campfire, then hold it by the vehicle, or while riding it, and press F: a quarter of a tank each. Sailboats and mounts need none.'],
  ['Repairs', 'Blows wear a vehicle down, and a wrecked one will not move. Make a repair kit at the workbench, hold it by the vehicle and press F: it mends a quarter each time.'],
  ['Vehicle upgrades', 'Running gear of silver, gold or starmetal makes a finished vehicle faster, and diamond plating makes it shield you better. Hold the part beside it and press F.'],
  ['Vehicles', 'Nothing to ride comes ready-made. A frame is set down where it will stand and its parts are fitted one by one. The Vehicles chapter lists every one and what it takes.'],
  ['Weaknesses', 'Every creature is weak to one weapon enhancement and shrugs off another. A weak spot takes half as much damage again; a resisted edge does half.'],
  ['Combat mode', 'Point at a creature, an animal or a villager (double tap it on a phone) to see its card. Trade blows with a creature, a soldier or an animal you are hunting and combat mode starts by itself: the card stays hidden so it never covers the fight. It ends a few seconds after the last blow.'],
];

const bulk = (size) => (size < 1 ? 'Small' : size < 2 ? 'Large' : size < 4 ? 'Huge' : size < 7 ? 'Colossal' : 'Titanic');
const THROWS = { spit: 'spit', pollen: 'stinging pollen', venom: 'venom', fire: 'fire', foxfire: 'fox-fire', ice: 'shards of ice', barb: 'barbs', bolt: 'lightning', wail: 'a wail' };
const pace = (speed) => (speed < 2 ? 'Slow' : speed < 2.8 ? 'Steady' : speed < 3.2 ? 'Fast' : 'Very fast');
const GROUPS = ['Weapons', 'Tools', 'Gear', 'Food and drink', 'Farming', 'Building', 'Vehicles', 'Vehicle parts', 'Materials'];
const groupOf = (def, id) => (VEHICLE_PIECES.has(id) ? 'Vehicle parts' : def.weapon || def.ranged || def.magic ? 'Weapons' : def.tool ? 'Tools' : def.armor ? 'Gear' : def.food || def.water || def.flask ? 'Food and drink'
  : def.plant ? 'Farming' : def.place || def.floor || def.roof || def.fill ? 'Building' : def.vehicle ? 'Vehicles' : 'Materials');

// The journal: a book of everything the traveller has learned. Three chapters: the creature logbook
// (a page for each creature met, with what it is good at and what hurts it), the things that have
// been held, and the country that has been walked. A page stays blank until its subject is found.
//   all: true opens every page from the start (the dev server does this).
//   portrait(kind): a picture of a creature, as a data URL.
export class Journal {
  constructor(game, { all = false, portrait }) {
    this.game = game;
    this.all = all;
    this.portrait = portrait;
    this.tab = 'paths';
    this.chapterSelection = {};
    this.wsFilter = 'all';
    this.wsArc = 'all';
    this.root = document.getElementById('journal');
    // clicks inside the journal never reach the world behind it
    for (const type of ['mousedown', 'mouseup', 'wheel', 'contextmenu']) this.root.addEventListener(type, (e) => e.stopPropagation());
    this.root.addEventListener('mousedown', (e) => {
      if (e.target === this.root) this.hide();
    });
    // which creatures leave each thing behind
    this.droppedBy = {};
    for (const [kind, drops] of Object.entries(LOOT)) for (const [item] of drops) (this.droppedBy[item] ??= []).push(kind);
  }

  get open() { return !this.root.classList.contains('hidden'); }

  toggle() {
    if (this.open) this.hide();
    else this.show();
  }

  /**
   * Opens the Journal modal, optionally switching directly to a specific tab (e.g., `'paths'`).
   *
   * How: Updates `this.tab` when `tab` is provided, refreshes held-item records via `noteItems()`,
   * unhides the modal root, and triggers `render()`.
   * Why: Allows HUD Progression Path clicks to jump straight to the Paths tab without extra clicks.
   * Benefits:
   * - Single-click navigation from HUD tracker into the Paths hub.
   *
   * @param {string|null} [tab=null] - Optional tab id to activate.
   */
  show(tab = null) {
    if (tab) this.tab = tab;
    this.game.noteItems();
    this.root.classList.remove('hidden');
    this.render();
  }

  hide() { this.root.classList.add('hidden'); }

  met(kind) { return this.all || this.game.journal.seen.has(kind); }
  held(id) { return this.all || this.game.journal.items.has(id); }
  walked(biome) { return this.all || this.game.journal.places.has(biome); }

  render() {
    if (!this.open) return;
    const j = this.game.journal, card = el('div', 'journal-card');
    const kinds = [...Object.keys(WILDLIFE), ...Object.keys(ENEMY_KINDS)], items = Object.keys(ITEMS), places = Object.keys(PLACES);
    const built = (kind) => this.held(kind) || this.held(vehicleFacts(kind).frame && Object.keys(ITEMS).find((id) => ITEMS[id].frame && ITEMS[id].vehicle === kind));
    const count = (list, known) => `${list.filter(known).length} / ${list.length}`;

    const head = el('header');
    const brand = el('div', 'chronicle-brand');
    brand.append(el('h2', '', 'Your Chronicle'), el('p', '', 'The paths you walk. The stories you uncover.'));
    head.append(brand);
    const pathSum = this.game.questlines?.summary ?? { done: 0, total: 30 };
    const wsDone = this.game.worldStory?.completedCount ?? 0;
    const wsTotal = this.game.worldStory?.totalCount ?? 180;
    const tabs = el('nav');
    tabs.setAttribute('aria-label', 'Chronicle chapters');
    for (const [id, label, tally] of [
      ['paths', 'Paths', `${pathSum.done} / ${pathSum.total}`],
      ['worldstory', 'Stories', `${wsDone} / ${wsTotal}`],
      ['seals', 'Seals', `${this.game.twelve.taken.length} / 12`],
      ['world', 'World & Lore', count(places, (b) => this.walked(b))],
      ['creatures', 'Creatures', count(kinds, (k) => this.met(k))],
      ['vehicles', 'Vehicles', count(BUILDABLE, built)],
      ['items', 'Things', count(items, (i) => this.held(i))],
    ]) {
      const b = el('button', 'tab' + (this.tab === id ? ' on' : ''), label);
      b.setAttribute('aria-pressed', String(this.tab === id));
      b.append(el('small', '', tally));
      b.addEventListener('click', () => {
        this.tab = id;
        this.render();
        this.root.querySelector('.journal-body').scrollTop = 0;
      });
      tabs.append(b);
    }
    const close = el('button', 'chip', 'Close (J)');
    close.addEventListener('click', () => this.hide());
    head.append(tabs, close);
    card.append(head);

    const body = el('div', 'journal-body');
    if (this.tab === 'creatures') this.creatures(body, j);
    else if (this.tab === 'vehicles') this.vehicles(body, built);
    else if (this.tab === 'items') this.items(body);
    else if (this.tab === 'paths') this.paths(body);
    else if (this.tab === 'worldstory') this.worldStoryTab(body);
    else if (this.tab === 'seals') this.seals(body);
    else this.world(body);
    if (['paths', 'worldstory', 'seals', 'world'].includes(this.tab)) {
      chapterReader(body, this.chapterSelection[this.tab], key => { this.chapterSelection[this.tab] = key; });
    }
    card.append(body);
    card.append(el('p', 'note', this.all
      ? 'Developer build: every page is open from the start. In a released game a page is written when you find its subject.'
      : 'A page is written the first time you come close to a creature, hold a thing, hold a vehicle or its frame, or walk a kind of country.'));
    const scroll = this.root.querySelector('.journal-body')?.scrollTop ?? 0;
    this.root.replaceChildren(card);
    card.querySelector('.journal-body').scrollTop = scroll;
  }

  // ---- the creature logbook ----
  creatures(body, j) {
    const page = (kind) => {
      const spec = ENEMY_KINDS[kind], lore = LORE[kind], known = this.met(kind);
      const where = creatureWhere(spec, lore, known, kind);
      const p = el('article', 'creature' + (known ? '' : ' blank') + (isGreat(spec.tier) ? ' mythic' : ''));
      const img = el('img');
      img.src = this.portrait(kind);
      img.alt = '';
      const text = el('div', 'text');
      const title = el('h4', '', known ? lore.name : '???');
      // the tier is known even of a creature not yet met: it is what the stories all agree on
      if (spec.tier) title.append(el('i', 'tier tier-' + spec.tier, `${tierName(kind, spec.tier)} · Lv ${levelOf(kind, spec.tier)}`));
      text.append(title);
      if (!known) {
        text.append(el('p', 'where', where));
        p.append(img, text);
        return p;
      }
      text.append(el('p', 'where', where));
      const stats = el('div', 'stats');
      for (const [label, value] of [['Health', spec.hp], ['Blow', blowText(kind, this.game.rules)], ['Pace', pace(spec.speed)], ['Size', spec.mythic || spec.wanderer || spec.denizen ? bulk(spec.size) : spec.size > 1.1 ? 'Large' : 'Small'], ['Slain', j.slain[kind] ?? 0]]) {
        const s = el('span');
        s.append(el('b', '', String(value)), el('small', '', label));
        stats.append(s);
      }
      text.append(stats);
      const line = (cls, label, value) => {
        const row = el('p', cls);
        row.append(el('b', '', label + ' '), value);
        text.append(row);
      };
      line('strong', 'Strength:', lore.strong + (spec.ranged ? `. Attacks from a distance with ${THROWS[spec.shot] ?? 'spit'}` : '') + (spec.sea ? '. Only in deep water' : ''));
      if (spec.weak) line('weak', 'Weak to:', `${ENHANCEMENTS[spec.weak].name} (half as much damage again)`);
      if (spec.resist) line('resist', 'Shrugs off:', `${ENHANCEMENTS[spec.resist].name} (half damage)`);
      const drops = (LOOT[kind] ?? []).map(([item]) => ITEMS[item].name);
      if (drops.length) line('drops', 'Leaves:', [...new Set(drops)].join(', '));
      text.append(el('p', 'lore', lore.text));
      p.append(img, text);
      return p;
    };
    const section = (title, kinds) => {
      body.append(el('h3', '', title));
      const grid = el('div', 'grid');
      grid.append(...kinds.map(page));
      body.append(grid);
    };
    this.animals(body);
    // then one section to each tier, Common to Absolute
    for (const s of creatureSections(ENEMY_KINDS)) section(s.title, s.kinds);
  }

  // The animals: harmless, and worth knowing for what they give and which can be kept.
  animals(body) {
    body.append(el('h3', '', 'Animals'));
    const grid = el('div', 'grid');
    for (const [kind, a] of Object.entries(WILDLIFE)) {
      const known = this.met(kind), p = el('article', 'creature' + (known ? '' : ' blank'));
      const img = el('img');
      img.src = this.portrait(kind);
      img.alt = '';
      const text = el('div', 'text');
      text.append(el('h4', '', known ? a.name : '???'));
      if (!known) text.append(el('p', 'where', 'Not yet seen.'));
      else {
        text.append(el('p', 'where', a.biomes.map((b) => BIOMES[b].name).join(', ')));
        const stats = el('div', 'stats');
        for (const [label, value] of [['Health', a.hp], ['Pace', a.speed < 1 ? 'Slow' : a.speed < 1.5 ? 'Steady' : 'Fast'], ['Temper', a.shy >= 4 ? 'Skittish' : a.shy >= 2 ? 'Wary' : 'Bold'], ['Slain', this.game.journal.slain[kind] ?? 0]]) {
          const s = el('span');
          s.append(el('b', '', String(value)), el('small', '', label));
          stats.append(s);
        }
        text.append(stats);
        const line = (cls, label, value) => {
          const row = el('p', cls);
          row.append(el('b', '', label + ' '), value);
          text.append(row);
        };
        if (a.feed) line('weak', 'Keeping:', `Follows ${ITEMS[a.feed].name.toLowerCase()} in your hand. Feed a pair in a closed pen and they breed` + (a.produce ? `, and it gives ${ITEMS[a.produce].name.toLowerCase()}` : ''));
        else line('resist', 'Keeping:', 'Wild. It cannot be led or penned');
        line('drops', 'Leaves:', [...new Set(a.drops.map(([item]) => ITEMS[item].name))].join(', '));
        text.append(el('p', 'lore', ANIMALS[kind]));
      }
      p.append(img, text);
      grid.append(p);
    }
    body.append(grid);
  }

  // ---- vehicles: every one that can be built, what it is good for and what it takes ----
  vehicles(body, built) {
    body.append(el('h3', '', 'Built from a frame and its parts'));
    const grid = el('div', 'grid');
    for (const kind of BUILDABLE) {
      const f = vehicleFacts(kind), known = built(kind);
      const p = el('article', 'creature vehicle' + (known ? '' : ' blank'));
      const img = el('img');
      img.src = iconURL(kind);
      img.alt = '';
      const text = el('div', 'text');
      text.append(el('h4', '', known ? f.name : '???'));
      if (!known) {
        text.append(el('p', 'where', 'Not yet built. Hold its frame, or the finished thing, to open this page.'));
        p.append(img, text);
        grid.append(p);
        continue;
      }
      text.append(el('p', 'where', f.goes + (f.climbs ? ' · climbs ledges' : '') + (f.inside ? ' · you ride inside' : '')));
      const stats = el('div', 'stats');
      for (const [label, value] of [['Speed', f.speed], ['Condition', f.condition ?? '-'], ['Shields', f.shields + '%'], ['Tiles', f.size ?? '-'], ['Range', f.range ? f.range : 'No fuel']]) {
        const s = el('span');
        s.append(el('b', '', String(value)), el('small', '', label));
        stats.append(s);
      }
      text.append(stats);
      const line = (cls, label, value) => {
        const row = el('p', cls);
        row.append(el('b', '', label + ' '), value);
        text.append(row);
      };
      line('strong', 'Frame:', f.frame);
      line('drops', 'Parts, in order:', f.parts.join(', '));
      line('weak', 'Runs on:', f.range ? `fuel, about ${f.range} tiles to a full tank` : 'wind and oars: it needs no fuel');
      if (f.shields) line('resist', 'Protection:', `takes ${f.shields} in every hundred of a blow for its rider`);
      text.append(el('p', 'lore', ITEMS[kind].hint ?? ''));
      p.append(img, text);
      grid.append(p);
    }
    body.append(grid);

    // mounts: not built but tamed
    body.append(el('h3', '', 'Mounts: tamed, saddled and ridden'));
    const stable = el('div', 'grid');
    for (const m of mountFacts()) {
      const known = this.met(m.wild);
      const p = el('article', 'creature vehicle' + (known ? '' : ' blank'));
      const img = el('img');
      img.src = this.portrait(m.wild);
      img.alt = '';
      const text = el('div', 'text');
      text.append(el('h4', '', known ? m.name : '???'));
      if (!known) text.append(el('p', 'where', 'Not yet seen in the wild.'));
      else {
        text.append(el('p', 'where', m.goes + (m.climbs ? ' · climbs ledges' : '')));
        const stats = el('div', 'stats');
        for (const [label, value] of [['Speed', m.speed], ['Health', m.condition], ['Shields', m.shields + '%'], ['Fuel', 'None']]) {
          const s = el('span');
          s.append(el('b', '', String(value)), el('small', '', label));
          stats.append(s);
        }
        text.append(stats);
        const how = el('p', 'weak');
        how.append(el('b', '', 'How: '), m.how);
        text.append(how);
      }
      p.append(img, text);
      stable.append(p);
    }
    body.append(stable);
  }

  // ---- things ----
  items(body) {
    const facts = (def) => {
      const out = [];
      if (def.weapon) out.push(`Weapon: ${def.weapon} damage a blow`);
      if (def.magic) out.push(`Magic weapon: ${def.magic.damage} base power · ${def.magic.mana} mana · ${def.magic.range} tile range`);
      if (def.tool) out.push(`Tool: ${def.tool}`);
      if (def.uses) out.push(`Lasts ${def.uses} uses`);
      if (def.armor) out.push(`Worn on the ${def.armor}` + (def.def ? `: ${def.def} armour` : '') + (def.warm ? ', warm' : '') + (def.cool ? ', cool' : ''));
      if (def.food) out.push(`Restores ${def.food} food`);
      if (def.water) out.push(`Restores ${def.water} water`);
      if (def.place || def.floor || def.roof) out.push('Can be built with');
      if (def.plant) out.push('Planted on tilled soil');
      if (def.bag) out.push(def.bag === Infinity ? 'Carries without limit' : `Adds ${def.bag} slots to carry in`);
      if (def.frame) out.push('The frame a vehicle is built on');
      else if (def.vehicle) out.push('Something to ride');
      return out;
    };
    for (const group of GROUPS) {
      const ids = Object.keys(ITEMS).filter((id) => groupOf(ITEMS[id], id) === group).sort((a, b) => ITEMS[a].name.localeCompare(ITEMS[b].name));
      if (!ids.length) continue;
      body.append(el('h3', '', group));
      const grid = el('div', 'grid things');
      for (const id of ids) {
        const def = ITEMS[id], known = this.held(id);
        const p = el('article', 'thing' + (known ? '' : ' blank'));
        const img = el('img');
        img.src = iconURL(id);
        img.alt = '';
        img.loading = 'lazy';
        const text = el('div', 'text');
        text.append(el('h4', '', known ? def.name : '???'));
        if (known) {
          for (const f of facts(def)) text.append(el('p', 'fact', f));
          if (def.hint) text.append(el('p', 'lore', def.hint));
          const made = madeFrom(id);
          if (made) text.append(el('p', 'made', `Made ${made.at ? 'at a ' + made.at : 'by hand'}${made.makes > 1 ? ' (' + made.makes + ' at a time)' : ''}: ${made.needs.join(', ')}`));
          const from = (this.droppedBy[id] ?? []).filter((k) => this.met(k)).map((k) => LORE[k].name);
          if (from.length) text.append(el('p', 'drops', 'Left by: ' + from.join(', ')));
        } else text.append(el('p', 'where', 'Not yet held.'));
        p.append(img, text);
        grid.append(p);
      }
      body.append(grid);
    }
  }

  /**
   * Renders the Progression Paths tab showing all five parallel questlines, step progress, rewards,
   * and a HUD tracking toggle for each path.
   *
   * How: Reads structured summaries from `this.game.questlines.journalRows()`, renders a card per path
   * with its color accent, completion ratio, pin-to-HUD button, and step checklist (done, active, locked).
   * Why: Gives players an at-a-glance hub for all five progression tracks alongside Hesper's main story.
   * Benefits:
   * - Players can freely choose which progression path to track on their HUD at any moment.
   * - Clearly exposes permanent stat/skill point rewards and Relic Art unlocks ahead of time.
   *
   * @param {HTMLElement} body - Journal content container.
   */
  paths(body) {
    const ql = this.game.questlines;
    if (!ql) return;
    const sum = ql.summary;
    const readyCount = ql.readyCount;
    body.append(el('h3', '', `Progression Paths: ${sum.done} of ${sum.total} milestones complete` + (readyCount ? ` · ${readyCount} ready to claim!` : '')));
    body.append(el('p', 'note', 'Choose a path to read its story and milestones. Track your next step on the HUD, and claim rewards as your journey unfolds.'));
    if (readyCount > 1) {
      const allBtn = el('button', 'chip on', `Claim all ready (${readyCount})`);
      allBtn.addEventListener('click', () => {
        ql.claimAll();
        this.render();
      });
      body.append(allBtn);
    }
    const grid = el('div', 'grid');
    for (const row of ql.journalRows()) {
      const card = el('article', 'place');
      const swatch = el('i', 'swatch');
      swatch.style.background = row.colour;
      card.dataset.entryId = row.id;
      card.dataset.art = PATH_ART[row.id] ?? '/scenes/hesper-camp.jpg';
      const text = el('div', 'text');
      const title = el('h4', '', `${row.name} (${row.stage}/${row.total})`);
      text.append(title, el('p', 'lore', row.summary));
      if (row.hidden) {
        const requirement = row.minLevel ? `Reach level ${row.minLevel} and ` : '';
        const begin = row.teacher ? 'meet this path’s teacher to begin its trials.' : 'follow the clues in Velaris to begin this path.';
        text.append(el('p', 'quest-instruction', `◇ Not yet begun — ${requirement}${begin}`));
        card.append(swatch, text);
        grid.append(card);
        continue;
      }
      if (!row.done) {
        if (row.canClaim) {
          const claim = el('button', 'chip on', '★ Claim Reward');
          claim.addEventListener('click', () => {
            ql.claim(row.id);
            this.render();
          });
          text.append(claim);
        }
        if (row.returnToTeacher) text.append(el('p', 'strong quest-instruction', '☯ Return to your teacher to learn this skill.'));
        if (!row.clueGated) {
          const pin = el('button', 'chip' + (row.pinned ? ' on' : ''), row.pinned ? '◆ Tracking on HUD' : 'Track on HUD');
          pin.addEventListener('click', () => {
            ql.pin(row.id);
            this.render();
          });
          text.append(pin);
        }
      }
      const hiddenCount = row.steps.filter((s) => s.hidden).length;
      for (const s of row.steps) {
        if (s.hidden) continue;
        const mark = s.state === 'done' ? '✓' : s.state === 'ready' ? '★' : s.state === 'active' ? '◆' : '○';
        const prog = (s.state === 'active' || s.state === 'ready') && s.progress[1] > 1 ? ` (${s.progress[0]}/${s.progress[1]})` : '';
        const cls = s.state === 'done' ? 'weak' : s.state === 'ready' || s.state === 'active' ? 'strong' : 'where';
        const instruction = el('p', `${cls} quest-instruction`, `${mark} ${s.title}${prog}: ${s.text}`);
        if (s.rewardText) instruction.append(el('span', 'quest-reward', `Reward: ${s.rewardText}`));
        text.append(instruction);
      }
      if (hiddenCount > 0) {
        text.append(el('p', 'where quest-instruction', `🔒 ${hiddenCount} remaining clue${hiddenCount === 1 ? '' : 's'} hidden — complete the current trial to uncover the next clue.`));
      }
      card.append(swatch, text);
      grid.append(card);
    }
    if (!grid.children.length) body.append(el('p', 'note', 'Your paths are waiting to be discovered. Meet teachers and follow the clues you find across Emberglade to begin a new chapter.'));
    body.append(grid);
  }

  /**
   * Renders the World Story & Mercenary Saga tab inside the Journal (`J → Story World`).
   *
   * How: Displays aggregate World Chronicle completion (`X / 180`), liberated Fortress count (`Y / 48`),
   * Hesper's Chronicle Milestone claim bar, category/arc filters (All Open, Mercenary Quests, Fortress
   * Raids, Completed, and 15 Story Arcs), plus interactive Track on Map and Claim Reward actions.
   * Why: Gives players a clean, structured RPG chronicle hub to browse and track hundreds of
   * world-scattered main story quests and Mercenary Fortress Raids without UI clutter.
   * Benefits:
   * - Direct one-click tracking on the BigMap + Compass + 3D Waypoint beam.
   * - Clear visibility into Hesper's narrative connections and rewards across every continent.
   *
   * @param {HTMLElement} body - Journal content container.
   */
  worldStoryTab(body) {
    const ws = this.game.worldStory;
    if (!ws) return;
    const totalForts = this.game.gen?.fortresses?.size ?? 48;
    const ready = ws.readyCount;
    const ms = ws.hesperMilestoneState();

    body.append(el('h3', '', `Hesper's World Chronicles: ${ws.completedCount} / ${ws.totalCount} Quests · ${ws.liberated.size} / ${totalForts} Fortresses Liberated`));
    body.append(el('p', 'note', '180 connected Main Story & Mercenary Saga quests spread across all 12 regions, Fortresses, Dungeons, and Seals — every chapter links back to Hesper\'s Watchfire.'));

    const actionBar = el('div', 'row-buttons');
    if (ready > 0) {
      const claimAllBtn = el('button', 'chip on', `★ Claim All Ready (${ready})`);
      claimAllBtn.addEventListener('click', () => {
        ws.claimAllReady();
        this.render();
      });
      actionBar.append(claimAllBtn);
    }
    if (ms.ready) {
      const msBtn = el('button', 'chip on', `🔥 Claim Hesper Milestone (${ms.ready.count}: ${ms.ready.title})`);
      msBtn.addEventListener('click', () => {
        ws.claimHesperMilestone();
        this.render();
      });
      actionBar.append(msBtn);
    } else if (ms.next) {
      actionBar.append(el('span', 'note', `Next Hesper Watchfire Milestone: ${ms.done}/${ms.next.count} (${ms.next.title} · +${ms.next.coins.toLocaleString()} coins, +${ms.next.statPoints} stat pts)`));
    }
    if (actionBar.children.length) body.append(actionBar);

    const filterRow = el('div', 'row-buttons');
    for (const [fId, fLabel] of [
      ['all', `All stories (${ws.totalCount})`],
      ['open', 'Available'],
      ['merc', 'Mercenary Quests'],
      ['fortress', 'Fortress Raids'],
      ['ready', `Ready to Claim (${ready})`],
      ['done', 'Completed'],
    ]) {
      const b = el('button', 'chip' + (this.wsFilter === fId ? ' on' : ''), fLabel);
      b.setAttribute('aria-pressed', String(this.wsFilter === fId));
      b.addEventListener('click', () => {
        this.wsFilter = fId;
        this.render();
      });
      filterRow.append(b);
    }
    body.append(filterRow);

    const arcRow = el('div', 'row-buttons');
    const allArcBtn = el('button', 'chip' + (this.wsArc === 'all' ? ' on' : ''), 'All 15 Arcs');
    allArcBtn.setAttribute('aria-pressed', String(this.wsArc === 'all'));
    allArcBtn.addEventListener('click', () => {
      this.wsArc = 'all';
      this.render();
    });
    arcRow.append(allArcBtn);
    for (const arc of ws.arcs) {
      const arcDone = arc.questIds.filter((id) => ws.completed.has(id)).length;
      const b = el('button', 'chip' + (this.wsArc === arc.id ? ' on' : ''), `${arc.badge} (${arcDone}/${arc.questIds.length})`);
      b.setAttribute('aria-pressed', String(this.wsArc === arc.id));
      b.title = arc.name;
      b.addEventListener('click', () => {
        this.wsArc = arc.id;
        this.render();
      });
      arcRow.append(b);
    }
    body.append(arcRow);

    const filtered = ws.quests.filter((q) => {
      if (this.wsArc !== 'all' && q.arcId !== this.wsArc) return false;
      const isComp = ws.completed.has(q.id);
      const isClaimed = ws.claimed.has(q.id);
      if (this.wsFilter === 'open') return !isComp;
      if (this.wsFilter === 'merc') return q.isMerc || q.kind === 'merc';
      if (this.wsFilter === 'fortress') return q.kind === 'fortress';
      if (this.wsFilter === 'ready') return isComp && !isClaimed;
      if (this.wsFilter === 'done') return isComp;
      return true;
    });

    const shown = filtered;
    const arcsById = new Map(ws.arcs.map(arc => [arc.id, arc]));

    const grid = el('div', 'grid');
    const p = this.game.player;
    for (const q of shown) {
      const isComp = ws.completed.has(q.id);
      const isClaimed = ws.claimed.has(q.id);
      const isTracked = ws.trackedId === q.id;
      const card = el('article', 'place');
      const swatch = el('i', 'swatch');
      swatch.style.background = isClaimed ? '#7fe08a' : q.color;
      card.dataset.entryId = q.id;
      card.dataset.art = STORY_ART[q.arcId] ?? STORY_ART_FALLBACKS[q.arcId] ?? '/scenes/hesper-camp.jpg';
      const text = el('div', 'text');
      const arc = arcsById.get(q.arcId);
      if (arc) card.dataset.entrySubtitle = `${arc.badge} · ${arc.questIds.indexOf(q.id) + 1}/${arc.questIds.length}`;
      const dist = Math.round(Math.hypot(q.x - p.x, q.z - p.z));
      const tag = q.kind === 'fortress' ? '🏰 Fortress Raid' : q.isMerc ? '⚔ Mercenary Story' : '✦ World Chronicle';
      text.append(el('h4', '', `${isClaimed ? '✓ ' : isComp ? '★ ' : ''}${q.title} · Lv ${q.level}`));
      if (arc) text.append(el('p', 'fact', `${arc.name} · Chapter ${arc.questIds.indexOf(q.id) + 1} of ${arc.questIds.length}`));
      text.append(el('p', 'fact', `${tag} · ${q.regionName} (${dist.toLocaleString()} m)`));
      text.append(el('p', 'lore', q.hesperLink));
      text.append(el('p', 'strong quest-instruction', q.text));
      const r = q.reward ?? {};
      const rParts = [`+${r.coins ?? 0} coins`, `+${r.xpLevels ?? 0} lv XP`];
      if (r.statPoints) rParts.push(`+${r.statPoints} stat pts`);
      if (r.skillPoints) rParts.push(`+${r.skillPoints} skill pts`);
      text.append(el('p', 'quest-reward', `Reward: ${rParts.join(' · ')}`));

      const btns = el('div', 'row-buttons');
      if (isComp && !isClaimed) {
        const claimBtn = el('button', 'chip on', '★ Claim Reward');
        claimBtn.addEventListener('click', () => {
          ws.claim(q.id);
          this.render();
        });
        btns.append(claimBtn);
      } else if (!isClaimed) {
        const trackBtn = el('button', 'chip' + (isTracked ? ' on' : ''), isTracked ? '◆ Tracked on Map' : 'Track & Locate');
        trackBtn.addEventListener('click', () => {
          ws.track(q.id);
          this.hide();
          this.game.emit('showguide', { quest: { id: 'worldstory:tracked' }, follow: true });
        });
        btns.append(trackBtn);
      }
      if (btns.children.length) text.append(btns);
      card.append(swatch, text);
      grid.append(card);
    }
    if (!shown.length) {
      body.append(el('p', 'note', 'No matching quests in this filter. Try another filter or Arc above!'));
    } else {
      body.append(grid);
    }
  }

  // ---- the seals of the Twelve: a tally, then one row to each, in the order of their guardians' levels ----
  seals(body) {
    const t = this.game.twelve, rows = t.journalRows();
    body.append(el('h3', '', `Seals taken: ${t.taken.length} of 12`));
    if (!rows.length) return void body.append(el('p', 'note', 'Hesper has not yet told you of the seals.'));
    const grid = el('div', 'grid');
    for (const r of rows) {
      const p = el('article', 'place' + (r.state === 'unknown' ? ' blank' : ''));
      const text = el('div', 'text');
      text.append(el('h4', '', r.title));
      for (const line of r.lines) text.append(el('p', r.state === 'taken' ? 'lore' : 'where quest-instruction', line));
      p.append(text);
      grid.append(p);
    }
    body.append(grid);
  }

  // ---- the world ----
  world(body) {
    body.append(el('h3', '', 'How the world works'));
    const notes = el('div', 'grid notes');
    for (const [title, text] of NOTES) {
      const n = el('article', 'place');
      const t = el('div', 'text');
      t.append(el('h4', '', title), el('p', 'lore', text));
      n.append(t);
      notes.append(n);
    }
    body.append(notes, el('h3', '', 'The country'));
    const grid = el('div', 'grid');
    for (const [biome, text] of Object.entries(PLACES)) {
      const known = this.walked(biome), p = el('article', 'place' + (known ? '' : ' blank'));
      const swatch = el('i', 'swatch');
      swatch.style.background = '#' + BIOMES[biome].ground[0].toString(16).padStart(6, '0');
      const t = el('div', 'text');
      const reg = regionOf(biome);
      t.append(el('h4', '', known ? `${BIOMES[biome].name} · ${regionBandText(biome)} (${reg.tier})` : `??? · ${regionBandText(biome)}`));
      if (known) {
        t.append(el('p', 'lore', text));
        const facts = placeFacts(biome);
        if (facts.found.length) t.append(el('p', 'fact', 'Found here: ' + facts.found.join(', ')));
        if (facts.animals.length) t.append(el('p', 'weak', 'Animals: ' + facts.animals.map((k) => (this.met(k) ? WILDLIFE[k].name : '???')).join(', ')));
        const rock = rockUnder(biome);
        if (biome !== 'ocean') t.append(el('p', 'made', 'In the rock: ' + rock.ores.map((o) => o.name).join(', ') + (rock.rich ? ' (rich: nearly twice the ore)' : '')));
        const rare = MYTHICS_OF[biome].map((k) => (this.met(k) ? LORE[k].name : '???'));
        t.append(el('p', 'drops', 'Great creatures: ' + rare.join(', ')));
        const own = (DENIZENS_OF[biome] ?? []).map((k) => (this.met(k) ? LORE[k].name : '???'));
        if (own.length) t.append(el('p', 'drops', 'Denizens: ' + own.join(', ')));
      } else t.append(el('p', 'where', 'Not yet walked.'));
      p.append(swatch, t);
      grid.append(p);
    }
    body.append(grid);

    // what lies in the rock, by depth: a page stays blank until something from that layer is held
    body.append(el('h3', '', 'Underground'));
    const deep = el('div', 'grid things');
    for (const ore of underground()) {
      const known = this.held(ore.item), p = el('article', 'thing' + (known ? '' : ' blank'));
      const img = el('img');
      img.src = iconURL(ore.item);
      img.alt = '';
      img.loading = 'lazy';
      const t = el('div', 'text');
      t.append(el('h4', '', known ? ore.name : '???'));
      t.append(el('p', 'fact', `From ${ore.depth} tiles down` + (ore.region === 'frost' ? ', under the frozen country only' : ore.region === 'heat' ? ', under the volcanic country only' : '')));
      if (known) t.append(el('p', 'fact', `${ore.hits} blows by hand; a good pickaxe is far quicker`));
      p.append(img, t);
      deep.append(p);
    }
    body.append(deep);
  }
}
