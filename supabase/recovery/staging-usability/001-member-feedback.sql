-- Additive review artifact after the 37 core stages.
-- Preserves the executor owners, service-only RPC ACLs and historical migrations.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';

DO $preflight$
DECLARE
    target record;
    routine record;
BEGIN
    FOR target IN SELECT * FROM (VALUES
        ('api.commit_member_checkin(uuid,integer)'::regprocedure, 'gym_checkin_executor', '1056859ab12034ebb2a0b637e26c20bd'),
        ('api.owner_list_members(uuid,text,text,integer,integer)'::regprocedure, 'gym_owner_executor', '342dd9a2131e068c1a849694b053ebdf')
    ) AS expected(signature, executor, body_md5) LOOP
        SELECT proowner, prosecdef, proconfig, prosrc INTO STRICT routine
        FROM pg_proc WHERE oid = target.signature;
        IF pg_get_userbyid(routine.proowner) <> target.executor
           OR NOT routine.prosecdef
           OR routine.proconfig IS DISTINCT FROM ARRAY['search_path=""']
           OR md5(replace(routine.prosrc, chr(13) || chr(10), chr(10))) <> target.body_md5
           OR has_function_privilege('anon', target.signature, 'EXECUTE')
           OR has_function_privilege('authenticated', target.signature, 'EXECUTE')
           OR NOT has_function_privilege('service_role', target.signature, 'EXECUTE') THEN
            RAISE EXCEPTION 'Unexpected RPC baseline for %', target.signature;
        END IF;
    END LOOP;

    IF NOT has_column_privilege('gym_owner_executor', 'private.member_pin_credentials', 'member_id', 'SELECT')
       OR has_column_privilege('gym_owner_executor', 'private.member_pin_credentials', 'password_hash', 'SELECT')
       OR has_column_privilege('gym_owner_executor', 'private.member_pin_credentials', 'credential_version', 'SELECT')
       OR NOT EXISTS (SELECT 1 FROM pg_class WHERE oid = 'private.member_pin_credentials'::regclass
                      AND relrowsecurity AND relforcerowsecurity) THEN
        RAISE EXCEPTION 'Unexpected Owner PIN visibility boundary';
    END IF;

    IF NOT (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) THEN
        IF current_user <> 'postgres' OR session_user <> 'postgres'
           OR current_setting('server_version_num')::integer / 10000 <> 17 THEN
            RAISE EXCEPTION 'Expected PostgreSQL 17 migration identity';
        END IF;
        FOR target IN SELECT * FROM (VALUES ('gym_checkin_executor'), ('gym_owner_executor')) AS roles(executor) LOOP
            IF (SELECT count(*) FROM pg_auth_members WHERE roleid = target.executor::regrole) <> 1
               OR NOT EXISTS (SELECT 1 FROM pg_auth_members WHERE roleid = target.executor::regrole
                              AND member = 'postgres'::regrole AND pg_get_userbyid(grantor) = 'supabase_admin'
                              AND admin_option AND NOT inherit_option AND NOT set_option) THEN
                RAISE EXCEPTION 'Unexpected hosted role membership for %', target.executor;
            END IF;
            EXECUTE format('GRANT %I TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET FALSE GRANTED BY postgres', target.executor);
        END LOOP;
    END IF;
END;
$preflight$;

CREATE OR REPLACE FUNCTION api.commit_member_checkin(p_member_id uuid,p_credential_version integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
DECLARE v_member uuid; v_version integer; v_now timestamptz; v_today date; v_basis uuid; v_attendance uuid;
BEGIN
    IF p_member_id IS NULL OR p_credential_version IS NULL OR p_credential_version<1 THEN
        RETURN pg_catalog.jsonb_build_object('accepted',false);
    END IF;
    SELECT id INTO v_member FROM private.members WHERE id=p_member_id FOR UPDATE;
    IF NOT FOUND THEN RETURN pg_catalog.jsonb_build_object('accepted',false); END IF;
    SELECT credential_version INTO v_version FROM private.member_pin_credentials WHERE member_id=v_member;
    IF NOT FOUND OR v_version IS DISTINCT FROM p_credential_version THEN RETURN pg_catalog.jsonb_build_object('accepted',false); END IF;
    v_now:=pg_catalog.clock_timestamp();
    v_today:=(v_now AT TIME ZONE 'Asia/Manila')::date;
    v_basis:=private.member_checkin_eligible_purchase(v_member,v_now);
    IF v_basis IS NULL THEN RETURN pg_catalog.jsonb_build_object('accepted',false); END IF;
    -- Invalidated history cannot be replaced by an independent eligibility basis
    -- without a separate documented Owner resolution. Never restore old rows.
    IF EXISTS(SELECT 1 FROM private.attendance_checkins WHERE member_id=v_member AND gym_local_date=v_today AND attendance_status<>'valid') THEN
        RETURN pg_catalog.jsonb_build_object('accepted',false);
    END IF;
    IF EXISTS(SELECT 1 FROM private.attendance_checkins WHERE member_id=v_member AND gym_local_date=v_today AND attendance_status='valid') THEN
        RETURN pg_catalog.jsonb_build_object('accepted',true,'alreadyRecorded',true);
    END IF;
    INSERT INTO private.attendance_checkins(member_id,membership_purchase_id,gym_local_date,checked_in_at,attendance_status)
    VALUES(v_member,v_basis,v_today,v_now,'valid') RETURNING id INTO v_attendance;
    PERFORM api.append_audit_event('attendance',NULL,'member.checked_in','attendance',v_attendance::text,
        pg_catalog.jsonb_build_object('reason','Current approved paid membership and server-verified PIN credential version.',
            'member_id',v_member,'membership_purchase_id',v_basis,'gym_local_date',v_today,'credential_version',v_version));
    RETURN pg_catalog.jsonb_build_object('accepted',true);
END;
$function$;

CREATE OR REPLACE FUNCTION api.owner_list_members(
    p_actor_user_id uuid,
    p_search text DEFAULT NULL,
    p_status text DEFAULT 'all',
    p_limit integer DEFAULT 50,
    p_offset integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_search text := NULLIF(pg_catalog.btrim(p_search), '');
    v_status text := COALESCE(NULLIF(pg_catalog.btrim(p_status), ''), 'all');
    v_members jsonb;
BEGIN
    IF p_actor_user_id IS NULL OR NOT EXISTS (
        SELECT 1
        FROM private.owner_access oa
        WHERE oa.user_id = p_actor_user_id
          AND oa.is_active = true
    ) THEN
        RAISE EXCEPTION USING
            ERRCODE = '42501',
            MESSAGE = 'OWNER_ACCESS_REQUIRED';
    END IF;

    IF v_search IS NOT NULL AND pg_catalog.char_length(v_search) > 80 THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'INVALID_MEMBER_SEARCH';
    END IF;

    IF v_status NOT IN ('all', 'pending', 'active', 'suspended') THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'INVALID_MEMBER_STATUS';
    END IF;

    IF p_limit IS NULL OR p_limit < 1 OR p_limit > 100
       OR p_offset IS NULL OR p_offset < 0 OR p_offset > 100000 THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'INVALID_MEMBER_PAGE';
    END IF;

    SELECT COALESCE(
        pg_catalog.jsonb_agg(
            pg_catalog.jsonb_build_object(
                'id', page.id,
                'memberCode', page.member_code,
                'fullName', page.full_name,
                'status', page.status,
                'createdAt', page.created_at,
                'pinEnrolled', EXISTS (
                    SELECT 1 FROM private.member_pin_credentials AS credential
                    WHERE credential.member_id = page.id
                )
            )
            ORDER BY page.created_at DESC, page.id
        ),
        '[]'::jsonb
    )
    INTO v_members
    FROM (
        SELECT m.id, m.member_code, m.full_name, m.status, m.created_at
        FROM private.members m
        WHERE
            (v_status = 'all' OR m.status = v_status)
            AND (
                v_search IS NULL
                OR m.member_code ILIKE '%' || v_search || '%'
                OR m.full_name ILIKE '%' || v_search || '%'
            )
        ORDER BY m.created_at DESC, m.id
        LIMIT p_limit
        OFFSET p_offset
    ) AS page;

    RETURN v_members;
END;
$function$;

DO $restore_authority$
DECLARE executor text;
BEGIN
    IF NOT (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) THEN
        FOREACH executor IN ARRAY ARRAY['gym_checkin_executor', 'gym_owner_executor'] LOOP
            EXECUTE format('REVOKE %I FROM postgres GRANTED BY postgres', executor);
            IF pg_has_role('postgres', executor, 'USAGE') OR pg_has_role('postgres', executor, 'SET') THEN
                RAISE EXCEPTION 'Temporary role authority remains for %', executor;
            END IF;
        END LOOP;
    END IF;
END;
$restore_authority$;
COMMIT;
