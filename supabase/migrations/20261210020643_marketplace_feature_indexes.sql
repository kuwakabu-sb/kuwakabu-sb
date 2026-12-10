create index if not exists listing_favorites_listing_id_idx on public.listing_favorites (listing_id);
create index if not exists listing_reports_reporter_id_idx on public.listing_reports (reporter_id);
create index if not exists admin_alerts_listing_id_idx on public.admin_alerts (listing_id);
create index if not exists listings_category_status_price_idx on public.listings (category, status, price);