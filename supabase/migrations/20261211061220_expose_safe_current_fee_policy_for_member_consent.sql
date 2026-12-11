-- Expose only the current fee state and required consent version to signed-in members.
create or replace function public.get_current_platform_fee_policy()
returns table (
  fees_paused boolean,
  fee_rate_basis_points integer,
  terms_version text
)
language sql
stable
security definer
set search_path = ''
as $function$
  select
    s.fees_paused,
    s.fee_rate_basis_points,
    case when s.fees_paused then '2026-12-11-0pct' else '2026-12-11-5pct' end
  from private.platform_fee_settings s
  where s.singleton = true;
$function$;

revoke all on function public.get_current_platform_fee_policy() from public, anon;
grant execute on function public.get_current_platform_fee_policy() to authenticated;
