CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE,
  phone TEXT UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('visitor', 'admin', 'security_officer', 'conservation_officer', 'maintenance_officer')),
  preferred_language TEXT NOT NULL DEFAULT 'en',
  otp_verified INTEGER NOT NULL DEFAULT 0,
  privacy_public_passport INTEGER NOT NULL DEFAULT 0,
  google_sub TEXT UNIQUE,
  auth_provider TEXT NOT NULL DEFAULT 'password',
  avatar_url TEXT,
  emergency_contact TEXT,
  home_city TEXT,
  accessibility_needs TEXT NOT NULL DEFAULT 'none',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS otp_challenges (
  id TEXT PRIMARY KEY,
  identifier TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK (purpose IN ('verify', 'reset', 'admin_stepup')),
  code_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  consumed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS monuments (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  name_ta TEXT NOT NULL,
  city TEXT NOT NULL,
  region TEXT NOT NULL,
  description_en TEXT NOT NULL,
  description_ta TEXT NOT NULL,
  history_en TEXT NOT NULL,
  history_ta TEXT NOT NULL,
  architecture_en TEXT NOT NULL,
  architecture_ta TEXT NOT NULL,
  accessibility_en TEXT NOT NULL,
  weather_json TEXT NOT NULL,
  recommended_times_json TEXT NOT NULL,
  festivals_json TEXT NOT NULL,
  entry_fee_inr INTEGER NOT NULL DEFAULT 40,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  image_key TEXT NOT NULL,
  emergency_phone TEXT NOT NULL,
  offline_pack_version TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS zones (
  id TEXT PRIMARY KEY,
  monument_id TEXT NOT NULL,
  name TEXT NOT NULL,
  name_ta TEXT NOT NULL,
  node_id TEXT NOT NULL,
  capacity INTEGER NOT NULL,
  occupancy INTEGER NOT NULL,
  fragility_factor REAL NOT NULL,
  sheltered INTEGER NOT NULL DEFAULT 0,
  exit_gate_id TEXT,
  exit_gate_name TEXT,
  exit_width_m REAL,
  temp_c REAL NOT NULL,
  humidity_pct REAL NOT NULL,
  co2_ppm INTEGER NOT NULL,
  noise_db REAL NOT NULL,
  vibration_g REAL NOT NULL,
  stress_score INTEGER NOT NULL,
  warning_threshold INTEGER NOT NULL DEFAULT 75,
  critical_threshold INTEGER NOT NULL DEFAULT 85,
  recovery_locked INTEGER NOT NULL DEFAULT 0,
  lock_until TEXT,
  ble_minor INTEGER NOT NULL,
  coords_json TEXT NOT NULL,
  neighbors_json TEXT NOT NULL,
  ancient_science_json TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (monument_id) REFERENCES monuments(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS tickets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  monument_id TEXT NOT NULL,
  visit_date TEXT NOT NULL,
  time_slot TEXT NOT NULL,
  visitor_count INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL CHECK (status IN ('booked', 'checked_in', 'cancelled')),
  qr_token TEXT NOT NULL,
  checked_in_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (monument_id) REFERENCES monuments(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS passport_stamps (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  monument_id TEXT NOT NULL,
  ticket_id TEXT,
  badge_title TEXT NOT NULL,
  earned_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (monument_id) REFERENCES monuments(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS photo_spots (
  id TEXT PRIMARY KEY,
  monument_id TEXT NOT NULL,
  name TEXT NOT NULL,
  zone_id TEXT NOT NULL,
  slot_seconds INTEGER NOT NULL DEFAULT 90,
  queue_json TEXT NOT NULL,
  active_token_json TEXT
);

CREATE TABLE IF NOT EXISTS sos_alerts (
  id TEXT PRIMARY KEY,
  zone_id TEXT NOT NULL,
  source TEXT NOT NULL,
  visitor_name TEXT NOT NULL,
  user_id TEXT,
  message TEXT NOT NULL,
  status TEXT NOT NULL,
  assigned_exit TEXT NOT NULL,
  assigned_officer_id TEXT,
  delivery_confirmed INTEGER NOT NULL DEFAULT 1,
  coords_json TEXT,
  created_at TEXT NOT NULL,
  resolved_at TEXT
);

CREATE TABLE IF NOT EXISTS damage_reports (
  id TEXT PRIMARY KEY,
  zone_id TEXT NOT NULL,
  category TEXT NOT NULL,
  severity TEXT NOT NULL,
  description TEXT NOT NULL,
  reporter_name TEXT NOT NULL,
  user_id TEXT,
  has_photo INTEGER NOT NULL DEFAULT 0,
  photo_data_url TEXT,
  coords_json TEXT,
  report_count INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL,
  assigned_officer_id TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS artisans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  craft TEXT NOT NULL,
  village TEXT NOT NULL,
  fair_price_min_inr INTEGER NOT NULL,
  fair_price_max_inr INTEGER NOT NULL,
  verified_since TEXT NOT NULL,
  story TEXT NOT NULL,
  products_json TEXT NOT NULL,
  flagged INTEGER NOT NULL DEFAULT 0,
  flagged_reason TEXT
);

CREATE TABLE IF NOT EXISTS verified_facts (
  id TEXT PRIMARY KEY,
  keywords_json TEXT NOT NULL,
  claim_pattern TEXT NOT NULL,
  verdict TEXT NOT NULL,
  official_fact TEXT NOT NULL,
  official_fact_ta TEXT NOT NULL,
  source TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS hardware_nodes (
  node_id TEXT PRIMARY KEY,
  zone_id TEXT NOT NULL,
  zone_name TEXT NOT NULL,
  ble_minor INTEGER NOT NULL,
  protocol TEXT NOT NULL,
  firmware_version TEXT NOT NULL,
  status TEXT NOT NULL,
  last_seen_at TEXT,
  packet_count INTEGER NOT NULL DEFAULT 0,
  last_seq INTEGER,
  dropped_seq_count INTEGER NOT NULL DEFAULT 0,
  ip_address TEXT,
  calibration_status TEXT NOT NULL DEFAULT 'calibrated',
  capabilities_json TEXT NOT NULL,
  health_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS telemetry_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  zone_id TEXT NOT NULL,
  occupancy INTEGER NOT NULL,
  stress_score INTEGER NOT NULL,
  temp_c REAL NOT NULL,
  humidity_pct REAL NOT NULL,
  co2_ppm INTEGER NOT NULL,
  noise_db REAL NOT NULL,
  vibration_g REAL NOT NULL,
  simulated INTEGER NOT NULL DEFAULT 0,
  recorded_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT,
  actor_role TEXT,
  action TEXT NOT NULL,
  target_type TEXT,
  target_id TEXT,
  details_json TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS site_settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_activities (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'custom',
  duration_min INTEGER NOT NULL DEFAULT 30,
  preferred_period TEXT NOT NULL DEFAULT 'flexible',
  scheduled_time TEXT,
  location_name TEXT,
  lat REAL,
  lng REAL,
  zone_id TEXT,
  assigned_to TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'planned',
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS heritage_qr_records (
  id TEXT PRIMARY KEY,
  qr_code TEXT NOT NULL UNIQUE,
  site_id TEXT,
  category TEXT NOT NULL DEFAULT 'heritage_sites',
  city TEXT NOT NULL DEFAULT '',
  region TEXT NOT NULL DEFAULT '',
  era TEXT NOT NULL DEFAULT '',
  lat REAL,
  lng REAL,
  image_urls_json TEXT NOT NULL DEFAULT '[]',
  video_urls_json TEXT NOT NULL DEFAULT '[]',
  audio_urls_json TEXT NOT NULL DEFAULT '[]',
  related_ids_json TEXT NOT NULL DEFAULT '[]',
  scan_count INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS heritage_translations (
  id TEXT PRIMARY KEY,
  record_id TEXT NOT NULL,
  lang TEXT NOT NULL,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  origin_history TEXT NOT NULL DEFAULT '',
  timeline_json TEXT NOT NULL DEFAULT '[]',
  architectural_significance TEXT NOT NULL DEFAULT '',
  cultural_importance TEXT NOT NULL DEFAULT '',
  interesting_facts_json TEXT NOT NULL DEFAULT '[]',
  audio_script TEXT NOT NULL DEFAULT '',
  preserved_terms_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'approved',
  reviewer_id TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS qr_scan_events (
  id TEXT PRIMARY KEY,
  record_id TEXT NOT NULL,
  qr_code TEXT NOT NULL,
  lang TEXT NOT NULL DEFAULT 'en',
  user_id TEXT,
  source TEXT NOT NULL DEFAULT 'camera',
  scanned_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS evacuation_incidents (
  id TEXT PRIMARY KEY,
  site_id TEXT NOT NULL,
  trigger_reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  approved_routes_json TEXT NOT NULL DEFAULT '[]',
  blocked_exits_json TEXT NOT NULL DEFAULT '[]',
  started_by TEXT,
  closed_by TEXT,
  started_at TEXT NOT NULL,
  closed_at TEXT
);

CREATE TABLE IF NOT EXISTS maintenance_tickets (
  id TEXT PRIMARY KEY,
  node_id TEXT,
  zone_id TEXT,
  title TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'medium',
  status TEXT NOT NULL DEFAULT 'open',
  assigned_to TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_telemetry_zone_time ON telemetry_history(zone_id, recorded_at);
CREATE INDEX IF NOT EXISTS idx_tickets_user ON tickets(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_time ON audit_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_activities_user ON user_activities(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_qr_code ON heritage_qr_records(qr_code);
CREATE INDEX IF NOT EXISTS idx_tr_record_lang ON heritage_translations(record_id, lang);
