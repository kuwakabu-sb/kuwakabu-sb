
alter table public.exchange_requests
  add column if not exists owner_confirmed_at timestamptz,
  add column if not exists requester_confirmed_at timestamptz;

drop function if exists public.complete_exchange(uuid);

create or replace function public.confirm_exchange_completion(p_request_id uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  v_listing_id uuid;
  v_offered_listing_id uuid;
  v_owner_id uuid;
  v_requester_id uuid;
  v_status text;
  v_owner_confirmed_at timestamptz;
  v_requester_confirmed_at timestamptz;
begin
  if auth.uid() is null then raise exception 'ログインが必要です。'; end if;

  select er.listing_id, er.offered_listing_id into v_listing_id, v_offered_listing_id
  from public.exchange_requests er where er.id = p_request_id;
  if v_listing_id is null then raise exception '交換申請が見つかりません。'; end if;

  perform 1 from public.listings l where l.id = v_listing_id for update;
  if v_offered_listing_id is not null then
    perform 1 from public.listings l where l.id = v_offered_listing_id for update;
  end if;

  select er.owner_id, er.requester_id, er.status, er.owner_confirmed_at, er.requester_confirmed_at
    into v_owner_id, v_requester_id, v_status, v_owner_confirmed_at, v_requester_confirmed_at
  from public.exchange_requests er where er.id = p_request_id for update;

  if v_status <> 'negotiating' then raise exception 'この交換は完了確認できる状態ではありません。'; end if;
  if auth.uid() = v_owner_id then
    update public.exchange_requests set owner_confirmed_at = coalesce(owner_confirmed_at, now()), updated_at = now()
      where id = p_request_id;
  elsif auth.uid() = v_requester_id then
    update public.exchange_requests set requester_confirmed_at = coalesce(requester_confirmed_at, now()), updated_at = now()
      where id = p_request_id;
  else
    raise exception 'この交換を確認する権限がありません。';
  end if;

  select er.owner_confirmed_at, er.requester_confirmed_at into v_owner_confirmed_at, v_requester_confirmed_at
  from public.exchange_requests er where er.id = p_request_id;

  if v_owner_confirmed_at is null or v_requester_confirmed_at is null then
    return 'waiting_for_other';
  end if;

  if not exists (
    select 1 from public.listings l where l.id = v_listing_id
      and l.seller_id = v_owner_id and l.status = 'approved'
  ) then raise exception '募集している商品が現在交換できる状態ではありません。'; end if;

  if v_offered_listing_id is not null and not exists (
    select 1 from public.listings l where l.id = v_offered_listing_id
      and l.seller_id = v_requester_id and l.status = 'approved'
      and l.listing_type in ('trade','both')
  ) then raise exception '希望者の商品が現在交換できる状態ではありません。'; end if;

  update public.exchange_requests set status = 'completed', completed_at = now(), updated_at = now()
    where id = p_request_id and status = 'negotiating';
  update public.listings set status = 'exchanged', updated_at = now()
    where id = v_listing_id and status = 'approved';
  if v_offered_listing_id is not null then
    update public.listings set status = 'exchanged', updated_at = now()
      where id = v_offered_listing_id and status = 'approved';
  end if;
  update public.exchange_requests set status = 'not_selected', updated_at = now()
    where listing_id = v_listing_id and status = 'pending';
  return 'completed';
end;
$$;

revoke all on function public.confirm_exchange_completion(uuid) from public, anon;
grant execute on function public.confirm_exchange_completion(uuid) to authenticated;
