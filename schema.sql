CREATE TABLE IF NOT EXISTS clinic_sync_state (
  room_id TEXT PRIMARY KEY,
  state_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);