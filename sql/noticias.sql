-- Notícias da semana (BarãoNews) ligadas a questões do CACD.
-- noticias: uma linha por nota, igual para todos. Guarda só título, data e tema (o texto
-- fica no BarãoNews) e as questões do mesmo assunto, para não procurar de novo a cada visita.
CREATE TABLE IF NOT EXISTS noticias (
  id TEXT PRIMARY KEY CHECK (id ~ '^\d{4}-\d{2}-\d{2}-[0-9a-f]{10}$'),
  edicao DATE NOT NULL,
  edicao_titulo TEXT NOT NULL,
  ordem SMALLINT NOT NULL DEFAULT 0,
  titulo TEXT NOT NULL,
  data DATE NOT NULL,
  tema TEXT NOT NULL DEFAULT '',
  assunto TEXT,                               -- o que a nota cobra, em poucas palavras
  categorias TEXT[] NOT NULL DEFAULT '{}',    -- códigos de data/categorias.json
  questoes INTEGER[] NOT NULL DEFAULT '{}',   -- itens de prova do mesmo assunto, do mais próximo ao menos
  ineditas INTEGER[] NOT NULL DEFAULT '{}',   -- escritas quando não há item de prova, já conferidas em fonte oficial (questions.source = 'noticia')
  ligada_em TIMESTAMPTZ,                      -- vazio: ainda não se procurou questão para ela
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_noticias_edicao ON noticias(edicao DESC, ordem);
ALTER TABLE noticias ENABLE ROW LEVEL SECURITY;

-- Marca de lida de cada aluno. Desmarcar apaga a linha.
CREATE TABLE IF NOT EXISTS noticias_lidas (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  noticia_id TEXT NOT NULL REFERENCES noticias(id) ON DELETE CASCADE,
  lida_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, noticia_id)
);
ALTER TABLE noticias_lidas ENABLE ROW LEVEL SECURITY;
