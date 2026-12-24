-- Tempo líquido de estudo: segundos reais, origem (cronômetro ou aula) e a aula tocada.
ALTER TABLE study_sessions ADD COLUMN IF NOT EXISTS seconds INTEGER;
ALTER TABLE study_sessions ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'timer';
ALTER TABLE study_sessions ADD COLUMN IF NOT EXISTS lesson_id INTEGER REFERENCES lessons(id) ON DELETE SET NULL;
DO $$ BEGIN
  ALTER TABLE study_sessions ADD CONSTRAINT study_sessions_source_check CHECK (source IN ('timer', 'aula'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
UPDATE study_sessions SET seconds = duration_minutes * 60 WHERE seconds IS NULL;
