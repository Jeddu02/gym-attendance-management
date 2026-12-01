// Prints one review candidate. This script never connects to PostgreSQL.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const stages = new Map([
  ['phase61', '001-public-walkin-recovery.sql'],
  ['phase61b', '002-public-ingress.sql'],
]);
const phase = process.argv[2];
const filename = stages.get(phase);
if (!filename || process.argv.length !== 3) {
  throw new Error('Select exactly one stage: phase61 or phase61b.');
}
const relativePath = `supabase/recovery/${phase}/${filename}`;
const repo = new URL('../../', import.meta.url);
const source = readFileSync(new URL(relativePath, repo), 'utf8').replaceAll('\r\n', '\n');
const { files } = JSON.parse(readFileSync(new URL(`supabase/recovery/${phase}/source-manifest.json`, repo), 'utf8'));
const expectedHash = files.find((entry) => entry.file === relativePath)?.sha256;
if (createHash('sha256').update(source, 'utf8').digest('hex') !== expectedHash
    || !source.includes('\nBEGIN;\n') || !source.endsWith('\nCOMMIT;\n')) {
  throw new Error('Recovery SQL differs from the reviewed source.');
}

const prepare = `SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';

DO $authority$
DECLARE executor record;
BEGIN
    IF session_user <> 'postgres' OR current_user <> 'postgres'
       OR current_setting('server_version_num')::integer / 10000 <> 17
       OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = current_user AND rolcreaterole AND NOT rolsuper) THEN
        RAISE EXCEPTION 'Expected a PostgreSQL 17 customer migration role';
    END IF;
    FOR executor IN SELECT * FROM (VALUES ('gym_data_owner', 'private'), ('gym_public_executor', 'api'))
        AS roles(role_name, target_schema) LOOP
        IF (SELECT count(*) FROM pg_auth_members WHERE roleid = executor.role_name::regrole
            OR member = executor.role_name::regrole) <> 1
           OR NOT EXISTS (SELECT 1 FROM pg_auth_members WHERE roleid = executor.role_name::regrole
               AND member = 'postgres'::regrole AND pg_get_userbyid(grantor) = 'supabase_admin'
               AND admin_option AND NOT inherit_option AND NOT set_option)
           OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = executor.role_name AND NOT rolcanlogin
               AND NOT rolsuper AND NOT rolbypassrls AND NOT rolcreaterole AND NOT rolcreatedb
               AND NOT rolinherit AND NOT rolreplication)
           OR has_schema_privilege(executor.role_name, executor.target_schema, 'CREATE') THEN
            RAISE EXCEPTION 'Unexpected migration authority for %', executor.role_name;
        END IF;
        EXECUTE format('GRANT %I TO postgres WITH ADMIN FALSE, INHERIT TRUE, SET TRUE GRANTED BY postgres', executor.role_name);
        EXECUTE format('GRANT CREATE ON SCHEMA %I TO %I', executor.target_schema, executor.role_name);
    END LOOP;
END;
$authority$;
`;
const restore = `REVOKE CREATE ON SCHEMA private FROM gym_data_owner;
REVOKE CREATE ON SCHEMA api FROM gym_public_executor;
REVOKE gym_data_owner, gym_public_executor FROM postgres GRANTED BY postgres;

DO $authority$
DECLARE executor record;
BEGIN
    FOR executor IN SELECT * FROM (VALUES ('gym_data_owner', 'private'), ('gym_public_executor', 'api'))
        AS roles(role_name, target_schema) LOOP
        IF has_schema_privilege(executor.role_name, executor.target_schema, 'CREATE')
           OR pg_has_role('postgres', executor.role_name, 'USAGE')
           OR pg_has_role('postgres', executor.role_name, 'SET') THEN
            RAISE EXCEPTION 'Temporary migration authority remains for %', executor.role_name;
        END IF;
    END LOOP;
END;
$authority$;
`;
process.stdout.write(source.replace('\nBEGIN;\n', `\nBEGIN;\n${prepare}\n`)
  .replace(/\nCOMMIT;\n$/, `\n${restore}COMMIT;\n`));
