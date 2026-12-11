-- Not applied yet: apply with the combined merge of the new Card Room games.
-- Store prices for the new locked games, so the shop can sell them (card_chips_buy checks this table).
-- The older locked games' prices were loaded on 10 Dec. Same numbers as cards/rewards/catalog.js
-- (node cards/rewards/chips-sql.mjs prints the full list).
insert into public.card_prices (kind, id, price) values
  ('games', 'chuggle', 100),
  ('games', 'chunknames', 100)
on conflict (kind, id) do update set price = excluded.price;
