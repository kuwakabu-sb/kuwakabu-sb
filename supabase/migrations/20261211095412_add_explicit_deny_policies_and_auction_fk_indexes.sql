-- Deny all direct bid/event table access; only guarded RPCs can read/write.
drop policy if exists "No direct auction bid table access" on public.auction_bids;
create policy "No direct auction bid table access" on public.auction_bids for all to anon,authenticated using(false) with check(false);
drop policy if exists "No direct auction event table access" on public.auction_events;
create policy "No direct auction event table access" on public.auction_events for all to anon,authenticated using(false) with check(false);
create index if not exists auction_bids_cancelled_by_idx on public.auction_bids(cancelled_by);
create index if not exists auction_events_actor_id_idx on public.auction_events(actor_id);
create index if not exists auction_events_bid_id_idx on public.auction_events(bid_id);
create index if not exists listing_auctions_winner_id_idx on public.listing_auctions(winner_id);