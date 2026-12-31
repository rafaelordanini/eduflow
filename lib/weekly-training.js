// Treino da semana: os itens da cota, escolhidos pelos temas em que o aluno mais errou.
// Provas: as respostas do Barão e as da prova de base feita fora dele (metas_semanais.base_respostas).
// O erro de um tema com poucos itens é puxado para o da área acima, e o desta para o da matéria:
// 1 erro em 1 item pesa menos que 4 em 4. O treino é fixo durante a semana, porque só olha o que
// foi respondido antes de segunda-feira.

const categorias = require('./categorias');
const ingles = require('./ingles');
const { groupOf, weeklyGoalRange } = require('./weekly-goal');

const PULL = 4;             // itens de peso que a área acima tem na conta de cada tema
const ITEMS_PER_THEME = 5;
const MIN_THEME_ITEMS = 3;  // com menos itens de prova que isso, o tema não rende um treino
const ROOT_GROUP = { PT: 'Português', EN: 'Inglês', HB: 'História do Brasil', HM: 'História Mundial',
  PI: 'Política Internacional', GEO: 'Geografia', ECO: 'Economia', DIR: 'Direito' };

function rootOf(code) { return categorias.ancestors(code).pop() || code; }
function themeGroup(code) { return ROOT_GROUP[rootOf(code)] || null; }

// Item que pode entrar no treino. É aqui que se deixa de fora o item desatualizado,
// quando o banco marcar quais são.
function isTrainable(row) { return Boolean(row && (row.categorias || []).length) && row.desatualizada !== true; }

// Primeira resposta de cada item: { question_id: acertou }. A prova de base vale como a primeira.
function firstResults(attempts, baseAnswers) {
  const out = new Map();
  const base = baseAnswers || {};
  (base.certos || []).forEach(id => out.set(id, true));
  (base.erros || []).forEach(id => out.set(id, false));
  [...(attempts || [])].filter(a => a.question_id != null)
    .sort((a, b) => new Date(a.attempted_at) - new Date(b.attempted_at) || (a.id || 0) - (b.id || 0))
    .forEach(a => { if (!out.has(a.question_id)) out.set(a.question_id, a.correct === true); });
  return out;
}

// themeOf: Map question_id -> tema principal.
function rankThemes(results, themeOf) {
  const count = new Map();
  const add = (code, wrong) => {
    const c = count.get(code) || { items: 0, wrong: 0 };
    c.items += 1; if (wrong) c.wrong += 1;
    count.set(code, c);
  };
  const seen = new Set();
  results.forEach((correct, id) => {
    const code = themeOf.get(id);
    if (!code || !themeGroup(code)) return;
    seen.add(code);
    ['*', code, ...categorias.ancestors(code)].forEach(c => add(c, !correct));
  });
  const all = count.get('*') || { items: 0, wrong: 0 };
  const rates = new Map();
  const rate = code => {
    if (code === '*') return all.items ? all.wrong / all.items : 0;
    if (!rates.has(code)) {
      const c = count.get(code) || { items: 0, wrong: 0 };
      rates.set(code, (c.wrong + PULL * rate(categorias.ancestors(code)[0] || '*')) / (c.items + PULL));
    }
    return rates.get(code);
  };
  // Um erro só pode ter sido distração: esses temas vêm depois dos que têm dois ou mais.
  return [...seen].map(code => ({ code, group: themeGroup(code), ...count.get(code), score: rate(code) }))
    .filter(t => t.wrong)
    .sort((a, b) => Number(b.wrong > 1) - Number(a.wrong > 1) || b.score - a.score || b.wrong - a.wrong || (a.code < b.code ? -1 : 1));
}

// Itens inéditos para o aluno, do tema: principal antes de secundário, prova mais nova primeiro.
function freshItems(pool, code, used) {
  const theme = categorias.withDescendants([code]);
  const group = themeGroup(code);
  return pool.filter(row => !used.has(row.id) && isTrainable(row) && groupOf(row.subject) === group &&
      row.categorias.some(c => theme.has(c)))
    .sort((a, b) => Number(theme.has(b.categorias[0])) - Number(theme.has(a.categorias[0])) || (b.year || 0) - (a.year || 0) || a.id - b.id);
}

// Um lado da cota: temas do pior para o melhor, cinco itens cada, até completar.
function fill(ranked, pool, wanted, used, setsFor) {
  const picked = [];
  let left = wanted;
  for (const theme of ranked) {
    if (left <= 0) break;
    const english = rootOf(theme.code) === 'EN';
    const available = english ? setsFor(theme.code, used) : freshItems(pool, theme.code, used).map(row => row.id);
    if (available.length < MIN_THEME_ITEMS) continue;
    // Sobra pequena vai para o último tema, em vez de abrir outro com um ou dois itens.
    const size = english ? available.length : (left < ITEMS_PER_THEME + MIN_THEME_ITEMS ? left : ITEMS_PER_THEME);
    const ids = available.slice(0, size);
    ids.forEach(id => used.add(id));
    left -= ids.length;
    picked.push({ ...theme, ids });
  }
  return picked;
}

// Faltou tema para completar a cota: os já escolhidos levam mais itens, um de cada vez, do pior para o melhor.
function topUp(picked, pool, wanted, used) {
  let left = wanted - picked.reduce((n, t) => n + t.ids.length, 0);
  let open = picked.filter(t => rootOf(t.code) !== 'EN');
  while (left > 0 && open.length) {
    open = open.filter(theme => {
      const next = left > 0 && freshItems(pool, theme.code, used)[0];
      if (!next) return false;
      used.add(next.id); theme.ids.push(next.id); left -= 1;
      return true;
    });
  }
}

function buildTraining({ results, themeOf, pool, quota, focus, setsFor }) {
  const ranked = rankThemes(results, themeOf);
  const used = new Set(results.keys());
  const half = focus.length ? Math.ceil(quota / 2) : 0;
  const sets = setsFor || (() => []);
  const first = fill(ranked.filter(t => focus.includes(t.group)), pool, half, used, sets);
  topUp(first, pool, half, used);
  const rest = fill(ranked.filter(t => !focus.includes(t.group)), pool, quota - first.reduce((n, t) => n + t.ids.length, 0), used, sets);
  topUp(rest, pool, quota - first.reduce((n, t) => n + t.ids.length, 0), used);
  const all = first.concat(rest);
  topUp(all, pool, quota, used);
  return all;
}

/* ---------- banco ---------- */

const PAGE = 1000;
async function fetchPages(build) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build().range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data || []));
    if (!data || data.length < PAGE) return rows;
  }
}

async function byIds(supabase, columns, ids) {
  const chunks = [];
  for (let from = 0; from < ids.length; from += 200) chunks.push(ids.slice(from, from + 200));
  const parts = await Promise.all(chunks.map(async chunk => {
    const { data, error } = await supabase.from('questions').select(columns).in('id', chunk);
    if (error) throw new Error(error.message);
    return data || [];
  }));
  return parts.flat();
}

// meta: linha de metas_semanais. Devolve os temas da semana com os itens de cada um e os já feitos.
async function loadTraining(supabase, userId, meta, now) {
  const monday = new Date(weeklyGoalRange(now).week + 'T03:00:00.000Z').getTime();
  const attempts = await fetchPages(() => supabase.from('question_attempts')
    .select('id, question_id, correct, attempted_at').eq('user_id', userId)
    .not('question_id', 'is', null).order('attempted_at', { ascending: true }).order('id', { ascending: true }));
  const before = attempts.filter(a => new Date(a.attempted_at).getTime() < monday);
  const answered = new Set(attempts.filter(a => new Date(a.attempted_at).getTime() >= monday).map(a => a.question_id));

  const results = firstResults(before, meta.base_respostas);
  const known = await byIds(supabase, 'id, categorias', [...results.keys()]);
  const themeOf = new Map(known.filter(q => (q.categorias || []).length).map(q => [q.id, q.categorias[0]]));
  const codes = rankThemes(results, themeOf).map(t => t.code);
  if (!codes.length) return [];
  const pool = await fetchPages(() => supabase.from('questions').select('id, year, subject, categorias')
    .eq('source', 'exam').overlaps('categorias', [...categorias.withDescendants(codes)]).order('id'));

  const setsFor = (code, used) => {
    const theme = categorias.withDescendants([code]);
    const set = ingles.setsWithItems(pool.filter(q => theme.has((q.categorias || [])[0])).map(q => q.id))
      .find(s => !s.itemIds.some(id => used.has(id)));
    return set ? set.itemIds : [];
  };
  return buildTraining({ results, themeOf, pool, quota: Number(meta.cota) || 50, focus: meta.foco || [], setsFor })
    .map(t => ({ ...t, name: categorias.name(t.code), pending: t.ids.filter(id => !answered.has(id)) }));
}

function summary(themes) {
  return { themes: themes.map(t => ({ code: t.code, name: t.name, subject: t.group, wrong: t.wrong, items: t.items,
    total: t.ids.length, done: t.ids.length - t.pending.length })) };
}

// Questões do tema que ainda faltam na semana, prontas para a janela Praticar.
async function themeQuestions(supabase, themes, code) {
  const theme = themes.find(t => t.code === code);
  if (!theme || !theme.pending.length) return [];
  if (rootOf(code) === 'EN') return ingles.loadExamSets(supabase, ingles.setsWithItems(theme.ids).filter(s => s.itemIds.every(id => theme.ids.includes(id))).slice(0, 1), { light: true });
  const rows = new Map((await byIds(supabase, '*', theme.pending)).map(q => [q.id, q]));
  return theme.pending.filter(id => rows.has(id)).map(id => ({ ...rows.get(id), tema: categorias.path(code) }));
}

module.exports = { loadTraining, summary, themeQuestions, fetchPages, firstResults, rankThemes, buildTraining, isTrainable, themeGroup };
