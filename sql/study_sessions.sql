CREATE TABLE IF NOT EXISTS study_sessions (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject VARCHAR(100) NOT NULL,
  duration_minutes INTEGER NOT NULL,
  started_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_study_sessions_user ON study_sessions(user_id, started_at DESC);

-- Tempo líquido (24/12/2026)
ALTER TABLE study_sessions ADD COLUMN IF NOT EXISTS seconds INTEGER;
ALTER TABLE study_sessions ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'timer';
ALTER TABLE study_sessions ADD COLUMN IF NOT EXISTS lesson_id INTEGER REFERENCES lessons(id) ON DELETE SET NULL;
