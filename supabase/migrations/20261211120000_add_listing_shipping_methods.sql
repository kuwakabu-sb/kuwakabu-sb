alter table public.listings
  add column if not exists shipping_methods text[] not null default array['要相談']::text[];

update public.listings
set shipping_methods = array['要相談']::text[]
where shipping_methods is null or cardinality(shipping_methods) = 0;
