-- Let sellers correct rejected listings and send them back to admin review.
create or replace function public.guard_listing_owner_update()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if (select auth.jwt())->'app_metadata'->>'role' = 'admin' then
    return new;
  end if;

  if old.seller_id = (select auth.uid()) then
    if old.status = 'rejected' and new.status <> 'pending_review' then
      raise exception '非承認の商品は修正して再審査に提出してください。';
    elsif old.status = 'pending_review' and new.status <> 'pending_review' then
      raise exception '審査中の出品ステータスは変更できません。';
    elsif old.status = 'approved' and new.status not in ('pending_review','approved','sold') then
      raise exception '掲載中の商品は再審査中、掲載中または売却済みにのみ変更できます。';
    elsif old.status not in ('pending_review','approved','rejected') then
      raise exception 'この商品は編集できません。';
    end if;
  end if;

  return new;
end;
$$;

drop policy if exists "Owners and admins can update listings" on public.listings;
create policy "Owners and admins can update listings"
on public.listings
for update to authenticated
using (
  ((select auth.uid()) = seller_id and status in ('pending_review','approved','rejected'))
  or (((select auth.jwt())->'app_metadata'->>'role') = 'admin' and status = 'pending_review')
)
with check (
  (((select auth.uid()) = seller_id) and status in ('pending_review','approved','sold'))
  or (((select auth.jwt())->'app_metadata'->>'role') = 'admin' and status in ('approved','rejected'))
);
