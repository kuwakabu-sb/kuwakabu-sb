create table if not exists public.terms_acceptances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  terms_version text not null,
  accepted_at timestamptz not null default now(),
  unique (user_id, terms_version)
);

alter table public.terms_acceptances enable row level security;
revoke all on public.terms_acceptances from anon, authenticated;
grant select on public.terms_acceptances to authenticated;

drop policy if exists "Users can read own terms acceptance" on public.terms_acceptances;
create policy "Users can read own terms acceptance"
  on public.terms_acceptances for select to authenticated
  using (user_id = (select auth.uid()) or (select auth.jwt())->'app_metadata'->>'role' = 'admin');

create schema if not exists private;

create or replace function private.record_required_terms_acceptance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_version text := coalesce(new.raw_user_meta_data->>'accepted_terms_version', '');
begin
  if v_version <> '2026-12-11' then
    raise exception '会員登録には最新の利用規約への同意が必要です。' using errcode = '23514';
  end if;

  insert into public.terms_acceptances (user_id, terms_version)
  values (new.id, v_version)
  on conflict (user_id, terms_version) do nothing;

  return new;
end;
$$;

revoke all on function private.record_required_terms_acceptance() from public, anon, authenticated;
drop trigger if exists require_terms_acceptance_on_signup on auth.users;
create trigger require_terms_acceptance_on_signup
before insert on auth.users
for each row execute function private.record_required_terms_acceptance();
