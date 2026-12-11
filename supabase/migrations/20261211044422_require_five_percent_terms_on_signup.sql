-- Require explicit acceptance of the revised 5% terms at sign-up.
create or replace function private.record_required_terms_acceptance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_version text := coalesce(new.raw_user_meta_data->>'accepted_terms_version', '');
begin
  if v_version <> '2026-12-11-5pct' then
    raise exception '会員登録には最新の利用規約（運営手数料5％）への同意が必要です。'
      using errcode = '23514';
  end if;

  insert into public.terms_acceptances (user_id, terms_version)
  values (new.id, v_version)
  on conflict (user_id, terms_version) do nothing;

  return new;
end;
$function$;
