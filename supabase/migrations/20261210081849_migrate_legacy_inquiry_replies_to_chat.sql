alter table public.listing_inquiry_messages
  add column if not exists legacy_reply_inquiry_id uuid;

create unique index if not exists listing_inquiry_messages_legacy_reply_inquiry_id_key
  on public.listing_inquiry_messages (legacy_reply_inquiry_id)
  where legacy_reply_inquiry_id is not null;

insert into public.listing_inquiry_messages
  (inquiry_id, sender_id, body, created_at, legacy_reply_inquiry_id)
select
  i.id,
  i.seller_id,
  i.seller_reply,
  coalesce(i.replied_at, i.created_at),
  i.id
from public.listing_inquiries i
where i.seller_reply is not null
  and length(btrim(i.seller_reply)) > 0
  and not exists (
    select 1
    from public.listing_inquiry_messages m
    where m.legacy_reply_inquiry_id = i.id
  );