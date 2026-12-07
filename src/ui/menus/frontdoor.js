import { cloud, createAccount, signIn, signOut, claimInvite, fetchAllWorlds, syncWorld, deleteWorld, NAME_RULE } from '../../core/cloud.js';
import { SLOTS, currentSlot, setSlot, slotInfo, loadSave, clearSave, clearAllSaves, saveOwner, setSaveOwner, writeRaw, stashNewGame, playAfterReload } from '../../game/persistence/save.js';
import { planSlotSync, cloudTimestamp, applyPreferences, saveProgress, initialFrontDoorScreen, shouldClearLocalSaves } from '../../game/persistence/cloud-sync.js';
import { DIFFICULTIES, RULE_FIELDS, presetOf, difficultyName } from '../../game/simulation/rules.js';
import { CLASSES } from '../../game/progression/classes.js';
import { normalizeLook, randomName, cleanName } from '../../game/equipment/looks.js';
import { WORLD_SEED } from '../../world/geography/worldtypes.js';
import { MODE_NAMES, MODE_TEXT } from '../../game/story/story.js';
import { settings, saveSettings } from '../../core/settings.js';
import { drawFace } from '../hud/hud.js';
import { ask } from './dialog.js';
import { sfx, unlockAudio } from '../../core/audio.js';

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
const button = (cls, text, fn) => {
  const b = el('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', () => {
    unlockAudio();
    sfx('ui');
    fn(b);
  });
  return b;
};

export const STEPS = ['Mode', 'Character', 'Difficulty', 'Begin'];

// What a set of rules means, in a few short lines.
function ruleLines(rules) {
  const label = (key) => RULE_FIELDS.find((f) => f.key === key).choices.find(([v]) => v === rules[key])?.[1] ?? rules[key] + '×';
  return [
    `Needs run down at ${rules.drain}×`,
    rules.enemies ? `Creatures: ${label('enemies').toLowerCase()}, ${rules.enemyDamage}× damage` : 'No hostile creatures',
    `Days: ${label('dayLength').toLowerCase()}`,
    rules.keepPack ? 'You keep your pack when you faint' : 'Fainting leaves your pack behind',
    ...(rules.xp !== 1 ? [`Experience at ${rules.xp}×`] : []),
  ];
}

// "Wren the Warrior · Day 4 · Level 2"
// A world saved by a newer build of the game: listed, but this one cannot open it.
const NEWER_NOTE = (n) => `World ${n} was saved by a newer version of Emberglade, so this one cannot open it. Reload the page to update the game.`;

function describeSlot(info) {
  const who = info.name ? info.name + (CLASSES[info.cls] ? ' the ' + CLASSES[info.cls].name : '') : null;
  return [who, 'Day ' + info.day, 'Level ' + info.level].filter(Boolean).join(' · ');
}

// Everything in front of the game: the account screen, the title screen, the list of worlds, and
// the new-game screens (character, difficulty, world, rules, and a last look before starting).
//   hooks.game            the world now loaded (a backdrop when hasWorld is false)
//   hooks.hasWorld        true when this slot holds a real, saved world
//   hooks.creator         the shared character creator
//   hooks.onContinue()    play the loaded world
//   hooks.onSettings()    open the settings
//   hooks.beforeLeave(discard)  called before the page reloads into another world
export class FrontDoor {
  constructor(hooks) {
    this.hooks = hooks;
    this.root = document.getElementById('front');
    this.screen = null;
    this.syncMessage = 'Checking your account…';
    // what the invite screen is finishing: { make, name, pass } for a login the server sent back for a code,
    // or { claim: true } for an account already signed in that has not given one yet
    this.pending = null;
    this.cloudSettled = !cloud.enabled;
    // the voxel key art behind every screen (render/keyart.js), built on first show and dropped a while after hiding
    this.art = null;
    this.artHost = null;
    this.artLoading = false;
    this.artDrop = 0;
    addEventListener('resize', () => this.open && this.placeArt());
    // typing and clicking here must never reach the game behind
    for (const type of ['keydown', 'keyup', 'mousedown', 'mouseup', 'wheel', 'contextmenu', 'pointerdown']) {
      this.root.addEventListener(type, (e) => {
        if (type === 'keydown' && e.code === 'Escape') {
          e.preventDefault();
          this.back();
        }
        e.stopPropagation();
      });
    }
    // Keep the title screen's account chip in sync with cloud status updates.
    const base = cloud.onChange;
    cloud.onChange = () => {
      base();
      if (this.screen === 'title') this.paintChip();
    };
  }

  get open() { return !this.root.classList.contains('hidden'); }

  /**
   * Opens the FrontDoor on startup, ensuring cloud accounts are checked and synced BEFORE
   * showing the title screen, and always prompting unauthenticated players to log in.
   *
   * How: Checks `initialFrontDoorScreen()`. When `cloud.enabled` is true, displays the `'syncing'`
   * screen while awaiting `cloudReady`. If a session is already signed in, runs `reconcile()` to
   * pull the latest saves from Supabase before showing `'title'`; otherwise shows `'account'` so
   * the player can log in and sync their server progress right away.
   * Why: Previously a cached `'guest'` flag skipped the login screen permanently, letting players
   * accidentally load stale local saves (e.g. Level 31) instead of syncing their server progress.
   * Benefits:
   * - Always asks unauthenticated players to log in on open so cross-device saves stay in sync.
   * - Already-signed-in players auto-sync before `Continue` is clickable, preventing stale loads.
   *
   * @param {Promise<Object|null>} [cloudReady] - Promise returned by `startCloud()`.
   */
  async start(cloudReady = null) {
    const first = initialFrontDoorScreen({
      cloudEnabled: cloud.enabled,
      cloudAccount: cloud.account,
      cloudSettled: this.cloudSettled,
    });
    if (first === 'syncing') {
      this.syncMessage = 'Checking your account…';
      this.show('syncing');
      try {
        await cloudReady;
      } catch {
        // a connection failure falls through to the log-in screen
      }
      this.cloudSettled = true;
      if (!this.open || this.screen !== 'syncing') return;
      if (cloud.account) await this.enter();
      else this.show('account');
      return;
    }
    this.show(first);
  }

  hide() {
    this.root.classList.add('hidden');
    this.screen = null;
    this.root.replaceChildren();
    // kept a while, so a trip to the settings and back does not build it again
    this.art?.stop();
    clearTimeout(this.artDrop);
    this.artDrop = setTimeout(() => this.dropArt(), 30000);
  }

  mountArt() {
    clearTimeout(this.artDrop);
    if (this.art) return void this.art.start();
    if (this.artLoading || settings.graphics === 'low' || typeof WebGLRenderingContext === 'undefined') return;
    this.artLoading = true;
    const host = el('div', 'fd-art');
    host.setAttribute('aria-hidden', 'true');
    this.artHost = host;
    this.root.prepend(host);
    import('../../render/presentation/keyart.js')
      .then(({ createKeyArt }) => createKeyArt(host, { reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches }))
      .then((art) => {
        this.artLoading = false;
        this.art = art;
        if (!this.open) return void this.dropArt();
        art.start();
        this.placeArt();
        requestAnimationFrame(() => host.classList.add('ready'));
      })
      .catch(() => {
        this.artLoading = false;
        this.dropArt();
      });
  }

  dropArt() {
    this.art?.dispose();
    this.art = null;
    this.artHost?.remove();
    this.artHost = null;
    this.root.classList.remove('fd-art-side');
  }

  // On a wide title screen the menu moves to the left and the picture centres in the space beside it.
  placeArt() {
    if (!this.art) return;
    const box = this.screen === 'title' && innerWidth > 900 && this.root.querySelector('.fd-box');
    this.root.classList.toggle('fd-art-side', !!box);
    this.art.setInset(box ? Math.round(box.getBoundingClientRect().right) : 0);
  }

  show(screen) {
    this.screen = screen;
    this.root.classList.remove('hidden');
    this.root.dataset.screen = screen;
    const view = {
      syncing: () => this.syncingScreen(),
      account: () => this.accountScreen(),
      login: () => this.formScreen(false),
      signup: () => this.formScreen(true),
      invite: () => this.inviteScreen(),
      title: () => this.titleScreen(),
      load: () => this.loadScreen(),
      wizard: () => this.wizardScreen(),
    }[screen]();
    this.root.replaceChildren(...(this.artHost ? [this.artHost] : []), view);
    view.querySelector('[data-first]')?.focus();
    this.mountArt();
    this.placeArt();
  }

  // Esc, or B on a gamepad: one screen back.
  back() {
    if (this.screen === 'syncing') return;
    if (this.screen === 'invite') {
      if (this.pending?.claim) this.leaveAccount();
      else this.show(this.pending?.make ? 'signup' : 'login');
    } else if (this.screen === 'login' || this.screen === 'signup') this.show('account');
    else if (this.screen === 'load') this.show('title');
    else if (this.screen === 'account' && cloud.account && cloud.invited) this.show('title');
    else if (this.screen === 'wizard') {
      if (this.step > 0) this.goStep(this.step - 1);
      else this.show('title');
    }
  }

  brand(sub) {
    const box = el('div', 'fd-brand');
    const img = el('img');
    img.src = '/logo.svg';
    img.alt = '';
    img.width = img.height = 72;
    box.append(img, el('h1', '', 'Emberglade'), el('p', '', sub));
    return box;
  }

  /**
   * Renders the transient syncing/connecting screen shown while checking the cloud session
   * or downloading the latest worlds from the server.
   *
   * How: Displays the Emberglade brand, a lightweight CSS spinner and the current `syncMessage`.
   * Why: Prevents the player from clicking `Continue` on a stale local world before server sync
   * has finished checking for newer progress.
   * Benefits:
   * - Clear visual feedback during startup and post-login cloud sync.
   *
   * @returns {HTMLDivElement}
   */
  syncingScreen() {
    const box = el('div', 'fd-box');
    box.append(this.brand('A cozy voxel survival game'));
    const wrap = el('div', 'fd-sync');
    wrap.setAttribute('role', 'status');
    wrap.append(el('div', 'fd-sync-dot'), el('p', 'fd-sync-msg', this.syncMessage));
    box.append(wrap);
    box.append(el('p', 'fd-note', 'Checking for your latest server saves so your progress stays in sync across devices.'));
    return box;
  }

  // ---------- account ----------
  /**
   * Renders the startup login prompt asking the player to sign in to sync their saves from
   * the server before entering the title screen.
   *
   * How: Presents "Log in" and "Sign up". There is no guest play: every player needs an account
   * with an invite code, and the database shows nothing to anyone else.
   * Why: Guarantees players are reminded to sign in whenever they open the game unauthenticated,
   * avoiding accidental play on outdated local saves.
   * Benefits:
   * - One click to log in and pull the latest server save onto any device.
   *
   * @returns {HTMLDivElement}
   */
  accountScreen() {
    const box = el('div', 'fd-box');
    box.append(this.brand('Sign in to sync your save'));
    const login = button('fd-btn primary', 'Log in', () => this.show('login'));
    const signup = button('fd-btn', 'Sign up', () => this.show('signup'));
    login.disabled = signup.disabled = !cloud.enabled;
    login.dataset.first = '';
    box.append(login, signup);
    box.append(el('p', 'fd-note', cloud.enabled
      ? 'Log in with your name and password to automatically sync your latest worlds from the server across your phone, tablet, and computer.'
      : 'Accounts are not set up for this copy of the game.'));
    return box;
  }

  formScreen(make) {
    const box = el('div', 'fd-box');
    box.append(this.brand(make ? 'Create your account' : 'Welcome back'));
    const form = el('form', 'fd-form');
    form.autocomplete = 'on';
    const field = (type, placeholder, auto) => {
      const input = el('input');
      Object.assign(input, { type, placeholder, autocomplete: auto, required: true });
      if (type === 'password') input.minLength = 8;
      form.append(input);
      return input;
    };
    const name = field('text', make ? 'Choose a name' : 'Name', 'username');
    name.dataset.first = '';
    name.maxLength = 64;
    name.spellcheck = false;
    name.autocapitalize = 'off';
    const pass = field('password', 'Password (8 or more)', make ? 'new-password' : 'current-password');
    const again = make ? field('password', 'Password again', 'new-password') : null;
    const note = el('p', 'fd-note');
    note.setAttribute('role', 'status');
    // there is no email to send a reset link to, so say so before the password is chosen
    if (make) note.textContent = 'Your name is 3 to 20 letters, numbers or underscores. Keep your password safe: with no email on the account, a forgotten one cannot be reset from here.';
    const submit = el('button', 'fd-btn primary', make ? 'Create account' : 'Log in');
    submit.type = 'submit';
    form.append(submit, note);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (this.busy) return;
      const who = name.value.trim();
      if (make && !NAME_RULE.test(who)) return void (note.textContent = 'A name is 3 to 20 letters, numbers or underscores, with no spaces.');
      if (again && again.value !== pass.value) return void (note.textContent = 'The two passwords are not the same.');
      await this.attempt({ make, name: who, pass: pass.value }, '', submit, note);
    });
    box.append(form);
    box.append(button('fd-link', make ? 'I already have an account' : 'I need an account', () => this.show(make ? 'login' : 'signup')));
    box.append(button('fd-link', 'Back', () => this.show('account')));
    return box;
  }

  // Log in or sign up; when the server asks for an invite code, the invite screen asks for it and tries again.
  async attempt(login, code, submit, note) {
    const screen = this.screen;
    this.busy = true;
    submit.disabled = true;
    note.textContent = login.make ? 'Creating your account…' : 'Logging in…';
    const result = await (login.make ? createAccount(login.name, login.pass, code) : signIn(login.name, login.pass, code));
    this.busy = false;
    submit.disabled = false;
    if (this.screen !== screen) return; // they went back while it was working
    if (!result.ok && /invite code/i.test(result.message ?? '')) {
      this.pending = login;
      if (screen === 'invite') note.textContent = code ? 'That invite code is not valid or has been used up.' : result.message;
      else this.show('invite');
      return;
    }
    note.textContent = result.message;
    if (!result.ok) return;
    await this.enter({ isNewAccount: !!login.make, isFreshLogin: true });
  }

  /**
   * Transitions a signed-in session past the invite check into cloud reconciliation and the title screen.
   *
   * How: Redirects uninvited accounts to the invite screen while preserving `isNewAccount` and
   * `isFreshLogin` flags; once invited, displays the syncing screen, runs `reconcile(opts)`, and
   * opens the title screen.
   * Why: Passing signup/login origin into `reconcile()` ensures leftover local worlds from a previous
   * account are wiped before rendering the title screen or syncing to Supabase.
   * Benefits:
   * - Brand-new signups and account switches never inherit a stale Continue button or upload another
   *   account's worlds.
   *
   * @param {{ isNewAccount?: boolean, isFreshLogin?: boolean }} [opts={}] - Sign-in origin flags.
   * @returns {Promise<void>}
   */
  async enter(opts = {}) {
    if (!cloud.invited) {
      this.pending = { claim: true, isNewAccount: !!opts.isNewAccount, isFreshLogin: !!opts.isFreshLogin };
      return void this.show('invite');
    }
    this.pending = null;
    this.syncMessage = 'Syncing your saves from the server…';
    this.show('syncing');
    await this.reconcile(opts);
    if (this.open && this.screen === 'syncing') this.show('title');
  }

  /**
   * Signs out of the active account, clears all cached local worlds, resets the in-memory `hasWorld`
   * flag, and returns to the account screen.
   *
   * How: Marks `beforeLeave(true)` so tab-hide/unload listeners never rewrite the outgoing account's
   * in-memory world, invokes `signOut()` and `clearAllSaves()`, sets `this.hooks.hasWorld = false`,
   * and shows the `'account'` screen.
   * Why: Previously `leaveAccount()` kept `this.hooks.hasWorld = true` and left all 3 slots in
   * `localStorage`, causing the next account signed up or logged in to inherit the prior user's
   * Continue button.
   * Benefits:
   * - Clean account transitions without requiring a manual browser cache clear.
   * - Prevents `visibilitychange`/`beforeunload` from reviving cleared saves while copying an invite code.
   *
   * @returns {Promise<void>}
   */
  async leaveAccount() {
    this.pending = null;
    this.hooks.beforeLeave(true);
    await signOut();
    clearAllSaves();
    this.hooks.hasWorld = false;
    this.show('account');
  }

  inviteScreen() {
    const box = el('div', 'fd-box');
    box.append(this.brand('You need an invite to play'));
    const form = el('form', 'fd-form');
    const code = el('input');
    Object.assign(code, { type: 'text', placeholder: 'Invite code', autocomplete: 'off', required: true, maxLength: 32, spellcheck: false, autocapitalize: 'off' });
    code.dataset.first = '';
    const claim = !!this.pending?.claim;
    const note = el('p', 'fd-note', claim
      ? `Emberglade is invite-only now. Enter the invite code you were given to keep playing as ${cloud.account}.`
      : 'Enter the invite code you were given to finish ' + (this.pending?.make ? 'creating your account.' : 'logging in.'));
    note.setAttribute('role', 'status');
    const submit = el('button', 'fd-btn primary', 'Continue');
    submit.type = 'submit';
    form.append(code, submit, note);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (this.busy || !this.pending) return;
      if (!code.value.trim()) return void (note.textContent = 'An invite code is required.');
      if (!claim) return void await this.attempt(this.pending, code.value.trim(), submit, note);
      const claimOpts = { isNewAccount: !!this.pending.isNewAccount, isFreshLogin: !!this.pending.isFreshLogin };
      this.busy = submit.disabled = true;
      note.textContent = 'Checking your code…';
      const result = await claimInvite(code.value.trim());
      this.busy = submit.disabled = false;
      if (this.screen !== 'invite') return;
      note.textContent = result.message;
      if (result.ok) await this.enter(claimOpts);
    });
    box.append(form, button('fd-link', claim ? 'Sign out' : 'Back', () => this.back()));
    return box;
  }

  /**
   * Reconciles all three world slots between this device and the signed-in account right after
   * login, signup, or startup session adoption, enforcing strict per-account local save isolation.
   *
   * How: First evaluates `shouldClearLocalSaves()` against `saveOwner()`, `cloud.userId`,
   * `isNewAccount`, and `isFreshLogin`. When local worlds belong to a different/unknown account or
   * the user just created a brand-new account, clears all local slots (`clearAllSaves()`), sets
   * `this.hooks.hasWorld = false`, and marks `this.hooks.beforeLeave(true)` before stamping
   * `setSaveOwner(cloud.userId)`. Then fetches all rows from `public.saves` (`fetchAllWorlds()`),
   * evaluates slots `1..3` via `planSlotSync()`, pulls remote updates, and prompts only on genuine
   * same-account conflicts.
   * Why: Previously a brand-new signup or different-account login inherited another account's cached
   * `localStorage` worlds, showing a false Continue button and pushing those worlds into the new
   * account's Supabase rows.
   * Benefits:
   * - Brand-new accounts always start cleanly with New Game (no Continue button) and zero leaked saves.
   * - Switching accounts on one browser loads only the signed-in account's own worlds.
   * - Returning already-signed-in players keep seamless offline-progress reconciliation.
   *
   * @param {{ isNewAccount?: boolean, isFreshLogin?: boolean }} [opts={}] - Sign-in origin flags.
   * @returns {Promise<void>}
   */
  async reconcile({ isNewAccount = false, isFreshLogin = false } = {}) {
    if (shouldClearLocalSaves({
      localOwner: saveOwner(),
      userId: cloud.userId,
      isNewAccount,
      isFreshLogin,
    })) {
      clearAllSaves();
      this.hooks.hasWorld = false;
      this.hooks.beforeLeave(true);
    }
    if (cloud.userId) setSaveOwner(cloud.userId);
    const { game, hasWorld } = this.hooks, activeSlot = currentSlot();
    cloud.hold = true;
    const rows = await fetchAllWorlds();
    const bySlot = new Map(rows.map((r) => [r.slot, r]));

    // 1. Sync background (non-active) slots silently whenever remote is missing locally or newer for same seed
    for (let s = 1; s <= SLOTS; s++) {
      if (s === activeSlot) continue;
      const cloudRow = bySlot.get(s) ?? null;
      const plan = planSlotSync({ localSave: loadSave(s), cloudRow });
      if (plan.action === 'pull' && cloudRow?.data) {
        writeRaw(cloudRow.data, s, cloudTimestamp(cloudRow));
      }
    }

    // 2. Reconcile the active slot
    const activeCloud = bySlot.get(activeSlot) ?? null;
    const activeLocal = hasWorld ? loadSave(activeSlot) : null;
    const activePlan = planSlotSync({ localSave: activeLocal, cloudRow: activeCloud });

    const finishLocal = (shouldPush) => {
      cloud.hold = false;
      if (shouldPush && hasWorld) syncWorld(game, activeSlot);
    };

    if (activePlan.action === 'pull' && activeCloud?.data) {
      if (writeRaw(activeCloud.data, activeSlot, cloudTimestamp(activeCloud))) {
        applyPreferences(activeCloud.data, settings, saveSettings);
        cloud.hold = false;
        this.hooks.beforeLeave(true);
        location.reload();
        return;
      }
    }

    // If active slot is empty on both sides, switch automatically to the newest cloud world slot
    if (!hasWorld && !activeCloud && rows.length > 0) {
      const newest = [...rows].sort((a, b) => cloudTimestamp(b) - cloudTimestamp(a))[0];
      if (newest?.data && writeRaw(newest.data, newest.slot, cloudTimestamp(newest))) {
        applyPreferences(newest.data, settings, saveSettings);
        setSlot(newest.slot);
        cloud.hold = false;
        this.hooks.beforeLeave(true);
        location.reload();
        return;
      }
    }

    if (activePlan.action === 'conflict' && activeCloud?.data) {
      const when = new Date(activeCloud.updated_at).toLocaleString();
      const cloudProg = saveProgress(activeCloud.data, activeCloud);
      const localProg = saveProgress(activeLocal);
      const isHigherRemote = activePlan.reason === 'remote-higher-progress';
      const load = await ask({
        title: isHigherRemote ? 'Higher-progress save found on server' : 'Which world do you want here?',
        text: `Your account has World ${activeSlot} (Day ${cloudProg.day}, Level ${cloudProg.level}, saved ${when}), while this device has Day ${localProg.day}, Level ${localProg.level}. Load your account's world onto this device? Choosing "Keep this one" will replace the account's copy.`,
        yes: 'Load my account\'s world', no: 'Keep this one',
      });
      if (load && writeRaw(activeCloud.data, activeSlot, cloudTimestamp(activeCloud))) {
        applyPreferences(activeCloud.data, settings, saveSettings);
        cloud.hold = false;
        this.hooks.beforeLeave(true);
        location.reload();
        return;
      }
      return void finishLocal(true);
    }

    finishLocal(activePlan.action === 'push');
  }

  // ---------- title ----------
  titleScreen() {
    const box = el('div', 'fd-box'), { hasWorld } = this.hooks;
    const currentInfo = slotInfo(currentSlot());
    const canContinue = hasWorld && !!currentInfo && !currentInfo.newer;
    box.append(this.brand('A cozy voxel survival game'));
    if (currentInfo?.newer) box.append(el('p', 'fd-note warn', NEWER_NOTE(currentSlot())));
    if (canContinue) {
      const go = button('fd-btn primary two-line', '', () => this.hooks.onContinue());
      go.append(el('b', '', 'Continue'), el('span', '', `World ${currentSlot()} · ${describeSlot(currentInfo)}`));
      go.dataset.first = '';
      box.append(go);
    }
    const fresh = button('fd-btn' + (canContinue ? '' : ' primary'), 'New Game', () => this.newGame());
    if (!canContinue) fresh.dataset.first = '';
    box.append(fresh, button('fd-btn', 'Load World', () => this.show('load')), button('fd-btn', 'Settings', () => this.hooks.onSettings()));
    if (import.meta.env.DEV) box.append(button('fd-link', 'Animation lab ↗', () => window.open('/animation.html', '_blank', 'noopener')));
    this.chip = el('div', 'fd-chip');
    box.append(this.chip);
    this.paintChip();
    return box;
  }

  paintChip() {
    if (!this.chip || this.screen !== 'title') return;
    if (!cloud.account) return void this.chip.replaceChildren(el('span', '', cloud.enabled ? 'Not signed in' : 'Saved in this browser'));
    const who = el('span', '', 'Signed in as ' + cloud.account);
    const act = button('fd-link', 'Sign out', () => this.leaveAccount());
    this.chip.replaceChildren(who, act);
  }

  // ---------- load a world ----------
  loadScreen() {
    const box = el('div', 'fd-box wide');
    box.append(el('h2', '', 'Load World'), el('p', 'fd-note', 'Three separate worlds, saved in this browser as you play.'));
    for (let n = 1; n <= SLOTS; n++) {
      const info = slotInfo(n), current = n === currentSlot() && this.hooks.hasWorld;
      const row = el('div', 'fd-slot' + (current ? ' current' : '') + (info ? '' : ' empty'));
      const text = el('div', 'fd-slot-text');
      text.append(el('b', '', `World ${n}`));
      if (info) {
        text.append(el('span', '', describeSlot(info)), el('i', '', info.newer ? 'Saved by a newer version: reload the page to update' : `${MODE_NAMES[info.mode]} · ${difficultyName(info.difficulty)}`));
      } else text.append(el('span', '', 'Empty'));
      row.append(text);
      if (info) {
        const play = button('fd-btn small primary', current ? 'Continue' : 'Play', () => {
          if (current) return void this.hooks.onContinue();
          this.hooks.beforeLeave(false);
          setSlot(n);
          playAfterReload();
          location.reload();
        });
        if (current) play.dataset.first = '';
        if (info.newer) Object.assign(play, { disabled: true, title: NEWER_NOTE(n) });
        row.append(play, button('fd-btn small danger', 'Delete', async (btn) => {
          if (!await ask({ title: `Delete World ${n}?`, text: `${describeSlot(info)}. Everything in it will be gone: your base, items and progress. This cannot be undone.`, yes: 'Delete it', no: 'Keep it', danger: true })) return;
          btn.disabled = true;
          await deleteWorld(n);
          clearSave(n);
          if (n === currentSlot()) {
            this.hooks.hasWorld = false;
            this.hooks.beforeLeave(true);
            location.reload();
          } else this.show('load');
        }));
      } else row.append(button('fd-btn small', 'New game here', () => this.newGame(n)));
      box.append(row);
    }
    box.append(button('fd-link', 'Back', () => this.show('title')));
    return box;
  }

  // ---------- new game ----------
  // slot: where the new world will be saved; the first empty one unless told.
  newGame(slot = null) {
    let free = null;
    for (let n = SLOTS; n >= 1; n--) if (!slotInfo(n)) free = n;
    this.draft = {
      slot: slot ?? free ?? currentSlot(),
      character: { name: randomName(), cls: 'forager', look: { ...normalizeLook(settings.look), outfit: null } },
      base: 'standard', // the difficulty the rules started from
      rules: { ...DIFFICULTIES.standard.rules },
      seed: WORLD_SEED, // there is one world: every new game is made on the same map
      mode: 'story',
    };
    this.step = 0;
    this.show('wizard');
  }

  wizardScreen() {
    const box = el('div', 'fd-wizard');
    this.stepBar = el('ol', 'fd-steps');
    this.stepBody = el('div', 'fd-step');
    const foot = el('div', 'fd-foot');
    this.backButton = button('fd-btn small', 'Back', () => this.back());
    this.nextButton = button('fd-btn small primary', 'Next', () => (this.step === STEPS.length - 1 ? this.begin() : this.goStep(this.step + 1)));
    foot.append(this.backButton, this.nextButton);
    box.append(this.stepBar, this.stepBody, foot);
    this.goStep(this.step);
    return box;
  }

  goStep(n) {
    this.step = n;
    this.stepBar.replaceChildren(...STEPS.map((name, i) => {
      const li = el('li', i === n ? 'active' : i < n ? 'done' : '');
      const b = button('', '', () => this.goStep(i));
      b.append(el('b', '', String(i + 1)), el('span', '', name));
      li.append(b);
      return li;
    }));
    this.backButton.textContent = n === 0 ? 'Cancel' : 'Back';
    this.nextButton.textContent = n === STEPS.length - 1 ? 'Begin adventure' : 'Next';
    this.stepBody.dataset.step = STEPS[n].toLowerCase();
    this.stepBody.replaceChildren(...[() => this.modeStep(), () => this.characterStep(), () => this.difficultyStep(), () => this.summaryStep()][n]());
    this.stepBody.scrollTop = 0;
  }

  heading(title, lead) {
    const head = el('div', 'fd-head');
    head.append(el('h2', '', title), el('p', 'fd-note', lead));
    return head;
  }

  modeStep() {
    const d = this.draft, grid = el('div', 'fd-cards');
    for (const id of ['story', 'exploration']) {
      const card = button('fd-card' + (d.mode === id ? ' active' : ''), '', () => {
        d.mode = id;
        for (const other of grid.children) other.classList.toggle('active', other === card);
      });
      card.append(el('b', '', MODE_NAMES[id]), el('span', '', MODE_TEXT[id]));
      grid.append(card);
    }
    return [this.heading('How do you want to begin?', "Either way, Hesper's story is out there to find."), grid];
  }

  characterStep() {
    const host = el('div', 'creator-host');
    this.hooks.creator.mount(host, { character: this.draft.character, withClass: true });
    return [this.heading('Who are you?', 'Name your character, choose how they look and what they were before they came here.'), host];
  }

  difficultyStep() {
    const d = this.draft, grid = el('div', 'fd-cards');
    const chosen = presetOf(d.rules);
    for (const [id, preset] of Object.entries(DIFFICULTIES)) {
      const card = button('fd-card' + (chosen === id ? ' active' : ''), '', () => {
        d.base = id;
        d.rules = { ...preset.rules };
        this.goStep(this.step);
      });
      const list = el('ul');
      for (const line of ruleLines(preset.rules)) list.append(el('li', '', line));
      card.append(el('b', '', preset.name), el('span', '', preset.text), list);
      grid.append(card);
    }
    const out = [this.heading('How hard should it be?', 'This sets the rules of the world.'), grid];
    if (chosen === 'custom') out.push(el('p', 'fd-note', 'You have custom rules set. Choosing a difficulty here replaces them.'));
    return out;
  }

  summaryStep() {
    const d = this.draft, c = d.character, cls = CLASSES[c.cls];
    c.name = cleanName(c.name);
    const grid = el('div', 'fd-summary');
    const card = (title, step) => {
      const box = el('div', 'fd-sum');
      const head = el('div', 'fd-sum-head');
      head.append(el('h3', '', title), button('fd-link', 'Change', () => this.goStep(step)));
      box.append(head);
      grid.append(box);
      return box;
    };
    const start = card('Start', 0), startText = el('div'), startRow = el('div', 'fd-sum-row');
    startText.append(el('b', '', MODE_NAMES[d.mode]), el('span', '', MODE_TEXT[d.mode]));
    startRow.append(startText);
    start.append(startRow);

    const who = card('Character', 1), face = el('canvas', 'fd-face');
    face.width = face.height = 16;
    drawFace(c.look, face);
    const whoText = el('div');
    whoText.append(el('b', '', c.name), el('span', '', cls ? `${cls.name} · ${cls.text}` : 'No class'));
    const whoRow = el('div', 'fd-sum-row');
    whoRow.append(face, whoText);
    who.append(whoRow);


    const id = presetOf(d.rules), rules = card('Rules · ' + difficultyName(id), 2), lines = el('ul');
    for (const line of ruleLines(d.rules)) lines.append(el('li', '', line));
    rules.append(lines);

    const slots = el('div', 'fd-sum wide'), row = el('div', 'fd-slots'), warn = el('p', 'fd-note');
    const paint = () => {
      row.replaceChildren();
      for (let n = 1; n <= SLOTS; n++) {
        const info = slotInfo(n);
        const b = button('fd-card save-slot' + (d.slot === n ? ' active' : ''), '', () => {
          d.slot = n;
          paint();
        });
        b.append(el('b', '', `World ${n}`), el('span', '', info ? describeSlot(info) : 'Empty'));
        row.append(b);
      }
      const taken = slotInfo(d.slot);
      warn.textContent = taken ? `World ${d.slot} already holds a world (${describeSlot(taken)}). Starting here deletes it.` : '';
      warn.classList.toggle('warn', !!taken);
    };
    paint();
    slots.append(el('h3', '', 'Save it as'), row, warn);
    grid.append(slots);
    return [this.heading('Ready?', `${c.name} is about to wake in a new world.`), grid];
  }

  async begin() {
    const d = this.draft, taken = slotInfo(d.slot);
    if (taken && !await ask({ title: `Replace World ${d.slot}?`, text: `${describeSlot(taken)} will be deleted, and this new world takes its place. This cannot be undone.`, yes: 'Replace it', no: 'Keep it', danger: true })) return;
    d.character.name = cleanName(d.character.name);
    const setup = { slot: d.slot, seed: d.seed, mode: d.mode, difficulty: presetOf(d.rules), rules: d.rules, character: d.character };
    if (!stashNewGame(setup)) return void ask({ title: 'Could not start', text: 'This browser is not letting the game store anything, so a new world cannot be made.' });
    // the look just made is where the next new character starts from
    settings.look = { ...d.character.look, outfit: null };
    saveSettings();
    // the world being left is saved first, unless it is the very one being replaced
    this.hooks.beforeLeave(d.slot === currentSlot());
    clearSave(d.slot);
    setSlot(d.slot);
    location.reload();
  }
}
