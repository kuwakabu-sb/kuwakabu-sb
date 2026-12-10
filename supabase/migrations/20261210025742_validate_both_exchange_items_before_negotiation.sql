
create or replace function public.select_exchange_candidate(p_request_id uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_listing_id uuid;
  v_offered_listing_id uuid;
  v_owner_id uuid;
  v_requester_id uuid;
  v_status text;
  v_listing_owner uuid;
begin
  if auth.uid() is null then raise exception 'ログインが必要です。'; end if;
  select er.listing_id, er.offered_listing_id, er.owner_id, er.requester_id, er.status
    into v_listing_id, v_offered_listing_id, v_owner_id, v_requester_id, v_status
  from public.exchange_requests er where er.id = p_request_id;
  if v_listing_id is null then raise exception '交換申請が見つかりません。'; end if;

  perform 1 from public.listings l where l.id = v_listing_id for update;
  if v_offered_listing_id is not null then
    perform 1 from public.listings l where l.id = v_offered_listing_id for update;
  end if;

  select l.seller_id into v_listing_owner from public.listings l
    where l.id = v_listing_id and l.status = 'approved' and l.listing_type in ('trade','both');
  if v_listing_owner is null or v_listing_owner <> auth.uid() or v_owner_id <> auth.uid() then
    raise exception 'この交換候補を選ぶ権限がありません。';
  end if;
  if v_status <> 'pending' then raise exception 'この候補は選択できる状態ではありません。'; end if;

  if v_offered_listing_id is not null and not exists (
    select 1 from public.listings l
    where l.id = v_offered_listing_id and l.seller_id = v_requester_id
      and l.status = 'approved' and l.listing_type in ('trade','both')
  ) then
    raise exception '希望者が交換に出した商品は現在交換できる状態ではありません。';
  end if;

  if exists (select 1 from public.exchange_requests er where er.listing_id = v_listing_id and er.status = 'negotiating') then
    raise exception 'すでに別の希望者と交渉中です。';
  end if;
  update public.exchange_requests set status = 'negotiating', selected_at = now(), updated_at = now()
    where id = p_request_id and status = 'pending';
  if not found then raise exception '候補の選択に失敗しました。再読み込みしてください。'; end if;
  return p_request_id;
end;
$$;

create or replace function public.complete_exchange(p_request_id uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_listing_id uuid;
  v_offered_listing_id uuid;
  v_owner_id uuid;
  v_requester_id uuid;
begin
  if auth.uid() is null then raise exception 'ログインが必要です。'; end if;
  select er.listing_id, er.offered_listing_id into v_listing_id, v_offered_listing_id
  from public.exchange_requests er where er.id = p_request_id;
  if v_listing_id is null then raise exception '交換申請が見つかりません。'; end if;

  perform 1 from public.listings l where l.id = v_listing_id for update;
  if v_offered_listing_id is not null then
    perform 1 from public.listings l where l.id = v_offered_listing_id for update;
  end if;

  select er.owner_id, er.requester_id into v_owner_id, v_requester_id
  from public.exchange_requests er
  where er.id = p_request_id and er.status = 'negotiating'
  for update;
  if v_owner_id is null or v_owner_id <> auth.uid() then
    raise exception '交渉中の交換を完了できる権限がありません。';
  end if;

  if not exists (select 1 from public.listings l where l.id = v_listing_id and l.seller_id = v_owner_id and l.status = 'approved') then
    raise exception '募集している商品が現在交換できる状態ではありません。';
  end if;
  if v_offered_listing_id is not null and not exists (
    select 1 from public.listings l where l.id = v_offered_listing_id
      and l.seller_id = v_requester_id and l.status = 'approved'
      and l.listing_type in ('trade','both')
  ) then
    raise exception '希望者の商品が現在交換できる状態ではありません。';
  end if;

  update public.exchange_requests set status = 'completed', completed_at = now(), updated_at = now()
  where id = p_request_id and status = 'negotiating';
  update public.listings set status = 'exchanged', updated_at = now() where id = v_listing_id and status = 'approved';
  if v_offered_listing_id is not null then
    update public.listings set status = 'exchanged', updated_at = now() where id = v_offered_listing_id and status = 'approved';
  end if;
  update public.exchange_requests set status = 'not_selected', updated_at = now()
  where listing_id = v_listing_id and status = 'pending';
  return p_request_id;
end;
$$;
