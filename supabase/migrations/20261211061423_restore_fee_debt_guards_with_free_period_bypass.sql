-- Restore unpaid-fee guards for new activity. The guard function returns immediately
-- while fees_paused=true, so the free growth period never blocks members.
drop trigger if exists block_listing_submission_for_unpaid_fees on public.listings;
create trigger block_listing_submission_for_unpaid_fees
before insert or update of status on public.listings
for each row execute function private.block_new_activity_for_unpaid_fees();

drop trigger if exists block_exchange_request_for_unpaid_fees on public.exchange_requests;
create trigger block_exchange_request_for_unpaid_fees
before insert on public.exchange_requests
for each row execute function private.block_new_activity_for_unpaid_fees();

drop trigger if exists block_marketplace_order_for_unpaid_seller_fees on public.marketplace_orders;
create trigger block_marketplace_order_for_unpaid_seller_fees
before insert on public.marketplace_orders
for each row execute function private.block_new_activity_for_unpaid_fees();
