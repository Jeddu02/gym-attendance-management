import { readFileSync } from 'node:fs';

const mode = process.argv[2] ?? 'rehearse';
if (!['rehearse', 'apply', 'tracked'].includes(mode)) throw Error('Expected rehearse, apply, or tracked');

const roles = ['gym_data_owner', 'gym_owner_executor', 'gym_public_executor', 'gym_checkin_executor'];
const executors = roles.slice(1).join(', ');
const sqlRoles = roles.map((name) => `'${name}'`).join(', ');
const appRoles = ['anon', 'authenticated', 'service_role'].map((name) => `'${name}'`).join(', ');
const source = new URL('../../supabase/recovery/staging-cash/', import.meta.url);
const steps = ['001-cash-only.sql', '002-entrance.sql'].map((file) => {
  const text = readFileSync(new URL(file, source), 'utf8').replaceAll('\r\n', '\n');
  if (!/^BEGIN;$/m.test(text) || !/\nCOMMIT;\s*$/.test(text)) throw Error(`Unexpected transaction boundary in ${file}`);
  return text.replace(/^BEGIN;\n/m, '').replace(/\nCOMMIT;\s*$/, '');
});

process.stdout.write(`${mode === 'tracked' ? '' : 'BEGIN;\n'}SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';
SET LOCAL gymforce.staging_project_ref = 'yucmfsjvjskefrxfhtbd';
DO $verify_staging_migrator$
DECLARE target name;
BEGIN
    IF current_user <> 'postgres' OR session_user <> 'postgres' OR current_database() <> 'postgres'
       OR current_setting('server_version_num')::integer / 10000 <> 17
       OR current_setting('gymforce.staging_project_ref', true) IS DISTINCT FROM 'yucmfsjvjskefrxfhtbd'
       OR NOT has_schema_privilege(current_user, 'private', 'CREATE WITH GRANT OPTION')
       OR NOT has_schema_privilege(current_user, 'api', 'CREATE WITH GRANT OPTION') THEN
        RAISE EXCEPTION 'Unexpected staging migration context';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_class WHERE oid IN
        ('private.payment_records'::regclass, 'private.walkin_requests'::regclass, 'private.members'::regclass)
        AND pg_get_userbyid(relowner) <> 'gym_data_owner') THEN
        RAISE EXCEPTION 'Unexpected staging data table owner';
    END IF;
    FOREACH target IN ARRAY ARRAY[${sqlRoles}]::name[] LOOP
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = target AND NOT rolcanlogin AND NOT rolbypassrls AND NOT rolsuper)
           OR pg_has_role('postgres', target, 'USAGE') OR pg_has_role('postgres', target, 'SET')
           OR has_schema_privilege(target, 'private', 'CREATE') OR has_schema_privilege(target, 'api', 'CREATE')
           OR NOT EXISTS (SELECT 1 FROM pg_auth_members
             WHERE roleid = target::regrole AND member = 'postgres'::regrole AND pg_get_userbyid(grantor) = 'supabase_admin'
               AND admin_option AND NOT inherit_option AND NOT set_option)
           OR EXISTS (SELECT 1 FROM pg_auth_members
             WHERE roleid = target::regrole AND member = 'postgres'::regrole AND grantor = 'postgres'::regrole) THEN
            RAISE EXCEPTION 'Unexpected staging membership for %', target;
        END IF;
    END LOOP;
END;
$verify_staging_migrator$;
${roles.map((name) => `GRANT ${name} TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET TRUE GRANTED BY postgres;`).join('\n')}
GRANT CREATE ON SCHEMA private TO gym_data_owner;
GRANT CREATE ON SCHEMA api TO ${executors};

${steps.join('\n\n')}

REVOKE CREATE ON SCHEMA private FROM gym_data_owner;
REVOKE CREATE ON SCHEMA api FROM ${executors};
${roles.map((name) => `REVOKE ${name} FROM postgres GRANTED BY postgres;`).join('\n')}
DO $verify_staging_boundaries$
DECLARE target name; relation regclass; caller name; routine record;
BEGIN
    FOREACH target IN ARRAY ARRAY[${sqlRoles}]::name[] LOOP
        IF pg_has_role('postgres', target, 'USAGE') OR pg_has_role('postgres', target, 'SET')
           OR has_schema_privilege(target, 'private', 'CREATE') OR has_schema_privilege(target, 'api', 'CREATE') THEN
            RAISE EXCEPTION 'Temporary access remains for %', target;
        END IF;
    END LOOP;
    FOREACH relation IN ARRAY ARRAY['private.staging_entrance_registrations'::regclass,'private.staging_member_devices'::regclass] LOOP
        IF NOT EXISTS (SELECT 1 FROM pg_class WHERE oid = relation AND relrowsecurity AND relforcerowsecurity
                       AND pg_get_userbyid(relowner) = 'gym_data_owner') THEN
            RAISE EXCEPTION 'Unexpected private table boundary for %', relation;
        END IF;
        FOREACH caller IN ARRAY ARRAY[${appRoles}]::name[] LOOP
            IF has_table_privilege(caller, relation, 'SELECT,INSERT,UPDATE,DELETE')
               OR has_any_column_privilege(caller, relation, 'SELECT,INSERT,UPDATE') THEN
                RAISE EXCEPTION 'Direct table access for % on %', caller, relation;
            END IF;
        END LOOP;
    END LOOP;
    FOR routine IN SELECT p.oid, p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'api' AND p.proname IN ('staging_request_registration','staging_find_registration',
            'staging_accept_registration','staging_issue_member_link','staging_redeem_member_link','staging_linked_member_checkin') LOOP
        IF has_function_privilege('anon', routine.oid, 'EXECUTE')
           OR has_function_privilege('authenticated', routine.oid, 'EXECUTE')
           OR NOT has_function_privilege('service_role', routine.oid, 'EXECUTE') THEN
            RAISE EXCEPTION 'Unexpected execute privileges for %', routine.proname;
        END IF;
    END LOOP;
END;
$verify_staging_boundaries$;
${mode === 'tracked' ? '' : mode === 'apply' ? "COMMIT;\nSELECT 'applied' AS migration_result;" : "ROLLBACK;\nSELECT 'rolled_back' AS migration_result;"}
`);
