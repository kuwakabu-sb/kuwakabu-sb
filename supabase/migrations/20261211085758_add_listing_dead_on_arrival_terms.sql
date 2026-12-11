alter table public.listings add column if not exists dead_on_arrival_policy text not null default 'not_specified';
alter table public.listings add column if not exists dead_on_arrival_details text;
do $$ begin
 if not exists(select 1 from pg_constraint where conrelid='public.listings'::regclass and conname='listings_dead_on_arrival_policy_check') then
  alter table public.listings add constraint listings_dead_on_arrival_policy_check check(dead_on_arrival_policy in ('not_specified','guarantee','no_guarantee'));
 end if;
end $$;