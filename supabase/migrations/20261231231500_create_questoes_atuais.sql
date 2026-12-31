-- Questões atuais feitas a partir de uma questão de prova que envelheceu.
-- A questão nova mora em questions (source = 'atual'); aqui ficam a origem, a fonte e a data de revisão.
create table if not exists questoes_atuais (
  question_id integer primary key references questions(id) on delete cascade,
  origem_id integer not null references questions(id),
  fontes jsonb not null default '[]'::jsonb,
  data_fato date not null,
  revisar_em date not null,
  criada_em timestamptz not null default now()
);
create index if not exists questoes_atuais_origem_idx on questoes_atuais (origem_id);
alter table questoes_atuais enable row level security;
