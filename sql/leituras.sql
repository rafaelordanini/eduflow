-- Leituras: textos escolhidos para os temas da semana, com a caixinha de lido.
-- Regra: no máximo 5 textos não lidos de espanhol, 5 de inglês e 1 de francês.
-- A reposição semanal só completa o que falta até o limite; o gatilho recusa o que passar.
CREATE TABLE IF NOT EXISTS leituras (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  idioma VARCHAR(2) NOT NULL CHECK (idioma IN ('es', 'en', 'fr')),
  titulo TEXT NOT NULL,
  autor TEXT,
  fonte TEXT NOT NULL,
  link TEXT NOT NULL CHECK (link ~ '^https://'),
  publicado_em DATE,
  tema TEXT,
  motivo TEXT,
  paywall BOOLEAN NOT NULL DEFAULT FALSE,
  lido BOOLEAN NOT NULL DEFAULT FALSE,
  lido_em TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, link)
);
CREATE INDEX IF NOT EXISTS idx_leituras_user ON leituras(user_id, idioma, lido);
ALTER TABLE leituras ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION leituras_limite(idioma TEXT) RETURNS INTEGER
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE idioma WHEN 'es' THEN 5 WHEN 'en' THEN 5 WHEN 'fr' THEN 1 ELSE 0 END
$$;

CREATE OR REPLACE FUNCTION leituras_respeita_limite() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  abertos INTEGER;
BEGIN
  IF NEW.lido THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND NOT OLD.lido AND OLD.idioma = NEW.idioma THEN RETURN NEW; END IF;
  -- Uma gravação por vez em cada usuário e idioma, para duas ao mesmo tempo não passarem do limite.
  PERFORM pg_advisory_xact_lock(hashtext('leituras:' || NEW.user_id::text || ':' || NEW.idioma));
  SELECT count(*) INTO abertos FROM leituras
   WHERE user_id = NEW.user_id AND idioma = NEW.idioma AND NOT lido AND id IS DISTINCT FROM NEW.id;
  IF abertos >= leituras_limite(NEW.idioma) THEN
    RAISE EXCEPTION 'Limite de leituras não lidas em % já atingido (%).', NEW.idioma, leituras_limite(NEW.idioma);
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_leituras_limite ON leituras;
CREATE TRIGGER trg_leituras_limite BEFORE INSERT OR UPDATE ON leituras
  FOR EACH ROW EXECUTE FUNCTION leituras_respeita_limite();

-- Quantos faltam para completar cada idioma (use na reposição semanal).
CREATE OR REPLACE VIEW leituras_vagas WITH (security_invoker = true) AS
SELECT u.id AS user_id, l.idioma,
       count(x.id) FILTER (WHERE NOT x.lido) AS nao_lidos,
       leituras_limite(l.idioma) AS limite,
       greatest(leituras_limite(l.idioma) - count(x.id) FILTER (WHERE NOT x.lido), 0) AS vagas
  FROM users u
  CROSS JOIN (VALUES ('es'), ('en'), ('fr')) AS l(idioma)
  LEFT JOIN leituras x ON x.user_id = u.id AND x.idioma = l.idioma
 WHERE u.role = 'student'
 GROUP BY u.id, l.idioma;
