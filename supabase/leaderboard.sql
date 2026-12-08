-- Emberglade World Leaderboard of Accomplishments.
-- Run this once in your Supabase project after schema.sql and accounts.sql:
--   SQL Editor -> New query -> paste -> Run.
-- Safe to run more than once (all statements are idempotent).
--
-- How it works:
--   1. Extends public.players with rich accomplishment columns (Guild rank, Twelve seals,
--      Unmade Titan binding, dungeons cleared, fortresses liberated, quests, bosses,
--      Colosseum record, titles, exploration, building/crafting, badges, and total score).
--   2. Copies each character's name and class out of its cloud save, so worlds saved before this
--      file was run show a name at once (the game fills the other new columns on the next save).
--   3. Adds a read-only SECURITY DEFINER function public.get_world_leaderboard(p_limit, p_category)
--      that joins public.players with public.accounts to return public usernames only (never
--      password hashes, lock fields or emails) and picks each player's highest-ranking world per
--      category. It lists every player: an account that has no cloud world yet is in the list too
--      (has_world = false), and a guest who is not in an account is marked (is_guest = true).

alter table public.players add column if not exists character_name text;
alter table public.players add column if not exists character_class text;
alter table public.players add column if not exists guild_rank text not null default 'F';
alter table public.players add column if not exists titles_unlocked integer not null default 0;
alter table public.players add column if not exists display_title text;
alter table public.players add column if not exists seals_taken integer not null default 0;
alter table public.players add column if not exists titan_bound boolean not null default false;
alter table public.players add column if not exists prologue_done boolean not null default false;
alter table public.players add column if not exists dungeons_cleared integer not null default 0;
alter table public.players add column if not exists fortresses_liberated integer not null default 0;
alter table public.players add column if not exists quests_done integer not null default 0;
alter table public.players add column if not exists monsters_slain integer not null default 0;
alter table public.players add column if not exists bosses_slain integer not null default 0;
alter table public.players add column if not exists mercenaries_beaten integer not null default 0;
alter table public.players add column if not exists colosseum_wins integer not null default 0;
alter table public.players add column if not exists colosseum_rank integer not null default 0;
alter table public.players add column if not exists regions_discovered integer not null default 0;
alter table public.players add column if not exists items_built integer not null default 0;
alter table public.players add column if not exists items_crafted integer not null default 0;
alter table public.players add column if not exists score integer not null default 0;
alter table public.players add column if not exists badges jsonb not null default '[]'::jsonb;

create index if not exists players_score_idx on public.players (score desc, level desc, updated_at desc);

-- Names for worlds that were saved before this file was run. A row the game has already named is
-- left as it is.
update public.players p
set
  character_name = left(btrim(s.data -> 'character' ->> 'name'), 40),
  character_class = coalesce(p.character_class, s.data -> 'character' ->> 'cls')
from public.saves s
where s.user_id = p.user_id
  and s.slot = p.slot
  and p.character_name is null
  and nullif(btrim(s.data -> 'character' ->> 'name'), '') is not null;

-- Public read-only world leaderboard query.
-- Lists every player once: each account's strongest world for the chosen category, with the account's
-- public username attached without opening direct select access to public.accounts. An account with
-- no cloud world yet comes last, at level 1.
-- The columns it returns changed, so the old function is dropped first.
drop function if exists public.get_world_leaderboard(integer, text);

create or replace function public.get_world_leaderboard(
  p_limit integer default 500,
  p_category text default 'overall'
)
returns table (
  user_id uuid,
  slot smallint,
  username text,
  character_name text,
  character_class text,
  display_title text,
  difficulty text,
  seed bigint,
  day integer,
  level integer,
  guild_rank text,
  goals_done integer,
  keepers_found integer,
  keepers_restored integer,
  finished boolean,
  seals_taken integer,
  titan_bound boolean,
  prologue_done boolean,
  dungeons_cleared integer,
  fortresses_liberated integer,
  quests_done integer,
  monsters_slain integer,
  bosses_slain integer,
  mercenaries_beaten integer,
  colosseum_wins integer,
  colosseum_rank integer,
  titles_unlocked integer,
  regions_discovered integer,
  items_built integer,
  items_crafted integer,
  score integer,
  badges jsonb,
  updated_at timestamptz,
  is_guest boolean,
  has_world boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with people as (
    select p.user_id as person from public.players p
    union
    select a.owner_id as person from public.accounts a
  ),
  scored as (
    select
      p.*,
      case coalesce(p_category, 'overall')
        when 'level' then p.level
        when 'bosses' then (case when p.titan_bound then 1000 else 0 end) + p.seals_taken * 50 + p.keepers_restored * 30 + p.bosses_slain
        when 'dungeons' then p.dungeons_cleared * 2 + p.fortresses_liberated
        when 'quests' then coalesce(array_position(array['F','E','D','C','B','A','S','SS','SSS','EX'], p.guild_rank), 1) * 100 - 100 + p.quests_done + p.goals_done
        when 'combat' then p.monsters_slain + p.mercenaries_beaten * 25 + p.colosseum_wins * 20 + p.colosseum_rank * 40
        when 'builder' then p.items_built + p.items_crafted + p.titles_unlocked * 15
        when 'explorer' then p.regions_discovered * 20 + p.keepers_found * 15 + p.day
        else p.score
      end as metric_val
    from public.players p
  ),
  best as (
    select
      s.*,
      row_number() over (
        partition by s.user_id
        order by s.metric_val desc, s.score desc, s.level desc, s.day desc, s.updated_at desc
      ) as user_rn
    from scored s
  )
  select
    pe.person,
    coalesce(b.slot, 1)::smallint,
    a.username,
    b.character_name,
    b.character_class,
    b.display_title,
    b.difficulty,
    b.seed,
    coalesce(b.day, 1),
    coalesce(b.level, 1),
    coalesce(b.guild_rank, 'F'),
    coalesce(b.goals_done, 0),
    coalesce(b.keepers_found, 0),
    coalesce(b.keepers_restored, 0),
    coalesce(b.finished, false),
    coalesce(b.seals_taken, 0),
    coalesce(b.titan_bound, false),
    coalesce(b.prologue_done, false),
    coalesce(b.dungeons_cleared, 0),
    coalesce(b.fortresses_liberated, 0),
    coalesce(b.quests_done, 0),
    coalesce(b.monsters_slain, 0),
    coalesce(b.bosses_slain, 0),
    coalesce(b.mercenaries_beaten, 0),
    coalesce(b.colosseum_wins, 0),
    coalesce(b.colosseum_rank, 0),
    coalesce(b.titles_unlocked, 0),
    coalesce(b.regions_discovered, 0),
    coalesce(b.items_built, 0),
    coalesce(b.items_crafted, 0),
    coalesce(b.score, 0),
    coalesce(b.badges, '[]'::jsonb),
    coalesce(b.updated_at, a.created_at),
    (a.owner_id is null and coalesce(u.is_anonymous, false)),
    (b.user_id is not null)
  from people pe
  left join best b on b.user_id = pe.person and b.user_rn = 1
  left join public.accounts a on a.owner_id = pe.person
  left join auth.users u on u.id = pe.person
  order by
    (b.user_id is not null) desc,
    b.metric_val desc nulls last,
    b.score desc nulls last,
    b.level desc nulls last,
    b.day desc nulls last,
    coalesce(b.updated_at, a.created_at) desc nulls last
  limit greatest(1, least(coalesce(p_limit, 500), 1000));
$$;

grant execute on function public.get_world_leaderboard(integer, text) to anon, authenticated;

-- Tell the API about the new function now, so the game finds it without a wait.
notify pgrst, 'reload schema';
