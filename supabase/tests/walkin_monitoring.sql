-- Run after installing the monitoring candidate in disposable PostgreSQL.
BEGIN;
DO $test$
DECLARE
  current_minute bigint := floor(extract(epoch FROM clock_timestamp()) / 60);
  role_name name;
  business_before bigint[];
BEGIN
  IF current_database() <> 'gymforce_batch1_synthetic' THEN
    RAISE EXCEPTION 'Disposable database required';
  END IF;
  FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated', 'service_role', 'gym_owner_executor', 'gym_checkin_executor']::name[] LOOP
    IF has_function_privilege(role_name, 'private.run_walkin_maintenance()', 'EXECUTE')
      OR has_function_privilege(role_name, 'private.observe_walkin_maintenance()', 'EXECUTE')
      OR has_table_privilege(role_name, 'private.walkin_monitor_alerts', 'SELECT')
      OR has_table_privilege(role_name, 'private.walkin_monitor_heartbeat', 'SELECT') THEN
      RAISE EXCEPTION 'Unexpected monitor privilege for %', role_name;
    END IF;
  END LOOP;

  SELECT ARRAY[(SELECT count(*) FROM private.walkin_creation_operations),
    (SELECT count(*) FROM private.payment_allocations), (SELECT count(*) FROM private.attendance_checkins)]
    INTO business_before;

  UPDATE private.walkin_monitor_heartbeat SET completed_at = clock_timestamp() - interval '4 minutes';
  IF (SELECT state FROM private.observe_walkin_maintenance()) IS DISTINCT FROM 'stale' THEN
    RAISE EXCEPTION 'Observer missed a stale heartbeat';
  END IF;
  UPDATE private.walkin_ingress_minutes
    SET minute_number = current_minute - 1, attempts = 26, denied = 20, unavailable = 1, timeouts = 5
    WHERE slot = mod(current_minute - 1, 2880)::int;
  INSERT INTO private.walkin_monitor_alerts VALUES (current_minute - 2880, 'timeout', 5);

  PERFORM private.run_walkin_maintenance();
  PERFORM private.run_walkin_maintenance();
  IF (SELECT state FROM private.observe_walkin_maintenance()) IS DISTINCT FROM 'healthy'
    OR (SELECT count(*) FROM private.walkin_monitor_alerts WHERE minute_number = current_minute - 1) <> 3
    OR EXISTS (SELECT 1 FROM private.walkin_monitor_alerts WHERE minute_number <= current_minute - 2880)
    OR EXISTS (
      SELECT category, event_count
      FROM (VALUES ('denied', 20), ('unavailable', 1), ('timeout', 5)) expected(category, event_count)
      EXCEPT SELECT category, event_count FROM private.walkin_monitor_alerts WHERE minute_number = current_minute - 1
    ) THEN
    RAISE EXCEPTION 'Heartbeat recovery, alert values, deduplication, or expiry failed';
  END IF;
  IF business_before IS DISTINCT FROM ARRAY[(SELECT count(*) FROM private.walkin_creation_operations),
    (SELECT count(*) FROM private.payment_allocations), (SELECT count(*) FROM private.attendance_checkins)] THEN
    RAISE EXCEPTION 'Maintenance changed business counts';
  END IF;
END;
$test$;
ROLLBACK;
