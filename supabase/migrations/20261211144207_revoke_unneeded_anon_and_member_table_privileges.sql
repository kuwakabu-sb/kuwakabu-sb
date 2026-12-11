revoke all privileges on table public.platform_fee_payment_requests from anon;
revoke references, trigger, truncate on table public.platform_fee_payment_requests from authenticated;
revoke insert, update, delete on table storage.objects from anon;
