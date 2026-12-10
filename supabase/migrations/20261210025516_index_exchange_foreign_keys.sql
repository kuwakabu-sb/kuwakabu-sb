
create index if not exists exchange_messages_sender_id_idx on public.exchange_messages(sender_id);
create index if not exists exchange_requests_offered_listing_id_idx on public.exchange_requests(offered_listing_id);
