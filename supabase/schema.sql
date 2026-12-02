-- URBANIX Davangere — Production Postgres + PostGIS + Storage Schema (Supabase)
-- Run this once in your Supabase SQL Editor (https://supabase.com/dashboard -> SQL Editor).

CREATE EXTENSION IF NOT EXISTS postgis;

-- 1. Citizen Civic Reports (with PostGIS spatial index for 120m duplicate & 75m geofence queries)
CREATE TABLE IF NOT EXISTS public.civic_reports (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'submitted',
  category TEXT NOT NULL,
  corridor TEXT NOT NULL,
  location_label TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  geom GEOGRAPHY(POINT, 4326) GENERATED ALWAYS AS (
    ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography
  ) STORED,
  photo_url TEXT,
  after_photo_url TEXT,
  citizen_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  reopened_count INTEGER NOT NULL DEFAULT 0,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_civic_reports_geom ON public.civic_reports USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_civic_reports_status ON public.civic_reports (status);
CREATE INDEX IF NOT EXISTS idx_civic_reports_created ON public.civic_reports (created_at DESC);

-- Spatial RPC: Find open civic reports within radius_meters using PostGIS ST_DWithin
CREATE OR REPLACE FUNCTION public.find_nearby_open_reports(
  target_lat DOUBLE PRECISION,
  target_lng DOUBLE PRECISION,
  radius_meters DOUBLE PRECISION DEFAULT 120
)
RETURNS TABLE (
  id TEXT,
  distance_meters DOUBLE PRECISION,
  payload JSONB
)
LANGUAGE SQL
STABLE
AS $$
  SELECT
    r.id,
    ST_Distance(
      r.geom,
      ST_SetSRID(ST_MakePoint(target_lng, target_lat), 4326)::geography
    ) AS distance_meters,
    r.payload
  FROM public.civic_reports r
  WHERE r.status NOT IN ('resolved', 'rejected')
    AND ST_DWithin(
      r.geom,
      ST_SetSRID(ST_MakePoint(target_lng, target_lat), 4326)::geography,
      radius_meters
    )
  ORDER BY distance_meters ASC
  LIMIT 10;
$$;

-- 2. ROADTRACE Corridor State (Road Sections, Repairs, Investigations)
CREATE TABLE IF NOT EXISTS public.roadtrace_state (
  id TEXT PRIMARY KEY DEFAULT 'davangere_main',
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Append-Only Security & Officer Audit Trail
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id TEXT PRIMARY KEY,
  ts TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actor TEXT NOT NULL,
  role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_id TEXT NOT NULL,
  outcome TEXT NOT NULL,
  details TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_ts ON public.admin_audit_logs (ts DESC);

-- 4. Supabase Storage Bucket for Before/After Evidence Photos
INSERT INTO storage.buckets (id, name, public)
VALUES ('urbanix-evidence', 'urbanix-evidence', TRUE)
ON CONFLICT (id) DO NOTHING;

-- Allow public read on evidence photos; writes happen server-side via Service Role Key
DROP POLICY IF EXISTS "Public read urbanix-evidence" ON storage.objects;
CREATE POLICY "Public read urbanix-evidence"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'urbanix-evidence');
