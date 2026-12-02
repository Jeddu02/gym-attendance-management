-- Private monitoring candidate. Schedule the maintenance routine separately.
BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';

CREATE TABLE private.walkin_monitor_heartbeat (
  singleton boolean PRIMARY KEY CHECK (singleton),
  installed_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  completed_at timestamptz
);
INSERT INTO private.walkin_monitor_heartbeat(singleton) VALUES (true);

CREATE TABLE private.walkin_monitor_alerts (
  minute_number bigint NOT NULL,
  category text NOT NULL CHECK (category IN ('denied', 'unavailable', 'timeout')),
  event_count integer NOT NULL CHECK (event_count > 0),
  PRIMARY KEY (minute_number, category)
);

ALTER TABLE private.walkin_monitor_heartbeat OWNER TO gym_data_owner;
ALTER TABLE private.walkin_monitor_alerts OWNER TO gym_data_owner;
ALTER TABLE private.walkin_monitor_heartbeat ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.walkin_monitor_heartbeat FORCE ROW LEVEL SECURITY;
ALTER TABLE private.walkin_monitor_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.walkin_monitor_alerts FORCE ROW LEVEL SECURITY;
REVOKE ALL ON private.walkin_monitor_heartbeat, private.walkin_monitor_alerts
  FROM PUBLIC, anon, authenticated, service_role, gym_owner_executor, gym_checkin_executor, gym_public_executor;
GRANT SELECT, UPDATE(completed_at) ON private.walkin_monitor_heartbeat TO gym_public_executor;
GRANT SELECT, INSERT, DELETE ON private.walkin_monitor_alerts TO gym_public_executor;
CREATE POLICY walkin_monitor_executor ON private.walkin_monitor_heartbeat TO gym_public_executor
  USING (CURRENT_USER = 'gym_public_executor'::name)
  WITH CHECK (CURRENT_USER = 'gym_public_executor'::name);
CREATE POLICY walkin_monitor_executor ON private.walkin_monitor_alerts TO gym_public_executor
  USING (CURRENT_USER = 'gym_public_executor'::name)
  WITH CHECK (CURRENT_USER = 'gym_public_executor'::name);

CREATE FUNCTION private.run_walkin_maintenance() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $maintenance$
DECLARE
  observed_at timestamptz := pg_catalog.clock_timestamp();
  minute_at bigint := floor(extract(epoch FROM observed_at) / 60);
BEGIN
  -- Serialize sweeps. A missing heartbeat row is an error, so the job cannot report a false success.
  PERFORM singleton FROM private.walkin_monitor_heartbeat WHERE singleton FOR UPDATE NOWAIT;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Walk-in maintenance heartbeat row is missing';
  END IF;
  WITH expired AS (
    SELECT slot FROM private.walkin_ingress_leases
      WHERE expires_at <= observed_at FOR UPDATE SKIP LOCKED
  )
  UPDATE private.walkin_ingress_leases l
    SET ticket = NULL, expires_at = NULL, digest = NULL, action = NULL, method = NULL, fingerprint = NULL
    FROM expired WHERE l.slot = expired.slot;

  WITH expired AS (
    SELECT slot FROM private.walkin_ingress_minutes
      WHERE minute_number > 0 AND minute_number <= minute_at - 2880 FOR UPDATE SKIP LOCKED
  )
  UPDATE private.walkin_ingress_minutes m
    SET minute_number = 0, attempts = 0, denied = 0, unavailable = 0, timeouts = 0
    FROM expired WHERE m.slot = expired.slot;

  DELETE FROM private.walkin_monitor_alerts WHERE minute_number <= minute_at - 2880;
  INSERT INTO private.walkin_monitor_alerts (minute_number, category, event_count)
  SELECT m.minute_number, a.category, a.hits
    FROM private.walkin_ingress_minutes m
    CROSS JOIN LATERAL (VALUES ('denied', m.denied, 20), ('unavailable', m.unavailable, 1), ('timeout', m.timeouts, 5))
      a(category, hits, threshold)
    WHERE m.minute_number > minute_at - 2880 AND m.minute_number < minute_at AND a.hits >= a.threshold
    ON CONFLICT (minute_number, category) DO NOTHING;

  UPDATE private.walkin_monitor_heartbeat SET completed_at = pg_catalog.clock_timestamp() WHERE singleton;
END;
$maintenance$;

CREATE FUNCTION private.observe_walkin_maintenance()
RETURNS TABLE (state text, last_completed_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $observer$
  SELECT CASE
    WHEN h.singleton IS NULL THEN 'missing'
    WHEN pg_catalog.clock_timestamp() - coalesce(h.completed_at, h.installed_at) >= interval '3 minutes' THEN 'stale'
    WHEN h.completed_at IS NULL THEN 'starting'
    ELSE 'healthy'
  END, h.completed_at
  FROM (VALUES (true)) AS expected(singleton)
  LEFT JOIN private.walkin_monitor_heartbeat h USING (singleton);
$observer$;

ALTER FUNCTION private.run_walkin_maintenance() OWNER TO gym_public_executor;
ALTER FUNCTION private.observe_walkin_maintenance() OWNER TO gym_public_executor;
REVOKE ALL ON FUNCTION private.run_walkin_maintenance(), private.observe_walkin_maintenance()
  FROM PUBLIC, anon, authenticated, service_role, gym_owner_executor, gym_checkin_executor;
GRANT EXECUTE ON FUNCTION private.run_walkin_maintenance(), private.observe_walkin_maintenance() TO postgres;
COMMIT;
