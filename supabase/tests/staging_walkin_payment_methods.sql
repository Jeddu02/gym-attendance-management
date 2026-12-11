-- Disposable native PostgreSQL only. Run after the Phase 6.1B install.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL statement_timeout = '1s';
SET LOCAL lock_timeout = '100ms';

DO $guard$
BEGIN
    IF current_database() <> 'gymforce_batch1_synthetic'
       OR current_setting('gymforce.synthetic_run_id', true) IS NULL THEN
        RAISE EXCEPTION 'Synthetic walk-in payment target required';
    END IF;
END;
$guard$;

INSERT INTO private.owner_access(user_id, is_active)
VALUES ('00000000-0000-4000-8000-000000000001', true)
ON CONFLICT (user_id) DO NOTHING;

SET LOCAL ROLE service_role;
DO $methods$
DECLARE
    owner_id constant uuid := '00000000-0000-4000-8000-000000000001';
    fee constant numeric := 125;
    method text;
    digest bytea;
    ticket uuid;
    request_id uuid;
    operation_id uuid;
    outcome jsonb;
    payment jsonb;
    replay jsonb;
    before_report jsonb;
    after_report jsonb;
BEGIN
    PERFORM api.owner_set_walkin_fee(owner_id, fee, 'Synthetic walk-in payment methods');
    before_report := api.owner_dashboard_summary(owner_id);
    FOREACH method IN ARRAY ARRAY['cash', 'gcash', 'bank_transfer'] LOOP
        digest := sha256(convert_to('synthetic-walkin-' || method, 'UTF8'));
        ticket := (api.public_walkin_admit()->>'ticket')::uuid;
        IF api.public_walkin_bind(ticket, digest, 'create', method)->>'status' IS DISTINCT FROM 'allowed' THEN
            RAISE EXCEPTION 'Walk-in creation admission failed';
        END IF;
        outcome := api.public_walkin_execute(ticket, digest, 'create', method);
        IF outcome->>'classification' IS DISTINCT FROM 'PROVISIONAL_CREATED'
           OR outcome->'request'->>'paymentMethod' IS DISTINCT FROM method THEN
            RAISE EXCEPTION 'Walk-in provisional request failed';
        END IF;
        request_id := (outcome->'request'->>'id')::uuid;
        ticket := (api.public_walkin_admit()->>'ticket')::uuid;
        IF api.public_walkin_bind(ticket, digest, 'lookup', NULL)->>'status' IS DISTINCT FROM 'allowed' THEN
            RAISE EXCEPTION 'Walk-in lookup admission failed';
        END IF;
        replay := api.public_walkin_execute(ticket, digest, 'lookup', NULL);
        IF replay->>'classification' IS DISTINCT FROM 'PROVISIONAL_RECOVERED'
           OR replay->'request' IS DISTINCT FROM outcome->'request' THEN
            RAISE EXCEPTION 'Walk-in recovery returned a different request';
        END IF;

        after_report := api.owner_dashboard_summary(owner_id);
        IF after_report IS DISTINCT FROM before_report THEN
            RAISE EXCEPTION 'Provisional walk-in affected attendance or confirmed income';
        END IF;

        operation_id := gen_random_uuid();
        payment := api.owner_confirm_walkin(owner_id, request_id, operation_id, fee, method, method <> 'cash');
        replay := api.owner_confirm_walkin(owner_id, request_id, operation_id, fee, method, method <> 'cash');
        IF payment->>'attendanceId' IS NULL OR payment->>'paymentId' IS NULL
           OR replay->>'attendanceId' IS DISTINCT FROM payment->>'attendanceId'
           OR replay->>'paymentId' IS DISTINCT FROM payment->>'paymentId'
           OR replay->>'replayed' IS DISTINCT FROM 'true' THEN
            RAISE EXCEPTION 'Owner confirmation or replay did not preserve payment and attendance';
        END IF;
        after_report := api.owner_dashboard_summary(owner_id);
        IF (after_report->>'todayValidCheckins')::integer IS DISTINCT FROM (before_report->>'todayValidCheckins')::integer + 1
           OR (after_report->>'confirmedWalkinIncomePhp')::numeric IS DISTINCT FROM (before_report->>'confirmedWalkinIncomePhp')::numeric + fee THEN
            RAISE EXCEPTION 'Confirmed walk-in did not reconcile in the Owner dashboard';
        END IF;
        before_report := after_report;
    END LOOP;
END;
$methods$;
ROLLBACK;
