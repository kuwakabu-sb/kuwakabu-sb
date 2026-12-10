-- KUWAKABU SB listings schema
-- Run this SQL in Supabase SQL Editor. Review existing tables before applying.
create extension if not exists pgcrypto;

-- Public profile nickname created automatically when a new auth user signs up.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null default 'ユーザー' check (char_length(nickname) between 1 and 24),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
drop policy if exists "Profiles are viewable by everyone" on public.profiles;
create policy "Profiles are viewable by everyone" on public.profiles
  for select using (true);
drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile" on public.profiles
  for update to authenticated using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.profiles (id, nickname)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'nickname', ''), 'ユーザー')
  );
  return new;
end;
$function$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create table if not exists public.listings (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 100),
  category text not null check (category in ('クワガタ','カブトムシ','幼虫','用品')),
  species text,
  price integer not null check (price > 0 and price <= 99999999),
  description text not null check (char_length(description) between 10 and 3000),
  photo_url text not null,
  status text not null default 'pending_review' check (status in ('pending_review','approved','rejected','sold')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists listings_public_created_idx on public.listings(status, created_at desc);
create index if not exists listings_seller_idx on public.listings(seller_id, created_at desc);

alter table public.listings enable row level security;
grant select on public.listings to anon, authenticated;
grant insert, update, delete on public.listings to authenticated;

drop policy if exists "Anyone can view approved listings" on public.listings;
create policy "Anyone can view approved listings" on public.listings
  for select using (status = 'approved' or auth.uid() = seller_id or (auth.jwt()->'app_metadata'->>'role') = 'admin');

drop policy if exists "Authenticated users can submit listings" on public.listings;
create policy "Authenticated users can submit listings" on public.listings
  for insert to authenticated with check (auth.uid() = seller_id and status = 'pending_review');

drop policy if exists "Sellers can edit pending listings" on public.listings;
drop policy if exists "Sellers can mark own approved listings sold" on public.listings;
drop policy if exists "Admins can review listings" on public.listings;
drop policy if exists "Owners and admins can update listings" on public.listings;
create policy "Owners and admins can update listings" on public.listings
  for update to authenticated
  using (
    ((select auth.uid()) = seller_id and status in ('pending_review','approved'))
    or (((select auth.jwt())->'app_metadata'->>'role') = 'admin' and status = 'pending_review')
  )
  with check (
    ((select auth.uid()) = seller_id and status in ('pending_review','sold'))
    or (((select auth.jwt())->'app_metadata'->>'role') = 'admin' and status in ('approved','rejected'))
  );

drop policy if exists "Sellers can delete pending listings" on public.listings;
create policy "Sellers can delete pending listings" on public.listings
  for delete to authenticated
  using ((select auth.uid()) = seller_id and status = 'pending_review');

-- Public product photos. Uploads are restricted to a user's own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-photos','listing-photos',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "Public can view listing photos" on storage.objects;
create policy "Public can view listing photos" on storage.objects
  for select using (bucket_id = 'listing-photos');

drop policy if exists "Users upload own listing photos" on storage.objects;
create policy "Users upload own listing photos" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'listing-photos' and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users update own listing photos" on storage.objects;
create policy "Users update own listing photos" on storage.objects
  for update to authenticated using (
    bucket_id = 'listing-photos' and (storage.foldername(name))[1] = auth.uid()::text
  ) with check (
    bucket_id = 'listing-photos' and (storage.foldername(name))[1] = auth.uid()::text
  );


-- Admins can approve or reject pending listings.
drop policy if exists "Admins can review listings" on public.listings;
create policy "Admins can review listings" on public.listings
  for update to authenticated
  using ((auth.jwt()->'app_metadata'->>'role') = 'admin' and status = 'pending_review')
  with check ((auth.jwt()->'app_metadata'->>'role') = 'admin' and status in ('approved','rejected'));
