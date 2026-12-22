-- Histórico dos treinos de línguas: cada versão, resumo ou redação corrigida,
-- com o texto original, a resposta do aluno, a correção e a nota da banca.
CREATE TABLE IF NOT EXISTS language_attempts (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  language VARCHAR(2) NOT NULL,
  kind VARCHAR(12) NOT NULL,
  size VARCHAR(12),
  title TEXT,
  instruction TEXT,
  source_text TEXT,
  reference TEXT,
  origem VARCHAR(12),
  fonte TEXT,
  answer TEXT NOT NULL,
  grade JSONB,
  score NUMERIC(6,2),
  total NUMERIC(6,2),
  redo_of INTEGER REFERENCES language_attempts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_language_attempts_user ON language_attempts(user_id, language, created_at DESC);
ALTER TABLE language_attempts ENABLE ROW LEVEL SECURITY;
