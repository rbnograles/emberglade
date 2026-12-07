-- Emberglade World Leaderboard of Accomplishments.
-- Run this once in your Supabase project after schema.sql and accounts.sql:
--   SQL Editor -> New query -> paste -> Run.
-- Safe to run more than once (all statements are idempotent).
--
-- How it works:
--   1. Extends public.players with rich accomplishment columns (Guild rank, Twelve seals,
--      Unmade Titan binding, dungeons cleared, fortresses liberated, quests, bosses,
--      Colosseum record, titles, exploration, building/crafting, badges, and total score).
--   2. Adds a read-only SECURITY DEFINER function public.get_world_leaderboard(p_limit, p_category)
--      that joins public.players with public.accounts to return public usernames only (never
--      password hashes or lock fields) and picks each player's highest-ranking world per category.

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

-- Public read-only world leaderboard query.
-- Deduplicates to each account's strongest world for the chosen category and safely attaches the
-- account's public username without opening direct select access to public.accounts.
create or replace function public.get_world_leaderboard(
  p_limit integer default 50,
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
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  with ranked as (
    select
      p.user_id,
      p.slot,
      a.username,
      p.character_name,
      p.character_class,
      p.display_title,
      p.difficulty,
      p.seed,
      p.day,
      p.level,
      p.guild_rank,
      p.goals_done,
      p.keepers_found,
      p.keepers_restored,
      p.finished,
      p.seals_taken,
      p.titan_bound,
      p.prologue_done,
      p.dungeons_cleared,
      p.fortresses_liberated,
      p.quests_done,
      p.monsters_slain,
      p.bosses_slain,
      p.mercenaries_beaten,
      p.colosseum_wins,
      p.colosseum_rank,
      p.titles_unlocked,
      p.regions_discovered,
      p.items_built,
      p.items_crafted,
      p.score,
      p.badges,
      p.updated_at,
      case coalesce(p_category, 'overall')
        when 'level' then p.level
        when 'bosses' then (case when p.titan_bound then 1000 else 0 end) + p.seals_taken * 50 + p.keepers_restored * 30 + p.bosses_slain
        when 'dungeons' then p.dungeons_cleared * 2 + p.fortresses_liberated
        when 'quests' then coalesce(array_position(array['F','E','D','C','B','A','S','SS','SSS','EX'], p.guild_rank), 1) * 100 - 100 + p.quests_done + p.goals_done
        when 'combat' then p.monsters_slain + p.mercenaries_beaten * 25 + p.colosseum_wins * 20 + p.colosseum_rank * 40
        when 'builder' then p.items_built + p.items_crafted + p.titles_unlocked * 15
        when 'explorer' then p.regions_discovered * 20 + p.keepers_found * 15 + p.day
        else p.score
      end as metric_val,
      row_number() over (
        partition by p.user_id
        order by
          case coalesce(p_category, 'overall')
            when 'level' then p.level
            when 'bosses' then (case when p.titan_bound then 1000 else 0 end) + p.seals_taken * 50 + p.keepers_restored * 30 + p.bosses_slain
            when 'dungeons' then p.dungeons_cleared * 2 + p.fortresses_liberated
            when 'quests' then coalesce(array_position(array['F','E','D','C','B','A','S','SS','SSS','EX'], p.guild_rank), 1) * 100 - 100 + p.quests_done + p.goals_done
            when 'combat' then p.monsters_slain + p.mercenaries_beaten * 25 + p.colosseum_wins * 20 + p.colosseum_rank * 40
            when 'builder' then p.items_built + p.items_crafted + p.titles_unlocked * 15
            when 'explorer' then p.regions_discovered * 20 + p.keepers_found * 15 + p.day
            else p.score
          end desc,
          p.score desc,
          p.level desc,
          p.day desc,
          p.updated_at desc
      ) as user_rn
    from public.players p
    left join public.accounts a on a.owner_id = p.user_id
  )
  select
    user_id, slot, username, character_name, character_class, display_title, difficulty,
    seed, day, level, guild_rank, goals_done, keepers_found, keepers_restored, finished,
    seals_taken, titan_bound, prologue_done, dungeons_cleared, fortresses_liberated,
    quests_done, monsters_slain, bosses_slain, mercenaries_beaten, colosseum_wins,
    colosseum_rank, titles_unlocked, regions_discovered, items_built, items_crafted,
    score, badges, updated_at
  from ranked
  where user_rn = 1
  order by metric_val desc, score desc, level desc, day desc, updated_at desc
  limit greatest(1, least(coalesce(p_limit, 50), 100));
$$;

grant execute on function public.get_world_leaderboard(integer, text) to anon, authenticated;
