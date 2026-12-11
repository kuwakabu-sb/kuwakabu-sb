create or replace function public.guard_listing_owner_update()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  -- Only the SECURITY DEFINER exchange-completion RPC sets this transaction-local
  -- marker after verifying both parties and both listing records.
  if pg_catalog.current_setting('app.exchange_completion', true) = 'on' then
    return new;
  end if;

  if coalesce((select auth.jwt())->'app_metadata'->>'role', '') = 'admin' then
    return new;
  end if;

  if old.seller_id = (select auth.uid()) then
    if old.status = 'rejected' and new.status <> 'pending_review' then
      raise exception '非承認の商品は修正して再審査に提出してください。';
    elsif old.status = 'pending_review' and new.status <> 'pending_review' then
      raise exception '審査中の出品ステータスは変更できません。';
    elsif old.status = 'approved' and new.status = 'sold' then
      raise exception '売却済みへの変更は注文完了処理でのみ行えます。注文機能を利用してください。';
    elsif old.status = 'approved' and new.status not in ('pending_review','approved','exchanged') then
      raise exception '掲載中の商品は再審査中または掲載中にのみ変更できます。';
    elsif old.status not in ('pending_review','approved','rejected') then
      raise exception 'この商品は編集できません。';
    end if;
  end if;

  return new;
end;
$function$;

create or replace function public.confirm_exchange_completion(p_request_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $function$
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

  select er.listing_id,er.offered_listing_id into v_listing_id,v_offered_listing_id
  from public.exchange_requests er where er.id=p_request_id;
  if v_listing_id is null then raise exception '交換申請が見つかりません。'; end if;

  perform 1 from public.listings l
    where l.id in (v_listing_id,v_offered_listing_id)
    order by l.id for update;

  select er.owner_id,er.requester_id,er.status,er.owner_confirmed_at,er.requester_confirmed_at
    into v_owner_id,v_requester_id,v_status,v_owner_confirmed_at,v_requester_confirmed_at
  from public.exchange_requests er where er.id=p_request_id for update;
  if v_status<>'negotiating' then raise exception 'この交換は完了確認できる状態ではありません。'; end if;

  if auth.uid()=v_owner_id then
    update public.exchange_requests
    set owner_confirmed_at=coalesce(owner_confirmed_at,now()),updated_at=now()
    where id=p_request_id;
  elsif auth.uid()=v_requester_id then
    update public.exchange_requests
    set requester_confirmed_at=coalesce(requester_confirmed_at,now()),updated_at=now()
    where id=p_request_id;
  else raise exception 'この交換を確認する権限がありません。'; end if;

  select er.owner_confirmed_at,er.requester_confirmed_at
    into v_owner_confirmed_at,v_requester_confirmed_at
  from public.exchange_requests er where er.id=p_request_id;
  if v_owner_confirmed_at is null or v_requester_confirmed_at is null then
    return 'waiting_for_other';
  end if;

  if not exists (
    select 1 from public.listings l
    where l.id=v_listing_id and l.seller_id=v_owner_id and l.status='approved'
  ) then raise exception '募集している商品が現在交換できる状態ではありません。'; end if;

  if v_offered_listing_id is not null and not exists (
    select 1 from public.listings l
    where l.id=v_offered_listing_id and l.seller_id=v_requester_id
      and l.status='approved' and l.listing_type in ('trade','both')
  ) then raise exception '希望者の商品が現在交換できる状態ではありません。'; end if;

  update public.exchange_requests
  set status='completed',completed_at=now(),updated_at=now()
  where id=p_request_id and status='negotiating';

  perform pg_catalog.set_config('app.exchange_completion','on',true);
  update public.listings set status='exchanged',updated_at=now()
  where id=v_listing_id and status='approved';
  if v_offered_listing_id is not null then
    update public.listings set status='exchanged',updated_at=now()
    where id=v_offered_listing_id and status='approved';
  end if;
  perform pg_catalog.set_config('app.exchange_completion','off',true);

  update public.exchange_requests
  set status='not_selected',updated_at=now()
  where id<>p_request_id and status='pending'
    and (
      listing_id in (v_listing_id,v_offered_listing_id)
      or offered_listing_id in (v_listing_id,v_offered_listing_id)
    );

  return 'completed';
end;
$function$;
