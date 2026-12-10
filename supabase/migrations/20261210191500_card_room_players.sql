-- Applied to the Supabase project "Unhinged" on 2026-12-10.
-- Card Room accounts. The player name is the only id: anyone who types the name gets that progress.
create table public.card_players (
  name_key text primary key,              -- lower-cased, trimmed name
  name text not null check (char_length(name) between 1 and 20),
  profile jsonb not null default '{}'::jsonb check (pg_column_size(profile) < 65536),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- No policies: the table is closed to the API. The functions below are the only way in, so nobody can list every player.
alter table public.card_players enable row level security;
revoke all on public.card_players from anon, authenticated;

create or replace function public.card_name_key(p_name text) returns text
language sql immutable set search_path = '' as $$
  select lower(regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g'))
$$;

create or replace function public.card_player_get(p_name text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', p.name, 'profile', p.profile, 'updated_at', p.updated_at)
  from public.card_players p where p.name_key = public.card_name_key(p_name)
$$;

create or replace function public.card_player_save(p_name text, p_profile jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_row public.card_players;
begin
  if char_length(v_name) not between 1 and 20 then raise exception 'Name must be 1 to 20 characters.'; end if;
  if p_profile is null or jsonb_typeof(p_profile) <> 'object' then raise exception 'Profile must be an object.'; end if;
  insert into public.card_players as p (name_key, name, profile)
  values (public.card_name_key(v_name), v_name, p_profile - 'name')
  on conflict (name_key) do update set profile = excluded.profile, updated_at = now()
  returning * into v_row;
  return jsonb_build_object('name', v_row.name, 'profile', v_row.profile, 'updated_at', v_row.updated_at);
end $$;

revoke all on function public.card_player_get(text) from public;
revoke all on function public.card_player_save(text, jsonb) from public;
grant execute on function public.card_player_get(text) to anon, authenticated;
grant execute on function public.card_player_save(text, jsonb) to anon, authenticated;
