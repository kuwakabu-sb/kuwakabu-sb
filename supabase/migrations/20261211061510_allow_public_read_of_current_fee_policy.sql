-- The fee rate and pause state are public policy information shown on /terms.
grant execute on function public.get_current_platform_fee_policy() to anon, authenticated;
