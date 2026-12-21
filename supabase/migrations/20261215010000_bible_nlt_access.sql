create schema if not exists private;

create table if not exists private.bible_nlt_attempts (
  window_start bigint not null,
  client_key text not null,
  attempts integer not null default 1,
  primary key (window_start, client_key)
);

create or replace function public.bible_nlt_allow_attempt(p_client text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_window bigint := floor(extract(epoch from clock_timestamp()) / 900)::bigint;
begin
  if p_client is null or p_client !~ '^[A-Za-z0-9_-]{43}$' then
    return false;
  end if;

  delete from private.bible_nlt_attempts
    where window_start < current_window - 1;

  insert into private.bible_nlt_attempts (window_start, client_key)
    values (current_window, p_client)
    on conflict (window_start, client_key) do update
      set attempts = bible_nlt_attempts.attempts + 1
      where bible_nlt_attempts.attempts < 8;
  if not found then
    return false;
  end if;

  insert into private.bible_nlt_attempts (window_start, client_key)
    values (current_window, 'global')
    on conflict (window_start, client_key) do update
      set attempts = bible_nlt_attempts.attempts + 1
      where bible_nlt_attempts.attempts < 80;
  return found;
end;
$$;

revoke all on function public.bible_nlt_allow_attempt(text) from public, anon, authenticated;
grant execute on function public.bible_nlt_allow_attempt(text) to service_role;
