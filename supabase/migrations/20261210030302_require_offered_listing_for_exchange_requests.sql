
alter table public.exchange_requests
  drop constraint if exists exchange_requests_offered_listing_id_fkey;
alter table public.exchange_requests
  alter column offered_listing_id set not null;
alter table public.exchange_requests
  add constraint exchange_requests_offered_listing_id_fkey
  foreign key (offered_listing_id) references public.listings(id) on delete restrict;
