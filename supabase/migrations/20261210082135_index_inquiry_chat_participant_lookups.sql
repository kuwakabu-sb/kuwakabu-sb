create index if not exists listing_inquiry_message_reads_reader_id_idx
  on public.listing_inquiry_message_reads (reader_id);

create index if not exists listing_inquiry_messages_sender_id_idx
  on public.listing_inquiry_messages (sender_id);