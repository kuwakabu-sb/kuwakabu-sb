create table if not exists public.beetle_size_records (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 species text not null check(char_length(btrim(species)) between 1 and 120),
 sex text not null check(sex in ('male','female')), size_mm numeric(6,2) not null check(size_mm>0 and size_mm<=1000),
 origin text, bloodline text, evidence_photo_url text not null, measurement_visible boolean not null default false,
 status text not null default 'needs_review' check(status in ('published','needs_review','rejected')),
 review_reason text, reviewed_by uuid references auth.users(id), reviewed_at timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists beetle_size_records_rank_idx on public.beetle_size_records(species,sex,size_mm desc) where status='published';
create index if not exists beetle_size_records_user_idx on public.beetle_size_records(user_id,created_at desc);
create table if not exists public.beetle_size_reports (
 id uuid primary key default gen_random_uuid(), record_id uuid not null references public.beetle_size_records(id) on delete cascade,
 reporter_id uuid not null references auth.users(id) on delete cascade,
 reason text not null check(reason in ('size_exaggeration','wrong_species','photo_or_measurement','other')),
 details text check(details is null or char_length(details)<=1500),
 status text not null default 'open' check(status in ('open','reviewing','resolved','dismissed')),
 created_at timestamptz not null default now(), unique(record_id,reporter_id)
);
create table if not exists public.beetle_size_admin_inbox (
 id uuid primary key default gen_random_uuid(), record_id uuid references public.beetle_size_records(id) on delete cascade,
 report_id uuid references public.beetle_size_reports(id) on delete cascade,
 inbox_type text not null check(inbox_type in ('suspicious_record','user_report')),
 message text not null, status text not null default 'open' check(status in ('open','handled')),
 created_at timestamptz not null default now(), handled_at timestamptz,
 check((record_id is not null and report_id is null) or (record_id is null and report_id is not null))
);
create index if not exists beetle_size_admin_inbox_open_idx on public.beetle_size_admin_inbox(created_at desc) where status='open';
alter table public.beetle_size_records enable row level security;
alter table public.beetle_size_reports enable row level security;
alter table public.beetle_size_admin_inbox enable row level security;
create policy "Published beetle size records are public" on public.beetle_size_records for select to anon,authenticated using(status='published');
create policy "Owners and admins can view beetle size records" on public.beetle_size_records for select to authenticated using(user_id=(select auth.uid()) or ((select auth.jwt())->'app_metadata'->>'role')='admin');
create policy "Members submit own beetle size records" on public.beetle_size_records for insert to authenticated with check(user_id=(select auth.uid()));
create policy "Admins review beetle size records" on public.beetle_size_records for update to authenticated using(((select auth.jwt())->'app_metadata'->>'role')='admin') with check(((select auth.jwt())->'app_metadata'->>'role')='admin');
create policy "Members submit beetle size reports" on public.beetle_size_reports for insert to authenticated with check(reporter_id=(select auth.uid()) and exists(select 1 from public.beetle_size_records r where r.id=record_id and r.status='published' and r.user_id<>(select auth.uid())));
create policy "Only admins view beetle size reports" on public.beetle_size_reports for select to authenticated using(((select auth.jwt())->'app_metadata'->>'role')='admin');
create policy "Only admins update beetle size reports" on public.beetle_size_reports for update to authenticated using(((select auth.jwt())->'app_metadata'->>'role')='admin') with check(((select auth.jwt())->'app_metadata'->>'role')='admin');
create policy "Only admins view beetle size inbox" on public.beetle_size_admin_inbox for select to authenticated using(((select auth.jwt())->'app_metadata'->>'role')='admin');
create policy "Only admins update beetle size inbox" on public.beetle_size_admin_inbox for update to authenticated using(((select auth.jwt())->'app_metadata'->>'role')='admin') with check(((select auth.jwt())->'app_metadata'->>'role')='admin');
revoke all on public.beetle_size_records from anon,authenticated; grant select on public.beetle_size_records to anon,authenticated; grant insert,update on public.beetle_size_records to authenticated;
revoke all on public.beetle_size_reports from anon,authenticated; grant insert,select,update on public.beetle_size_reports to authenticated;
revoke all on public.beetle_size_admin_inbox from anon,authenticated; grant select,update on public.beetle_size_admin_inbox to authenticated;
create or replace function private.classify_beetle_size_record() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
  if new.measurement_visible is true and nullif(btrim(new.evidence_photo_url),'') is not null and new.size_mm between 1 and 200 and char_length(btrim(new.species)) between 1 and 120 then
   new.status:='published'; new.review_reason:=null;
  else new.status:='needs_review'; new.review_reason:='測定写真またはサイズの確認が必要です。'; end if;
  new.reviewed_by:=null; new.reviewed_at:=null;
 end if;
 new.updated_at:=now(); return new;
end; $$;
create trigger classify_beetle_size_record before insert or update on public.beetle_size_records for each row execute function private.classify_beetle_size_record();
create or replace function private.notify_beetle_size_admin_inbox() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='needs_review' then
  insert into public.beetle_size_admin_inbox(record_id,inbox_type,message) values(new.id,'suspicious_record','サイズ登録の確認が必要です：'||new.species||' / '||new.size_mm::text||'mm');
 end if; return new;
end; $$;
create trigger notify_beetle_size_admin_inbox after insert on public.beetle_size_records for each row execute function private.notify_beetle_size_admin_inbox();
create or replace function private.notify_beetle_size_report_admin() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.beetle_size_admin_inbox(report_id,inbox_type,message) values(new.id,'user_report','ランキング個体への通報：'||case new.reason when 'size_exaggeration' then 'サイズ誇張' when 'wrong_species' then '種類違い' when 'photo_or_measurement' then '写真・測定の問題' else 'その他' end);
 return new;
end; $$;
create trigger notify_beetle_size_report_admin after insert on public.beetle_size_reports for each row execute function private.notify_beetle_size_report_admin();
revoke all on function private.classify_beetle_size_record() from public,anon,authenticated;
revoke all on function private.notify_beetle_size_admin_inbox() from public,anon,authenticated;
revoke all on function private.notify_beetle_size_report_admin() from public,anon,authenticated;
