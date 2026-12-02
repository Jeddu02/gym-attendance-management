-- Disposable native synthetic database after the member feedback add-on. PHC strings are fixtures;
-- real PIN hashing, dummy verification and Edge orchestration have separate tests.
\set ON_ERROR_STOP on
BEGIN;
DO $guard$
BEGIN
    IF current_database() <> 'gymforce_batch1_synthetic'
       OR current_setting('gymforce.synthetic_run_id', true) IS NULL THEN
        RAISE EXCEPTION 'Synthetic member feedback target required';
    END IF;
END;
$guard$;
INSERT INTO private.owner_access(user_id,is_active)
VALUES ('00000000-0000-4000-8000-000000000001',true) ON CONFLICT (user_id) DO NOTHING;
SET LOCAL ROLE service_role;
DO $prepare_and_commit$
DECLARE
    v_owner constant uuid:='00000000-0000-4000-8000-000000000001';
    v_phc constant text:='$argon2id$v=19$m=65536,t=3,p=1$c3ludGhldGljLXNhbHQ$ZmFrZS12ZXJpZmllci1ub3QtYS1yZWFsLXBpbg';
    v_member jsonb; v_candidate jsonb; v_mobile_candidate jsonb; v_plan jsonb; v_purchase jsonb; v_payment jsonb; v_result jsonb;
BEGIN
    v_member:=api.owner_register_member(v_owner,'Member check-in synthetic',decode(repeat('91',32),'hex'),decode(repeat('92',32),'hex'));
    PERFORM set_config('gymforce.checkin_member',v_member->>'id',true);
    IF api.prepare_member_checkin(v_member->>'member_code',NULL) IS NOT NULL THEN
        RAISE EXCEPTION 'Unenrolled member had a credential candidate';
    END IF;
    v_result := api.owner_list_members(v_owner, v_member->>'member_code')->0;
    IF v_result->'pinEnrolled' IS DISTINCT FROM 'false'::jsonb THEN RAISE EXCEPTION 'Unenrolled PIN status incorrect'; END IF;
    BEGIN
        PERFORM api.owner_list_members('00000000-0000-4000-8000-000000000002');
        RAISE EXCEPTION 'Non-Owner could read the member directory';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    PERFORM api.owner_create_verified_pin_enrollment_token(v_owner,(v_member->>'id')::uuid,repeat('c',64),'Synthetic in-person identity verified');
    PERFORM api.member_enroll_pin(repeat('c',64),v_phc);
    v_result := api.owner_list_members(v_owner, v_member->>'member_code')->0;
    IF v_result->'pinEnrolled' IS DISTINCT FROM 'true'::jsonb
       OR (SELECT array_agg(key ORDER BY key) FROM jsonb_object_keys(v_result) AS key)
           IS DISTINCT FROM ARRAY['createdAt','fullName','id','memberCode','pinEnrolled','status'] THEN
        RAISE EXCEPTION 'Owner PIN status missing or member directory returned unexpected fields';
    END IF;
    v_candidate:=api.prepare_member_checkin(v_member->>'member_code',NULL);
    v_mobile_candidate:=api.prepare_member_checkin(NULL,decode(repeat('91',32),'hex'));
    IF v_candidate->>'memberId' IS DISTINCT FROM v_member->>'id'
       OR v_candidate->>'passwordHash' IS DISTINCT FROM v_phc
       OR v_candidate->>'credentialVersion' IS DISTINCT FROM '1'
       OR v_candidate IS DISTINCT FROM v_mobile_candidate THEN
        RAISE EXCEPTION 'Trusted lookup omitted pending candidate or mismatched identifiers';
    END IF;
    IF api.prepare_member_checkin(v_member->>'member_code',decode(repeat('91',32),'hex')) IS NOT NULL
       OR api.prepare_member_checkin('MBR-000000000000',NULL) IS NOT NULL
       OR api.prepare_member_checkin(NULL,NULL) IS NOT NULL THEN
        RAISE EXCEPTION 'Malformed or unknown lookup did not return generic absence';
    END IF;
    v_result:=api.commit_member_checkin((v_member->>'id')::uuid,1);
    IF v_result->>'accepted' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Pending registration checked in'; END IF;
    PERFORM api.owner_approve_member(v_owner,(v_member->>'id')::uuid,'Synthetic approved registration');
    v_plan:=api.owner_save_membership_plan(v_owner,NULL,'Check-in synthetic monthly',300,true);
    v_purchase:=api.owner_create_membership_purchase(v_owner,(v_member->>'id')::uuid,(v_plan->>'id')::uuid);
    v_result:=api.commit_member_checkin((v_member->>'id')::uuid,1);
    IF v_result->>'accepted' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Unpaid approved member checked in'; END IF;
    v_payment:=api.owner_record_membership_payment(v_owner,gen_random_uuid(),(v_purchase->>'id')::uuid,300,'cash',NULL);
    PERFORM api.owner_confirm_membership_payment(v_owner,(v_payment->>'id')::uuid,true);
    v_result:=api.commit_member_checkin((v_member->>'id')::uuid,1);
    IF v_result->>'accepted' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Undated paid purchase checked in'; END IF;
    PERFORM api.owner_activate_membership_purchase(v_owner,(v_purchase->>'id')::uuid);
    PERFORM set_config('gymforce.checkin_purchase',v_purchase->>'id',true);
    v_result:=api.commit_member_checkin((v_member->>'id')::uuid,1);
    IF v_result IS DISTINCT FROM '{"accepted":true}'::jsonb THEN RAISE EXCEPTION 'Eligible member check-in failed'; END IF;
    v_result:=api.commit_member_checkin((v_member->>'id')::uuid,1);
    IF v_result IS DISTINCT FROM '{"accepted":true,"alreadyRecorded":true}'::jsonb THEN RAISE EXCEPTION 'Duplicate check-in outcome incorrect'; END IF;
END;
$prepare_and_commit$;
RESET ROLE;

DO $basis_and_retry_state$
DECLARE v_id uuid; v_at timestamptz;
BEGIN
    IF (SELECT count(*) FROM private.attendance_checkins WHERE member_id=current_setting('gymforce.checkin_member')::uuid)<>1 THEN
        RAISE EXCEPTION 'Duplicate check-in wrote multiple records';
    END IF;
    SELECT id,checked_in_at INTO STRICT v_id,v_at FROM private.attendance_checkins
    WHERE member_id=current_setting('gymforce.checkin_member')::uuid
      AND membership_purchase_id=current_setting('gymforce.checkin_purchase')::uuid
      AND attendance_status='valid' AND gym_local_date=(pg_catalog.clock_timestamp() AT TIME ZONE 'Asia/Manila')::date
      AND gym_local_date=(checked_in_at AT TIME ZONE 'Asia/Manila')::date;
    IF (SELECT count(*) FROM private.audit_events WHERE event_type='member.checked_in'
        AND details->>'member_id'=current_setting('gymforce.checkin_member'))<>1 THEN
        RAISE EXCEPTION 'Duplicate check-in rewrote audit history';
    END IF;
END;
$basis_and_retry_state$;

ROLLBACK;
