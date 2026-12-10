create or replace function public.block_listing_update_during_exchange()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.exchange_requests er
    where er.status = 'negotiating'
      and (er.listing_id = old.id or er.offered_listing_id = old.id)
  ) then
    raise exception using
      errcode = '55000',
      message = '交換交渉中の商品は編集・売却できません。交渉終了後に再度お試しください。';
  end if;

  return new;
end;
$$;

drop trigger if exists prevent_listing_update_during_exchange
  on public.listings;

create trigger prevent_listing_update_during_exchange
before update on public.listings
for each row
execute function public.block_listing_update_during_exchange();