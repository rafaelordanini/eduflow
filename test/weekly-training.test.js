// Treino da semana: temas mais errados primeiro. Números inventados.
const test = require('node:test');
const assert = require('node:assert/strict');
const { firstResults, rankThemes, buildTraining, loadTraining, summary, themeQuestions } = require('../lib/weekly-training');
const categorias = require('../lib/categorias');

const FOCO = ['Política Internacional', 'Direito', 'História do Brasil'];
const SUBJECT = { PI: 'Política Internacional', DIR: 'Direito Interno', HB: 'História do Brasil', HM: 'História Mundial', GEO: 'Geografia', ECO: 'Economia', PT: 'Português' };
const subjectOf = code => SUBJECT[code.split('-')[0]];
// [tema, erros, acertos] -> respostas e temas
function evidence(list) {
  const results = new Map(), themeOf = new Map();
  let id = 0;
  list.forEach(([code, wrong, right]) => { for (let i = 0; i < wrong + right; i++) { results.set(++id, i >= wrong); themeOf.set(id, code); } });
  return { results, themeOf };
}
const bank = (code, n, from, year = 2020) => Array.from({ length: n }, (_, i) => ({ id: from + i, year: year - i, subject: subjectOf(code), categorias: [code] }));

test('a primeira resposta vale, e a prova de base vem antes', () => {
  const at = d => `2026-12-${d}T12:00:00Z`;
  const r = firstResults([{ id: 2, question_id: 1, correct: true, attempted_at: at(20) }, { id: 1, question_id: 1, correct: false, attempted_at: at(10) },
    { id: 3, question_id: 9, correct: true, attempted_at: at(10) }, { id: 4, question_id: null, correct: false, attempted_at: at(10) }], { certos: [8], erros: [9] });
  assert.deepEqual([...r].sort(), [[1, false], [8, true], [9, false]]);
});

test('4 erros em 4 vêm antes de 2 em 2 e de 4 em 16; um erro só fica depois', () => {
  const e = evidence([['HB-7.4', 4, 0], ['HM-4.6', 2, 0], ['ECO-1.3.c', 4, 12], ['GEO-2.1', 1, 0], ['PT-2.1.a', 0, 9]]);
  assert.deepEqual(rankThemes(e.results, e.themeOf).map(t => t.code), ['HB-7.4', 'HM-4.6', 'ECO-1.3.c', 'GEO-2.1']);
});

test('acertar itens novos do tema faz ele descer', () => {
  const before = evidence([['HB-7.4', 4, 0], ['PI-13.12', 2, 0]]), after = evidence([['HB-7.4', 4, 8], ['PI-13.12', 2, 0]]);
  assert.equal(rankThemes(before.results, before.themeOf)[0].code, 'HB-7.4');
  assert.equal(rankThemes(after.results, after.themeOf)[0].code, 'PI-13.12');
});

test('metade da cota no foco, sem repetir item, sem item já visto nem desatualizado', () => {
  const e = evidence([['HB-7.4', 4, 0], ['PI-13.12', 3, 0], ['DIR-35', 3, 1], ['HM-4.6', 3, 0], ['GEO-5.1', 3, 1], ['PT-1.2.b', 2, 0]]);
  const pool = [...bank('HB-7.4', 20, 1000), ...bank('PI-13.12', 20, 2000), ...bank('DIR-35', 20, 3000), ...bank('HM-4.6', 20, 4000), ...bank('GEO-5.1', 20, 5000), ...bank('PT-1.2.b', 20, 6000),
    { id: 1, year: 2026, subject: 'História do Brasil', categorias: ['HB-7.4'] },                          // já respondido
    { id: 1999, year: 2026, subject: 'História do Brasil', categorias: ['HB-7.4'], desatualizada: true },
    { id: 1998, year: 2026, subject: 'Política Internacional', categorias: ['HB-7.4'] }];                  // contaria para outra matéria
  const plan = buildTraining({ ...e, pool, quota: 50, focus: FOCO });
  const ids = plan.flatMap(t => t.ids);
  const inFocus = plan.filter(t => FOCO.includes(t.group)).reduce((n, t) => n + t.ids.length, 0);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(![1, 1999, 1998].some(id => ids.includes(id)));
  assert.equal(plan[0].code, 'HB-7.4');
  assert.deepEqual(plan[0].ids.slice(0, 5), [1000, 1001, 1002, 1003, 1004]); // prova mais nova primeiro
  assert.deepEqual([inFocus, ids.length], [25, 50]);             // poucos temas: os mesmos temas levam mais itens
});

test('tema quase sem questão de prova é pulado', () => {
  const e = evidence([['HB-7.4', 4, 0], ['HB-7.2', 3, 0]]);
  const plan = buildTraining({ ...e, pool: [...bank('HB-7.4', 2, 1000), ...bank('HB-7.2', 9, 2000)], quota: 10, focus: ['História do Brasil'] });
  assert.deepEqual(plan.map(t => [t.code, t.ids.length]), [['HB-7.2', 9]]);
});

// Banco de mentira: filtros usados pelo treino.
function fakeDb(tables) {
  return { from(table) {
    const f = []; let page;
    const q = { select: () => q, order: () => q,
      eq: (c, v) => { f.push(r => r[c] === v); return q; }, in: (c, v) => { f.push(r => v.includes(r[c])); return q; },
      not: c => { f.push(r => r[c] != null); return q; }, overlaps: (c, v) => { f.push(r => r[c].some(x => v.includes(x))); return q; },
      range: (a, b) => { page = [a, b + 1]; return q; },
      then: (ok, no) => { const d = tables[table].filter(r => f.every(p => p(r))); return Promise.resolve({ data: page ? d.slice(...page) : d, error: null }).then(ok, no); } };
    return q;
  } };
}

test('o treino é o mesmo a semana toda e só o que falta volta para responder', async () => {
  const now = Date.parse('2027-01-06T15:00:00Z');
  const seen = [1, 2, 3].map(id => ({ id, source: 'exam', year: 2023, subject: 'História do Brasil', categorias: ['HB-7.4'] }));
  const pool = bank('HB-7.4', 30, 1000).map(q => ({ ...q, source: 'exam', enunciado: 'x' }));
  const tables = { questions: [...seen, ...pool], question_attempts: [] };
  const meta = { cota: 10, foco: ['História do Brasil'], base_respostas: { certos: [], erros: [1, 2, 3] } };
  const first = await loadTraining(fakeDb(tables), 6, meta, now);
  assert.equal(first[0].ids.length, 10); // metade do foco e a outra metade, sem outro tema errado
  tables.question_attempts.push({ id: 1, user_id: 6, question_id: first[0].ids[0], correct: false, attempted_at: '2027-01-05T12:00:00Z' },
    { id: 2, user_id: 9, question_id: first[0].ids[1], correct: true, attempted_at: '2027-01-05T12:00:00Z' });
  const second = await loadTraining(fakeDb(tables), 6, meta, now);
  assert.deepEqual(second[0].ids, first[0].ids);
  assert.deepEqual(summary(second).themes[0], { code: 'HB-7.4', name: categorias.name('HB-7.4'), subject: 'História do Brasil', wrong: 3, items: 3, total: 10, done: 1 });
  const questions = await themeQuestions(fakeDb(tables), second, 'HB-7.4');
  assert.deepEqual(questions.map(q => q.id), first[0].ids.slice(1));
  assert.deepEqual(await themeQuestions(fakeDb(tables), second, 'PI-1'), []);
  const nextWeek = await loadTraining(fakeDb(tables), 6, meta, now + 7 * 86400000);
  assert.ok(!nextWeek[0].ids.includes(first[0].ids[0])); // já respondido não volta
  assert.equal(nextWeek[0].wrong, 4);
});

test('tela: começa pelo primeiro tema com item pendente e escapa os nomes', () => {
  global.escapeHtml = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const { msTrainingHtml } = require('../public/js/meta-semana');
  const t = (code, done, name = code) => ({ code, name, subject: 'Direito', wrong: 3, items: 4, total: 5, done });
  const html = msTrainingHtml({ themes: [t('A', 5), t('B', 2, '<b>'), t('C', 0), t('D', 0), t('E', 0), t('F', 0)] });
  assert.match(html, /msTreinar\('B'\)"><i class="fas fa-dumbbell"><\/i> Continuar o treino/);
  assert.match(html, /você errou 3 de 4/);
  assert.match(html, /Mais 1 tema</);
  assert.ok(!html.includes('<b>') && !html.includes("msTreinar('A')"));
  assert.match(msTrainingHtml({ themes: [t('A', 5)] }), /completo/);
  assert.match(msTrainingHtml({ themes: [] }), /openTreinoTema/);
});
