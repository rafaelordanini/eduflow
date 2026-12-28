const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const ingles = require('../lib/ingles');
const categorias = require('../lib/categorias');

const supabase = require('../lib/supabase');
const originalDb = supabase.getSupabase;
let database;
supabase.getSupabase = () => database;
const drive = require('../lib/drive-summary');
const originalSummary = drive.fetchDriveLessonSummary;
drive.fetchDriveLessonSummary = async () => { throw new Error('sem resumo'); };
const middleware = require('../lib/middleware');
const originalAuth = middleware.requireAuth;
middleware.requireAuth = () => ({ id: 6 });
const generate = require('../api/generate-questions');
const simulado = require('../api/simulado');
const questions = require('../api/questions');
supabase.getSupabase = originalDb;
drive.fetchDriveLessonSummary = originalSummary;
middleware.requireAuth = originalAuth;
void jwt;

const CE = { a: 'Certo', b: 'Errado' };
// Banco de mentira com todas as assertivas dos conjuntos, uma linha por assertiva.
function examRows() {
  const rows = new Map();
  for (const set of ingles.conjuntos) for (const item of set.itens) {
    if (!rows.has(item.id)) rows.set(item.id, {
      id: item.id, source: 'exam', year: set.ano, subject: 'Inglês', topic: item.id % 2 ? 'Vocabulary' : 'Reading comprehension',
      categorias: [item.id % 2 ? 'EN-F1.1.b' : 'EN-F1.2.a'], enunciado: `Q${set.questao} Item 1 TPS ${set.ano}: texto com fa1ha | item`,
      opcoes: CE, gabarito: item.id % 3 ? 'a' : 'b', explicacao: null
    });
  }
  return [...rows.values()];
}

function mockDatabase({ rows = examRows(), attempts = [], lesson = { id: 216, title: 'Vocabulary improvement', subjects: { name: 'Inglês' } }, simulados = [] } = {}) {
  const inserted = [];
  database = {
    inserted, simulados,
    from(table) {
      const filters = []; let ids = null, theme = null, range = null, like = null, result = null;
      const query = {
        select() { return this; }, order() { return this; }, not() { return this; }, limit() { return this; }, gte() { return this; }, is() { return this; },
        range(from, to) { range = [from, to]; return this; },
        eq(column, value) { filters.push([column, value]); return this; },
        ilike(column, value) { like = [column, value.replace(/%/g, '').toLowerCase()]; return this; },
        in(_column, values) { ids = new Set(values); return this; },
        overlaps(_column, values) { theme = new Set(values); return this; },
        update(values) { Object.assign(simulados[0], values); result = [simulados[0]]; return this; },
        insert(values) {
          if (table === 'simulados') { simulados.unshift({ id: 1, started_at: 'x', ...values }); result = [simulados[0]]; }
          else { result = values.map((row, i) => ({ ...row, id: 50001 + inserted.length + i })); inserted.push(...result); rows.push(...result); }
          return this;
        },
        async single() { return { data: table === 'lessons' ? lesson : simulados[0] }; },
        then(resolve, reject) {
          let data = result || (table === 'question_attempts' ? attempts : table === 'simulados' ? simulados : rows).filter(row =>
            (table !== 'questions' || (filters.every(([column, value]) => row[column] === value) && (!ids || ids.has(row.id)) &&
              (!like || String(row[like[0]]).toLowerCase().includes(like[1])) && (!theme || row.categorias.some(code => theme.has(code))))));
          if (range) data = data.slice(range[0], range[1] + 1);
          return Promise.resolve({ data }).then(resolve, reject);
        }
      };
      return query;
    }
  };
  return database;
}

async function call(handler, { method = 'POST', body = {}, query = {}, headers = {} }) {
  const res = { setHeader() {}, status(code) { this.code = code; return this; }, json(data) { this.body = data; return this; }, end() { return this; } };
  await handler({ method, body, query, headers }, res);
  return res;
}

function assertSet(list) {
  assert.equal(list.length, 4);
  assert.equal(new Set(list.map(q => q.id || q.question_id)).size, 4);
  assert.equal(new Set(list.map(q => q.conjunto.id)).size, 1);
  assert.ok(list[0].conjunto.textos.length >= 1, 'o texto vem na primeira assertiva');
  assert.ok(list.slice(1).every(q => !q.conjunto.textos), 'e não se repete nas outras');
  for (const q of list) { assert.ok(q.assertiva.length > 2); assert.deepEqual(q.opcoes, CE); }
}

test('todo conjunto de prova tem um texto e pelo menos quatro assertivas sem repetição', () => {
  assert.ok(ingles.conjuntos.length >= 150);
  for (const set of ingles.conjuntos) {
    assert.ok(set.itens.length >= 4, set.id);
    assert.equal(new Set(set.itens.map(item => item.id)).size, set.itens.length, set.id);
    assert.ok(set.comando && set.textos.length, set.id);
    for (const key of set.textos) assert.ok(ingles.textos[key].paragrafos.flat().join(' ').length > 300, key);
  }
});

test('a linha citada na assertiva existe no texto e traz a palavra entre aspas', () => {
  let checked = 0;
  for (const set of ingles.conjuntos) {
    if (set.textos.length !== 1 || !ingles.textos[set.textos[0]].linhas) continue;
    const lines = ingles.textos[set.textos[0]].paragrafos.flat().map(ingles.plain);
    for (const item of set.itens) {
      for (const [, word, line] of ingles.plain(item.texto).matchAll(/“([A-Za-z’'-]+)” \(line (\d+)\)/g)) {
        checked += 1;
        const near = lines.slice(Math.max(0, line - 2), Number(line) + 1).join(' ').toLowerCase();
        assert.ok(near.includes(word.toLowerCase()), `${set.id}: ${word} (${line})`);
      }
    }
  }
  assert.ok(checked > 60, String(checked));
});

test('Gerar questões em aula de inglês traz sempre um conjunto inteiro e não repete na leva seguinte', async () => {
  mockDatabase();
  const seen = [];
  for (let i = 0; i < 6; i += 1) {
    const res = await call(generate, { body: { lessonId: 216, excludeQuestions: seen.map(q => ({ id: q.id })) } });
    assert.equal(res.code, 200, JSON.stringify(res.body));
    assertSet(res.body.questoes);
    assert.ok(res.body.questoes.some(q => q.categorias.includes('EN-F1.1.b')), 'tem o tema da aula');
    assert.ok(res.body.questoes.every(q => q.exam === 'TPS'));
    assert.ok(!res.body.questoes[0].enunciado.includes('fa1ha'), 'usa o texto conferido');
    seen.push(...res.body.questoes);
  }
  assert.equal(new Set(seen.map(q => q.id)).size, 24);
});

test('conjunto acertado há pouco espera; o que tem erro volta depois dos novos', () => {
  const now = Date.parse('2026-12-28T12:00:00Z');
  const [a, b, c] = ingles.conjuntos.filter(set => set.itens.length === 4).slice(0, 3).map(set => ({ id: set.id, itemIds: set.itens.map(item => item.id) }));
  const attempts = a.itemIds.map(id => ({ question_id: id, correct: true, attempted_at: '2026-12-20T00:00:00Z' }))
    .concat(b.itemIds.map((id, i) => ({ question_id: id, correct: i > 0, attempted_at: '2026-12-20T00:00:00Z' })));
  assert.deepEqual(ingles.rankSets([a, b, c], attempts, new Set(), now).map(set => set.id), [c.id, b.id]);
  assert.deepEqual(ingles.rankSets([a], attempts, new Set(), now + 60 * 86400000).map(set => set.id), [a.id]);
});

const GENERATED = {
  titulo: 'The quiet craft of mediation',
  paragrafos: [
    'Mediation rarely makes headlines, and those who practise it seldom complain about their obscurity. ' + 'A mediator who courts applause soon forfeits the trust on which the whole enterprise depends. '.repeat(5),
    'Yet discretion has its price, for a process that nobody sees is one that anybody may disparage. ' + 'The best mediators learn to treat such criticism as the toll exacted by a useful trade. '.repeat(5)
  ],
  assertivas: [
    { tipo: 'vocabulario', texto: 'In the text, the verb “forfeits” means gives up or loses something as a consequence of an action.', gabarito: 'C', trecho: 'soon forfeits the trust', explicacao: '“Forfeits” quer dizer perder por causa do que se fez, como o texto mostra.' },
    { tipo: 'sinonimo', texto: 'The verb “disparage” could be replaced by “commend” without changing the meaning of the sentence.', gabarito: 'E', trecho: 'anybody may disparage', explicacao: '“Disparage” é depreciar; “commend” é elogiar, o contrário.' },
    { tipo: 'interpretacao', texto: 'It can be inferred from the text that secrecy exposes mediation to criticism.', gabarito: 'C', trecho: 'discretion has its price', explicacao: 'O segundo parágrafo diz que o processo que ninguém vê pode ser criticado por qualquer um.' },
    { tipo: 'interpretacao', texto: 'According to the author, good mediators resent being unknown to the public.', gabarito: 'E', trecho: 'seldom complain about their obscurity', explicacao: 'O texto diz que raramente se queixam da falta de fama.' }
  ]
};

async function withAi(reply, run) {
  const originalFetch = global.fetch, key = process.env.DEEPSEEK_API_KEY;
  const calls = [];
  process.env.DEEPSEEK_API_KEY = 'teste';
  global.fetch = async (url, options) => {
    calls.push(JSON.parse(options.body));
    const value = typeof reply === 'function' ? reply(calls.length) : reply;
    return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify(value) } }] }) };
  };
  try { await run(calls); } finally { global.fetch = originalFetch; if (key == null) delete process.env.DEEPSEEK_API_KEY; else process.env.DEEPSEEK_API_KEY = key; }
}

test('aula de redação, sem item de prova, cria um texto com quatro assertivas, grava e reaproveita', async () => {
  const lesson = { id: 217, title: 'Redação em inglês', subjects: { name: 'Inglês' } };
  const db = mockDatabase({ lesson });
  await withAi(GENERATED, async calls => {
    const first = await call(generate, { body: { lessonId: 217 } });
    assert.equal(first.code, 200, JSON.stringify(first.body));
    assertSet(first.body.questoes);
    assert.equal(first.body.questoes[0].conjunto.inedito, true);
    assert.equal(first.body.questoes[0].conjunto.textos[0].titulo, GENERATED.titulo);
    assert.equal(first.body.questoes[0].exam, 'INÉDITA');
    assert.deepEqual(first.body.questoes.map(q => q.gabarito), ['a', 'b', 'a', 'b']);
    assert.equal(db.inserted.length, 4);
    assert.ok(db.inserted.every(row => row.source === 'ai' && row.subject === 'Inglês' && row.topic === lesson.title && row.categorias[0] === 'EN-F2.1'));
    const again = await call(generate, { body: { lessonId: 217 } });
    assert.deepEqual(again.body.questoes.map(q => q.id), first.body.questoes.map(q => q.id));
    assert.equal(calls.length, 1, 'o conjunto salvo dispensa nova chamada');
  });
});

test('conjunto gerado fora do formato é recusado e tentado mais uma vez', async () => {
  const bad = { ...GENERATED, assertivas: GENERATED.assertivas.slice(0, 3) };
  const db = mockDatabase({ lesson: { id: 217, title: 'Redação em inglês', subjects: { name: 'Inglês' } } });
  await withAi(n => n === 1 ? bad : GENERATED, async calls => {
    assertSet((await call(generate, { body: { lessonId: 217 } })).body.questoes);
    assert.equal(calls.length, 2);
  });
  assert.equal(db.inserted.length, 4);
  const change = (index, patch) => ({ ...GENERATED, assertivas: GENERATED.assertivas.map((item, i) => i === index ? { ...item, ...patch } : item) });
  assert.throws(() => ingles.validateGenerated(change(0, { trecho: 'words that are absent' })), /trecho/);
  assert.throws(() => ingles.validateGenerated(change(0, { texto: 'In the text, the verb “relinquishes” means gives up.' })), /citação/);
  assert.throws(() => ingles.validateGenerated({ ...GENERATED, assertivas: GENERATED.assertivas.map(item => ({ ...item, gabarito: 'C' })) }), /mesmo gabarito/);
  assert.throws(() => ingles.validateGenerated({ ...GENERATED, paragrafos: ['Short.', 'Text.'] }), /tamanho/);
});

test('a assertiva que cita uma palavra aponta para o parágrafo certo', () => {
  const filler = 'The harbour towns grew slowly while merchants argued over tolls and the crews waited for a kinder wind. '.repeat(5).trim();
  const text = { titulo: 'Harbours', paragrafos: [`${filler} Few had scruples.`, filler, `${filler} We must jettison the comforting fictions.`] };
  const item = (texto, gabarito, explicacao, trecho = 'jettison the comforting fictions') => ({ texto, gabarito, explicacao, trecho });
  const others = [
    item('In the first paragraph, “scruples” refers to moral qualms.', 'C', 'Scruples são hesitações morais.', 'Few had scruples'),
    item('The text suggests that the towns grew at a slow pace.', 'C', 'O texto afirma que cresceram devagar.'),
    item('The author argues that the crews never had to wait.', 'E', 'As tripulações esperavam o vento.')
  ];
  const build = first => ingles.validateGenerated({ ...text, assertivas: [first, ...others] }).assertivas;
  const wrong = build(item('The verb “jettison” in the fourth paragraph could be replaced by “salvage”.', 'E', 'No quarto parágrafo, jettison é descartar; salvage é o contrário.'));
  assert.match(wrong[0].texto, /in the third paragraph/);
  assert.match(wrong[0].explicacao, /^No terceiro parágrafo/);
  assert.match(wrong[1].texto, /^In the first paragraph/);
  assert.match(build(item('In the last paragraph, “jettison” means to discard.', 'C', 'Jettison é descartar, jogar fora.'))[0].texto, /last paragraph/);
  assert.throws(() => build(item('In the fifth paragraph, “harbour” is used figuratively in the text.', 'E', 'O sentido é literal, de porto.')), /parágrafo/);
});

test('a prévia que cria sem gravar só existe na prévia da Vercel', async () => {
  const saved = process.env.VERCEL_ENV;
  const db = mockDatabase();
  try {
    await withAi(GENERATED, async calls => {
      process.env.VERCEL_ENV = 'production';
      const live = await call(generate, { headers: { 'x-ingles-test': '1' } });
      assert.equal(live.code, 400);
      assert.equal(calls.length, 0);
      process.env.VERCEL_ENV = 'preview';
      assertSet((await call(generate, { headers: { 'x-ingles-test': '1' } })).body.questoes);
      assert.equal(db.inserted.length, 0);
    });
  } finally { if (saved == null) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV = saved; }
});

test('simulado: inglês em conjuntos inteiros, corrigido item a item', async () => {
  mockDatabase();
  const created = await call(simulado, { body: { action: 'create', tipo: 'custom', config: { fonte: 'real', subjects: [{ subject: 'Inglês', count: 5 }] } } });
  assert.equal(created.code, 201, JSON.stringify(created.body));
  const list = created.body.questoes;
  assert.equal(list.length, 8, '5 sobe para dois conjuntos');
  assertSet(list.slice(0, 4)); assertSet(list.slice(4));
  assert.equal(new Set(list.map(q => q.question_id)).size, 8);
  assert.ok(list.every(q => q.gabarito === undefined), 'o gabarito não vai para a tela');
  const key = new Map(examRows().map(row => [row.id, row.gabarito]));
  const answers = Object.fromEntries(list.map((q, i) => [i, i < 5 ? key.get(q.question_id) : key.get(q.question_id) === 'a' ? 'b' : 'a']));
  const saved = await call(simulado, { body: { action: 'save', simuladoId: 1, respostas: { 0: answers[0] }, elapsedSeconds: 9 } });
  assertSet(saved.body.simulado.questoes.slice(0, 4));
  assert.equal(saved.body.simulado.questoes[0].user_answer, answers[0]);
  const done = await call(simulado, { body: { action: 'submit', simuladoId: 1, respostas: answers } });
  assert.equal(done.body.score, 5);
  assert.deepEqual(done.body.subject_stats, { 'Inglês': { correct: 5, total: 8 } });
});

test('simulado das outras matérias segue sem conjunto', async () => {
  const rows = [1, 2, 3].map(id => ({ id, source: 'exam', subject: 'Economia', categorias: [], enunciado: 'T | i', opcoes: CE, gabarito: 'a' }));
  mockDatabase({ rows });
  const created = await call(simulado, { body: { action: 'create', tipo: 'custom', config: { fonte: 'real', subjects: [{ subject: 'Economia', count: 3 }] } } });
  assert.equal(created.body.questoes.length, 3);
  assert.deepEqual(Object.keys(created.body.questoes[0]), ['question_id', 'subject', 'enunciado', 'opcoes', 'explicacao', 'user_answer']);
});

test('Treino por tema e prática recebem o conjunto inteiro de cada texto que cobra o tema', async () => {
  mockDatabase();
  const all = await call(questions, { method: 'GET', query: { conjuntos: '1', exact: '1', source: 'exam', subject: 'Inglês', topic: 'Vocabulary', limit: '1000' } });
  assert.equal(all.code, 200, JSON.stringify(all.body));
  const sets = new Map();
  for (const q of all.body.questions) sets.set(q.conjunto.id, (sets.get(q.conjunto.id) || []).concat(q));
  assert.ok(sets.size > 100);
  for (const list of sets.values()) { assertSet(list); assert.ok(list.some(q => q.topic === 'Vocabulary')); }
  const practice = await call(questions, { method: 'GET', query: { conjuntos: '1', source: 'exam', subject: 'Inglês', topic: 'vocab', limit: '8' } });
  assert.equal(practice.body.questions.length, 8);
});

test('questão solta de inglês (erros da semana, Barão) usa o texto conferido; outras ficam iguais', () => {
  const set = ingles.conjuntos.find(item => item.id === '2024-34');
  const row = { id: set.itens[0].id, source: 'exam', enunciado: 'Q34 Item 1 TPS 2024: Text I com fa1ha | item' };
  const clean = ingles.cleanRow(row).enunciado;
  assert.match(clean, /^Q34 Item 1 TPS 2024: /);
  assert.ok(!clean.includes('fa1ha') && !clean.includes('**'));
  assert.equal(clean.split(' | ').pop(), ingles.plain(set.itens[0].texto));
  const other = { id: 1, source: 'exam', enunciado: 'Q1 Item 1 TPS 2024: a | b' };
  assert.equal(ingles.cleanRow(other), other);
});

test('tela: texto uma vez, quatro assertivas, correção junta e uma resposta gravada por assertiva', () => {
  const recorded = [], painted = {};
  global.escapeHtml = text => String(text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  global.API = { request: async (_m, _u, body) => { recorded.push(body); } };
  global.document = { getElementById: id => painted[id] || (painted[id] = {}) };
  let toast = '';
  global.showToast = text => { toast = text; };
  const ui = require('../public/js/ingles');
  try {
    const set = ingles.conjuntos.find(item => item.id === '2022-41');
    const rows = new Map(examRows().map(row => [row.id, row]));
    const list = ingles.examSet({ id: set.id, itemIds: set.itens.map(item => item.id) }, rows, { light: true });
    const html = ui.enList([{ enunciado: 'solta' }].concat(list), 0, q => `<i>${q.enunciado}</i>`, { topic: 'Aula' });
    assert.ok(html.startsWith('<i>solta</i>'));
    assert.equal(html.split('class="en-text').length - 1, 1);
    assert.equal(html.split('class="en-item"').length - 1, 4);
    assert.ok(!/\*\*|__/.test(html));
    ui.enMark('en1', 0, 'a');
    ui.enCheck('en1');
    assert.match(toast, /Faltam 3/); assert.equal(recorded.length, 0);
    [1, 2, 3].forEach(i => ui.enMark('en1', i, 'b'));
    ui.enCheck('en1'); ui.enCheck('en1');
    assert.equal(recorded.length, 4);
    assert.deepEqual(recorded.map(body => body.question_id), set.itens.map(item => item.id));
    assert.deepEqual(recorded.map(body => body.correct), list.map((q, i) => q.gabarito === (i ? 'b' : 'a')));
    assert.ok(recorded.every(body => body.subject === 'Inglês' && body.topic && body.action === 'record'));
    const exam = ui.enExamHtml(ui.enGroups(list, 10)[0], { 11: 'b' });
    assert.match(exam, /Questões 11 a 14/);
    assert.equal(exam.split('en-choice on').length - 1, 1);
    assert.ok(!/Gabarito/.test(exam));
  } finally { delete global.escapeHtml; delete global.API; delete global.document; delete global.showToast; }
});

test('aulas de inglês da primeira fase têm conjunto de prova; as de redação e tradução, não', () => {
  const lessons = require('../data/aulas-categorias.json');
  const withExam = id => categorias.lessonCodes({ id }).some(code => code.startsWith('EN-F1'));
  assert.ok([204, 216, 227].every(withExam));
  assert.ok([213, 215, 217, 222, 223].every(id => lessons[id] && !withExam(id)));
});
