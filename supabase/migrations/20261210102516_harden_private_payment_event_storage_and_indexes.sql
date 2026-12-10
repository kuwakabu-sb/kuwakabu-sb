
alter table public.marketplace_payment_events set schema private;
alter table private.marketplace_payment_events disable row level security;
revoke all on private.marketplace_payment_events from public, anon, authenticated;
create index if not exists marketplace_order_events_actor_id_idx
  on public.marketplace_order_events(actor_id) where actor_id is not null;
create index if not exists marketplace_payment_events_order_id_idx
  on private.marketplace_payment_events(order_id);
