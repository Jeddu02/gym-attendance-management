-- Staging review artifact. Apply from a trusted staging-only connection after preflight.
-- The caller must set gymforce.staging_project_ref in that connection before running.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '15s';

DO $staging_only$
BEGIN
    IF current_setting('gymforce.staging_project_ref', true) IS DISTINCT FROM 'yucmfsjvjskefrxfhtbd' THEN
        RAISE EXCEPTION 'Staging cash-only review requires the explicit GYMFORCE staging marker';
    END IF;
END;
$staging_only$;

CREATE FUNCTION private.staging_reject_noncash_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $cash_only$
BEGIN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'CASH_PAYMENT_REQUIRED';
END;
$cash_only$;

CREATE TRIGGER staging_payment_records_cash_only
BEFORE INSERT ON private.payment_records
FOR EACH ROW WHEN (NEW.payment_method IS DISTINCT FROM 'cash')
EXECUTE FUNCTION private.staging_reject_noncash_insert();

CREATE TRIGGER staging_walkin_requests_cash_only
BEFORE INSERT ON private.walkin_requests
FOR EACH ROW WHEN (NEW.requested_payment_method IS DISTINCT FROM 'cash')
EXECUTE FUNCTION private.staging_reject_noncash_insert();

REVOKE ALL ON FUNCTION private.staging_reject_noncash_insert()
FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
