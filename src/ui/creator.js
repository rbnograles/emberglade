import * as THREE from 'three';
import { PlayerModel } from '../render/characters.js';
import { DEFAULT_LOOK, LOOK_COLOURS, LOOK_LABELS, LOOK_TABS, randomLook, randomName, cleanName } from '../game/looks.js';
import { RARITIES } from '../game/outfits.js';
import { createLookHistory } from './creator-history.js';
import { wardrobeCards, choiceModels, WARDROBE_FILTERS } from './wardrobe-view.js';
import { CLASSES } from '../game/classes.js';
import { STATS } from '../game/progress.js';
import { ITEMS } from '../game/items.js';
import { iconURL } from './icons.js';
import { sfx } from '../audio.js';

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
const hex = (n) => '#' + n.toString(16).padStart(6, '0');

// The character creator: a figure to turn and look at, beside tabs of everything that can be chosen.
// There is one of these; mount() moves it to wherever it is wanted (the new-game screen, or the
// pause menu's Character tab) and points it at the character to edit.
//   character: { name, cls, look }, changed in place
//   withClass: also offer the name and the class (a new character); otherwise only the look
//   wardrobe: Set of crafted outfit ids this world has unlocked (none while a character is being created)
//   applyOutfit(id): asks the game to wear a crafted look; true when it did (absent while creating)
//   onChange(): called after every change
export class Creator {
  constructor() {
    this.root = el('div', 'creator');
    this.character = null;
    this.onChange = () => {};
    this.tab = 'Body';
    this.wardrobe = new Set();
    this.applyOutfit = null;
    this.previewId = null;
    this.filter = 'all';
    this.history = createLookHistory(DEFAULT_LOOK);

    // ---- the figure ----
    const stage = el('div', 'stage');
    this.canvas = el('canvas');
    const tools = el('div', 'stage-tools');
    const tool = (label, tip, fn) => {
      const b = el('button', '', label);
      b.type = 'button';
      b.dataset.tip = tip;
      b.addEventListener('click', () => {
        fn();
        sfx('ui');
      });
      tools.append(b);
      return b;
    };
    this.zoomButton = tool('Face', 'Look closer at the face', () => this.setZoom(!this.zoomed));
    stage.append(this.canvas, el('p', 'stage-hint', 'Drag to turn'), tools);

    // ---- the choices ----
    const side = el('div', 'choices');
    this.nameRow = el('label', 'name-row');
    this.nameInput = el('input');
    this.nameInput.type = 'text';
    this.nameInput.maxLength = 16;
    this.nameInput.placeholder = 'Name';
    this.nameInput.autocomplete = 'off';
    this.nameInput.spellcheck = false;
    this.nameInput.addEventListener('input', () => {
      this.character.name = cleanName(this.nameInput.value);
      this.onChange();
    });
    const dice = el('button', 'dice', 'Random');
    dice.type = 'button';
    dice.dataset.tip = 'A random name';
    dice.addEventListener('click', () => {
      this.character.name = this.nameInput.value = randomName();
      this.onChange();
      sfx('ui');
    });
    this.nameRow.append(el('span', '', 'Name'), this.nameInput, dice);
    this.toolbar = el('div', 'history-bar');
    this.toolbar.setAttribute('role', 'toolbar');
    this.toolbar.setAttribute('aria-label', 'Look history');
    const action = (label, tip, fn) => {
      const b = el('button', 'history-button', label);
      b.type = 'button';
      b.dataset.tip = tip;
      b.addEventListener('click', () => {
        fn();
        sfx('ui');
      });
      this.toolbar.append(b);
      return b;
    };
    this.undoButton = action('Undo', 'Undo the last appearance change', () => this.stepHistory('undo'));
    this.redoButton = action('Redo', 'Redo the change you undid', () => this.stepHistory('redo'));
    action('Randomize', 'A random look from everything on offer', () => this.randomize());
    action('Reset to default', 'Back to the plain look (you can undo this)', () => this.resetLook());
    this.tabBar = el('div', 'creator-tabs');
    this.tabBar.setAttribute('role', 'tablist');
    this.tabBar.setAttribute('aria-label', 'Character options');
    this.pane = el('div', 'creator-pane');
    this.pane.setAttribute('role', 'tabpanel');
    side.append(this.nameRow, this.toolbar, this.tabBar, this.pane);
    this.root.append(stage, side);

    this.buildScene();
  }

  mount(parent, { character, withClass = false, wardrobe = new Set(), applyOutfit = null, onChange = () => {} }) {
    // a character not seen before starts on the first tab, facing forward; coming back to one keeps its place
    if (character !== this.character || withClass !== this.withClass) {
      this.tab = withClass ? 'Class' : 'Body';
      this.yaw = 0.45;
      this.filter = 'all';
      this.setZoom(false);
    }
    this.character = character;
    this.withClass = withClass;
    this.wardrobe = wardrobe;
    this.applyOutfit = applyOutfit;
    this.onChange = onChange;
    // undo and redo belong to this sitting only: a mount always starts from the look as saved
    this.history = createLookHistory(character.look);
    this.previewId = null;
    this.nameRow.hidden = !withClass;
    this.nameInput.value = character.name ?? '';
    parent.append(this.root);
    this.render();
    this.model.applyLook(character.look);
  }

  // The creator is being put away (the pause menu closed, or the screen left): stop trying outfits on.
  close() {
    this.endPreview();
  }

  // What the figure wears: the character's look, or that look with a crafted design tried on.
  showLook() {
    const look = this.character.look;
    this.model.applyLook(this.previewId ? { ...look, outfit: this.previewId } : look);
  }

  endPreview() {
    if (!this.previewId) return;
    this.previewId = null;
    if (this.character) this.showLook();
  }

  // Something about the character changed: redraw the figure and the choices, and tell whoever asked.
  changed() {
    this.showLook();
    this.render();
    this.onChange();
  }

  // A finished appearance choice: one step in the history.
  commit() {
    this.history.push(this.character.look);
  }

  // A look from history, never one that wears a design this world has not unlocked.
  restore(snapshot) {
    if (!snapshot) return;
    if (snapshot.outfit && !this.wardrobe.has(snapshot.outfit)) snapshot.outfit = null;
    Object.assign(this.character.look, snapshot);
    this.changed();
  }

  stepHistory(direction) {
    this.restore(this.history[direction]());
  }

  randomize() {
    // the wardrobe is earned, not free: a random look keeps whatever crafted design is worn
    this.restore({ ...randomLook(), outfit: this.character.look.outfit });
    this.commit();
  }

  resetLook() {
    this.restore(this.history.reset());
  }

  render() {
    const tabs = [...(this.withClass ? ['Class'] : []), ...LOOK_TABS.map(([name]) => name)];
    const select = (name) => {
      this.endPreview();
      this.tab = name;
      // the face and hair are easier to choose close up
      this.setZoom(name === 'Face' || name === 'Hair');
      this.render();
      this.tabBar.querySelector('[aria-selected="true"]')?.focus();
      sfx('ui');
    };
    this.tabBar.replaceChildren(...tabs.map((name, i) => {
      const on = name === this.tab;
      const b = el('button', on ? 'active' : '', name);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
      b.addEventListener('click', () => select(name));
      b.addEventListener('keydown', (e) => {
        const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        select(tabs[(to + tabs.length) % tabs.length]);
      });
      return b;
    }));
    this.pane.setAttribute('aria-label', this.tab);
    this.pane.replaceChildren(...(this.tab === 'Class' ? this.classCards() : this.lookRows()));
    this.undoButton.disabled = !this.history.canUndo;
    this.redoButton.disabled = !this.history.canRedo;
  }

  lookRows() {
    const look = this.character.look, rows = [];
    const keys = LOOK_TABS.find(([name]) => name === this.tab)[1];
    for (const key of keys) {
      if (key === 'outfit') {
        rows.push(...this.wardrobeSection());
        continue;
      }
      // the accessory's colour only matters when something uses it
      if (key === 'accent' && look.accessory === 'none' && look.mark !== 'paint') continue;
      const isColour = key in LOOK_COLOURS;
      const models = choiceModels(key, look);
      const chosen = models.find((m) => m.selected);
      const head = el('h4', '', LOOK_LABELS[key]);
      // a colour is named beside its heading; the swatches themselves are only colour
      if (isColour && chosen) head.append(el('span', 'chosen-name', ': ' + chosen.label));
      rows.push(head);
      const row = el('div', 'swatches');
      row.setAttribute('role', 'group');
      row.setAttribute('aria-label', LOOK_LABELS[key]);
      for (const m of models) {
        const b = el('button', (isColour ? 'swatch' : 'style') + (m.selected ? ' active' : ''), isColour ? '' : m.selected ? '✓ ' + m.label : m.label);
        b.type = 'button';
        b.setAttribute('aria-pressed', m.ariaPressed);
        b.setAttribute('aria-label', m.ariaLabel);
        if (isColour) {
          b.style.background = hex(m.value);
          b.dataset.tip = m.label;
        }
        b.addEventListener('click', () => {
          look[key] = m.value;
          // wearing a starter cut replaces a crafted design
          if (key === 'cut' && look.outfit) {
            if (this.applyOutfit) this.applyOutfit(null);
            look.outfit = null;
          }
          this.commit();
          this.changed();
          sfx('ui');
        });
        row.append(b);
      }
      rows.push(row);
    }
    return rows;
  }

  // The crafted wardrobe: filter chips, then a card for every design.
  wardrobeSection() {
    const head = el('h4', '', LOOK_LABELS.outfit);
    const note = el('p', 'lead', this.applyOutfit
      ? 'Crafting an outfit unlocks its look for good. Wear any unlocked look, whichever outfit you carry.'
      : 'Outfits are crafted in your world, and each one unlocks its look for good. You can try any of them on here.');
    const filters = el('div', 'wardrobe-filters');
    filters.setAttribute('role', 'group');
    filters.setAttribute('aria-label', 'Filter by rarity');
    for (const [id, label] of WARDROBE_FILTERS) {
      const on = this.filter === id;
      const b = el('button', 'chip' + (on ? ' active' : ''), on ? '✓ ' + label : label);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(on));
      b.addEventListener('click', () => {
        this.filter = id;
        this.render();
        sfx('ui');
      });
      filters.append(b);
    }
    const grid = el('div', 'wardrobe-grid');
    const rarityOrder = Object.keys(RARITIES);
    for (const card of wardrobeCards({ unlocked: this.wardrobe, applied: this.character.look.outfit, preview: this.previewId, rarity: this.filter })) {
      const node = el('div', 'wardrobe-card' + (card.locked ? ' locked' : '') + (card.state === 'applied' ? ' applied' : '') + (card.previewing ? ' previewing' : ''));
      node.dataset.rarity = card.rarity;
      node.dataset.outfit = card.id;
      const img = el('img');
      img.src = iconURL(card.id);
      img.alt = '';
      const pips = el('span', 'rarity-pips', '◆'.repeat(rarityOrder.indexOf(card.rarity) + 1));
      pips.setAttribute('aria-hidden', 'true');
      const badge = el('span', 'rarity-badge');
      badge.append(pips, el('span', '', card.rarityLabel));
      const buttons = el('div', 'card-actions');
      const preview = el('button', 'card-button', card.previewing ? '✓ Previewing' : 'Preview');
      preview.type = 'button';
      preview.disabled = !card.canPreview;
      preview.setAttribute('aria-pressed', String(card.previewing));
      preview.setAttribute('aria-label', `Preview ${card.name}`);
      preview.addEventListener('click', () => {
        this.previewId = card.previewing ? null : card.id;
        this.showLook();
        this.render();
        sfx('ui');
      });
      const label = card.state === 'locked' ? 'Locked' : card.state === 'applied' ? 'Applied' : 'Apply';
      const apply = el('button', 'card-button apply', label);
      apply.type = 'button';
      apply.disabled = !card.canApply || !this.applyOutfit;
      apply.setAttribute('aria-label', `${label}: ${card.name}`);
      apply.addEventListener('click', () => this.apply(card.id));
      buttons.append(preview, apply);
      const kids = [img, el('b', 'card-name', card.name), badge, el('span', 'card-perk', card.perk)];
      if (card.effectText) kids.push(el('span', 'card-effect', card.effectText));
      if (card.locked && card.unlockLabel) kids.push(el('span', 'card-unlock', card.unlockLabel));
      kids.push(el('span', 'card-status', card.status), buttons);
      node.append(...kids);
      grid.append(node);
    }
    if (this.applyOutfit && this.character.look.outfit) {
      const clearWrap = el('div', 'wardrobe-override');
      const clearBtn = el('button', 'chip', 'Match physically worn outfit');
      clearBtn.type = 'button';
      clearBtn.addEventListener('click', () => {
        this.applyOutfit(null);
        this.character.look.outfit = null;
        this.previewId = null;
        this.commit();
        this.changed();
        sfx('ui');
      });
      clearWrap.append(el('span', 'override-note', 'Cosmetic override active: '), clearBtn);
      return [head, note, clearWrap, filters, grid];
    }
    return [head, note, filters, grid];
  }

  // Wear an unlocked design. The game decides; the look only changes when it says yes.
  apply(id) {
    if (!this.wardrobe.has(id) || !this.applyOutfit) return;
    if (!this.applyOutfit(id)) return;
    this.previewId = null;
    this.commit();
    this.changed();
    sfx('ui');
  }

  classCards() {
    const list = el('div', 'class-list');
    for (const [id, cls] of Object.entries(CLASSES)) {
      const card = el('button', 'class-card' + (this.character.cls === id ? ' active' : ''));
      card.type = 'button';
      const stats = el('div', 'chips');
      for (const [stat, n] of Object.entries(cls.stats)) stats.append(el('span', 'stat-chip', `+${n} ${STATS[stat].name}`));
      const kit = el('div', 'kit');
      for (const [item, n] of cls.kit) {
        const cell = el('span', 'kit-item');
        const img = el('img');
        img.src = iconURL(item);
        img.alt = '';
        cell.dataset.tip = ITEMS[item].name;
        cell.append(img, el('b', '', n > 1 ? '×' + n : ''));
        kit.append(cell);
      }
      card.append(el('b', 'class-name', cls.name), el('i', '', cls.motto), el('span', 'class-text', cls.text), stats, kit);
      card.addEventListener('click', () => {
        this.character.cls = id;
        this.render();
        this.onChange();
        sfx('ui');
      });
      list.append(card);
    }
    return [el('p', 'lead', 'A class is a head start: three stat points and a few things in your pack. Nothing is closed to you later.'), list];
  }

  setZoom(on) {
    this.zoomed = on;
    this.zoomButton.textContent = on ? 'Whole body' : 'Face';
  }

  // ---- the little scene the figure stands in ----
  buildScene() {
    const canvas = this.canvas;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 30);
    scene.add(new THREE.HemisphereLight(0xfff4e0, 0x8a6f58, 1.15));
    const sun = new THREE.DirectionalLight(0xfff3dd, 2.2);
    sun.position.set(2.5, 4, 3.5);
    scene.add(sun);
    const rim = new THREE.DirectionalLight(0xf2c94c, 0.9);
    rim.position.set(-3, 2, -3);
    scene.add(rim);
    // a low plinth to stand on
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.16, 8), new THREE.MeshLambertMaterial({ color: 0x4a3c33 }));
    plinth.position.y = -0.08;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.02, 8), new THREE.MeshLambertMaterial({ color: 0x6b5646 }));
    top.position.y = 0.005;
    scene.add(plinth, top);
    const model = (this.model = new PlayerModel(DEFAULT_LOOK));
    scene.add(model.group);

    // drag to turn; the figure keeps a little of the spin when let go
    this.yaw = 0.45;
    let dragging = false, lastX = 0, spin = 0;
    canvas.addEventListener('pointerdown', (e) => {
      dragging = true;
      lastX = e.clientX;
      spin = 0;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      spin = (e.clientX - lastX) * 0.012;
      this.yaw += spin;
      lastX = e.clientX;
    });
    const drop = () => (dragging = false);
    canvas.addEventListener('pointerup', drop);
    canvas.addEventListener('pointercancel', drop);

    const eye = new THREE.Vector3(0, 1.1, 5.9), look = new THREE.Vector3(0, 0.82, 0);
    let last = performance.now(), width = 0, height = 0;
    const frame = (now) => {
      requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      // only draw while the creator is on screen
      if (!this.root.isConnected || !canvas.clientWidth) return;
      if (canvas.clientWidth !== width || canvas.clientHeight !== height) {
        width = canvas.clientWidth;
        height = canvas.clientHeight;
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
      }
      if (!dragging) {
        this.yaw += spin;
        spin *= Math.exp(-dt * 5);
      }
      const k = 1 - Math.exp(-dt * 7);
      // a narrow stage needs the camera further back to keep the whole figure in view
      const far = 5.9 * Math.max(1, 0.62 / camera.aspect);
      eye.lerp(this.zoomed ? new THREE.Vector3(0, 1.3, far * 0.52) : new THREE.Vector3(0, 1.1, far), k);
      look.lerp(this.zoomed ? new THREE.Vector3(0, 1.22, 0) : new THREE.Vector3(0, 0.86, 0), k);
      camera.position.copy(eye);
      camera.lookAt(look);
      model.facing = this.yaw;
      model.update(dt, false, 0);
      // a slow breath, so the figure is not a statue
      model.frame.position.y = Math.sin(now / 900) * 0.008;
      model.armL.rotation.z = 0.04 + Math.sin(now / 900) * 0.015;
      model.armR.rotation.z = -0.04 - Math.sin(now / 900) * 0.015;
      renderer.render(scene, camera);
    };
    requestAnimationFrame(frame);
  }
}
