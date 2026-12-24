-- Edital do CACD: o check que o aluno põe ou tira à mão em cada tópico.
-- Só guarda o que é diferente do automático: sem linha aqui, vale a regra das aulas
-- (public/js/edital.js). Os tópicos ficam em public/data/edital-2026.json.
CREATE TABLE IF NOT EXISTS edital_checks (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topico VARCHAR(24) NOT NULL CHECK (topico ~ '^[A-Z]{2,3}-[A-Z0-9.]{1,16}$'),
  marcado BOOLEAN NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, topico)
);
ALTER TABLE edital_checks ENABLE ROW LEVEL SECURITY;
