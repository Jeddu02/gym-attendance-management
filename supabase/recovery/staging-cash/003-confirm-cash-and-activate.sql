SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '15s';

DO $preflight$
BEGIN
    IF current_user <> 'postgres' OR session_user <> 'postgres'
       OR current_setting('gymforce.staging_project_ref', true) IS DISTINCT FROM 'yucmfsjvjskefrxfhtbd'
       OR to_regprocedure('api.staging_linked_member_checkin(text)') IS NULL
       OR pg_has_role('postgres', 'gym_owner_executor', 'SET')
       OR has_schema_privilege('gym_owner_executor', 'api', 'CREATE') THEN
        RAISE EXCEPTION 'Unexpected staging cash activation migration context';
    END IF;
END;
$preflight$;

GRANT gym_owner_executor TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET TRUE GRANTED BY postgres;
GRANT CREATE ON SCHEMA api TO gym_owner_executor;

CREATE FUNCTION api.staging_confirm_cash_and_activate_membership(p_actor_user_id uuid, p_payment_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
AS $confirm$
DECLARE
    v_member_id uuid;
    v_payment private.payment_records%ROWTYPE;
    v_term jsonb;
BEGIN
    IF api.is_active_owner_for_user(p_actor_user_id) IS DISTINCT FROM true THEN
        RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'OWNER_ACCESS_REQUIRED';
    END IF;
    IF p_payment_id IS NULL THEN
        RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'INVALID_PAYMENT_CONFIRMATION';
    END IF;

    -- Payment and purchase identities are immutable. Lock the member first, as
    -- activation and correction do, then serialize all decisions on the receipt.
    SELECT p.member_id INTO v_member_id
    FROM private.payment_records r
    JOIN private.membership_purchases p ON p.id = r.target_membership_purchase_id
    WHERE r.id = p_payment_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'PAYMENT_NOT_FOUND';
    END IF;
    PERFORM id FROM private.members WHERE id = v_member_id FOR UPDATE;

    SELECT * INTO STRICT v_payment FROM private.payment_records WHERE id = p_payment_id FOR UPDATE;
    IF v_payment.payment_method IS DISTINCT FROM 'cash' THEN
        RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'CASH_PAYMENT_REQUIRED';
    END IF;

    IF v_payment.verification_status = 'recorded' THEN
        PERFORM api.owner_confirm_membership_payment(p_actor_user_id, p_payment_id, false);
    ELSIF v_payment.verification_status <> 'confirmed' OR NOT EXISTS (
        SELECT 1 FROM private.payment_allocations
        WHERE payment_id = p_payment_id AND membership_purchase_id = v_payment.target_membership_purchase_id
    ) THEN
        RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'PAYMENT_NOT_AWAITING_DECISION';
    END IF;

    v_term := api.owner_activate_membership_purchase(p_actor_user_id, v_payment.target_membership_purchase_id);
    RETURN jsonb_build_object(
        'paymentId', p_payment_id,
        'purchaseId', v_payment.target_membership_purchase_id,
        'verificationStatus', 'confirmed',
        'purchaseStatus', v_term->>'purchaseStatus',
        'activationDate', v_term->>'activationDate',
        'expiryDate', v_term->>'expiryDate',
        'replayed', (v_term->>'replayed')::boolean
    );
END;
$confirm$;

ALTER FUNCTION api.staging_confirm_cash_and_activate_membership(uuid,uuid) OWNER TO gym_owner_executor;
REVOKE ALL ON FUNCTION api.staging_confirm_cash_and_activate_membership(uuid,uuid)
    FROM PUBLIC, anon, authenticated, service_role, gym_public_executor;
GRANT EXECUTE ON FUNCTION api.staging_confirm_cash_and_activate_membership(uuid,uuid) TO service_role;

CREATE OR REPLACE FUNCTION api.staging_issue_member_link(p_actor uuid, p_member_id uuid, p_link_hash text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    IF api.is_active_owner_for_user(p_actor) IS DISTINCT FROM true THEN
        RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'OWNER_ACCESS_REQUIRED';
    END IF;
    IF p_link_hash IS NULL OR p_link_hash !~ '^[a-f0-9]{64}$'
        OR private.member_checkin_eligible_purchase(p_member_id, clock_timestamp()) IS NULL
    THEN RETURN false; END IF;
    INSERT INTO private.staging_member_devices(member_id, link_hash, link_expires_at)
    VALUES (p_member_id, p_link_hash, clock_timestamp() + interval '15 minutes')
    ON CONFLICT (member_id) DO UPDATE SET link_hash = EXCLUDED.link_hash, link_expires_at = EXCLUDED.link_expires_at,
        device_hash = NULL, device_expires_at = NULL;
    PERFORM api.append_audit_event('members', p_actor, 'member.phone_link_issued', 'member', p_member_id::text,
        jsonb_build_object('reason', 'In-person identity review before creating a one-time phone link.'));
    RETURN true;
END;
$$;

REVOKE CREATE ON SCHEMA api FROM gym_owner_executor;
REVOKE gym_owner_executor FROM postgres GRANTED BY postgres;

DO $verify$
DECLARE f regprocedure := 'api.staging_confirm_cash_and_activate_membership(uuid,uuid)'::regprocedure;
BEGIN
    IF pg_has_role('postgres', 'gym_owner_executor', 'SET')
       OR has_schema_privilege('gym_owner_executor', 'api', 'CREATE')
       OR has_function_privilege('anon', f, 'EXECUTE')
       OR has_function_privilege('authenticated', f, 'EXECUTE')
       OR NOT has_function_privilege('service_role', f, 'EXECUTE') THEN
        RAISE EXCEPTION 'Unexpected staging cash activation privileges';
    END IF;
END;
$verify$;
