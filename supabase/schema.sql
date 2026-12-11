-- =============================================================================
-- FloodLens — Supabase PostgreSQL Schema, Triggers, Indexes & RLS Policies
-- =============================================================================
-- Run this script inside the Supabase SQL Editor for your project.
-- It creates all 6 application tables, enforces Row Level Security (RLS),
-- prevents client-side role self-escalation, and enables Realtime sync.
-- =============================================================================

-- Enable UUID generation extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. PROFILES TABLE
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  email text NOT NULL UNIQUE,
  role text NOT NULL DEFAULT 'Citizen Reporter'
    CHECK (role IN ('Citizen Reporter', 'Municipal Coordinator')),
  city text NOT NULL DEFAULT 'lahore',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 2. FLOOD REPORTS TABLE
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.flood_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_code text UNIQUE NOT NULL,
  reporter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reporter_name text NOT NULL,
  reporter_email text NOT NULL,
  title text NOT NULL CHECK (char_length(trim(title)) >= 5),
  description text NOT NULL CHECK (char_length(trim(description)) >= 15),
  city text NOT NULL,
  city_name text NOT NULL,
  location_name text NOT NULL CHECK (char_length(trim(location_name)) >= 3),
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  severity text NOT NULL CHECK (severity IN ('Low', 'Moderate', 'High', 'Critical')),
  estimated_water_depth integer NOT NULL CHECK (estimated_water_depth BETWEEN 1 AND 300),
  image_url text,
  image_caption text,
  status text NOT NULL DEFAULT 'Submitted'
    CHECK (status IN ('Submitted', 'Under Review', 'Verified', 'Dispatched', 'Resolved', 'Rejected')),
  assigned_team text,
  verification_date timestamptz,
  resolution_date timestamptz,
  municipal_remarks text,
  resolution_notes text,
  status_history jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_flood_reports_reporter_id ON public.flood_reports(reporter_id);
CREATE INDEX IF NOT EXISTS idx_flood_reports_status ON public.flood_reports(status);
CREATE INDEX IF NOT EXISTS idx_flood_reports_city ON public.flood_reports(city);
CREATE INDEX IF NOT EXISTS idx_flood_reports_created_at ON public.flood_reports(created_at DESC);

-- -----------------------------------------------------------------------------
-- 3. AI ANALYSES TABLE
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_analyses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid REFERENCES public.flood_reports(id) ON DELETE CASCADE,
  waterlogging_detected boolean NOT NULL,
  severity text NOT NULL CHECK (severity IN ('None', 'Low', 'Moderate', 'High', 'Critical')),
  confidence_percent integer NOT NULL CHECK (confidence_percent BETWEEN 0 AND 100),
  estimated_water_depth text NOT NULL,
  drainage_blockage_risk text NOT NULL CHECK (drainage_blockage_risk IN ('Low', 'Moderate', 'High')),
  surface_indicators jsonb NOT NULL DEFAULT '[]'::jsonb,
  recommended_action text NOT NULL,
  summary text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_analyses_report_id ON public.ai_analyses(report_id);

-- -----------------------------------------------------------------------------
-- 4. ALERTS TABLE
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  alert_code text UNIQUE,
  title text NOT NULL,
  description text NOT NULL,
  city text NOT NULL DEFAULT 'lahore',
  city_name text NOT NULL DEFAULT 'Lahore',
  area text NOT NULL DEFAULT '',
  severity text NOT NULL CHECK (severity IN ('Advisory', 'Warning', 'Emergency')),
  latitude double precision,
  longitude double precision,
  affected_routes jsonb NOT NULL DEFAULT '[]'::jsonb,
  source_label text NOT NULL DEFAULT 'Municipal Hazard Desk',
  source_type text NOT NULL DEFAULT 'manual'
    CHECK (source_type IN ('sensor', 'report', 'manual')),
  source_ref_id text,
  report_count integer NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'Active'
    CHECK (status IN ('Active', 'Acknowledged', 'Resolved', 'Expired')),
  acknowledged_by text,
  acknowledged_at timestamptz,
  resolved_by text,
  resolved_at timestamptz,
  alert_history jsonb NOT NULL DEFAULT '[]'::jsonb,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_alerts_status_created ON public.alerts(status, created_at DESC);
-- Prevent duplicate unresolved alerts for the same sensor or report incident
CREATE UNIQUE INDEX IF NOT EXISTS idx_alerts_active_source_unique
  ON public.alerts(source_type, source_ref_id)
  WHERE source_ref_id IS NOT NULL AND status IN ('Active', 'Acknowledged');

-- -----------------------------------------------------------------------------
-- 5. SENSORS TABLE
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sensors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sensor_name text NOT NULL UNIQUE,
  hardware_model text NOT NULL DEFAULT 'ESP32-WROOM-32 + JSN-SR04T',
  sensor_type text NOT NULL DEFAULT 'Ultrasonic Water Depth & Rain Gauge',
  city text NOT NULL DEFAULT 'lahore',
  city_name text NOT NULL DEFAULT 'Lahore',
  location text NOT NULL,
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  advisory_threshold_cm double precision NOT NULL DEFAULT 12,
  warning_threshold_cm double precision NOT NULL DEFAULT 20,
  critical_threshold_cm double precision NOT NULL DEFAULT 35,
  device_status text NOT NULL DEFAULT 'Nominal'
    CHECK (device_status IN ('Nominal', 'Advisory', 'Warning', 'Critical', 'Standby', 'Offline')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_sensor_thresholds_ordered
    CHECK (
      advisory_threshold_cm > 0
      AND advisory_threshold_cm < warning_threshold_cm
      AND warning_threshold_cm < critical_threshold_cm
    )
);

-- -----------------------------------------------------------------------------
-- 6. SENSOR READINGS TABLE
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sensor_readings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sensor_id uuid NOT NULL REFERENCES public.sensors(id) ON DELETE CASCADE,
  water_level double precision NOT NULL,
  rainfall double precision NOT NULL DEFAULT 0,
  flow_rate double precision NOT NULL DEFAULT 0,
  battery_voltage double precision DEFAULT 4.0,
  rssi_dbm integer DEFAULT -70,
  recorded_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sensor_readings_sensor_recorded
  ON public.sensor_readings(sensor_id, recorded_at DESC);

-- -----------------------------------------------------------------------------
-- 7. IN-APP NOTIFICATIONS TABLE
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  alert_id uuid REFERENCES public.alerts(id) ON DELETE CASCADE,
  title text NOT NULL,
  message text NOT NULL,
  level text NOT NULL CHECK (level IN ('Advisory', 'Warning', 'Emergency')),
  city text NOT NULL,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON public.notifications(user_id, is_read, created_at DESC);

-- -----------------------------------------------------------------------------
-- TRIGGERS: AUTOMATIC updated_at & AUTH SIGNUP PROFILE PROVISIONING
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_flood_reports_updated_at ON public.flood_reports;
CREATE TRIGGER trg_flood_reports_updated_at
  BEFORE UPDATE ON public.flood_reports
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_alerts_updated_at ON public.alerts;
CREATE TRIGGER trg_alerts_updated_at
  BEFORE UPDATE ON public.alerts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Automatically provision a Citizen Reporter profile whenever a user signs up.
-- Role is ALWAYS forced to 'Citizen Reporter' on the server so clients cannot
-- self-elevate to 'Municipal Coordinator'.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, role, city)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''), split_part(NEW.email, '@', 1)),
    NEW.email,
    'Citizen Reporter',
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'city'), ''), 'lahore')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- -----------------------------------------------------------------------------
-- SECURITY HELPER: SERVER-VERIFIED COORDINATOR CHECK
-- -----------------------------------------------------------------------------
-- Never trust roles stored in browser localStorage or request headers.
-- Always check the authenticated user's profile row inside PostgreSQL.
CREATE OR REPLACE FUNCTION public.is_municipal_coordinator()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'Municipal Coordinator'
  );
$$;

REVOKE ALL ON FUNCTION public.is_municipal_coordinator() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_municipal_coordinator() TO authenticated;

-- -----------------------------------------------------------------------------
-- ROW LEVEL SECURITY (RLS) POLICIES
-- -----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flood_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sensors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sensor_readings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- PROFILES POLICIES
DROP POLICY IF EXISTS "profiles_select_own_or_coordinator" ON public.profiles;
CREATE POLICY "profiles_select_own_or_coordinator"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (id = auth.uid() OR public.is_municipal_coordinator());

DROP POLICY IF EXISTS "profiles_insert_own_citizen_only" ON public.profiles;
CREATE POLICY "profiles_insert_own_citizen_only"
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (id = auth.uid() AND role = 'Citizen Reporter');

DROP POLICY IF EXISTS "profiles_update_own_no_role_change" ON public.profiles;
CREATE POLICY "profiles_update_own_no_role_change"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
  );

-- FLOOD REPORTS POLICIES
-- Citizens see ONLY their own reports; Municipal Coordinators see ALL reports.
DROP POLICY IF EXISTS "flood_reports_select_own_or_coordinator" ON public.flood_reports;
CREATE POLICY "flood_reports_select_own_or_coordinator"
  ON public.flood_reports
  FOR SELECT
  TO authenticated
  USING (reporter_id = auth.uid() OR public.is_municipal_coordinator());

-- Citizens & coordinators may submit new reports as themselves, starting in 'Submitted'.
DROP POLICY IF EXISTS "flood_reports_insert_authenticated" ON public.flood_reports;
CREATE POLICY "flood_reports_insert_authenticated"
  ON public.flood_reports
  FOR INSERT
  TO authenticated
  WITH CHECK (
    reporter_id = auth.uid()
    AND status = 'Submitted'
  );

-- Only authorized Municipal Coordinators may update report status & municipal response.
DROP POLICY IF EXISTS "flood_reports_update_coordinator_only" ON public.flood_reports;
CREATE POLICY "flood_reports_update_coordinator_only"
  ON public.flood_reports
  FOR UPDATE
  TO authenticated
  USING (public.is_municipal_coordinator())
  WITH CHECK (public.is_municipal_coordinator());

-- Citizens may delete their own unreviewed ('Submitted') reports; coordinators may delete any.
DROP POLICY IF EXISTS "flood_reports_delete_authorized" ON public.flood_reports;
CREATE POLICY "flood_reports_delete_authorized"
  ON public.flood_reports
  FOR DELETE
  TO authenticated
  USING (
    (reporter_id = auth.uid() AND status = 'Submitted')
    OR public.is_municipal_coordinator()
  );

-- AI ANALYSES POLICIES
DROP POLICY IF EXISTS "ai_analyses_select_own_or_coordinator" ON public.ai_analyses;
CREATE POLICY "ai_analyses_select_own_or_coordinator"
  ON public.ai_analyses
  FOR SELECT
  TO authenticated
  USING (
    public.is_municipal_coordinator()
    OR EXISTS (
      SELECT 1
      FROM public.flood_reports fr
      WHERE fr.id = ai_analyses.report_id
        AND fr.reporter_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "ai_analyses_insert_own_or_coordinator" ON public.ai_analyses;
CREATE POLICY "ai_analyses_insert_own_or_coordinator"
  ON public.ai_analyses
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_municipal_coordinator()
    OR EXISTS (
      SELECT 1
      FROM public.flood_reports fr
      WHERE fr.id = ai_analyses.report_id
        AND fr.reporter_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "ai_analyses_manage_coordinator_only" ON public.ai_analyses;
CREATE POLICY "ai_analyses_manage_coordinator_only"
  ON public.ai_analyses
  FOR UPDATE
  TO authenticated
  USING (public.is_municipal_coordinator())
  WITH CHECK (public.is_municipal_coordinator());

-- ALERTS POLICIES
DROP POLICY IF EXISTS "alerts_select_authenticated" ON public.alerts;
CREATE POLICY "alerts_select_authenticated"
  ON public.alerts
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "alerts_manage_coordinator_only" ON public.alerts;
CREATE POLICY "alerts_manage_coordinator_only"
  ON public.alerts
  FOR ALL
  TO authenticated
  USING (public.is_municipal_coordinator())
  WITH CHECK (public.is_municipal_coordinator());

-- SENSORS & SENSOR READINGS POLICIES (Municipal Coordinators only)
DROP POLICY IF EXISTS "sensors_select_authenticated" ON public.sensors;
DROP POLICY IF EXISTS "sensors_select_coordinator_only" ON public.sensors;
CREATE POLICY "sensors_select_coordinator_only"
  ON public.sensors
  FOR SELECT
  TO authenticated
  USING (public.is_municipal_coordinator());

DROP POLICY IF EXISTS "sensors_manage_coordinator_only" ON public.sensors;
CREATE POLICY "sensors_manage_coordinator_only"
  ON public.sensors
  FOR ALL
  TO authenticated
  USING (public.is_municipal_coordinator())
  WITH CHECK (public.is_municipal_coordinator());

DROP POLICY IF EXISTS "sensor_readings_select_authenticated" ON public.sensor_readings;
DROP POLICY IF EXISTS "sensor_readings_select_coordinator_only" ON public.sensor_readings;
CREATE POLICY "sensor_readings_select_coordinator_only"
  ON public.sensor_readings
  FOR SELECT
  TO authenticated
  USING (public.is_municipal_coordinator());

DROP POLICY IF EXISTS "sensor_readings_manage_coordinator_only" ON public.sensor_readings;
CREATE POLICY "sensor_readings_manage_coordinator_only"
  ON public.sensor_readings
  FOR ALL
  TO authenticated
  USING (public.is_municipal_coordinator())
  WITH CHECK (public.is_municipal_coordinator());

-- NOTIFICATIONS POLICIES
DROP POLICY IF EXISTS "notifications_select_own" ON public.notifications;
CREATE POLICY "notifications_select_own"
  ON public.notifications
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "notifications_update_own_read" ON public.notifications;
CREATE POLICY "notifications_update_own_read"
  ON public.notifications
  FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "notifications_insert_coordinator_only" ON public.notifications;
CREATE POLICY "notifications_insert_coordinator_only"
  ON public.notifications
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_municipal_coordinator());

-- -----------------------------------------------------------------------------
-- REALTIME PUBLICATION (Multi-user sync)
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'flood_reports'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.flood_reports;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'alerts'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.alerts;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;
END $$;
