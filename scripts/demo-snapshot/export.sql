-- Read-only export of the live league for the public demo at /demo.
-- Run by .github/workflows/demo-snapshot.yml; the output is committed as
-- src/lib/demo/snapshot.json, so it must only hold what the demo shows:
-- no emails, no join code, no account ids, no test data. Players become
-- p1, p2, … and managers m1, m2, … (stable within one snapshot only).
with
players as (
  select p.*, 'p' || row_number() over (order by p.club_team, p.price desc, p.name, p.id) as key
  from public.players p
  where not p.is_test_data
),
managers as (
  select pr.*, 'm' || row_number() over (order by pr.joined_at, pr.id) as key
  from public.profiles pr
  where pr.joined_at is not null and pr.is_playing and pr.team_name is not null and not pr.is_test_data
),
rules as (
  select r.*, 'r' || row_number() over (order by r.sort_order, r.created_at, r.id) as key
  from public.scoring_rules r
  where not r.is_test_data
),
weeks as (
  select g.* from public.gameweeks g
  where not g.is_blank and g.status in ('locked', 'published')
)
select jsonb_pretty(jsonb_build_object(
  'takenAt', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
  'settings', (
    select jsonb_build_object(
      'seasonName', s.season_name,
      'budget', s.budget,
      'freeTransfers', s.free_transfers_per_gameweek,
      'hitPoints', s.transfer_hit_points,
      'maxPerClubTeam', s.max_per_club_team)
    from public.club_settings s limit 1),
  'players', coalesce((
    select jsonb_agg(jsonb_build_object(
      'key', p.key, 'name', p.name, 'clubTeam', p.club_team, 'price', p.price,
      'isActive', p.is_active, 'photoPath', p.photo_path) order by p.key::text collate "C")
    from players p), '[]'),
  'rules', coalesce((
    select jsonb_agg(jsonb_build_object(
      'key', r.key, 'name', r.name, 'points', r.points, 'type', r.type, 'category', r.category,
      'sortOrder', r.sort_order, 'archived', r.archived_at is not null) order by r.sort_order, r.key)
    from rules r), '[]'),
  'managers', coalesce((
    select jsonb_agg(jsonb_build_object(
      'key', m.key, 'teamName', m.team_name, 'displayName', m.display_name) order by m.joined_at, m.id)
    from managers m), '[]'),
  'gameweeks', coalesce((
    select jsonb_agg(jsonb_build_object(
      'number', g.number,
      'deadline', to_char(g.deadline at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      'status', g.status,
      'entries', coalesce((
        select jsonb_object_agg(m.key, jsonb_build_object(
          'chip', e.chip,
          'transfersMade', e.transfers_made,
          'transferHit', e.transfer_hit,
          'points', e.points,
          'picks', (
            select jsonb_agg(jsonb_build_object(
              'position', gp.position, 'player', p.key,
              'captain', gp.is_captain, 'vice', gp.is_vice_captain) order by gp.position)
            from public.gameweek_picks gp join players p on p.id = gp.player_id
            where gp.user_id = e.user_id and gp.gameweek_id = e.gameweek_id)))
        from public.gameweek_entries e join managers m on m.id = e.user_id
        where e.gameweek_id = g.id), '{}'),
      'results', case when g.status = 'published' then coalesce((
        select jsonb_object_agg(p.key, jsonb_build_object(
          'didNotPlay', coalesce((
            select pg.did_not_play from public.player_gameweeks pg
            where pg.gameweek_id = g.id and pg.player_id = p.id), false),
          'counts', coalesce((
            select jsonb_object_agg(r.key, rr.count)
            from public.rule_results rr join rules r on r.id = rr.rule_id
            where rr.gameweek_id = g.id and rr.player_id = p.id and rr.count > 0), '{}')))
        from players p
        where exists (select 1 from public.player_gameweeks pg where pg.gameweek_id = g.id and pg.player_id = p.id)
           or exists (select 1 from public.rule_results rr where rr.gameweek_id = g.id and rr.player_id = p.id)), '{}')
        else '{}' end
    ) order by g.number)
    from weeks g), '[]')
));
