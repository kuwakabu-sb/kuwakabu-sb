-- Keep a single private conversation thread per buyer and listing.
create unique index if not exists listing_inquiries_listing_buyer_unique
  on public.listing_inquiries (listing_id, buyer_id);
