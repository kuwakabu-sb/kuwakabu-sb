-- Keep the original unique indexes; remove the redundant duplicates added during fee-ledger hardening.
drop index if exists public.platform_fee_ledger_exchange_once_idx;
drop index if exists public.platform_fee_ledger_order_once_idx;
