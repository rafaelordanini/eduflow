const test = require('node:test');
const assert = require('node:assert/strict');
const { buildWeeklyGoal, weeklyGoalRange } = require('../lib/weekly-goal');

// Números inventados: a base de verdade fica só no banco.
const META = { cota: 50, foco: ['Política Internacional', 'Direito', 'História do Brasil'], base_nome: 'Prova X', base: [
  { materia: 'Português', itens: 40, certos: 30 }, { materia: 'Direito', itens: 20, certos: 12 },
  { materia: 'Política Internacional', itens: 40, certos: 22 }, { materia: 'História do Brasil', itens: 40, certos: 26 }] };
const NOW = Date.parse('2027-01-06T15:00:00Z'); // quarta; semana de 04/01 a 10/01
let id = 0;
const a = (question_id, subject, correct, attempted_at, extra) => ({ id: ++id, question_id, subject, correct, attempted_at, simulado_id: null, ...extra });
const build = rows => buildWeeklyGoal(rows, META, NOW);
const of = (goal, name) => goal.subjects.find(s => s.subject === name);

test('semana de segunda a domingo e janela de quatro semanas, em São Paulo', () => {
  assert.deepEqual(weeklyGoalRange(NOW), { week: '2027-01-04', end: '2027-01-10', from: '2026-12-14', sinceIso: '2026-12-14T03:00:00.000Z' });
  const goal = build([
    a(1, 'Economia', true, '2027-01-04T02:59:00Z'), // 23h59 de domingo: semana passada
    a(2, 'Economia', true, '2027-01-04T03:00:00Z'), // 0h de segunda: esta semana
    a(3, 'Economia', true, '2026-12-14T02:59:00Z'), // antes da janela
    a(4, 'Economia', false, '2026-12-14T03:00:00Z')
  ]);
  assert.deepEqual([goal.done, goal.lastWeek, of(goal, 'Economia').items, of(goal, 'Economia').correct], [1, 1, 3, 2]);
});

test('item repetido conta uma vez e vale a primeira resposta', () => {
  const goal = build([
    a(1, 'Economia', true, '2027-01-05T12:05:00Z'),
    a(1, 'Economia', false, '2027-01-05T12:00:00Z'),
    a(2, 'Economia', true, '2026-12-29T12:00:00Z'),
    a(2, 'Economia', false, '2027-01-05T12:00:00Z'), // conta para as duas semanas, uma vez no acerto
    a(null, 'Economia', true, '2027-01-05T12:00:00Z'),
    a(null, 'Economia', true, '2027-01-05T12:00:00Z')
  ]);
  assert.equal(goal.done, 4);
  assert.equal(goal.lastWeek, 1);
  assert.deepEqual([of(goal, 'Economia').items, of(goal, 'Economia').correct], [4, 3]);
});

test('simulado fica fora', () => {
  assert.equal(build([a(1, 'Economia', true, '2027-01-05T12:00:00Z', { simulado_id: 9 })]).done, 0);
});

test('metade da cota nas matérias de foco; Direito soma interno e internacional', () => {
  const goal = build([
    a(1, 'Direito Interno', true, '2027-01-05T12:00:00Z'), a(2, 'Direito Internacional', false, '2027-01-05T12:00:00Z'),
    a(3, 'História do Brasil', true, '2027-01-05T12:00:00Z'), a(4, 'Espanhol', true, '2027-01-05T12:00:00Z')
  ]);
  assert.deepEqual([goal.quota, goal.done, goal.focus.quota, goal.focus.done], [50, 4, 25, 3]);
  assert.deepEqual([of(goal, 'Direito').week, of(goal, 'Direito').correct, of(goal, 'Direito').baseItems], [2, 1, 20]);
  // foco primeiro, da base mais baixa para a mais alta; sem base no fim
  assert.deepEqual(goal.subjects.map(s => s.subject), ['Política Internacional', 'Direito', 'História do Brasil', 'Português', 'Espanhol']);
});

test('semana vazia mostra a base e nenhum acerto', () => {
  const goal = build([]);
  assert.deepEqual([goal.done, goal.focus.done, goal.lastWeek, goal.subjects.length], [0, 0, 0, 4]);
  assert.equal(of(goal, 'Português').items, 0);
});

test('tela: não compara com poucos itens, compara com vinte e escapa os nomes', () => {
  global.escapeHtml = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const { msHtml, msVerdict } = require('../public/js/meta-semana');
  const s = (items, correct, baseItems = 20, baseCorrect = 12) => ({ items, correct, baseItems, baseCorrect });
  assert.equal(msVerdict(s(0, 0), 20), 'nenhum item ainda');
  assert.equal(msVerdict(s(19, 19), 20), 'mais 1 item para comparar');
  assert.equal(msVerdict(s(20, 14), 20), '10 pontos acima da base');
  assert.equal(msVerdict(s(100, 59), 20), '1 ponto abaixo da base');
  assert.equal(msVerdict(s(20, 12), 20), 'igual à base');
  assert.equal(msVerdict(s(30, 12, 0, 0), 20), 'sem base na prova');
  const html = msHtml(build([a(1, 'Direito Interno', true, '2027-01-05T12:00:00Z'), a(2, '<b>x', true, '2027-01-05T12:00:00Z')]));
  assert.match(html, /04\/01\/2027 a 10\/01\/2027/);
  assert.match(html, /Faltam 48 até domingo/);
  assert.match(html, /Faltam 24 nestas matérias/);
  assert.ok(!html.includes('<b>x'));
});

test('o servidor devolve a meta de quem tem uma, com todas as páginas, e null para os outros', async () => {
  const Module = require('node:module');
  const load = Module._load;
  const calls = [];
  const attempts = Array.from({ length: 1500 }, (_, i) => a(i + 1, 'Economia', true, new Date().toISOString()));
  const from = table => {
    const q = { f: {} };
    for (const m of ['select', 'order', 'limit']) q[m] = () => q;
    for (const m of ['eq', 'is', 'gte']) q[m] = (c, v) => { q.f[m + ':' + c] = v; return q; };
    q.range = (x, y) => { q.r = [x, y]; return q; };
    q.then = (ok, no) => {
      calls.push([table, q.f]);
      const data = table === 'metas_semanais' ? (q.f['eq:user_id'] === 6 ? [META] : []) : attempts.slice(q.r[0], q.r[1] + 1);
      return Promise.resolve({ data, error: null }).then(ok, no);
    };
    return q;
  };
  let userId = 6;
  Module._load = function(request, ...rest) {
    if (request === '../supabase') return { getSupabase: () => ({ from }) };
    if (request === '../middleware') return { cors: () => false, requireAuth: () => ({ id: userId }) };
    return load.call(this, request, ...rest);
  };
  try {
    const handler = require('../lib/endpoints/performance');
    const get = async () => { const res = { status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
      await handler({ method: 'GET', query: { action: 'weekly-goal' } }, res); return res; };
    const mine = await get();
    assert.equal(mine.code, 200);
    assert.equal(mine.body.done, 1500);
    assert.ok(calls.filter(c => c[0] === 'question_attempts').every(c => c[1]['eq:user_id'] === 6 && c[1]['is:simulado_id'] === null && c[1]['gte:attempted_at']));
    userId = 7;
    const other = await get();
    assert.deepEqual([other.code, other.body], [200, null]);
  } finally { Module._load = load; delete require.cache[require.resolve('../lib/endpoints/performance')]; }
});

test('a meta aparece mesmo se o Seu Guia foi desenhado antes, e anda depois de cada resposta', async () => {
  const vm = require('node:vm');
  const code = require('node:fs').readFileSync('public/js/meta-semana.js', 'utf8');
  const card = { innerHTML: '' }, section = { hidden: false, querySelector: () => card };
  const urls = [];
  let done = 0, fail = false;
  const context = { window: {}, clearTimeout() {}, setTimeout: f => { f(); return 1; },
    escapeHtml: t => String(t), document: { getElementById: x => (x === 'guia-meta' ? section : null) },
    API: { request(method, url, body) { urls.push(method + ' ' + url); if (body) { if (fail) return Promise.reject(new Error('x')); done += 1; return Promise.resolve({ ok: true }); }
      return Promise.resolve(done === 3 ? null : build(Array.from({ length: done }, (_, i) => a(i + 1, 'Economia', true, '2027-01-05T12:00:00Z')))); } } };
  const flush = async () => { for (let i = 0; i < 20; i++) await null; };
  vm.runInNewContext(code, context);
  await flush();
  assert.match(card.innerHTML, /<strong>0 <span>de 50/);
  context.API.request('POST', '/api/questions', { action: 'record', subject: 'Economia', question_id: 1, correct: true });
  await flush();
  assert.match(card.innerHTML, /<strong>1 <span>de 50/);
  const before = urls.length;
  fail = true;
  await context.API.request('POST', '/api/questions', { action: 'record' }).catch(() => {});
  await flush();
  assert.equal(urls.length, before + 1); // resposta que não foi salva não refaz a conta
  done = 3;
  await context.renderMetaSemana();
  assert.equal(section.hidden, true); // quem não tem meta não vê a seção
});
