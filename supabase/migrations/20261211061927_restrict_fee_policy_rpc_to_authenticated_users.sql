-- Only signed-in users need the current fee policy RPC for their consent screen.
-- The public terms page displays the currently active 0% growth-period policy as static text.
revoke execute on function public.get_current_platform_fee_policy() from anon;
grant execute on function public.get_current_platform_fee_policy() to authenticated;
