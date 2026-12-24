-- Temas em até 4 níveis (códigos de data/categorias.json). O primeiro código é o tema principal.
alter table public.questions add column if not exists categorias text[];
create index if not exists questions_categorias_idx on public.questions using gin (categorias);
alter table public.lessons add column if not exists categorias text[];
