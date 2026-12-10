drop trigger if exists require_terms_acceptance_on_signup on auth.users;
create trigger require_terms_acceptance_on_signup
after insert on auth.users
for each row execute function private.record_required_terms_acceptance();
