-- Meta da semana: a cota de itens de cada aluno, as matérias que levam metade dela e a
-- prova que serve de base de comparação. As notas ficam só no banco, nunca no repositório.
CREATE TABLE IF NOT EXISTS metas_semanais (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  cota SMALLINT NOT NULL DEFAULT 50 CHECK (cota BETWEEN 1 AND 1000),
  foco TEXT[] NOT NULL DEFAULT '{}',
  base_nome TEXT,
  base JSONB NOT NULL DEFAULT '[]',           -- [{ "materia": "...", "itens": n, "certos": n }]
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE metas_semanais ENABLE ROW LEVEL SECURITY;
