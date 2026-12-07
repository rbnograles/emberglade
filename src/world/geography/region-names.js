import { hash2 } from '../../core/noise.js';

// Names for the regions of a world, a pool per tier. Short, easy to say, and Emberglade's own.
// Each world draws three from its tier's pool by seed, so worlds differ but a name always fits its land.
export const REGION_NAMES = Object.freeze({
  meadow: ['Greenhollow', 'Willowmere', 'Brightvale', 'Clovershire', 'Meadowmoot', 'Sunfold', 'Dewhaven', 'Larkfield'],
  blossom: ['Petalwick', 'Rosehearth', 'Bloomvale', 'Honeymere', 'Silkglade', 'Lilyreach', 'Fairbough', 'Soft Hills'],
  autumn: ['Amberwood', 'Foxglen', 'Emberleaf', 'Rustvale', 'Copperfall', 'Harvest Reach', 'Ochre Downs', 'Hearthwood'],
  pine: ['Duskpine', 'Thornreach', 'Needlemoor', 'Darkbough', 'Wolfwood', 'Mossmarch', 'Timberdeep', 'Grey Pines'],
  sand: ['Goldsands', 'Dunehold', 'Sunscar', 'The Dry Sea', 'Sandmere', 'Mirage Flats', 'Scorchway', 'Saltpan'],
  canyon: ['Redspire', 'The Sunken Steps', 'Clayfang', 'Gorgehold', 'Rustcliff', 'Broken Mesa', 'Hollowgate', 'Dustvein'],
  mountain: ['Stoneholm', 'Highcrag', 'Iron Peaks', 'Cloudhorn', 'Eaglerest', 'Granitefold', 'The Teeth', 'Skyreach'],
  ocean: ['The Shattered Sea', 'Stormdeep', 'The Drowned Reach', 'Whalesong', 'Grey Expanse', 'Tidewild'],
  snow: ['Frostmarch', 'Whitepeak', 'Rimeholt', 'Snowveil', 'Icefang', 'Coldharbour', 'Silent White', 'Hoarvale'],
  winter: ['Everfrost', 'The Pale Wastes', 'Glacierheart', 'Deepwinter', 'Frozen Crown', 'Shiverfen'],
  ash: ['Cinderfall', 'Ashveil', 'Smokemoor', 'The Grey Burn', 'Soot Hollows', 'Charwood', 'Embermarch'],
  volcano: ['Cindermaw', 'Firecrown', 'The Molten Heart', 'Dragonsrest', 'Blazepeak', 'Ashen Throne'],
});

// Gives each region a name from its tier's pool: the pool is shuffled by seed and dealt out by sub-band
// (and, where a sub-band holds two regions, by `part`).
export function pickRegionNames(seed, regions) {
  const dealt = {};
  for (const [tier, pool] of Object.entries(REGION_NAMES)) {
    dealt[tier] = pool.map((name, i) => ({ name, k: hash2(i, tier.length * 31 + tier.charCodeAt(0), seed + 1700) }))
      .sort((a, b) => a.k - b.k).map((e) => e.name);
  }
  const next = {};
  for (const r of [...regions].sort((p, q) => p.sub - q.sub || (p.part ?? 0) - (q.part ?? 0))) {
    const k = (next[r.tier] = (next[r.tier] ?? -1) + 1);
    r.name = dealt[r.tier][k] ?? `${r.tier} ${k + 1}`;
  }
}
