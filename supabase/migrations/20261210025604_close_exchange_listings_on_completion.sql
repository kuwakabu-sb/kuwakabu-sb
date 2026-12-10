
alter table public.listings drop constraint if exists listings_status_check;
alter table public.listings add constraint listings_status_check
  check (status in ('pending_review','approved','rejected','sold','exchanged'));

create or replace function public.complete_exchange(p_request_id uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_listing_id uuid;
  v_offered_listing_id uuid;
  v_owner_id uuid;
begin
  if auth.uid() is null then raise exception 'ログインが必要です。'; end if;
  select er.listing_id, er.offered_listing_id, er.owner_id
    into v_listing_id, v_offered_listing_id, v_owner_id
  from public.exchange_requests er
  where er.id = p_request_id and er.status = 'negotiating'
  for update;
  if v_listing_id is null or v_owner_id <> auth.uid() then
    raise exception '交渉中の交換を完了できる権限がありません。';
  end if;

  update public.exchange_requests
  set status = 'completed', completed_at = now(), updated_at = now()
  where id = p_request_id and status = 'negotiating';

  update public.listings set status = 'exchanged', updated_at = now()
  where id = v_listing_id and status = 'approved';
  if v_offered_listing_id is not null then
    update public.listings set status = 'exchanged', updated_at = now()
    where id = v_offered_listing_id and status = 'approved';
  end if;

  update public.exchange_requests set status = 'not_selected', updated_at = now()
  where listing_id = v_listing_id and status = 'pending';
  return p_request_id;
end;
$$;
