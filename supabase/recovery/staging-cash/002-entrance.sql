-- Staging candidate. Requires the reviewed GYMFORCE roles and current check-in RPCs.
BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '15s';

DO $staging_only$
BEGIN
    IF current_setting('gymforce.staging_project_ref', true) IS DISTINCT FROM 'yucmfsjvjskefrxfhtbd' THEN
        RAISE EXCEPTION 'Staging entrance requires the explicit GYMFORCE staging marker';
    END IF;
END;
$staging_only$;

CREATE TABLE private.staging_entrance_registrations (
    reference uuid PRIMARY KEY,
    full_name text,
    mobile_lookup_hash bytea,
    mobile_encrypted bytea,
    received_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    member_id uuid REFERENCES private.members(id) ON DELETE RESTRICT,
    CHECK (
        (member_id IS NULL AND full_name IS NOT NULL AND mobile_lookup_hash IS NOT NULL AND mobile_encrypted IS NOT NULL)
        OR (member_id IS NOT NULL AND full_name IS NULL AND mobile_lookup_hash IS NULL AND mobile_encrypted IS NULL)
    )
);
CREATE INDEX staging_entrance_registrations_received_idx ON private.staging_entrance_registrations(received_at);
CREATE UNIQUE INDEX staging_entrance_registrations_mobile_pending_idx
ON private.staging_entrance_registrations(mobile_lookup_hash) WHERE member_id IS NULL;

CREATE TABLE private.staging_member_devices (
    member_id uuid PRIMARY KEY REFERENCES private.members(id) ON DELETE RESTRICT,
    link_hash text UNIQUE CHECK (link_hash ~ '^[a-f0-9]{64}$'),
    link_expires_at timestamptz,
    device_hash text UNIQUE CHECK (device_hash ~ '^[a-f0-9]{64}$'),
    device_expires_at timestamptz,
    CHECK ((link_hash IS NULL) = (link_expires_at IS NULL)),
    CHECK ((device_hash IS NULL) = (device_expires_at IS NULL)),
    CHECK (link_hash IS NULL OR device_hash IS NULL)
);

ALTER TABLE private.staging_entrance_registrations OWNER TO gym_data_owner;
ALTER TABLE private.staging_entrance_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.staging_entrance_registrations FORCE ROW LEVEL SECURITY;
ALTER TABLE private.staging_member_devices OWNER TO gym_data_owner;
ALTER TABLE private.staging_member_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.staging_member_devices FORCE ROW LEVEL SECURITY;
REVOKE ALL ON private.staging_entrance_registrations, private.staging_member_devices
FROM PUBLIC, anon, authenticated, service_role, gym_public_executor, gym_owner_executor, gym_checkin_executor;

GRANT SELECT, INSERT ON private.staging_entrance_registrations TO gym_public_executor;
CREATE POLICY staging_registration_public_select ON private.staging_entrance_registrations FOR SELECT TO gym_public_executor USING (true);
CREATE POLICY staging_registration_public_insert ON private.staging_entrance_registrations FOR INSERT TO gym_public_executor WITH CHECK (member_id IS NULL);
GRANT SELECT, UPDATE(full_name, mobile_lookup_hash, mobile_encrypted, member_id)
ON private.staging_entrance_registrations TO gym_owner_executor;
CREATE POLICY staging_registration_owner_select ON private.staging_entrance_registrations FOR SELECT TO gym_owner_executor USING (true);
CREATE POLICY staging_registration_owner_update ON private.staging_entrance_registrations FOR UPDATE TO gym_owner_executor USING (true) WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE(link_hash, link_expires_at, device_hash, device_expires_at)
ON private.staging_member_devices TO gym_owner_executor;
CREATE POLICY staging_device_owner_select ON private.staging_member_devices FOR SELECT TO gym_owner_executor USING (true);
CREATE POLICY staging_device_owner_insert ON private.staging_member_devices FOR INSERT TO gym_owner_executor WITH CHECK (true);
CREATE POLICY staging_device_owner_update ON private.staging_member_devices FOR UPDATE TO gym_owner_executor USING (true) WITH CHECK (true);
GRANT SELECT(link_hash, link_expires_at), UPDATE(link_hash, link_expires_at, device_hash, device_expires_at)
ON private.staging_member_devices TO gym_public_executor;
-- UPDATE must still see the new row after consuming the link. Column grants hide member and device hashes.
CREATE POLICY staging_device_public_select ON private.staging_member_devices FOR SELECT TO gym_public_executor USING (true);
CREATE POLICY staging_device_public_redeem ON private.staging_member_devices FOR UPDATE TO gym_public_executor
USING (link_hash IS NOT NULL) WITH CHECK (link_hash IS NULL AND device_hash IS NOT NULL);
-- The check-in executor can only lock credential rows and read their server-side hashes.
GRANT SELECT(member_id, device_hash, device_expires_at), UPDATE(device_expires_at)
ON private.staging_member_devices TO gym_checkin_executor;
CREATE POLICY staging_device_checkin_select ON private.staging_member_devices FOR SELECT TO gym_checkin_executor USING (true);
CREATE POLICY staging_device_checkin_lock ON private.staging_member_devices FOR UPDATE TO gym_checkin_executor USING (true) WITH CHECK (false);

CREATE FUNCTION api.staging_request_registration(p_reference uuid, p_full_name text, p_mobile_lookup_hash bytea, p_mobile_encrypted bytea)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    IF p_reference IS NULL OR p_full_name IS NULL OR trim(p_full_name) = '' OR length(p_full_name) > 120
        OR octet_length(p_mobile_lookup_hash) IS DISTINCT FROM 32 OR p_mobile_encrypted IS NULL
        OR octet_length(p_mobile_encrypted) < 29 OR octet_length(p_mobile_encrypted) > 160 THEN RETURN NULL; END IF;
    PERFORM pg_advisory_xact_lock(61932, 1);
    IF EXISTS (SELECT 1 FROM private.staging_entrance_registrations
               WHERE reference = p_reference AND ((full_name = p_full_name AND mobile_lookup_hash = p_mobile_lookup_hash)
                                                   OR member_id IS NOT NULL)) THEN
        RETURN p_reference;
    END IF;
    IF (SELECT count(*) FROM private.staging_entrance_registrations WHERE received_at >= clock_timestamp() - interval '1 minute') >= 20
        OR (SELECT count(*) FROM private.staging_entrance_registrations WHERE member_id IS NULL) >= 250 THEN
        RETURN NULL;
    END IF;
    INSERT INTO private.staging_entrance_registrations(reference, full_name, mobile_lookup_hash, mobile_encrypted)
    VALUES (p_reference, p_full_name, p_mobile_lookup_hash, p_mobile_encrypted)
    ON CONFLICT DO NOTHING
    RETURNING reference INTO p_reference;
    RETURN p_reference;
END;
$$;

CREATE FUNCTION api.staging_accept_registration(p_actor uuid, p_reference uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE candidate private.staging_entrance_registrations%ROWTYPE; result jsonb; new_member uuid;
BEGIN
    IF api.is_active_owner_for_user(p_actor) IS DISTINCT FROM true THEN
        RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'OWNER_ACCESS_REQUIRED';
    END IF;
    SELECT * INTO candidate FROM private.staging_entrance_registrations WHERE reference = p_reference FOR UPDATE;
    IF NOT FOUND THEN RETURN NULL; END IF;
    IF candidate.member_id IS NOT NULL THEN RETURN candidate.member_id; END IF;
    result := api.owner_register_member(p_actor, candidate.full_name, candidate.mobile_lookup_hash, candidate.mobile_encrypted);
    new_member := (result->>'id')::uuid;
    IF new_member IS NULL THEN RAISE EXCEPTION 'Unexpected member registration result'; END IF;
    UPDATE private.staging_entrance_registrations SET
        member_id = new_member, full_name = NULL, mobile_lookup_hash = NULL, mobile_encrypted = NULL
        WHERE reference = p_reference;
    RETURN new_member;
END;
$$;

CREATE FUNCTION api.staging_find_registration(p_actor uuid, p_mobile_lookup_hash bytea)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE reference_id uuid;
BEGIN
    IF api.is_active_owner_for_user(p_actor) IS DISTINCT FROM true THEN
        RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'OWNER_ACCESS_REQUIRED';
    END IF;
    SELECT reference INTO reference_id FROM private.staging_entrance_registrations
    WHERE mobile_lookup_hash = p_mobile_lookup_hash AND member_id IS NULL;
    RETURN reference_id;
END;
$$;

CREATE FUNCTION api.staging_issue_member_link(p_actor uuid, p_member_id uuid, p_link_hash text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    IF api.is_active_owner_for_user(p_actor) IS DISTINCT FROM true THEN
        RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'OWNER_ACCESS_REQUIRED';
    END IF;
    IF p_link_hash IS NULL OR p_link_hash !~ '^[a-f0-9]{64}$'
        OR NOT EXISTS (SELECT 1 FROM private.members WHERE id = p_member_id AND status = 'active' AND approved_at IS NOT NULL)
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

CREATE FUNCTION api.staging_redeem_member_link(p_link_hash text, p_device_hash text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    IF p_link_hash IS NULL OR p_link_hash !~ '^[a-f0-9]{64}$' OR p_device_hash IS NULL
        OR p_device_hash !~ '^[a-f0-9]{64}$' THEN RETURN false; END IF;
    UPDATE private.staging_member_devices SET
      link_hash = NULL, link_expires_at = NULL, device_hash = p_device_hash,
      device_expires_at = clock_timestamp() + interval '180 days'
    WHERE link_hash = p_link_hash AND link_expires_at > clock_timestamp();
    RETURN FOUND;
END;
$$;

CREATE FUNCTION api.staging_linked_member_checkin(p_device_hash text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE member uuid; basis uuid; attendance uuid; checked_at timestamptz; gym_date date;
BEGIN
    IF p_device_hash IS NULL OR p_device_hash !~ '^[a-f0-9]{64}$' THEN RETURN jsonb_build_object('accepted',false); END IF;
    SELECT member_id INTO member FROM private.staging_member_devices
    WHERE device_hash = p_device_hash AND device_expires_at > clock_timestamp() FOR SHARE;
    IF NOT FOUND THEN RETURN jsonb_build_object('accepted',false); END IF;
    PERFORM 1 FROM private.members WHERE id = member FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('accepted',false); END IF;
    checked_at := clock_timestamp();
    gym_date := (checked_at AT TIME ZONE 'Asia/Manila')::date;
    basis := private.member_checkin_eligible_purchase(member, checked_at);
    IF basis IS NULL OR EXISTS (SELECT 1 FROM private.attendance_checkins
        WHERE member_id = member AND gym_local_date = gym_date AND attendance_status <> 'valid') THEN
        RETURN jsonb_build_object('accepted',false);
    END IF;
    IF EXISTS (SELECT 1 FROM private.attendance_checkins
        WHERE member_id = member AND gym_local_date = gym_date AND attendance_status = 'valid') THEN
        RETURN jsonb_build_object('accepted',true,'alreadyRecorded',true);
    END IF;
    INSERT INTO private.attendance_checkins(member_id,membership_purchase_id,gym_local_date,checked_in_at,attendance_status)
    VALUES (member,basis,gym_date,checked_at,'valid') RETURNING id INTO attendance;
    PERFORM api.append_audit_event('attendance',NULL,'member.checked_in','attendance',attendance::text,
        jsonb_build_object('reason','Current paid membership and linked browser credential.',
                           'member_id',member,'membership_purchase_id',basis,'gym_local_date',gym_date));
    RETURN jsonb_build_object('accepted',true,'alreadyRecorded',false);
END;
$$;

ALTER FUNCTION api.staging_request_registration(uuid,text,bytea,bytea) OWNER TO gym_public_executor;
ALTER FUNCTION api.staging_accept_registration(uuid,uuid) OWNER TO gym_owner_executor;
ALTER FUNCTION api.staging_find_registration(uuid,bytea) OWNER TO gym_owner_executor;
ALTER FUNCTION api.staging_issue_member_link(uuid,uuid,text) OWNER TO gym_owner_executor;
ALTER FUNCTION api.staging_redeem_member_link(text,text) OWNER TO gym_public_executor;
ALTER FUNCTION api.staging_linked_member_checkin(text) OWNER TO gym_checkin_executor;

REVOKE ALL ON FUNCTION api.staging_request_registration(uuid,text,bytea,bytea), api.staging_accept_registration(uuid,uuid),
    api.staging_find_registration(uuid,bytea), api.staging_issue_member_link(uuid,uuid,text), api.staging_redeem_member_link(text,text),
    api.staging_linked_member_checkin(text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION api.staging_request_registration(uuid,text,bytea,bytea), api.staging_accept_registration(uuid,uuid),
    api.staging_find_registration(uuid,bytea), api.staging_issue_member_link(uuid,uuid,text), api.staging_redeem_member_link(text,text),
    api.staging_linked_member_checkin(text) TO service_role;

COMMIT;
