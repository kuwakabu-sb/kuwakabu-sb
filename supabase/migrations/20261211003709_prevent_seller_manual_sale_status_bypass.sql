create or replace function public.guard_listing_owner_update()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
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
    elsif old.status = 'approved' and new.status not in ('pending_review','approved') then
      raise exception '掲載中の商品は再審査中または掲載中にのみ変更できます。';
    elsif old.status not in ('pending_review','approved','rejected') then
      raise exception 'この商品は編集できません。';
    end if;
  end if;

  return new;
end;
$function$;
