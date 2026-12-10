-- KUWAKABU SB marketplace features migration
-- Run after schema.sql, moderation.sql, marketplace.sql and security_hardening.sql.
create table if not exists public.listing_favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  listing_id uuid not null references public.listings(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);
alter table public.listing_favorites enable row level security;
revoke all on public.listing_favorites from anon, authenticated;
grant select, insert, delete on public.listing_favorites to authenticated;
drop policy if exists "Users read own favorites" on public.listing_favorites;
create policy "Users read own favorites" on public.listing_favorites for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "Users add own favorites" on public.listing_favorites;
create policy "Users add own favorites" on public.listing_favorites for insert to authenticated with check (user_id = (select auth.uid()) and exists (select 1 from public.listings l where l.id = listing_id and l.status = 'approved'));
drop policy if exists "Users remove own favorites" on public.listing_favorites;
create policy "Users remove own favorites" on public.listing_favorites for delete to authenticated using (user_id = (select auth.uid()));

create table if not exists public.listing_reports (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reason text not null check (reason in ('禁止商品・法令違反の疑い','商品説明・写真の問題','価格・取引条件の問題','詐欺・迷惑行為','その他')),
  details text not null check (char_length(details) between 5 and 1500),
  status text not null default 'open' check (status in ('open','reviewing','resolved','dismissed')),
  created_at timestamptz not null default now(),
  unique (listing_id, reporter_id)
);
alter table public.listing_reports enable row level security;
revoke all on public.listing_reports from anon, authenticated;
grant select, insert, update on public.listing_reports to authenticated;
drop policy if exists "Users submit reports" on public.listing_reports;
create policy "Users submit reports" on public.listing_reports for insert to authenticated
with check (reporter_id = (select auth.uid()) and exists (select 1 from public.listings l where l.id = listing_id and l.status = 'approved'));
drop policy if exists "Admins read reports" on public.listing_reports;
create policy "Admins read reports" on public.listing_reports for select to authenticated
using (((select auth.jwt())->'app_metadata'->>'role') = 'admin');
drop policy if exists "Admins update reports" on public.listing_reports;
create policy "Admins update reports" on public.listing_reports for update to authenticated
using (((select auth.jwt())->'app_metadata'->>'role') = 'admin')
with check (((select auth.jwt())->'app_metadata'->>'role') = 'admin');

create table if not exists public.admin_alerts (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid references public.listings(id) on delete set null,
  alert_type text not null,
  message text not null,
  status text not null default 'open' check (status in ('open','resolved')),
  created_at timestamptz not null default now()
);
alter table public.admin_alerts enable row level security;
revoke all on public.admin_alerts from anon, authenticated;
grant select, update on public.admin_alerts to authenticated;
drop policy if exists "Admins read alerts" on public.admin_alerts;
create policy "Admins read alerts" on public.admin_alerts for select to authenticated
using (((select auth.jwt())->'app_metadata'->>'role') = 'admin');
drop policy if exists "Admins update alerts" on public.admin_alerts;
create policy "Admins update alerts" on public.admin_alerts for update to authenticated
using (((select auth.jwt())->'app_metadata'->>'role') = 'admin')
with check (((select auth.jwt())->'app_metadata'->>'role') = 'admin');


-- Index foreign keys and the lookup paths used by favorites, reports and alerts.
create index if not exists listing_favorites_listing_id_idx
  on public.listing_favorites (listing_id);
create index if not exists listing_reports_reporter_id_idx
  on public.listing_reports (reporter_id);
create index if not exists admin_alerts_listing_id_idx
  on public.admin_alerts (listing_id);
create index if not exists listings_category_status_price_idx
  on public.listings (category, status, price);

-- Keep the privileged alert writer in a non-exposed schema.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Flag extreme prices for manual review: >= 500,000 JPY, or >= 5x / <= 1/5
-- of the median approved price in the same category (when at least 5 comparables exist).
create or replace function private.flag_unusual_listing_price()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  median_price numeric;
  comparable_count integer;
  reason text;
begin
  if (select auth.uid()) is null then
    raise exception 'Authenticated request required.';
  end if;
  if new.status not in ('pending_review','approved') then return new; end if;
  if new.price >= 500000 then
    reason := '商品価格が50万円以上です。価格の妥当性を確認してください。';
  else
    select percentile_cont(0.5) within group (order by price), count(*)
      into median_price, comparable_count
      from public.listings
      where category = new.category and status = 'approved' and id <> new.id;
    if median_price is not null and comparable_count >= 5 then
      if new.price >= median_price * 5 then
        reason := '同カテゴリの掲載価格中央値の5倍以上です。価格の妥当性を確認してください。';
      elsif new.price <= median_price / 5 then
        reason := '同カテゴリの掲載価格中央値の5分の1以下です。入力ミス等がないか確認してください。';
      end if;
    end if;
  end if;
  if reason is not null then
    insert into public.admin_alerts(listing_id, alert_type, message)
    values (new.id, 'unusual_price', reason);
  end if;
  return new;
end;
$$;
drop trigger if exists listings_flag_unusual_price on public.listings;
create trigger listings_flag_unusual_price
after insert or update of price, category on public.listings
for each row execute function private.flag_unusual_listing_price();
revoke all on function private.flag_unusual_listing_price() from public, anon, authenticated;

-- Permit owners to edit fields while keeping an approved listing approved.
-- Sellers may only transition approved -> sold; only admins can approve/reject.
create or replace function public.guard_listing_owner_update()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  if (select auth.jwt())->'app_metadata'->>'role' = 'admin' then
    return new;
  end if;
  if (old.seller_id = (select auth.uid())) then
    if old.status = 'pending_review' and new.status <> 'pending_review' then
      raise exception '審査中の出品ステータスは変更できません。';
    elsif old.status = 'approved' and new.status not in ('pending_review','approved','sold') then
      raise exception '掲載中の商品は再審査中、掲載中または売却済みにのみ変更できます。';
    elsif old.status not in ('pending_review','approved') then
      raise exception 'この商品は編集できません。';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists listings_guard_owner_update on public.listings;
create trigger listings_guard_owner_update before update on public.listings
for each row execute function public.guard_listing_owner_update();
revoke all on function public.guard_listing_owner_update() from public, anon, authenticated;

drop policy if exists "Owners and admins can update listings" on public.listings;
create policy "Owners and admins can update listings" on public.listings
for update to authenticated
using (
  ((select auth.uid()) = seller_id and status in ('pending_review','approved'))
  or (((select auth.jwt())->'app_metadata'->>'role') = 'admin' and status = 'pending_review')
)
with check (
  (((select auth.uid()) = seller_id) and status in ('pending_review','approved','sold'))
  or (((select auth.jwt())->'app_metadata'->>'role') = 'admin' and status in ('approved','rejected'))
);
