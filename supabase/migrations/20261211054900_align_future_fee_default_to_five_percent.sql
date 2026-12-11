-- Keep the configured future platform-fee rate aligned with the agreed 5% rate.
-- Fee accrual itself remains paused until payout setup is available.
alter table public.platform_fee_ledger
  alter column rate_basis_points set default 500;

comment on column public.platform_fee_ledger.rate_basis_points is
  'Basis points for future platform-fee entries. Fee accrual is currently paused until payout setup is available.';
