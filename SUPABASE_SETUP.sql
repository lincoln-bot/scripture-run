-- Run once in the Supabase SQL Editor, or re-run to replace the functions.
begin;
create table if not exists public.leaderboard (
 id uuid primary key default gen_random_uuid(),
 player_id text not null unique check (player_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'),
 nickname text not null check (char_length(nickname) between 1 and 16 and nickname=btrim(nickname)
   and nickname !~ '[[:cntrl:]]' and lower(nickname) !~ '(fuck|shit|bitch|cunt|nigg[ae]r?|asshole)'),
 hero text not null,
 score integer not null check (score>0),
 distance integer not null check (distance between 0 and score),
 updated_at timestamptz not null default now()
);
alter table public.leaderboard drop constraint if exists leaderboard_hero_check;
alter table public.leaderboard add constraint leaderboard_hero_check
  check (hero in ('David','Samson','Daniel','Jonah','Moses','Elijah','Esther','Paul','Joshua','Deborah','Peter','Gideon','Solomon','Ruth','Joseph','Nehemiah'));
create index if not exists leaderboard_order on public.leaderboard(score desc,updated_at,id);
alter table public.leaderboard enable row level security;
drop policy if exists runners_read on public.leaderboard;
drop policy if exists runners_insert on public.leaderboard;
create policy runners_read on public.leaderboard for select to anon, authenticated using(true);
create policy runners_insert on public.leaderboard for insert to anon, authenticated with check(true);
-- Device UUIDs act as write tokens. Never expose them in public results.
revoke all on public.leaderboard from public,anon,authenticated;
grant select(id,nickname,hero,score,distance,updated_at),
 insert(player_id,nickname,hero,score,distance) on public.leaderboard to anon,authenticated;

create or replace function public.submit_score(p_player_id text,p_nickname text,p_hero text,p_score integer,p_distance integer)
returns void language sql security definer set search_path = '' as $$
 insert into public.leaderboard as current_best(player_id,nickname,hero,score,distance)
 values(p_player_id,p_nickname,p_hero,p_score,p_distance)
 on conflict(player_id) do update set
 score=excluded.score, distance=excluded.distance, hero=excluded.hero,
 nickname=excluded.nickname,updated_at=now()
 where excluded.score>current_best.score;
$$;

-- Index-backed top 25 plus just the caller's row. Earlier records break ties.
create or replace function public.global_runners(p_player_id text)
returns table(place bigint,nickname text,hero text,score integer,distance integer,mine boolean)
language sql stable security definer set search_path = '' as $$
 with leaders as (
   select * from public.leaderboard order by score desc,updated_at,id limit 25
 ), ranked as (
   select row_number() over(order by l.score desc,l.updated_at,l.id) as place,l.nickname,l.hero,l.score,l.distance,l.player_id=p_player_id as mine
   from leaders l
   union all
   select 1+(select count(*) from public.leaderboard b where b.score>me.score or
    (b.score=me.score and (b.updated_at,b.id)<(me.updated_at,me.id))),
    me.nickname,me.hero,me.score,me.distance,true
   from public.leaderboard me where me.player_id=p_player_id and not exists(select 1 from leaders where player_id=p_player_id)
 ) select * from ranked order by place;
$$;
revoke all on function public.submit_score(text,text,text,integer,integer),public.global_runners(text) from public;
grant execute on function public.submit_score(text,text,text,integer,integer),public.global_runners(text) to anon,authenticated;

-- Only send an invalidation signal. Never publish the table or broadcast row data.
create or replace function public.score_changed() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then
   perform realtime.send('{}'::jsonb,'refresh','scripture-scores',false);
 end if;
 return null;
end;
$$;
drop trigger if exists score_changed on public.leaderboard;
create trigger score_changed after insert or update on public.leaderboard for each row execute function public.score_changed();
commit;
