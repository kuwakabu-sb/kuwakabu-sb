create or replace function private.classify_beetle_size_record()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    -- A checkbox and a non-empty URL do not prove that the photo shows
    -- the correct beetle or a readable, genuine measurement.
    new.status := 'needs_review';
    new.review_reason := '測定写真と種類・サイズの目視確認が必要です。';
    new.reviewed_by := null;
    new.reviewed_at := null;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
