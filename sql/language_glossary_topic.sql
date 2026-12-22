-- Tema de gramática de cada erro, para indicar o capítulo do manual no caderno.
ALTER TABLE language_glossary ADD COLUMN IF NOT EXISTS topic VARCHAR(40);
