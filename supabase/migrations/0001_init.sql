-- DAVANGERE ONE: Supabase Postgres + PostGIS Initial Schema
-- Note: Enable PostGIS in the `extensions` schema before applying.
-- create extension if not exists postgis with schema extensions;

create type verification_status as enum ('unverified', 'verified', 'rejected');
create type confidence_level as enum ('low', 'medium', 'high');
create type report_status as enum ('submitted', 'under_review', 'verified', 'in_progress', 'resolved', 'rejected');

create table if not exists data_sources (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  authority text not null,
  url text,
  licence text,
  created_at timestamptz not null default now()
);

create table if not exists road_segments (
  id text primary key,
  name text not null,
  geom extensions.geometry(LineString, 4326) not null,
  length_meters integer not null check (length_meters > 0),
  surveyed boolean not null default false,
  has_footpath boolean,
  has_ramp boolean,
  has_safe_crossing boolean,
  has_obstruction boolean,
  has_shade boolean,
  has_lighting boolean,
  source_id uuid references data_sources(id),
  collected_at timestamptz not null default now(),
  verified_at timestamptz,
  verification_status verification_status not null default 'unverified',
  confidence confidence_level not null default 'low',
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_road_segments_geom on road_segments using gist (geom);

create table if not exists bus_stops (
  id text primary key,
  name text not null,
  corridor text not null,
  geom extensions.geometry(Point, 4326) not null,
  has_shelter boolean,
  has_shade boolean,
  has_seating boolean,
  has_lighting boolean,
  has_footpath_to_stop boolean,
  has_ramp boolean,
  has_safe_crossing boolean,
  source_id uuid references data_sources(id),
  collected_at timestamptz not null default now(),
  verified_at timestamptz,
  verification_status verification_status not null default 'unverified',
  confidence confidence_level not null default 'low',
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_bus_stops_geom on bus_stops using gist (geom);

create table if not exists community_reports (
  id text primary key,
  title text not null,
  description text not null,
  category text not null,
  location_label text not null,
  geom extensions.geometry(Point, 4326) not null,
  status report_status not null default 'submitted',
  severity numeric(3,2) not null check (severity between 0 and 1),
  pedestrian_impact numeric(3,2) not null check (pedestrian_impact between 0 and 1),
  safety_risk numeric(3,2) not null check (safety_risk between 0 and 1),
  repeat_history numeric(3,2) not null check (repeat_history between 0 and 1),
  location_importance numeric(3,2) not null check (location_importance between 0 and 1),
  override_score numeric(4,1) check (override_score between 0 and 100),
  override_reason text,
  confirmations integer not null default 0,
  language text not null default 'en',
  source_id uuid references data_sources(id),
  collected_at timestamptz not null default now(),
  verified_at timestamptz,
  verification_status verification_status not null default 'unverified',
  confidence confidence_level not null default 'low',
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_community_reports_geom on community_reports using gist (geom);

create table if not exists audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null,
  entity_type text not null,
  entity_id text not null,
  before_state jsonb,
  after_state jsonb,
  reason text not null,
  created_at timestamptz not null default now()
);

-- Default-deny Row Level Security
alter table road_segments enable row level security;
alter table bus_stops enable row level security;
alter table community_reports enable row level security;
alter table audit_log enable row level security;

create policy "Public read verified road segments"
  on road_segments for select
  using (verification_status = 'verified' or is_demo = true);

create policy "Public read verified bus stops"
  on bus_stops for select
  using (verification_status = 'verified' or is_demo = true);

create policy "Public read non-rejected reports"
  on community_reports for select
  using (status <> 'rejected');
