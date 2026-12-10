-- Buyers may create an inquiry message, but must not forge seller replies or read state.
revoke insert on table public.listing_inquiries from authenticated;
grant insert (listing_id, buyer_id, seller_id, message)
  on table public.listing_inquiries to authenticated;
