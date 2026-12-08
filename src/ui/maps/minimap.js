import { BIOMES, SHORE, WATER_COLORS, roofColour, bandOf, WATER_BAND_COLORS } from '../../world/terrain/biomes.js';
import { teacherById } from '../../game/story/teachers.js';
import { canShowDungeonMark } from '../../game/persistence/map-discovery.js';

const SIZE = 132; // canvas pixels
const CELLS = 44; // tiles sampled across
const STEP = 3; // world tiles per cell: the map shows a 132 x 132 tile area
const hex = (n) => '#' + n.toString(16).padStart(6, '0');

// North-up map of the land around the player. An arrow shows which way the character faces and a
// faint wedge shows where the camera looks. Home, a dropped pack, vehicles, creatures and the
// player's own markers are drawn on it; anything off the map is pinned to its edge.
export class Minimap {
  constructor(game) {
    this.game = game;
    this.canvas = document.getElementById('minimap');
    this.canvas.width = this.canvas.height = SIZE;
    this.ctx = this.canvas.getContext('2d');
    this.label = document.getElementById('home-label');
    this.coordinates = document.getElementById('player-coordinates');
  }

  // World position under a point of the canvas, given in CSS pixels from its top-left corner.
  worldAt(cssX, cssY) {
    const p = this.game.player, span = CELLS * STEP, shown = this.canvas.getBoundingClientRect().width;
    return [p.x + (cssX / shown - 0.5) * span, p.z + (cssY / shown - 0.5) * span];
  }

  // Marker position on the canvas, pinned to the edge when it is off the map.
  place(wx, wz) {
    const p = this.game.player, step = this.game.dungeons?.inside ? 2 : STEP, half = (CELLS * step) / 2, scale = SIZE / (CELLS * step);
    let dx = wx - p.x, dz = wz - p.z;
    const far = Math.max(Math.abs(dx), Math.abs(dz)) / (half - 4);
    if (far > 1) {
      dx /= far;
      dz /= far;
    }
    return [SIZE / 2 + dx * scale, SIZE / 2 + dz * scale, far > 1];
  }

  marker(wx, wz, color, edgeOnly = false) {
    const [x, y, off] = this.place(wx, wz);
    if (edgeOnly && !off) return;
    const c = this.ctx;
    c.fillStyle = color;
    c.strokeStyle = '#2b2b33';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(x, y, off ? 4 : 5, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }

  // The player's own markers are diamonds, so they never look like anything else on the map.
  pin(wx, wz, color) {
    const [x, y, off] = this.place(wx, wz), c = this.ctx, r = off ? 5 : 6.5;
    c.fillStyle = color;
    c.strokeStyle = '#ffffff';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(x, y - r);
    c.lineTo(x + r, y);
    c.lineTo(x, y + r);
    c.lineTo(x - r, y);
    c.closePath();
    c.fill();
    c.stroke();
  }

  square(wx, wz, color) {
    const [x, y, off] = this.place(wx, wz), c = this.ctx, r = off ? 3.5 : 4.5;
    c.fillStyle = color;
    c.strokeStyle = '#2b2b33';
    c.lineWidth = 1.5;
    c.fillRect(x - r, y - r, r * 2, r * 2);
    c.strokeRect(x - r, y - r, r * 2, r * 2);
  }

  // camYaw: where the camera looks from. facing: the way the character is turned.
  draw(camYaw, facing) {
    const g = this.game, p = g.player, c = this.ctx;
    const tileX = Math.floor(p.x), tileZ = Math.floor(p.z);
    const coordinates = `X ${tileX} · Z ${tileZ}`;
    if (this.coordinates.textContent !== coordinates) this.coordinates.textContent = coordinates;
    // look for the nearest settlements now and then, not on every draw
    if (!this.nearest || Math.hypot(p.x - this.lookedAt.x, p.z - this.lookedAt.z) > 24) {
      this.lookedAt = { x: p.x, z: p.z };
      this.nearest = {};
      for (const st of g.gen.settlementsNear(p.x, p.z, 420)) {
        const d = Math.hypot(st.x - p.x, st.z - p.z), best = this.nearest[st.kind];
        if (!best || d < Math.hypot(best.x - p.x, best.z - p.z)) this.nearest[st.kind] = st;
      }
    }
    const cell = SIZE / CELLS;
    const inside = g.dungeons?.inside ?? null;
    const step = inside ? 2 : STEP;
    const ox = tileX - (CELLS / 2) * step, oz = tileZ - (CELLS / 2) * step;
    for (let j = 0; j < CELLS; j++) {
      for (let i = 0; i < CELLS; i++) {
        const t = g.gen.tile(ox + i * step, oz + j * step);
        if (inside) {
          // Live underground cave dungeon radar: dark carved cavern floor vs solid rock walls
          c.fillStyle = t.cave ? ((i + j) & 1 ? '#454a5c' : '#3d4252') : '#181a24';
        } else {
          // sea is darker the deeper it gets
          const sea = t.boiling ? 0xb0502e : t.salt ? WATER_BAND_COLORS[bandOf(t.h - t.bed)] : WATER_COLORS[0];
          // seen from above, an arch or an overhang shows the top of its rock
          c.fillStyle = hex(roofColour(t) ?? (t.water ? sea : t.lava ? 0xff7a1a : t.ice ? 0xbfe6f5 : t.shore ? SHORE.ground[0] : BIOMES[t.biome].ground[(i + j) & 1]));
        }
        c.fillRect(i * cell, j * cell, cell + 0.5, cell + 0.5);
      }
    }
    if (inside) {
      const dg = g.dungeons.byKey(inside.key);
      if (dg) {
        const layout = g.gen.caveFloorLayout(dg.slot, inside.floor);
        this.pin(layout.entry.x, layout.entry.z, '#5ce1e6');
        this.pin(layout.stairsDown.x + 0.5, layout.stairsDown.z + 0.5, '#ff4a6a');
      }
      for (const e of g.enemies) this.marker(e.x, e.z, e.dungeon?.isBoss ? '#ff2e55' : '#9a6fe0');
    } else {
      const home = g.wakeCheckpoint();
      this.marker(home.x + 0.5, home.z + 0.5, '#ffd24a');
      if (p.lost) this.marker(p.lost.x + 0.5, p.lost.z + 0.5, '#ff4a4a');
      const camp = g.story.campMark();
      if (camp) this.marker(camp.x, camp.z, '#e8a24a'); // on the map, or pinned at the rim when far off
      const exile = g.gen?.exileCity;
      if (exile && (g.law?.bountyLevel > 0 || Math.hypot(exile.x - p.x, exile.z - p.z) < 120)) this.pin(exile.x, exile.z, '#5ce1e6');
      const colosseum = g.gen?.colosseum;
      if (colosseum && Math.hypot(colosseum.x - p.x, colosseum.z - p.z) < 600) this.pin(colosseum.x, colosseum.z, '#e8c26a');
      for (const site of g.gen?.hermitages ?? []) {
        const teacher = teacherById(site.teacherId);
        if ((g.progress?.level ?? 1) >= (teacher?.minLevel ?? Infinity) || Math.hypot(site.x - p.x, site.z - p.z) <= 60) this.pin(site.x, site.z, '#d9b45f');
      }
      for (const q of g.quests.list) if (q.x !== undefined) this.marker(q.x, q.z, q.type === 'hunt' ? '#ff5a3a' : q.type === 'track' ? '#ffd24a' : '#b9e89a', true); // shown at the rim when far off
      if (g.guide?.mark) this.marker(g.guide.mark.x, g.guide.mark.z, g.guide.mark.color); // the job being followed: on the map or at its rim
      for (const t of g.territories.marked()) this.marker(t.x, t.z, t.back ? '#8a8a8a' : '#c0392b');
      for (const m of g.twelve.marks()) this.marker(m.x, m.z, m.color);
      if (g.dungeons) for (const m of g.dungeons.marks(p.x, p.z, 320)) if (canShowDungeonMark(g, m, true)) this.pin(m.x, m.z, m.color);
      if (g.disasters.current) this.marker(g.disasters.current.x, g.disasters.current.z, '#ff2a2a', true); // shown at the rim when far off
      else if (g.disasters.coming) this.marker(g.disasters.coming.x, g.disasters.coming.z, '#ff7a3a', true); // the castle it will march on
      for (const e of g.enemies) this.marker(e.x, e.z, '#7a4fd0');
      for (const h of g.mercenaries?.active ?? []) this.pin(h.x, h.z, h.faction === 'guild' ? '#ffb833' : '#ff2e3b');
      for (const v of g.vehicles) if (v.id !== p.riding) this.marker(v.x, v.z, '#ff9a3a'); // where you left your boat
      // the nearest village and castle, as squares: gold for a village, grey for a castle
      for (const kind of ['village', 'castle']) {
        const st = this.nearest[kind];
        if (st) this.square(st.x, st.z, kind === 'village' ? '#f2c94c' : '#c9c9d6');
      }
      for (const m of g.markers) this.pin(m.x, m.z, m.color);
    }

    const mid = SIZE / 2;
    // the camera's view: a faint wedge opening away from where the camera stands
    const look = Math.atan2(-Math.cos(camYaw), -Math.sin(camYaw));
    c.fillStyle = 'rgba(255, 255, 255, 0.22)';
    c.beginPath();
    c.moveTo(mid, mid);
    c.arc(mid, mid, 26, look - 0.5, look + 0.5);
    c.closePath();
    c.fill();

    // the player: a big gold arrow pointing the way the character faces, as on the world map
    c.save();
    c.translate(mid, mid);
    c.rotate(Math.atan2(Math.cos(facing), Math.sin(facing)) + Math.PI / 2);
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(0, -13);
    c.lineTo(9, 10);
    c.lineTo(0, 5);
    c.lineTo(-9, 10);
    c.closePath();
    c.strokeStyle = 'rgba(12, 16, 30, 0.95)';
    c.lineWidth = 5;
    c.stroke();
    c.strokeStyle = '#ffffff';
    c.lineWidth = 2.5;
    c.stroke();
    c.fillStyle = '#ffc93c';
    c.fill();
    c.restore();

    const st = g.dungeons?.hudStatus?.();
    let text;
    if (st) {
      text = `${st.floorText} · ${st.levelText} · ${st.foesLeft ? `${st.foesLeft} foes` : 'Stairs open!'}`;
    } else {
      const home = g.wakeCheckpoint();
      const dist = (x, z) => Math.round(Math.hypot(x - p.x, z - p.z));
      text = `${{ sleep: 'Bed', camp: 'Camp', morning: 'Morning camp', start: 'Start' }[home.kind]} ${dist(home.x + 0.5, home.z + 0.5)} m`;
      if (p.lost) text += ` · pack ${dist(p.lost.x, p.lost.z)} m`;
      if (g.markers.length) text += ` · marker ${Math.min(...g.markers.map((m) => dist(m.x, m.z)))} m`;
    }
    if (this.label.textContent !== text) this.label.textContent = text;
  }
}
