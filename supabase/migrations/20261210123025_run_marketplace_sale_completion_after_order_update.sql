drop trigger if exists marketplace_order_record_fee on public.marketplace_orders;
create trigger marketplace_order_record_fee
after update on public.marketplace_orders
for each row
execute function private.record_marketplace_sale_fee();