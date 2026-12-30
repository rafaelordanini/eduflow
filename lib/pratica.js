// Praticar um foco do Desempenho: o foco costuma ser o título de uma aula, que não existe como
// tema nas questões. Aqui ele vira o tema da aula na árvore, com a mesma fila do Gerar questões
// (nunca vistas, depois as erradas), só com itens de prova e sem criar inéditas.
const categorias = require('./categorias');
const ingles = require('./ingles');
const { fetchAll, userAttempts, findOfficialQuestions, describer } = require('../api/generate-questions');

const ITEMS = 10;
const ENGLISH_SETS = 2;

async function lessonThemes(supabase, subject, title) {
  const { data, error } = await supabase.from('lessons')
    .select('id, title, duplicate_of_id, categorias, subjects!inner(name)')
    .eq('title', title).eq('subjects.name', subject).limit(20);
  if (error) throw new Error(`Não foi possível consultar a aula: ${error.message}`);
  return categorias.mostSpecific((data || []).flatMap(categorias.lessonCodes));
}

async function englishSets(supabase, codes, attempts) {
  const levels = categorias.searchLevels(codes);
  const pool = await fetchAll(() => supabase.from('questions').select('id, source, year, categorias')
    .eq('source', 'exam').overlaps('categorias', ['EN', ...categorias.subjectTree(ingles.SUBJECT)]).order('id'), 'as questões de prova');
  const seen = new Set(), picks = [];
  while (picks.length < ENGLISH_SETS) {
    const pick = ingles.pickExamSet(pool, row => categorias.levelOf(row.categorias, levels), attempts, seen);
    if (!pick) break;
    pick.itemIds.forEach(id => seen.add(id));
    picks.push(pick);
  }
  const level = new Map(picks.map(pick => [pick.id, pick.level]));
  return (await ingles.loadExamSets(supabase, picks, { light: true }))
    .map(question => ({ ...question, nivel_busca: level.get(question.conjunto.id) }));
}

// Lista vazia quando o foco não é uma aula ou o tema não tem prova: a tela busca como antes.
async function practiceQuestions(supabase, userId, subject, topic) {
  if (!subject || !topic) return [];
  const codes = await lessonThemes(supabase, subject, topic);
  if (!codes.length) return [];
  const attempts = await userAttempts(supabase, userId);
  if (ingles.isEnglish(subject)) return englishSets(supabase, codes, attempts);
  return (await findOfficialQuestions(supabase, codes, attempts, [], ITEMS)).map(describer(codes));
}

module.exports = { practiceQuestions };
