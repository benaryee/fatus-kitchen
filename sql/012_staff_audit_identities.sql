BEGIN;

-- Staff rows are currently audit identities only: they are referenced by batch,
-- temperature, verification and status records, but have no password and cannot
-- sign in (the dashboard authenticates with STAFF_API_KEY). Keep requiring MFA for
-- any staff account that can log in, without forcing a false mfa_enabled flag on
-- identities that cannot.
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_staff_mfa_ck;
ALTER TABLE users ADD CONSTRAINT users_staff_mfa_ck
  CHECK (user_type <> 'STAFF' OR mfa_enabled OR password_hash IS NULL);

COMMIT;
