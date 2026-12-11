-- This function is invoked by a database trigger only. It is not an RPC.
-- Revoke the default PUBLIC execute privilege without affecting trigger execution.
revoke all on function public.block_listing_update_during_exchange() from public, anon, authenticated;
