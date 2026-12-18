-- One all-time best per named Card Room player and solo board.
create table public.card_solo_scores (
  game text not null,
  board text not null,
  name_key text not null references public.card_players(name_key) on delete cascade,
  score integer not null,
  rank_score integer generated always as (case when game = 'yacht' then -score else score end) stored,
  achieved_at timestamptz not null default now(),
  primary key (game, board, name_key),
  check (
    (game = 'minesweeper' and board in ('easy', 'medium', 'hard', 'very-hard'))
    or (game in ('yacht', 'shut-the-box', 'klondike', 'logic-grid', 'lights-out', 'code-breaker', 'nonogram', 'sudoku') and board = 'standard')
  ),
  check (case game
    when 'yacht' then score between 0 and 317
    when 'shut-the-box' then score between 0 and 45
    when 'code-breaker' then score between 1 and 8
    when 'lights-out' then score >= 1
    else score >= 0
  end)
);

create index card_solo_scores_ranking on public.card_solo_scores (game, board, rank_score, achieved_at, name_key);
alter table public.card_solo_scores enable row level security;
revoke all on public.card_solo_scores from public, anon, authenticated;

-- Scores come from the same name-based player accounts as the rest of the Card Room.
create function public.card_solo_submit(p_name text, p_game text, p_board text, p_score integer) returns void
language sql security definer set search_path = '' as $$
  insert into public.card_solo_scores as best (game, board, name_key, score)
  values (p_game, p_board, public.card_name_key(p_name), p_score)
  on conflict (game, board, name_key) do update
    set score = excluded.score, achieved_at = excluded.achieved_at
    where excluded.rank_score < best.rank_score
$$;

create function public.card_solo_leaderboard(p_game text, p_board text)
returns table (place bigint, name text, score integer)
language sql stable security definer set search_path = '' as $$
  select rank() over (order by s.rank_score), p.name, s.score
  from public.card_solo_scores s
  join public.card_players p on p.name_key = s.name_key
  where s.game = p_game and s.board = p_board
  order by s.rank_score, s.achieved_at, s.name_key
  limit 25
$$;

revoke all on function public.card_solo_submit(text, text, text, integer) from public;
revoke all on function public.card_solo_leaderboard(text, text) from public;
grant execute on function public.card_solo_submit(text, text, text, integer) to anon, authenticated;
grant execute on function public.card_solo_leaderboard(text, text) to anon, authenticated;
