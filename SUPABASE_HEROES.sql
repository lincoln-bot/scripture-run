-- Upgrade an existing Scripture Run leaderboard before publishing the sixteen-hero build.
begin;
alter table public.leaderboard drop constraint if exists leaderboard_hero_check;
alter table public.leaderboard add constraint leaderboard_hero_check
  check (hero in ('David','Samson','Daniel','Jonah','Moses','Elijah','Esther','Paul','Joshua','Deborah','Peter','Gideon','Solomon','Ruth','Joseph','Nehemiah'));
commit;
