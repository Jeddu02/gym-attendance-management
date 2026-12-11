BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '20s';

DO $fixtures$
DECLARE
    owner_id uuid;
BEGIN
    IF to_regprocedure('api.staging_linked_member_checkin(text)') IS NULL THEN
        RAISE EXCEPTION 'Staging entrance schema required';
    END IF;
    SELECT user_id INTO STRICT owner_id FROM private.owner_access WHERE is_active LIMIT 1;
    PERFORM set_config('gymforce.activation_test_owner', owner_id::text, true);
END;
$fixtures$;

SET LOCAL ROLE service_role;
DO $exercise$
DECLARE
    owner_id uuid := current_setting('gymforce.activation_test_owner')::uuid;
    member_id uuid;
    plan_id uuid;
    purchase_id uuid;
    payment_id uuid;
    first_payment_id uuid;
    first_purchase_id uuid;
    confirmed jsonb;
    replay jsonb;
    renewal jsonb;
    link_hash text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
    device_hash text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
BEGIN
    member_id := (api.owner_register_member(owner_id, 'Synthetic staging cash activation',
        uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid()),
        uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid()))->>'id')::uuid;
    PERFORM api.owner_approve_member(owner_id, member_id, 'Synthetic identity verified');
    plan_id := (api.owner_save_membership_plan(owner_id, NULL, 'Synthetic activation term', 500, true)->>'id')::uuid;
    purchase_id := (api.owner_create_membership_purchase(owner_id, member_id, plan_id)->>'id')::uuid;
    payment_id := (api.owner_record_membership_payment(owner_id, gen_random_uuid(), purchase_id, 500, 'cash', NULL)->>'id')::uuid;
    first_payment_id := payment_id;
    first_purchase_id := purchase_id;

    IF api.staging_issue_member_link(owner_id, member_id, link_hash) IS DISTINCT FROM false THEN
        RAISE EXCEPTION 'A merely recorded payment enabled phone linking';
    END IF;
    BEGIN
        PERFORM api.staging_confirm_cash_and_activate_membership(gen_random_uuid(), payment_id);
        RAISE EXCEPTION 'A non-Owner could confirm cash';
    EXCEPTION WHEN insufficient_privilege THEN
        IF SQLERRM <> 'OWNER_ACCESS_REQUIRED' THEN RAISE; END IF;
    END;

    confirmed := api.staging_confirm_cash_and_activate_membership(owner_id, payment_id);
    replay := api.staging_confirm_cash_and_activate_membership(owner_id, payment_id);
    IF confirmed->>'verificationStatus' IS DISTINCT FROM 'confirmed'
       OR confirmed->>'purchaseStatus' IS DISTINCT FROM 'active'
       OR (confirmed->>'activationDate')::date IS DISTINCT FROM (clock_timestamp() AT TIME ZONE 'Asia/Manila')::date
       OR confirmed->>'replayed' IS DISTINCT FROM 'false'
       OR replay->>'replayed' IS DISTINCT FROM 'true'
       OR (replay - 'replayed') IS DISTINCT FROM (confirmed - 'replayed') THEN
        RAISE EXCEPTION 'Confirmation or replay returned an incorrect membership term';
    END IF;
    IF api.staging_issue_member_link(owner_id, member_id, link_hash) IS DISTINCT FROM true
       OR api.staging_redeem_member_link(link_hash, device_hash) IS DISTINCT FROM true THEN
        RAISE EXCEPTION 'Phone linking failed after the atomic activation';
    END IF;

    purchase_id := (api.owner_create_membership_purchase(owner_id, member_id, plan_id)->>'id')::uuid;
    payment_id := (api.owner_record_membership_payment(owner_id, gen_random_uuid(), purchase_id, 500, 'cash', NULL)->>'id')::uuid;
    renewal := api.staging_confirm_cash_and_activate_membership(owner_id, payment_id);
    IF (renewal->>'activationDate')::date IS DISTINCT FROM (confirmed->>'expiryDate')::date + 1 THEN
        RAISE EXCEPTION 'An early renewal did not follow the first term';
    END IF;

    purchase_id := (api.owner_create_membership_purchase(owner_id, member_id, plan_id)->>'id')::uuid;
    payment_id := (api.owner_record_membership_payment(owner_id, gen_random_uuid(), purchase_id, 500, 'cash', NULL)->>'id')::uuid;
    BEGIN
        PERFORM api.staging_confirm_cash_and_activate_membership(owner_id, payment_id);
        RAISE EXCEPTION 'An additional prepaid term was activated';
    EXCEPTION WHEN invalid_parameter_value THEN
        IF SQLERRM <> 'FUTURE_MEMBERSHIP_TERM_ALREADY_EXISTS' THEN RAISE; END IF;
    END;
    PERFORM set_config('gymforce.activation_test_first_payment', first_payment_id::text, true);
    PERFORM set_config('gymforce.activation_test_first_purchase', first_purchase_id::text, true);
    PERFORM set_config('gymforce.activation_test_conflicting_payment', payment_id::text, true);
END;
$exercise$;
RESET ROLE;

DO $ledger$
<<fixtures>>
DECLARE
    payment_id uuid := current_setting('gymforce.activation_test_first_payment')::uuid;
    purchase_id uuid := current_setting('gymforce.activation_test_first_purchase')::uuid;
    conflicting_payment_id uuid := current_setting('gymforce.activation_test_conflicting_payment')::uuid;
BEGIN
    IF (SELECT count(*) FROM private.payment_allocations a
        WHERE a.payment_id = fixtures.payment_id AND a.membership_purchase_id = purchase_id) <> 1
       OR (SELECT count(*) FROM private.payment_events e
           WHERE e.payment_id = fixtures.payment_id AND e.event_type = 'payment.confirmed') <> 1
       OR (SELECT count(*) FROM private.audit_events
           WHERE subject_id = purchase_id::text AND event_type = 'membership_purchase.activated') <> 1 THEN
        RAISE EXCEPTION 'Retry duplicated or omitted ledger or audit records';
    END IF;
    IF (SELECT verification_status FROM private.payment_records WHERE id = conflicting_payment_id) IS DISTINCT FROM 'recorded'
       OR EXISTS (SELECT 1 FROM private.payment_allocations a WHERE a.payment_id = conflicting_payment_id) THEN
        RAISE EXCEPTION 'Activation failure left a partial confirmation';
    END IF;
END;
$ledger$;

ROLLBACK;
SELECT 'Staging cash activation and rollback checks passed' AS result;
