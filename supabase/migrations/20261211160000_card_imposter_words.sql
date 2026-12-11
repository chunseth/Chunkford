-- Imposter: words players suggest at the end of a round, saved for future games.
-- Only the room server reads and writes them, through the two functions below, which check
-- the room server's key the same way the chip functions do (card_server_check).

create table public.card_imposter_words (
  word_key text primary key,            -- lower-cased, so "Road trip" and "road trip" are one word
  word text not null check (char_length(word) between 1 and 30),
  suggested_by text,                     -- the player name that first suggested it
  created_at timestamptz not null default now()
);
comment on table public.card_imposter_words is 'Imposter words players suggested at the end of a round. Reached only through the card_srv_imposter_* functions.';
alter table public.card_imposter_words enable row level security;
revoke all on public.card_imposter_words from anon, authenticated;

-- Saves a suggested word. A word that's already saved is left as it was.
create or replace function public.card_srv_imposter_add(p_secret text, p_word text, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_word text := regexp_replace(btrim(coalesce(p_word, '')), '\s+', ' ', 'g');
begin
  perform public.card_server_check(p_secret);
  if char_length(v_word) not between 1 and 30 then raise exception 'Words are 1 to 30 characters.'; end if;
  insert into public.card_imposter_words (word_key, word, suggested_by)
  values (lower(v_word), v_word, left(nullif(btrim(coalesce(p_name, '')), ''), 20))
  on conflict (word_key) do nothing;
end $$;

-- The saved words, newest first: [{ word, by }].
create or replace function public.card_srv_imposter_words(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.card_server_check(p_secret);
  return coalesce((select jsonb_agg(jsonb_build_object('word', w.word, 'by', w.suggested_by) order by w.created_at desc)
    from (select * from public.card_imposter_words order by created_at desc limit 2000) w), '[]'::jsonb);
end $$;

-- Same access as the chip functions: callable with the room server's key, checked inside.
revoke all on function public.card_srv_imposter_add(text, text, text), public.card_srv_imposter_words(text) from public;
grant execute on function public.card_srv_imposter_add(text, text, text), public.card_srv_imposter_words(text) to anon, authenticated;
