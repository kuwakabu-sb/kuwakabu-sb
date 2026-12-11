alter table public.listings
  add column if not exists payment_methods text[] not null
  default array['要相談']::text[];

alter table public.listings
  drop constraint if exists listings_payment_methods_allowed;

alter table public.listings
  add constraint listings_payment_methods_allowed
  check (
    cardinality(payment_methods) <= 5
    and payment_methods <@ array[
      '銀行振込',
      '代金引換',
      '現金手渡し',
      'その他（事前相談）',
      '要相談'
    ]::text[]
  );
