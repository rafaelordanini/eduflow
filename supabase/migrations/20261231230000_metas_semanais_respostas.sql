-- Respostas da prova de base, item por item, para o treino da semana saber os temas mais errados.
-- { "certos": [questions.id], "erros": [questions.id] }. Só no banco, nunca no repositório.
ALTER TABLE metas_semanais ADD COLUMN IF NOT EXISTS base_respostas JSONB NOT NULL DEFAULT '{}';
