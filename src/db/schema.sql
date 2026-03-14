-- =============================================================================
-- HavenLink — PostgreSQL Schema
-- Run: psql $DATABASE_URL -f src/db/schema.sql
-- =============================================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- =============================================================================
-- ENUMS
-- =============================================================================

CREATE TYPE agency_type AS ENUM (
  'shelter', 'health', 'housing', 'outreach',
  'municipal', 'police', 'nonprofit', 'other'
);

CREATE TYPE resource_type AS ENUM (
  'emergency_bed', 'transitional_bed', 'supportive_housing_unit',
  'day_service', 'outreach_team', 'transport',
  'meal_program', 'harm_reduction', 'mental_health', 'medical'
);

CREATE TYPE availability_status AS ENUM (
  'available', 'limited', 'full', 'unavailable', 'closed', 'unknown'
);

CREATE TYPE update_source_type AS ENUM (
  'manual', 'hifis_sync', 'api_push', 'csv_import'
);

CREATE TYPE data_confidence_level AS ENUM (
  'high', 'medium', 'low', 'stale'
);

CREATE TYPE user_role AS ENUM (
  'frontline', 'coordinator', 'manager', 'admin', 'system'
);

CREATE TYPE alert_type AS ENUM (
  'capacity_critical', 'new_availability', 'closure',
  'emergency', 'weather_event', 'general'
);

CREATE TYPE alert_severity AS ENUM ('info', 'warning', 'critical');

CREATE TYPE referral_status AS ENUM (
  'pending', 'accepted', 'declined', 'completed', 'cancelled'
);

CREATE TYPE referral_priority AS ENUM ('routine', 'urgent', 'emergency');

-- =============================================================================
-- AGENCIES
-- =============================================================================

CREATE TABLE agencies (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name         VARCHAR(255) NOT NULL,
  short_code   VARCHAR(20) UNIQUE NOT NULL,
  type         agency_type NOT NULL,
  address      TEXT,
  latitude     DECIMAL(10, 8),
  longitude    DECIMAL(11, 8),
  phone        VARCHAR(20),
  email        VARCHAR(255),
  website      VARCHAR(500),
  hifis_org_id VARCHAR(100),
  is_active    BOOLEAN NOT NULL DEFAULT TRUE,
  metadata     JSONB NOT NULL DEFAULT '{}',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- USERS
-- =============================================================================

CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id     UUID NOT NULL REFERENCES agencies(id) ON DELETE RESTRICT,
  email         VARCHAR(255) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name          VARCHAR(255) NOT NULL,
  phone         VARCHAR(20),
  role          user_role NOT NULL DEFAULT 'frontline',
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  preferences   JSONB NOT NULL DEFAULT '{}',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_users_agency ON users(agency_id);
CREATE INDEX idx_users_email  ON users(email);

-- =============================================================================
-- PERMISSIONS
-- =============================================================================

CREATE TABLE permissions (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                 UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  can_update_availability BOOLEAN NOT NULL DEFAULT FALSE,
  can_view_all_agencies   BOOLEAN NOT NULL DEFAULT FALSE,
  can_manage_users        BOOLEAN NOT NULL DEFAULT FALSE,
  can_view_audit_logs     BOOLEAN NOT NULL DEFAULT FALSE,
  can_create_referrals    BOOLEAN NOT NULL DEFAULT FALSE,
  agency_scope            UUID[],   -- NULL = full network
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- RESOURCES
-- =============================================================================

CREATE TABLE resources (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id            UUID NOT NULL REFERENCES agencies(id) ON DELETE RESTRICT,
  name                 VARCHAR(255) NOT NULL,
  slug                 VARCHAR(255) UNIQUE NOT NULL,
  type                 resource_type NOT NULL,
  description          TEXT,
  total_capacity       INTEGER,
  address              TEXT,
  latitude             DECIMAL(10, 8),
  longitude            DECIMAL(11, 8),
  gender_served        TEXT[] NOT NULL DEFAULT '{}',
  age_min              INTEGER,
  age_max              INTEGER,
  accepts_pets         BOOLEAN NOT NULL DEFAULT FALSE,
  accepts_couples      BOOLEAN NOT NULL DEFAULT FALSE,
  requires_id          BOOLEAN NOT NULL DEFAULT FALSE,
  sobriety_required    BOOLEAN NOT NULL DEFAULT FALSE,
  languages            TEXT[] NOT NULL DEFAULT '{en}',
  hifis_resource_id    VARCHAR(100),
  external_ref         JSONB NOT NULL DEFAULT '{}',
  is_active            BOOLEAN NOT NULL DEFAULT TRUE,
  is_visible           BOOLEAN NOT NULL DEFAULT TRUE,
  metadata             JSONB NOT NULL DEFAULT '{}',
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_resources_agency   ON resources(agency_id);
CREATE INDEX idx_resources_type     ON resources(type);
CREATE INDEX idx_resources_hifis_id ON resources(hifis_resource_id);
CREATE INDEX idx_resources_name_trgm ON resources USING gin(name gin_trgm_ops);

-- =============================================================================
-- RESOURCE AVAILABILITY (current live state — one row per resource)
-- =============================================================================

CREATE TABLE resource_availability (
  id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_id                 UUID UNIQUE NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
  available_count             INTEGER,
  occupied_count              INTEGER,
  reserved_count              INTEGER NOT NULL DEFAULT 0,
  offline_count               INTEGER NOT NULL DEFAULT 0,
  status                      availability_status NOT NULL DEFAULT 'unknown',
  status_detail               TEXT,
  notes                       TEXT,
  next_opening                TIMESTAMPTZ,
  last_updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_updated_by             UUID REFERENCES users(id) ON DELETE SET NULL,
  update_source               update_source_type NOT NULL DEFAULT 'manual',
  data_confidence             data_confidence_level NOT NULL DEFAULT 'medium',
  staleness_threshold_minutes INTEGER NOT NULL DEFAULT 240
);

-- =============================================================================
-- AVAILABILITY LOG (immutable audit trail)
-- =============================================================================

CREATE TABLE availability_log (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_id         UUID NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
  previous_status     availability_status,
  new_status          availability_status NOT NULL,
  previous_available  INTEGER,
  new_available       INTEGER,
  notes               TEXT,
  updated_by          UUID REFERENCES users(id) ON DELETE SET NULL,
  update_source       update_source_type NOT NULL,
  ip_address          INET,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_avail_log_resource ON availability_log(resource_id, created_at DESC);
CREATE INDEX idx_avail_log_time     ON availability_log(created_at DESC);

-- Prevent modification of log entries
CREATE RULE no_update_avail_log AS ON UPDATE TO availability_log DO INSTEAD NOTHING;
CREATE RULE no_delete_avail_log AS ON DELETE TO availability_log DO INSTEAD NOTHING;

-- =============================================================================
-- ALERTS
-- =============================================================================

CREATE TABLE alerts (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id       UUID REFERENCES agencies(id) ON DELETE SET NULL,
  resource_id     UUID REFERENCES resources(id) ON DELETE SET NULL,
  type            alert_type NOT NULL,
  severity        alert_severity NOT NULL DEFAULT 'info',
  title           VARCHAR(255) NOT NULL,
  message         TEXT NOT NULL,
  is_network_wide BOOLEAN NOT NULL DEFAULT FALSE,
  target_roles    user_role[],
  expires_at      TIMESTAMPTZ,
  acknowledged_by JSONB NOT NULL DEFAULT '[]',
  created_by      UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_alerts_agency    ON alerts(agency_id);
CREATE INDEX idx_alerts_expires   ON alerts(expires_at);
CREATE INDEX idx_alerts_network   ON alerts(is_network_wide, created_at DESC);

-- =============================================================================
-- REFERRALS
-- =============================================================================

CREATE TABLE referrals (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_token    VARCHAR(100),
  client_initials VARCHAR(10),
  from_agency_id  UUID NOT NULL REFERENCES agencies(id),
  to_agency_id    UUID NOT NULL REFERENCES agencies(id),
  resource_id     UUID REFERENCES resources(id) ON DELETE SET NULL,
  status          referral_status NOT NULL DEFAULT 'pending',
  priority        referral_priority NOT NULL DEFAULT 'routine',
  notes           TEXT,
  decline_reason  TEXT,
  created_by      UUID REFERENCES users(id) ON DELETE SET NULL,
  assigned_to     UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at    TIMESTAMPTZ
);

CREATE INDEX idx_referrals_from   ON referrals(from_agency_id, created_at DESC);
CREATE INDEX idx_referrals_to     ON referrals(to_agency_id, status);
CREATE INDEX idx_referrals_status ON referrals(status, priority);

-- =============================================================================
-- AUDIT LOG (immutable)
-- =============================================================================

CREATE TABLE audit_log (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID REFERENCES users(id) ON DELETE SET NULL,
  agency_id    UUID REFERENCES agencies(id) ON DELETE SET NULL,
  action       VARCHAR(100) NOT NULL,
  entity_type  VARCHAR(50),
  entity_id    UUID,
  before_state JSONB,
  after_state  JSONB,
  ip_address   INET,
  user_agent   TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_user   ON audit_log(user_id, created_at DESC);
CREATE INDEX idx_audit_entity ON audit_log(entity_type, entity_id, created_at DESC);
CREATE INDEX idx_audit_time   ON audit_log(created_at DESC);

CREATE RULE no_update_audit AS ON UPDATE TO audit_log DO INSTEAD NOTHING;
CREATE RULE no_delete_audit AS ON DELETE TO audit_log DO INSTEAD NOTHING;
