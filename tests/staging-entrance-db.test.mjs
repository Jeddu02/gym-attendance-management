// Run with a temporary PGlite installation in an isolated environment.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('staging entrance SQL bounds access, redeems links once and preserves attendance rules', async () => {
  const { PGlite } = await import(process.env.GYMFORCE_TEST_PGLITE_URL);
  const db = new PGlite();
  const owner = '44444444-4444-4444-8444-444444444444';
  const registration = '55555555-5555-4555-8555-555555555555';
  const oldLink = 'a'.repeat(64);
  const firstDevice = 'b'.repeat(64);
  const replacementLink = 'c'.repeat(64);
  const replacementDevice = 'd'.repeat(64);
  const result = async (sql, params) => (await db.query(sql, params)).rows[0]?.value;
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create role gym_data_owner; create role gym_owner_executor; create role gym_public_executor; create role gym_checkin_executor;
      create schema private; create schema api;
      grant usage on schema private to gym_owner_executor, gym_public_executor, gym_checkin_executor;
      grant usage on schema api to gym_owner_executor, gym_public_executor, gym_checkin_executor, service_role, anon;
      create table private.members (id uuid primary key, status text, approved_at timestamptz, updated_at timestamptz);
      create table private.attendance_checkins (id uuid default gen_random_uuid(), member_id uuid, membership_purchase_id uuid,
        gym_local_date date, checked_in_at timestamptz, attendance_status text, unique(member_id, gym_local_date));
      grant select on private.members to gym_owner_executor, gym_checkin_executor;
      grant update (updated_at) on private.members to gym_checkin_executor;
      grant select, insert on private.attendance_checkins to gym_checkin_executor;
      create function api.is_active_owner_for_user(uuid) returns boolean language sql as
        $$select $1 = '${owner}'::uuid$$;
      create function api.owner_register_member(uuid,text,bytea,bytea) returns jsonb language sql security definer as
        $$insert into private.members(id,status) values(gen_random_uuid(),'pending') returning jsonb_build_object('id',id)$$;
      create function private.member_checkin_eligible_purchase(uuid,timestamptz) returns uuid language sql as
        $$select id from private.members where id=$1 and status='active' and approved_at is not null$$;
      create function api.append_audit_event(text,uuid,text,text,text,jsonb) returns boolean language sql as $$select true$$;
      set gymforce.staging_project_ref = 'yucmfsjvjskefrxfhtbd';
    `);
    await db.exec(await readFile(new URL('../supabase/recovery/staging-cash/002-entrance.sql', import.meta.url), 'utf8'));
    await db.exec('set role anon');
    await assert.rejects(db.query('select api.staging_accept_registration($1,$2)', [owner, registration]), { code: '42501' });
    await db.exec('set role service_role');
    await assert.rejects(db.query('select * from private.staging_member_devices'), { code: '42501' });
    const mobileHash = Buffer.alloc(32, 7);
    const mobileEncrypted = Buffer.alloc(38, 9);
    assert.equal(await result('select api.staging_request_registration($1,$2,$3,$4) as value',
      [registration, 'Synthetic Member', mobileHash, mobileEncrypted]), registration);
    assert.equal(await result('select api.staging_request_registration($1,$2,$3,$4) as value',
      [registration, 'Synthetic Member', mobileHash, mobileEncrypted]), registration);
    assert.equal(await result('select api.staging_request_registration($1,$2,$3,$4) as value',
      [registration, 'Different Member', mobileHash, mobileEncrypted]), null);
    await assert.rejects(db.query('select api.staging_accept_registration($1,$2)', [registration, registration]), { code: '42501' });
    assert.equal(await result('select api.staging_find_registration($1,$2) as value', [owner, mobileHash]), registration);
    const member = await result('select api.staging_accept_registration($1,$2) as value', [owner, registration]);
    assert.equal(await result('select api.staging_accept_registration($1,$2) as value', [owner, registration]), member);
    assert.equal(await result('select api.staging_find_registration($1,$2) as value', [owner, mobileHash]), null);
    assert.equal(await result('select api.staging_issue_member_link($1,$2,$3) as value', [owner, member, oldLink]), false);
    await db.exec('reset role');
    assert.deepEqual((await db.query('select full_name,mobile_lookup_hash,mobile_encrypted from private.staging_entrance_registrations')).rows,
      [{ full_name: null, mobile_lookup_hash: null, mobile_encrypted: null }]);
    await db.query("update private.members set status='active',approved_at=now() where id=$1", [member]);
    await db.exec('set role service_role');
    assert.equal(await result('select api.staging_issue_member_link($1,$2,$3) as value', [owner, member, oldLink]), true);
    assert.equal(await result('select api.staging_redeem_member_link($1,$2) as value', [oldLink, firstDevice]), true);
    assert.equal(await result('select api.staging_redeem_member_link($1,$2) as value', [oldLink, replacementDevice]), false);
    const checkIn = 'select api.staging_linked_member_checkin($1) as value';
    assert.deepEqual(await result(checkIn, [firstDevice]), { accepted: true, alreadyRecorded: false });
    assert.deepEqual(await result(checkIn, [firstDevice]), { accepted: true, alreadyRecorded: true });
    assert.equal(await result('select api.staging_issue_member_link($1,$2,$3) as value', [owner, member, replacementLink]), true);
    assert.deepEqual(await result(checkIn, [firstDevice]), { accepted: false });
    assert.equal(await result('select api.staging_redeem_member_link($1,$2) as value', [replacementLink, replacementDevice]), true);
    assert.deepEqual(await result(checkIn, [replacementDevice]), { accepted: true, alreadyRecorded: true });
    await db.exec("reset role; update private.attendance_checkins set attendance_status='invalidated'; set role service_role");
    assert.deepEqual(await result(checkIn, [replacementDevice]), { accepted: false });
  } finally {
    await db.close();
  }
});
