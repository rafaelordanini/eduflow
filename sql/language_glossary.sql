-- Caderno de correções: os erros de cada aluno nos treinos de língua, sem repetir.
CREATE TABLE IF NOT EXISTS language_glossary (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  language VARCHAR(2) NOT NULL,
  original TEXT,
  wrong TEXT NOT NULL,
  correct TEXT NOT NULL,
  note TEXT,
  example TEXT,
  error_type VARCHAR(30),
  source TEXT,
  times INTEGER NOT NULL DEFAULT 1,
  first_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  wrong_key TEXT NOT NULL,
  correct_key TEXT NOT NULL,
  UNIQUE (user_id, language, wrong_key, correct_key)
);
CREATE INDEX IF NOT EXISTS idx_language_glossary_user ON language_glossary(user_id, language, last_seen DESC);
ALTER TABLE language_glossary ENABLE ROW LEVEL SECURITY;
