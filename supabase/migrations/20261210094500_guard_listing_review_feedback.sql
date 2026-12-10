-- Enforce admin review feedback in the database, not only in the browser.
create or replace function public.guard_listing_review_feedback()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if new.status = 'rejected' then
    if new.review_note is null
       or char_length(btrim(new.review_note)) < 5
       or char_length(btrim(new.review_note)) > 500 then
      raise exception '非承認理由を5〜500文字で入力してください。';
    end if;
  elsif new.status = 'approved' then
    new.review_note := null;
  end if;

  return new;
end;
$function$;

drop trigger if exists listings_guard_review_feedback on public.listings;
create trigger listings_guard_review_feedback
before update of status, review_note on public.listings
for each row
execute function public.guard_listing_review_feedback();

revoke all on function public.guard_listing_review_feedback() from public, anon, authenticated;
