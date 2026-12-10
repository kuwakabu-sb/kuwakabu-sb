create or replace function public.guard_listing_owner_update()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  if (select auth.jwt())->'app_metadata'->>'role' = 'admin' then
    return new;
  end if;
  if (old.seller_id = (select auth.uid())) then
    if old.status = 'pending_review' and new.status <> 'pending_review' then
      raise exception '審査中の出品ステータスは変更できません。';
    elsif old.status = 'approved' and new.status not in ('pending_review','approved','sold') then
      raise exception '掲載中の商品は再審査中、掲載中または売却済みにのみ変更できます。';
    elsif old.status not in ('pending_review','approved') then
      raise exception 'この商品は編集できません。';
    end if;
  end if;
  return new;
end;
$$;