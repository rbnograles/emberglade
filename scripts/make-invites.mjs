// Make Emberglade invite codes and save them in the database.
//
//   npm run invites            one new code
//   npm run invites -- 10      ten new codes (1 to 500)
//   npm run invites -- --list  every code, and who has used it
//
// Needs two lines in .env.local (that file is never committed):
//   VITE_SUPABASE_URL=...            already there for the game
//   SUPABASE_SERVICE_ROLE_KEY=...    Supabase dashboard -> Project Settings -> API Keys -> service_role / secret key
// The service key can do anything in the project, so it lives only here. It has no VITE_ in front of its
// name, which keeps Vite from ever putting it in the game. The codes are signed inside the database with a
// key that never leaves it (see supabase/accounts.sql), so this script only asks for them.
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

function readEnv(file) {
  try {
    return Object.fromEntries(readFileSync(file, 'utf8').split(/\r?\n/)
      .map((line) => line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/))
      .filter(Boolean)
      .map(([, key, value]) => [key, value.replace(/^(['"])(.*)\1$/, '$2')]));
  } catch {
    return {};
  }
}

const env = { ...readEnv('.env'), ...readEnv('.env.local'), ...process.env };
const url = env.VITE_SUPABASE_URL || env.SUPABASE_URL;
const key = env.SUPABASE_SERVICE_ROLE_KEY;
const stop = (message) => {
  console.error(message);
  process.exit(1);
};
if (!url) stop('VITE_SUPABASE_URL is missing from .env.local.');
if (!key) stop('SUPABASE_SERVICE_ROLE_KEY is missing from .env.local.\nSupabase dashboard -> Project Settings -> API Keys: copy the service_role (secret) key into .env.local as\n  SUPABASE_SERVICE_ROLE_KEY=...');
if (key === env.VITE_SUPABASE_ANON_KEY || key.startsWith('sb_publishable_')) stop('SUPABASE_SERVICE_ROLE_KEY holds the public (anon) key. It needs the service_role (secret) key.');

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const arg = process.argv[2];

if (arg === '--list') {
  const { data, error } = await db.from('invite_codes').select('code, used_at, created_at, owner_id, accounts(username)').order('created_at');
  if (error) stop('Could not list the codes: ' + error.message);
  const nice = (c) => c.match(/.{1,4}/g).join('-');
  const whom = (row) => row.accounts?.username ?? (row.owner_id ? 'an email account (' + row.owner_id.slice(0, 8) + ')' : '(deleted account)');
  for (const row of data) console.log(nice(row.code), row.used_at ? `used by ${whom(row)} on ${new Date(row.used_at).toLocaleString()}` : 'unused');
  console.log(`${data.filter((r) => !r.used_at).length} unused of ${data.length}`);
} else {
  const count = arg === undefined ? 1 : Number(arg);
  if (!Number.isInteger(count) || count < 1 || count > 500) stop('Give a number of codes from 1 to 500, or --list.');
  const { data, error } = await db.rpc('admin_make_invites', { p_count: count });
  if (error) {
    const missing = error.code === 'PGRST202' || /could not find the function|permission denied/i.test(error.message ?? '');
    stop(missing ? 'The database cannot make codes yet: run supabase/accounts.sql again in the Supabase SQL Editor.\n(' + error.message + ')' : 'Could not make codes: ' + error.message);
  }
  console.log(data.join('\n'));
  console.log(`${data.length} new code${data.length === 1 ? '' : 's'} saved. Each one lets one account in.`);
}
