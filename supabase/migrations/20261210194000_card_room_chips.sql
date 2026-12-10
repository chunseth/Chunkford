-- Applied to the Supabase project "Unhinged".
-- Chips live in the database, not in the browser. Every change goes through a function below
-- that checks it against the rules, and is written to card_chip_log.

alter table public.card_players
  add column chips integer not null default 0 check (chips >= 0),
  add column allowance_day date;

create table public.card_chip_log (
  id bigint generated always as identity primary key,
  name_key text not null references public.card_players (name_key) on delete cascade,
  delta integer not null,
  balance integer not null,
  reason text not null,
  ref text unique,                -- one payout per game, bet, tip or badge
  created_at timestamptz not null default now()
);
create index on public.card_chip_log (name_key, created_at desc);

-- What the store sells and what each badge pays. Loaded by cards/rewards/chips-sql.mjs.
create table public.card_prices (kind text not null, id text not null, price integer not null check (price > 0), primary key (kind, id));
create table public.card_badge_chips (id text primary key, chips integer not null check (chips >= 0));

-- The room server's key, stored as a SHA-256 hash.
create table public.card_server_keys (hash text primary key, note text, created_at timestamptz not null default now());

alter table public.card_chip_log enable row level security;
alter table public.card_prices enable row level security;
alter table public.card_badge_chips enable row level security;
alter table public.card_server_keys enable row level security;
revoke all on public.card_chip_log, public.card_prices, public.card_badge_chips, public.card_server_keys from anon, authenticated;

-- The account's profile as the page sees it: the saved profile plus the chips the database holds.
create or replace function public.card_player_json(p public.card_players) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('name', p.name, 'updated_at', p.updated_at,
    'profile', p.profile || jsonb_build_object('chips', p.chips, 'allowanceDay', coalesce(p.allowance_day::text, '')))
$$;
revoke all on function public.card_player_json(public.card_players) from public, anon, authenticated;

create or replace function public.card_player_get(p_name text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.card_player_json(p) from public.card_players p where p.name_key = public.card_name_key(p_name)
$$;

-- Saves everything but chips. A new account brings at most 500 chips from the browser it was made on.
create or replace function public.card_player_save(p_name text, p_profile jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_start integer := 0;
  v_row public.card_players;
begin
  if char_length(v_name) not between 1 and 20 then raise exception 'Name must be 1 to 20 characters.'; end if;
  if p_profile is null or jsonb_typeof(p_profile) <> 'object' then raise exception 'Profile must be an object.'; end if;
  if jsonb_typeof(p_profile -> 'chips') = 'number' then
    v_start := least(greatest(floor((p_profile ->> 'chips')::numeric), 0), 500)::integer;
  end if;
  insert into public.card_players as p (name_key, name, profile, chips)
  values (public.card_name_key(v_name), v_name, p_profile - 'name' - 'chips' - 'allowanceDay' - 'pendingBet', v_start)
  on conflict (name_key) do update set profile = excluded.profile, updated_at = now()
  returning * into v_row;
  if v_row.created_at = v_row.updated_at and v_start > 0 then
    insert into public.card_chip_log (name_key, delta, balance, reason, ref)
    values (v_row.name_key, v_start, v_start, 'brought from this browser', 'start:' || v_row.name_key) on conflict (ref) do nothing;
  end if;
  return public.card_player_json(v_row);
end $$;

-- Moves chips for one account and logs it. Returns the new balance, or null if ref was already used.
-- Not callable from the API: only the functions below use it.
create or replace function public.card_chips_move(p_key text, p_delta integer, p_reason text, p_ref text) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_balance integer;
begin
  if p_ref is not null and exists (select 1 from public.card_chip_log where ref = p_ref) then return null; end if;
  update public.card_players set chips = chips + p_delta where name_key = p_key returning chips into v_balance;
  if v_balance is null then raise exception 'No player called that. Sign in first.'; end if;
  if v_balance < 0 then raise exception 'Not enough chips.'; end if;
  insert into public.card_chip_log (name_key, delta, balance, reason, ref) values (p_key, p_delta, v_balance, p_reason, p_ref);
  return v_balance;
end $$;
revoke all on function public.card_chips_move(text, integer, text, text) from public, anon, authenticated;

/* ---------- Called by the page ---------- */

-- 50 chips once a day, by the date in Texas.
create or replace function public.card_chips_daily(p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_key text := public.card_name_key(p_name);
  v_day date := (now() at time zone 'America/Chicago')::date;
  v_given integer := 0;
  v_row public.card_players;
begin
  update public.card_players set allowance_day = v_day
  where name_key = v_key and allowance_day is distinct from v_day returning * into v_row;
  if found then
    perform public.card_chips_move(v_key, 50, 'daily chips', 'daily:' || v_key || ':' || v_day);
    v_given := 50;
  end if;
  select * into v_row from public.card_players where name_key = v_key;
  if not found then raise exception 'Sign in to collect chips.'; end if;
  return jsonb_build_object('given', v_given, 'chips', v_row.chips, 'allowanceDay', v_row.allowance_day::text);
end $$;

-- Buys one store item at the database's price and adds it to the account's owned list.
create or replace function public.card_chips_buy(p_name text, p_kind text, p_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_key text := public.card_name_key(p_name);
  v_price integer;
  v_row public.card_players;
begin
  select price into v_price from public.card_prices where kind = p_kind and id = p_id;
  if v_price is null then raise exception 'That isn’t for sale.'; end if;
  select * into v_row from public.card_players where name_key = v_key for update;
  if not found then raise exception 'Sign in to buy things.'; end if;
  if coalesce(v_row.profile -> 'owned' -> p_kind, '[]'::jsonb) ? p_id then raise exception 'You already have that.'; end if;
  if v_row.chips < v_price then raise exception 'You need % more chips.', v_price - v_row.chips; end if;
  perform public.card_chips_move(v_key, -v_price, 'bought ' || p_kind || ' ' || p_id, null);
  update public.card_players set profile = jsonb_set(
      case when jsonb_typeof(profile -> 'owned') = 'object' then profile else jsonb_set(profile, '{owned}', '{}'::jsonb) end,
      array['owned', p_kind],
      case when jsonb_typeof(profile -> 'owned' -> p_kind) = 'array' then profile -> 'owned' -> p_kind else '[]'::jsonb end || to_jsonb(p_id))
  where name_key = v_key returning * into v_row;
  return jsonb_build_object('price', v_price, 'chips', v_row.chips);
end $$;

-- Pays a badge's chips once per account.
create or replace function public.card_chips_badge(p_name text, p_badge text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_key text := public.card_name_key(p_name);
  v_chips integer;
  v_balance integer;
begin
  select chips into v_chips from public.card_badge_chips where id = p_badge;
  if v_chips is null then raise exception 'No badge called that.'; end if;
  v_balance := public.card_chips_move(v_key, v_chips, 'badge ' || p_badge, 'badge:' || v_key || ':' || p_badge);
  if v_balance is null then
    select chips into v_balance from public.card_players where name_key = v_key;
    return jsonb_build_object('paid', 0, 'chips', v_balance);
  end if;
  return jsonb_build_object('paid', v_chips, 'chips', v_balance);
end $$;

/* ---------- Called by the room server, with its key ---------- */

create or replace function public.card_server_check(p_secret text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_secret is null or not exists (select 1 from public.card_server_keys
      where hash = encode(extensions.digest(p_secret, 'sha256'), 'hex')) then
    raise exception 'Not the room server.';
  end if;
end $$;
revoke all on function public.card_server_check(text) from public, anon, authenticated;

-- A spectator bet: 1 to 25 chips and at most a quarter of the balance. Returns the new balance.
create or replace function public.card_srv_bet(p_secret text, p_name text, p_stake integer, p_ref text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_key text := public.card_name_key(p_name);
  v_chips integer;
  v_balance integer;
begin
  perform public.card_server_check(p_secret);
  select chips into v_chips from public.card_players where name_key = v_key for update;
  if v_chips is null then raise exception 'Sign in to bet.'; end if;
  if p_stake is null or p_stake < 1 or p_stake > least(25, floor(v_chips * 0.25)) then
    raise exception 'You can bet up to % chips.', greatest(0, least(25, floor(v_chips * 0.25))::integer);
  end if;
  v_balance := public.card_chips_move(v_key, -p_stake, 'bet', p_ref);
  return jsonb_build_object('chips', coalesce(v_balance, v_chips));
end $$;

-- Game payouts and bet winnings: [{name, amount, reason, ref}]. Skips names with no account
-- and refs already paid. Returns {name_key: balance} for everyone paid.
create or replace function public.card_srv_pay(p_secret text, p_items jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_item jsonb;
  v_key text;
  v_amount integer;
  v_balance integer;
  v_out jsonb := '{}'::jsonb;
begin
  perform public.card_server_check(p_secret);
  for v_item in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    v_key := public.card_name_key(v_item ->> 'name');
    v_amount := (v_item ->> 'amount')::integer;
    if v_amount is null or v_amount < 1 or v_amount > 100 then continue; end if;
    if not exists (select 1 from public.card_players where name_key = v_key) then continue; end if;
    v_balance := public.card_chips_move(v_key, v_amount, coalesce(v_item ->> 'reason', 'game'), v_item ->> 'ref');
    if v_balance is not null then v_out := v_out || jsonb_build_object(v_key, v_balance); end if;
  end loop;
  return v_out;
end $$;

-- A tip from one player to another. Returns {from, to} balances.
create or replace function public.card_srv_tip(p_secret text, p_from text, p_to text, p_amount integer, p_ref text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_from text := public.card_name_key(p_from);
  v_to text := public.card_name_key(p_to);
  v_from_balance integer;
  v_to_balance integer;
begin
  perform public.card_server_check(p_secret);
  if p_amount not in (5, 10, 25) then raise exception 'That tip isn’t allowed.'; end if;
  if v_from = v_to then raise exception 'You can’t tip yourself.'; end if;
  if not exists (select 1 from public.card_players where name_key = v_to) then raise exception 'They need to sign in before they can get tips.'; end if;
  -- Lock both rows in a fixed order so two tips the other way can't deadlock.
  perform 1 from public.card_players where name_key in (v_from, v_to) order by name_key for update;
  v_from_balance := public.card_chips_move(v_from, -p_amount, 'tip to ' || v_to, p_ref || ':from');
  v_to_balance := public.card_chips_move(v_to, p_amount, 'tip from ' || v_from, p_ref || ':to');
  return jsonb_build_object('from', v_from_balance, 'to', v_to_balance);
end $$;

revoke all on function public.card_chips_daily(text), public.card_chips_buy(text, text, text), public.card_chips_badge(text, text),
  public.card_srv_bet(text, text, integer, text), public.card_srv_pay(text, jsonb), public.card_srv_tip(text, text, text, integer, text) from public;
grant execute on function public.card_chips_daily(text), public.card_chips_buy(text, text, text), public.card_chips_badge(text, text),
  public.card_srv_bet(text, text, integer, text), public.card_srv_pay(text, jsonb), public.card_srv_tip(text, text, text, integer, text) to anon, authenticated;
