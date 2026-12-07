/**
 * Web Worker for off-thread World Map (`BigMap`) terrain & region-tier chunk rendering.
 *
 * How: Instantiates a matching deterministic `Worldgen` on `'init'`, hydrates fixed world structures
 * (`fixedDungeons`, `fortresses`, `exileCity` 5× star Velaris, and `beginningCity`), synchronizes
 * player-dug ground overrides, and samples chunks off the main thread via `sampleChunk()`.
 * Why: Passing `exileCity` and `beginningCity` into the worker ensures Velaris's massive 5-pointed
 * star walls and the City of Beginning's octagonal plaza render crisply right onto the BigMap terrain!
 * Benefits:
 * - Zero main-thread hitching while panning/zooming across the 60,000-tile continental map.
 * - 1:1 terrain & city silhouette parity between 3D worldgen and BigMap tiles.
 *
 * @module ui/map-worker
 */
import { Worldgen } from '../../world/generation/worldgen.js';
import { planFixedDungeons } from '../../world/features/dungeons.js';
import { planFortresses } from '../../world/settlements/fortresses.js';
import { exileCityAtSpot } from '../../world/settlements/exile-city.js';
import { beginningCityAtSpot } from '../../world/settlements/beginning-city.js';
import { sampleChunk } from './map-tiles.js';

let gen = null;

self.onmessage = ({ data: m }) => {
  if (m.type === 'init') {
    gen = new Worldgen(m.seed, m.kind);
    if (m.beginningCity && Number.isInteger(m.beginningCity.x) && Number.isInteger(m.beginningCity.z)) {
      gen.setBeginningCity(beginningCityAtSpot(gen, m.beginningCity.x, m.beginningCity.z));
    }
    if (m.exileCity && Number.isInteger(m.exileCity.x) && Number.isInteger(m.exileCity.z)) {
      gen.setExileCity(exileCityAtSpot(gen, m.exileCity.x, m.exileCity.z));
    }
    if (Array.isArray(m.fixedDungeons) && m.fixedDungeons.length) {
      gen.setFixedDungeons(planFixedDungeons(gen, null, () => true, m.fixedDungeons));
    }
    if (Array.isArray(m.fortresses) && m.fortresses.length) {
      gen.setFortresses(planFortresses(gen, null, () => true, m.fortresses));
    }
  } else if (m.type === 'ground') {
    gen.ground = new Map(m.ground);
    gen.cache.clear();
  } else if (m.type === 'chunk') {
    const out = sampleChunk(gen, m.level, m.cx, m.cz);
    gen.cache.clear();
    const transfer = [out.pixels.buffer, out.tierPixels.buffer, out.regGrid.buffer];
    if (out.objs) transfer.push(out.objs.buffer);
    self.postMessage({ key: m.key, req: m.req, ...out }, transfer);
  }
};
