-- Store an actionable reason when an administrator rejects a listing.
alter table public.listings
  add column if not exists review_note text;

alter table public.listings
  drop constraint if exists listings_review_note_length_check;

alter table public.listings
  add constraint listings_review_note_length_check
  check (
    review_note is null
    or char_length(btrim(review_note)) between 5 and 500
  );
