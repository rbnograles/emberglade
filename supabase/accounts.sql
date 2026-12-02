-- Emberglade accounts: a name and a password, kept in this project. No email is ever sent or asked for.
-- Run this once, after schema.sql: SQL Editor -> New query -> paste -> Run. It is safe to run again.
-- Guest sign-in must be on (Authentication -> Sign In / Providers -> Anonymous sign-ins), as schema.sql asks.
--
-- How it works. Every browser already signs in as an anonymous guest and owns its own rows. An account
-- is a name and a password hash that belong to the guest who registered it (its owner). Logging in on
-- another device records that this device's guest is now acting for that owner, and the access rules
-- below let it read and write the owner's rows. Passwords are stored only as bcrypt hashes.
--
-- Do not delete the anonymous users who own accounts (Authentication -> Users): their worlds go with them.
--
-- A player who forgets their password cannot reset it themselves (there is no email to send a link to).
-- You can set a new one for them here in the SQL Editor:
--   select public.admin_reset_password('TheirName', 'a new password');

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  username text not null check (username ~ '^[A-Za-z0-9_]{3,20}$'),
  pass_hash text not null,
  owner_id uuid not null unique references auth.users (id) on delete cascade,
  failed smallint not null default 0, -- wrong passwords in a row
  locked_until timestamptz, -- no log-ins before this, after too many wrong passwords
  created_at timestamptz not null default now()
);
-- names are unique whatever their capitals: "Wren" and "wren" are the same player
create unique index if not exists accounts_username on public.accounts (lower(username));

-- which account each signed-in browser is acting for
create table if not exists public.account_sessions (
  auth_id uuid primary key references auth.users (id) on delete cascade,
  account_id uuid not null references public.accounts (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Nobody reads or writes these two tables directly: only the functions below touch them.
alter table public.accounts enable row level security;
alter table public.account_sessions enable row level security;
revoke all on public.accounts, public.account_sessions from anon, authenticated;

-- Invite codes. Each one lets exactly one account in. Make them with `npm run invites -- 10` (it needs
-- SUPABASE_SERVICE_ROLE_KEY in .env.local), or here in the SQL Editor:
--   select * from public.admin_make_invites(10);
-- which gives codes like 3F9A-0C2B-77D1-A4E0-91BC. Copy them out then: hand one to each player.
-- A code is claimed by the first account that uses it: signing up, or any older account (a name or an email
-- one) the next time it opens the game. After that nobody else can use it, and its account never needs it again.
-- Until an account has a code, the database lets it read and write nothing, and guests without an account
-- get nothing either: there is no way around the code from the browser.
--   select code, a.username, used_at from public.invite_codes i left join public.accounts a on a.id = i.used_by;
--
-- Why a code cannot be made up or worked out from the game: the last part of every code is a signature
-- (HMAC-SHA256) made with a secret key that lives only in this database, in the private schema, which the
-- game's connection cannot reach. The game only sends what the player typed; all checking happens here.
-- Codes typed into the table by hand have no signature and are refused, so always use admin_make_invites.
create table if not exists public.invite_codes (
  code text primary key check (code ~ '^[A-Za-z0-9]{4,20}$'),
  used_by uuid unique references public.accounts (id) on delete set null,
  used_at timestamptz, -- stays set even if the account is deleted, so a code is never handed out twice
  created_at timestamptz not null default now()
);
alter table public.invite_codes add column if not exists used_by uuid unique references public.accounts (id) on delete set null;
alter table public.invite_codes add column if not exists used_at timestamptz;
-- whose worlds the code unlocks: the account's owner, or the user of an email account (which has no accounts row)
alter table public.invite_codes add column if not exists owner_id uuid unique references auth.users (id) on delete set null;
update public.invite_codes i set owner_id = a.owner_id from public.accounts a where a.id = i.used_by and i.owner_id is null;
-- nobody reads the codes from the game: they are only checked and claimed by the functions below
alter table public.invite_codes enable row level security;
drop policy if exists "invite codes are readable" on public.invite_codes;
drop policy if exists "invite codes are managed by owner" on public.invite_codes;
revoke all on public.invite_codes from anon, authenticated;

-- The signing key: made once, at random, the first time this runs. The API only serves the public schema,
-- and no game role may use this one.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.invite_key (
  id boolean primary key default true check (id),
  secret bytea not null default extensions.gen_random_bytes(32)
);
insert into private.invite_key default values on conflict do nothing;
revoke all on private.invite_key from public, anon, authenticated;

-- What the player typed, as stored: capitals and digits only, so dashes, spaces and lower case do not matter.
create or replace function private.invite_normal(p_code text) returns text
language sql immutable set search_path = '' as $$
  select upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
$$;

-- The 8-character signature of a 12-character code body.
create or replace function private.invite_signature(p_body text) returns text
language sql stable security definer set search_path = '' as $$
  select upper(encode(substring(extensions.hmac(convert_to('emberglade-invite:' || p_body, 'UTF8'), k.secret, 'sha256') from 1 for 4), 'hex'))
  from private.invite_key k;
$$;

-- The stored form of a typed code when its signature is right, otherwise null.
create or replace function private.invite_checked(p_code text) returns text
language sql stable security definer set search_path = '' as $$
  select case when n ~ '^[0-9A-F]{20}$' and right(n, 8) = private.invite_signature(left(n, 12)) then n end
  from (select private.invite_normal(p_code) as n) x;
$$;

-- Is this a real code nobody has used yet?
create or replace function private.invite_open(p_code text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.invite_codes where code = private.invite_checked(p_code) and used_at is null);
$$;

-- Claim a code for an owner (and their named account, if they have one). False when the code is made up,
-- unknown, or someone already has it. The row lock means two players typing the same code at once cannot both get it.
drop function if exists public.claim_invite_code(text, uuid);
create or replace function public.claim_invite_code(p_code text, p_owner uuid, p_account uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  found_code text;
begin
  select code into found_code from public.invite_codes
  where code = private.invite_checked(p_code) and used_at is null
  for update;
  if not found then return false; end if;
  update public.invite_codes set owner_id = p_owner, used_by = p_account, used_at = now() where code = found_code;
  return true;
end;
$$;

-- Whose account this session is in: the named account it is logged in to, or its own user when that is an
-- email account. Null for a plain guest.
create or replace function private.session_owner() returns uuid
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select a.owner_id from public.account_sessions s join public.accounts a on a.id = s.account_id where s.auth_id = auth.uid()),
    (select u.id from auth.users u where u.id = auth.uid() and not coalesce(u.is_anonymous, false))
  );
$$;

create or replace function private.has_invite(p_owner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_owner is not null and exists (select 1 from public.invite_codes where owner_id = p_owner);
$$;

-- Whose rows this session may use: its account's owner, once that account has an invite code. Otherwise
-- nobody's, so a guest, or an account that has not given a code, can neither load nor save anything.
create or replace function public.acting_as() returns uuid
language sql stable security definer set search_path = '' as $$
  select o from (select private.session_owner() as o) x where private.has_invite(o);
$$;

-- What the game asks on opening: 'invited', 'needs_code' (an account with no code yet) or 'no_account'.
create or replace function public.invite_status() returns text
language sql stable security definer set search_path = '' as $$
  select case when o is null then 'no_account' when private.has_invite(o) then 'invited' else 'needs_code' end
  from (select private.session_owner() as o) x;
$$;

-- An account already signed in (a name or an email one) gives its code here.
create or replace function public.claim_my_invite(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  owner uuid := private.session_owner();
begin
  if owner is null then return jsonb_build_object('ok', false, 'message', 'Log in first.'); end if;
  if private.has_invite(owner) then return jsonb_build_object('ok', true); end if;
  if not public.claim_invite_code(p_code, owner, (select id from public.accounts where owner_id = owner)) then
    return jsonb_build_object('ok', false, 'message', 'That invite code is not valid or has been used up.');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- For you, in the SQL Editor only: make new codes (1 to 500 at a time).
create or replace function public.admin_make_invites(p_count int default 1) returns setof text
language plpgsql security definer set search_path = '' as $$
declare
  body text;
  made text;
begin
  if p_count is null or p_count < 1 or p_count > 500 then raise exception 'Make 1 to 500 codes at a time.'; end if;
  for i in 1..p_count loop
    body := upper(encode(extensions.gen_random_bytes(6), 'hex'));
    made := body || private.invite_signature(body);
    insert into public.invite_codes (code) values (made) on conflict do nothing;
    if found then
      return next substr(made, 1, 4) || '-' || substr(made, 5, 4) || '-' || substr(made, 9, 4) || '-' || substr(made, 13, 4) || '-' || substr(made, 17, 4);
    end if;
  end loop;
end;
$$;
revoke execute on all functions in schema private from public, anon, authenticated;
drop function if exists public.consume_invite_code(text);
-- the versions from before invite codes, so running this again leaves only the new ones
drop function if exists public.register_account(text, text);
drop function if exists public.login_account(text, text);

-- Make an account for the guest now signed in. Their guest worlds become the account's worlds.
create or replace function public.register_account(p_name text, p_pass text, p_invite_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  acc public.accounts;
begin
  if me is null then return jsonb_build_object('ok', false, 'message', 'Not connected.'); end if;
  p_name := btrim(coalesce(p_name, ''));
  if p_name !~ '^[A-Za-z0-9_]{3,20}$' then
    return jsonb_build_object('ok', false, 'message', 'A name is 3 to 20 letters, numbers or underscores.');
  end if;
  if p_pass is null or length(p_pass) < 8 or length(p_pass) > 72 then
    return jsonb_build_object('ok', false, 'message', 'A password is 8 to 72 characters.');
  end if;
  if not private.invite_open(p_invite_code) then
    return jsonb_build_object('ok', false, 'message', 'An invite code is needed, and that one is not valid or is already used.');
  end if;
  if exists (select 1 from public.account_sessions where auth_id = me) or exists (select 1 from public.accounts where owner_id = me) then
    return jsonb_build_object('ok', false, 'message', 'This device is already signed in to an account. Sign out first.');
  end if;
  if exists (select 1 from public.accounts where lower(username) = lower(p_name)) then
    return jsonb_build_object('ok', false, 'message', 'That name is taken.');
  end if;
  begin
    insert into public.accounts (username, pass_hash, owner_id)
    values (p_name, extensions.crypt(p_pass, extensions.gen_salt('bf', 10)), me)
    returning * into acc;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'message', 'That name is taken.');
  end;
  if not public.claim_invite_code(p_invite_code, me, acc.id) then
    raise exception 'That invite code was just used by someone else.'; -- undoes the account made above
  end if;
  insert into public.account_sessions (auth_id, account_id) values (me, acc.id);
  return jsonb_build_object('ok', true, 'username', acc.username, 'user_id', acc.owner_id);
end;
$$;

-- Log this device in to an account. Eight wrong passwords in a row lock the account for ten minutes.
-- A wrong name and a wrong password give the same answer, so names cannot be fished for.
create or replace function public.login_account(p_name text, p_pass text, p_invite_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  acc public.accounts;
  wrong constant jsonb := jsonb_build_object('ok', false, 'message', 'Wrong name or password.');
begin
  if me is null then return jsonb_build_object('ok', false, 'message', 'Not connected.'); end if;
  select * into acc from public.accounts where lower(username) = lower(btrim(coalesce(p_name, '')));
  if not found then
    perform extensions.crypt(coalesce(p_pass, ''), extensions.gen_salt('bf', 10)); -- take as long as a real check would
    return wrong;
  end if;
  if acc.locked_until is not null and acc.locked_until > now() then
    return jsonb_build_object('ok', false, 'message', 'Too many wrong passwords. Try again in a few minutes.');
  end if;
  if p_pass is not null and acc.pass_hash = extensions.crypt(p_pass, acc.pass_hash) then
    update public.accounts set failed = 0, locked_until = null where id = acc.id;
    -- an account from before invite codes claims one on its first log-in; after that it never needs one
    if not private.has_invite(acc.owner_id)
      and not public.claim_invite_code(p_invite_code, acc.owner_id, acc.id) then
      return jsonb_build_object('ok', false, 'message', 'An invite code is needed, and that one is not valid or is already used.');
    end if;
    insert into public.account_sessions (auth_id, account_id) values (me, acc.id)
    on conflict (auth_id) do update set account_id = excluded.account_id, created_at = now();
    return jsonb_build_object('ok', true, 'username', acc.username, 'user_id', acc.owner_id);
  end if;
  update public.accounts
  set failed = case when failed + 1 >= 8 then 0 else failed + 1 end,
      locked_until = case when failed + 1 >= 8 then now() + interval '10 minutes' else null end
  where id = acc.id;
  return wrong;
end;
$$;

-- The account this session is logged in to ({ username, user_id }), or null for a plain guest.
create or replace function public.account_whoami() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('username', a.username, 'user_id', a.owner_id)
  from public.account_sessions s join public.accounts a on a.id = s.account_id
  where s.auth_id = auth.uid();
$$;

-- Stop acting for the account. The game also ends the guest session itself, so the device starts afresh.
create or replace function public.logout_account() returns void
language sql security definer set search_path = '' as $$
  delete from public.account_sessions where auth_id = auth.uid();
$$;

-- For you, in the SQL Editor only: give a player a new password. Their other devices are signed out.
create or replace function public.admin_reset_password(p_name text, p_pass text) returns text
language plpgsql set search_path = '' as $$
declare
  acc public.accounts;
begin
  if p_pass is null or length(p_pass) < 8 or length(p_pass) > 72 then return 'A password is 8 to 72 characters.'; end if;
  select * into acc from public.accounts where lower(username) = lower(btrim(coalesce(p_name, '')));
  if not found then return 'No account has that name.'; end if;
  update public.accounts set pass_hash = extensions.crypt(p_pass, extensions.gen_salt('bf', 10)), failed = 0, locked_until = null where id = acc.id;
  delete from public.account_sessions where account_id = acc.id and auth_id <> acc.owner_id;
  return 'Password changed for ' || acc.username || '.';
end;
$$;

-- Players call the account functions through the game; nobody but you may call the admin one.
revoke execute on function public.acting_as(), public.register_account(text, text, text), public.login_account(text, text, text),
  public.account_whoami(), public.logout_account() from public, anon;
grant execute on function public.acting_as(), public.register_account(text, text, text), public.login_account(text, text, text),
  public.account_whoami(), public.logout_account(), public.invite_status(), public.claim_my_invite(text) to authenticated;
revoke execute on function public.invite_status(), public.claim_my_invite(text) from public, anon;
-- only the account functions claim codes: the game cannot call this one directly
revoke execute on function public.claim_invite_code(text, uuid, uuid), public.admin_make_invites(int) from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
-- the service key (never in the game, only in scripts/make-invites.mjs on your computer) may make codes
grant execute on function public.admin_make_invites(int) to service_role;
revoke execute on function public.admin_reset_password(text, text) from public, anon, authenticated;

-- The access rules of schema.sql again, now by who the session is acting for rather than who it is.
drop policy if exists "own saves" on public.saves;
create policy "own saves" on public.saves for all to authenticated
  using ((select public.acting_as()) = user_id) with check ((select public.acting_as()) = user_id);

drop policy if exists "write own progress" on public.players;
create policy "write own progress" on public.players for insert to authenticated with check ((select public.acting_as()) = user_id);
drop policy if exists "update own progress" on public.players;
create policy "update own progress" on public.players for update to authenticated
  using ((select public.acting_as()) = user_id) with check ((select public.acting_as()) = user_id);

drop policy if exists "own events" on public.events;
create policy "own events" on public.events for select to authenticated using ((select public.acting_as()) = user_id);
drop policy if exists "log own events" on public.events;
create policy "log own events" on public.events for insert to authenticated with check ((select public.acting_as()) = user_id);
