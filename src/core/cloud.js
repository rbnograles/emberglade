import { summarise, summariseAccomplishments } from '../game/simulation/summary.js';
import { normalizeCloudRow } from '../game/persistence/leaderboard.js';
import { writeSave, holdsNewerSave, clearAllSaves } from '../game/persistence/save.js';
import { extractPreferences } from '../game/persistence/cloud-sync.js';
import { settings } from './settings.js';

// Optional cloud storage in the owner's Supabase project. It does nothing at all unless the two
// settings below are present when the game is built; the game then plays exactly as before, from
// the browser's own storage.
//
// With them set, each browser signs in as an anonymous guest (no email, no name) and can only read
// and write its own rows. A guest can make an account, a name and a password kept in the project's
// own tables (supabase/accounts.sql), and log in to it on other devices; no email is involved.
// Three things are recorded:
//   saves   - the latest copy of each world slot, so a world can be fetched on another device
//   players - one row of progress per world (day, level, keepers restored), for stats or a leaderboard
//   events  - a log of milestones (levels gained, keepers found and restored, hoards, faints)
// The tables and their access rules are in supabase/schema.sql.
// Never under test: the tests must not reach a real project, even on a machine that has the settings.
const TESTING = import.meta.env?.MODE === 'test';
const URL = TESTING ? null : import.meta.env?.VITE_SUPABASE_URL, KEY = TESTING ? null : import.meta.env?.VITE_SUPABASE_ANON_KEY;

export const cloud = {
  enabled: !!(URL && KEY),
  status: URL && KEY ? 'Connecting…' : 'Not set up',
  userId: null,
  account: null, // the name signed in as; null for a guest
  invited: false, // true once the account signed in has given an invite code; the database checks it too
  hold: false, // true while a newly signed-in device has not yet chosen between its own world and the account's
  lastSync: null,
  onChange: () => {}, // called whenever status changes, so the menu can show it
};

let ready = null; // promise of the signed-in client, made on first use

function say(status) {
  cloud.status = status;
  cloud.onChange();
}

// The client library is only downloaded when the cloud is set up, so it costs nothing otherwise.
function connect() {
  if (!cloud.enabled) return Promise.resolve(null);
  ready ??= (async () => {
    try {
      const { createClient } = await import('@supabase/supabase-js');
      const client = createClient(URL, KEY);
      let { data: { session } } = await client.auth.getSession();
      if (!session) {
        const { data, error } = await client.auth.signInAnonymously();
        if (error) throw error;
        session = data.session;
      }
      await adopt(client, session);
      return client;
    } catch (error) {
      say('Could not connect: ' + (error.message ?? error));
      ready = null; // try again next time
      return null;
    }
  })();
  return ready;
}

// Run one request; failures are reported in the status line and never interrupt play.
async function attempt(what, fn) {
  const client = await connect();
  if (!client) return null;
  try {
    const { data, error } = await fn(client);
    if (error) throw error;
    return data ?? true;
  } catch (error) {
    say(`${what} failed: ${error.message ?? error}`);
    return null;
  }
}

// Take on whoever this session belongs to: a guest, or a guest who is logged in to an account and
// so uses that account's rows. (A session with an email is an account from before names were used.)
async function adopt(client, session) {
  cloud.userId = session.user.id;
  cloud.account = session.user.is_anonymous ? null : session.user.email ?? null;
  if (session.user.is_anonymous) {
    try {
      const { data } = await client.rpc('account_whoami');
      if (data?.user_id) {
        cloud.userId = data.user_id;
        cloud.account = data.username;
      }
    } catch {
      // accounts are not set up in this project: everyone is a guest
    }
  }
  cloud.invited = cloud.account ? await inviteStatus(client) : false;
  say(cloud.account ? 'Signed in as ' + cloud.account : 'Not signed in');
}

// Has the account signed in given an invite code? Until it has, the database shows it no worlds.
async function inviteStatus(client) {
  try {
    const { data, error } = await client.rpc('invite_status');
    if (error) return error.code === 'PGRST202'; // a project without invite codes yet
    return data === 'invited';
  } catch {
    return false;
  }
}

// An account already signed in (from before invite codes, or an email one) gives its code.
export async function claimInvite(code) {
  const client = await connect();
  if (!client) return { ok: false, message: cloud.status };
  const { data, error } = await client.rpc('claim_my_invite', { p_code: code });
  if (error) return { ok: false, message: error.message };
  if (!data?.ok) return { ok: false, message: data?.message ?? 'That did not work. Try again.' };
  cloud.invited = true;
  say('Signed in as ' + cloud.account);
  return { ok: true, message: 'Thanks! Your invite code is saved.' };
}

// ---- accounts: the same worlds on every device you log in on ----
// Each returns { ok, message }; the message is ready to show to the player.

// What an account name may be, checked here before the database checks it again.
export const NAME_RULE = /^[A-Za-z0-9_]{3,20}$/;

// Ask the database to make or open an account for this guest session.
async function accountCall(fn, name, password, inviteCode, done) {
  const client = await connect();
  if (!client) return { ok: false, message: cloud.status };
  const { data, error } = await client.rpc(fn, { p_name: name, p_pass: password, p_invite_code: inviteCode });
  if (error) {
    const missing = error.code === 'PGRST202' || /could not find the function/i.test(error.message ?? '');
    return { ok: false, message: missing ? 'Accounts are not switched on yet: supabase/accounts.sql has to be run in the Supabase project first.' : error.message };
  }
  if (!data?.ok) return { ok: false, message: data?.message ?? 'That did not work. Try again.' };
  cloud.userId = data.user_id;
  cloud.account = data.username;
  cloud.invited = true; // the database only lets an account in with a code
  say('Signed in as ' + cloud.account);
  return { ok: true, message: done };
}

// Make an account from this guest: the worlds this guest has in the cloud become the account's.
export function createAccount(name, password, inviteCode) {
  if (!NAME_RULE.test(name)) return Promise.resolve({ ok: false, message: 'A name is 3 to 20 letters, numbers or underscores.' });
  return accountCall('register_account', name, password, inviteCode, 'Account created. This device is signed in.');
}

export async function signIn(name, password, inviteCode) {
  if (!name.includes('@')) return accountCall('login_account', name, password, inviteCode, 'Signed in.');
  // an email address: an account made before names were used
  const client = await connect();
  if (!client) return { ok: false, message: cloud.status };
  const { data, error } = await client.auth.signInWithPassword({ email: name, password });
  if (error) return { ok: false, message: error.message };
  await adopt(client, data.session);
  return { ok: true, message: 'Signed in.' };
}

/**
 * Signs out of the active cloud account, clears any pending debounced syncs, and removes cached
 * local world slots from `localStorage` so the next account starts with a clean slate.
 *
 * How: Flushes any queued debounced cloud sync while still authenticated, cancels any remaining
 * timer, calls `logout_account` and `client.auth.signOut()`, wipes local save slots via
 * `clearAllSaves()`, resets in-memory `cloud` state, and opens a fresh anonymous guest session.
 * Why: Previously `signOut()` left the outgoing account's worlds in `localStorage` and could leave
 * a pending debounced sync timer alive, causing a newly signed-up or signed-in account on the same
 * browser to see the prior account's Continue button and upload those worlds to its own cloud rows.
 * Benefits:
 * - Saves pending progress for the outgoing account before ending the session.
 * - Guarantees zero cross-account world leakage on shared browsers.
 *
 * @returns {Promise<void>}
 */
export async function signOut() {
  const client = await connect();
  if (!client) {
    if (pendingSyncTimer) {
      clearTimeout(pendingSyncTimer);
      pendingSyncTimer = null;
    }
    pendingSyncArgs = null;
    clearAllSaves();
    return;
  }
  try {
    if (cloud.account && cloud.invited) await flushCloudSync();
  } catch {
    // proceed with sign-out even if the final flush fails
  }
  if (pendingSyncTimer) {
    clearTimeout(pendingSyncTimer);
    pendingSyncTimer = null;
  }
  pendingSyncArgs = null;
  try {
    await client.rpc('logout_account');
  } catch {
    // nothing to log out of
  }
  await client.auth.signOut();
  clearAllSaves();
  ready = null;
  cloud.userId = cloud.account = null;
  cloud.invited = false;
  cloud.hold = false;
  await connect();
}

let pendingSyncTimer = null;
let pendingSyncArgs = null;

/**
 * Stores the latest copy of this world (including skill bar slots, ordered equipped titles, and
 * UI arrangement preferences) and its progress row in Supabase.
 *
 * How: Serializes the game, attaches `savedAt` and `preferences` (`skillDigits`, `titleView`),
 * upserts `public.saves` and `public.players` for `(cloud.userId, slot)`, and stamps the same
 * `savedAt` locally so cross-device timestamp checks recognize both copies as synchronized.
 * Why: Persists skill bar and title arrangements directly into the database alongside world state
 * so switching devices automatically picks up the latest configuration.
 * Benefits:
 * - Zero schema changes required (stored in existing `public.saves.data` JSONB).
 * - Prevents false conflict/pull loops by matching local and remote timestamps to the millisecond.
 *
 * @param {Object} game - Live `Game` instance.
 * @param {number} slot - World slot (1–3).
 * @param {boolean} [auto=false] - When true, skips while `cloud.hold` is awaiting conflict choice.
 * @returns {Promise<boolean>} True if saved to Supabase successfully.
 */
export async function syncWorld(game, slot, auto = false) {
  if (!cloud.enabled || (auto && cloud.hold)) return false;
  // the slot holds a world from a newer build, so the one running here is not it: never upload it over that world
  if (holdsNewerSave(slot)) return false;
  if (pendingSyncTimer) {
    clearTimeout(pendingSyncTimer);
    pendingSyncTimer = null;
    pendingSyncArgs = null;
  }
  const savedAt = Date.now();
  const updated_at = new Date(savedAt).toISOString();
  const save = { ...game.serialize(), savedAt, preferences: extractPreferences(settings) };
  const stats = summarise(game);
  const fullStats = summariseAccomplishments(game);
  say('Saving to the cloud…');
  const saved = await attempt('Saving to the cloud', (c) =>
    c.from('saves').upsert({ user_id: cloud.userId, slot, data: save, day: stats.day, level: stats.level, updated_at }, { onConflict: 'user_id,slot' }));
  if (!saved) return false;
  writeSave(game, slot, savedAt);
  await upsertPlayerProgress(slot, fullStats, stats, updated_at);
  cloud.lastSync = new Date(savedAt);
  say('Saved to the cloud at ' + cloud.lastSync.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  return true;
}

let legacyPlayersSchema = false;

/**
 * Upserts the player's World Leaderboard row into `public.players`, falling back gracefully
 * to the original 8-column `schema.sql` payload if `supabase/leaderboard.sql` has not been applied yet.
 *
 * How: Attempts an upsert with `fullStats` unless a prior call already detected missing columns
 * (`42703` / `PGRST204`), in which case it writes `legacyStats` so cloud saves never fail.
 * Why: Lets the frontend ship immediately without breaking Supabase projects that have not yet run
 * the additive `supabase/leaderboard.sql` migration.
 * Benefits:
 * - Zero downtime or failed cloud saves across schema rollouts.
 * - Automatically sends full accomplishment metrics as soon as the migration is applied.
 *
 * @param {number} slot - World slot (1–3).
 * @param {Object} fullStats - Full payload from `summariseAccomplishments(game)`.
 * @param {Object} legacyStats - Core payload from `summarise(game)`.
 * @param {string} updated_at - ISO timestamp matching `public.saves.updated_at`.
 * @returns {Promise<boolean>} True if the progress upsert succeeded.
 */
async function upsertPlayerProgress(slot, fullStats, legacyStats, updated_at) {
  const client = await connect();
  if (!client) return false;
  if (!legacyPlayersSchema) {
    const { error } = await client
      .from('players')
      .upsert({ user_id: cloud.userId, slot, ...fullStats, updated_at }, { onConflict: 'user_id,slot' });
    if (!error) return true;
    const missingColumn = error.code === '42703' || error.code === 'PGRST204' || /column|schema cache/i.test(error.message ?? '');
    if (!missingColumn) {
      say(`Recording progress failed: ${error.message ?? error}`);
      return false;
    }
    legacyPlayersSchema = true;
  }
  const res = await attempt('Recording progress', (c) =>
    c.from('players').upsert({ user_id: cloud.userId, slot, ...legacyStats, updated_at }, { onConflict: 'user_id,slot' }));
  return !!res;
}

// The plain `players` read comes back in pages: one request returns 1000 rows at most.
const LEGACY_PAGE = 1000;
const LEGACY_ROWS_MAX = 3000;

/**
 * Fetches global World Leaderboard accomplishment entries from Supabase.
 *
 * How: Calls `public.get_world_leaderboard(p_limit, p_category)` RPC when cloud is enabled.
 * If the RPC is not yet installed (`PGRST202`), transparently falls back to reading `public.players`
 * directly (which `schema.sql` already opens for public leaderboard reads) and normalizes every row
 * via `normalizeCloudRow()`.
 * Why: Powers real-time cross-player rankings without interrupting gameplay or mutating `cloud.status`
 * on transient read failures.
 * Benefits:
 * - Works out of the box with both `leaderboard.sql` (usernames + full stats) and legacy `schema.sql`.
 * - Returns explicit mode metadata (`'rpc' | 'legacy' | 'offline' | 'error'`) for clear UI badges.
 * - Asks for every player by default (the RPC caps one read at 1000), so the board is not a top 50.
 *
 * @param {{ category?: string, limit?: number }} [options={}]
 * @returns {Promise<{ mode: 'rpc'|'legacy'|'offline'|'error', rows: Array<Object>, error: string|null }>}
 */
export async function fetchLeaderboard({ category = 'overall', limit = 1000 } = {}) {
  if (!cloud.enabled) return { mode: 'offline', rows: [], error: null };
  const client = await connect();
  if (!client) return { mode: 'error', rows: [], error: cloud.status || 'Could not reach cloud.' };

  try {
    const { data, error } = await client.rpc('get_world_leaderboard', {
      p_limit: limit,
      p_category: category,
    });
    if (!error && Array.isArray(data)) {
      return {
        mode: 'rpc',
        rows: data.map((r) => normalizeCloudRow(r, cloud.userId)),
        error: null,
      };
    }
    const missingRpc = error && (error.code === 'PGRST202' || /could not find the function/i.test(error.message ?? ''));
    if (!missingRpc && error) {
      return { mode: 'error', rows: [], error: error.message ?? 'Could not load leaderboard.' };
    }
  } catch (err) {
    // Fall through to legacy players table read if RPC threw unexpectedly
    if (!/function|PGRST202/i.test(String(err?.message ?? ''))) {
      return { mode: 'error', rows: [], error: err?.message ?? 'Could not load leaderboard.' };
    }
  }

  try {
    // Every world row, a page at a time: a player has up to three, and the board keeps the best one.
    const want = Math.max(1, Math.min(limit * 3, LEGACY_ROWS_MAX));
    const data = [];
    while (data.length < want) {
      const { data: page, error } = await client
        .from('players')
        .select('user_id, slot, seed, day, level, difficulty, goals_done, keepers_found, keepers_restored, finished, updated_at')
        .order('level', { ascending: false })
        .order('keepers_restored', { ascending: false })
        .order('day', { ascending: false })
        .order('user_id', { ascending: true })
        .order('slot', { ascending: true })
        .range(data.length, Math.min(data.length + LEGACY_PAGE, want) - 1);
      if (error) return { mode: 'error', rows: [], error: error.message ?? 'Could not load leaderboard.' };
      data.push(...(page ?? []));
      if (!page || page.length < LEGACY_PAGE) break;
    }
    return {
      mode: 'legacy',
      rows: data.map((r) => normalizeCloudRow(r, cloud.userId)),
      error: null,
    };
  } catch (err) {
    return { mode: 'error', rows: [], error: err?.message ?? 'Could not load leaderboard.' };
  }
}

/**
 * Schedules a debounced cloud database sync after rapid arrangement edits (skill bar slots,
 * title equips/reorders, Equip All, or preference toggles).
 *
 * How: Resets an internal timer (`delayMs`, default 800 ms) so rapid multi-click edits coalesce
 * into a single Supabase upsert while keeping the local save instantaneous.
 * Why: Avoids waiting up to 3 minutes for the periodic autosave while also preventing rate-limit
 * bursts when dragging multiple skill slots or clicking title arrows.
 * Benefits:
 * - Near-instant DB persistence (~0.8 s after last edit) so switching devices always sees changes.
 * - Minimal database write volume even during heavy loadout tinkering.
 *
 * @param {Object} game - Live `Game` instance.
 * @param {number} slot - World slot (1–3).
 * @param {number} [delayMs=800] - Debounce window in milliseconds.
 */
export function scheduleCloudSync(game, slot, delayMs = 800) {
  if (!cloud.enabled || cloud.hold) return;
  pendingSyncArgs = { game, slot };
  if (pendingSyncTimer) clearTimeout(pendingSyncTimer);
  pendingSyncTimer = setTimeout(() => {
    const args = pendingSyncArgs;
    pendingSyncTimer = null;
    pendingSyncArgs = null;
    if (args) syncWorld(args.game, args.slot, true);
  }, delayMs);
}

/**
 * Immediately flushes any queued debounced cloud sync (e.g. on pause, tab hide, or page exit).
 *
 * How: Clears the pending timer and invokes `syncWorld` synchronously if an edit was queued.
 * Why: Ensures that rearranging skill slots or titles and immediately closing the browser tab
 * still persists the new arrangement to Supabase before the session ends.
 * Benefits:
 * - Eliminates the race window between clicking "Equip All" / assigning a skill and switching devices.
 *
 * @returns {Promise<boolean>} Resolves true if a pending sync was flushed and succeeded.
 */
export function flushCloudSync() {
  if (!pendingSyncArgs) return Promise.resolve(false);
  const args = pendingSyncArgs;
  if (pendingSyncTimer) {
    clearTimeout(pendingSyncTimer);
    pendingSyncTimer = null;
  }
  pendingSyncArgs = null;
  return syncWorld(args.game, args.slot, true);
}

/**
 * Fetches the stored copy of a single world slot from Supabase for the active account/guest.
 *
 * How: Queries `public.saves` filtered by `user_id` and `slot` with `.maybeSingle()`.
 * Why: Used by manual cloud download and conflict checks.
 * Benefits:
 * - Explicitly targets the `(user_id, slot)` primary key for fast lookups.
 *
 * @param {number} slot - World slot (1–3).
 * @returns {Promise<{ data: Object, day: number, level: number, updated_at: string }|null>}
 */
export async function fetchWorld(slot) {
  const row = await attempt('Loading from the cloud', (c) =>
    c.from('saves').select('data, day, level, updated_at').eq('user_id', cloud.userId).eq('slot', slot).maybeSingle());
  return row && row !== true ? row : null;
}

/**
 * Fetches all saved world slots (1–3) for the signed-in account/guest from Supabase.
 *
 * How: Queries `public.saves` for `user_id = cloud.userId` ordered by `slot` ascending.
 * Why: Enables cross-device login and startup auto-sync to synchronize all three world slots at
 * once rather than only inspecting slot 1.
 * Benefits:
 * - Logging in on a phone or second PC immediately populates all worlds, skill bars, and titles.
 *
 * @returns {Promise<Array<{ slot: number, data: Object, day: number, level: number, updated_at: string }>>}
 */
export async function fetchAllWorlds() {
  const rows = await attempt('Loading worlds from the cloud', (c) =>
    c.from('saves').select('slot, data, day, level, updated_at').eq('user_id', cloud.userId).order('slot', { ascending: true }));
  return Array.isArray(rows) ? rows : [];
}

/**
 * Deletes a single world slot from Supabase `public.saves` for the signed-in account.
 *
 * How: Executes a delete on `public.saves` filtered by `(user_id, slot)` when cloud is enabled
 * and an invited account is active, and cancels any queued sync targeting that same slot.
 * Why: Deleting a world locally in Load World previously left its cloud row intact, causing
 * `reconcile()` to immediately re-download the deleted world on reload.
 * Benefits:
 * - Deleting a world in Load World stays deleted across reloads and devices.
 *
 * @param {number} slot - World slot (1–3).
 * @returns {Promise<boolean>} True if deleted (or cloud is disabled / not signed in).
 */
export async function deleteWorld(slot) {
  if (pendingSyncArgs?.slot === slot) {
    if (pendingSyncTimer) {
      clearTimeout(pendingSyncTimer);
      pendingSyncTimer = null;
    }
    pendingSyncArgs = null;
  }
  if (!cloud.enabled || !cloud.userId || !cloud.account || !cloud.invited) return true;
  const res = await attempt('Deleting from the cloud', (c) =>
    c.from('saves').delete().eq('user_id', cloud.userId).eq('slot', slot));
  return res !== null;
}

// Add a line to the milestone log.
export function logEvent(type, detail = {}, slot = 1) {
  if (!cloud.enabled) return;
  attempt('Logging', (c) => c.from('events').insert({ user_id: cloud.userId, slot, type, detail }));
}

/**
 * Initiates the Supabase connection early and returns a promise resolving to the connected client
 * (or `null` when cloud is disabled or unreachable).
 *
 * How: Calls `connect()` immediately when `cloud.enabled` is true.
 * Why: Allows `main.js` to await initial session adoption and trigger cross-device auto-sync as
 * soon as an already-signed-in account connects.
 * Benefits:
 * - Returning sessions on secondary devices auto-sync seamlessly without needing to log out and back in.
 *
 * @returns {Promise<Object|null>}
 */
export function startCloud() {
  return cloud.enabled ? connect() : Promise.resolve(null);
}
