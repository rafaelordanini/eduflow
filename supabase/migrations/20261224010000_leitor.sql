-- Leitor do Barão (vindo do Minhas Leituras): cada leitura pode abrir o texto
-- guardado em reading_texts, com destaques em reading_highlights.
ALTER TABLE leituras ADD COLUMN IF NOT EXISTS texto_id UUID REFERENCES reading_texts(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_reading_texts_user ON reading_texts(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reading_highlights_text ON reading_highlights(text_id);
-- Os textos e destaques do Minhas Leituras (feitos sem usuário) passam para a conta do aluno.
UPDATE reading_texts SET user_id = (SELECT id FROM users WHERE role = 'student' ORDER BY id LIMIT 1) WHERE user_id IS NULL;
UPDATE reading_highlights h SET user_id = t.user_id FROM reading_texts t WHERE h.text_id = t.id AND h.user_id IS NULL;
