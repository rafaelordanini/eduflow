const test = require('node:test');
const assert = require('node:assert');
const { buildGridPlan, rescheduleGridPlan } = require('../lib/weekly-grid');

const subjects = [
  { id: 1, name: 'Política Internacional' }, { id: 2, name: 'História do Brasil' },
  { id: 3, name: 'Economia' }, { id: 4, name: 'Português' }
];
const lessons = [];
let id = 1;
for (const s of subjects) for (let k = 1; k <= 6; k++) lessons.push({ id: id++, subject_id: s.id, title: s.name + ' ' + k, order_index: k, duration_minutes: 120 });

test('aula maior que o horário é dividida e marcada como continuação', () => {
  const plan = buildGridPlan(subjects, lessons, { startDate: '2026-12-21', seenLessonIds: [] });
  const items = plan.semanas.flatMap(w => w.materias);
  const parts = items.filter(i => i.partes > 1);
  assert.ok(parts.length > 0);
  const second = parts.find(i => i.parte === 2);
  assert.match(second.topico, /\(continuação\)$/);
  assert.ok(items.every(i => i.tipo !== 'revisao'));
});

test('Português só uma vez por semana, no trabalho', () => {
  const plan = buildGridPlan(subjects, lessons, { startDate: '2026-12-21', seenLessonIds: [] });
  const firstWeek = plan.semanas[0].materias.filter(i => /Português/.test(i.materia || i.subject_name || i.topico));
  const days = new Set(firstWeek.map(i => i.data));
  assert.ok(days.size <= 1);
  assert.ok(firstWeek.every(i => i.horario === 'trabalho'));
});

test('replanejar continua a parte seguinte e não repete o que foi feito', () => {
  const plan = buildGridPlan(subjects, lessons, { startDate: '2026-12-21', seenLessonIds: [] });
  const items = plan.semanas.flatMap(w => w.materias);
  const first = items.find(i => i.parte === 1 && i.partes > 1);
  first.done = true;
  const next = rescheduleGridPlan(plan, subjects, lessons, '2026-12-22');
  const all = next.semanas.flatMap(w => w.materias);
  const pending = all.filter(i => !i.done && String(i.lesson_id) === String(first.lesson_id));
  assert.ok(pending.length >= 1);
  assert.ok(pending.every(i => i.parte >= 2));
  assert.ok(all.some(i => i.done && i.id === first.id));
});

test('leituras ficam fora do plano; revisão no Noji todo dia', () => {
  const plan = buildGridPlan(subjects, lessons, { startDate: '2026-12-21', seenLessonIds: [] });
  const items = plan.semanas.flatMap(w => w.materias);
  assert.ok(items.every(i => i.tipo === 'estudo' || i.tipo === 'revisao_diaria'));
  const noji = plan.semanas[0].materias.filter(i => i.tipo === 'revisao_diaria');
  assert.strictEqual(noji.length, 7);
  noji[0].done = true;
  const next = rescheduleGridPlan(plan, subjects, lessons, '2026-12-22');
  const all = next.semanas.flatMap(w => w.materias).filter(i => i.id === 'noji-2026-12-21');
  assert.strictEqual(all.length, 1);
  assert.ok(all[0].done);
});

test('regra de leitura diária, quando ligada, alterna as línguas', () => {
  const { GRADE_MENTOR } = require('../lib/weekly-grid');
  const grid = Object.assign({}, GRADE_MENTOR, { leituraDiaria: { dias: [1, 2, 3, 4, 5], areas: ['ingles', 'espanhol'], minutos: 30, onde: 'trabalho', inicio: '2026-12-21' } });
  const plan = buildGridPlan(subjects, lessons, { grid, startDate: '2026-12-21', seenLessonIds: [] });
  const reads = plan.semanas.flatMap(w => w.materias).filter(i => i.tipo === 'leitura');
  assert.deepStrictEqual(reads.slice(0, 6).map(i => i.id), [
    'leitura-ingles-2026-12-21', 'leitura-espanhol-2026-12-22', 'leitura-ingles-2026-12-23',
    'leitura-espanhol-2026-12-24', 'leitura-ingles-2026-12-25', 'leitura-espanhol-2026-12-28']);
});

test('plano que começa na segunda não é refeito a partir do domingo', () => {
  const plan = buildGridPlan(subjects, lessons, { startDate: '2026-12-21', seenLessonIds: [] });
  const next = rescheduleGridPlan(plan, subjects, lessons, '2026-12-20');
  const first = next.semanas.flatMap(w => w.materias).map(i => i.data).sort()[0];
  assert.strictEqual(first, '2026-12-21');
});

test('plano salvo antes do Noji ganha a revisão diária ao ser refeito', () => {
  const { GRADE_MENTOR } = require('../lib/weekly-grid');
  const old = Object.assign({}, GRADE_MENTOR); delete old.revisaoDiaria;
  const plan = buildGridPlan(subjects, lessons, { grid: old, startDate: '2026-12-21', seenLessonIds: [] });
  assert.ok(plan.semanas.flatMap(w => w.materias).every(i => i.tipo === 'estudo'));
  const next = rescheduleGridPlan(plan, subjects, lessons, '2026-12-21');
  assert.ok(next.semanas.flatMap(w => w.materias).some(i => i.id === 'noji-2026-12-21'));
});

test('aula dada como vista por um plano antigo, mas não vista no progresso, volta na ordem', () => {
  // PI: aulas 1 e 2 vistas; o plano antigo também marcava a 3 como vista por engano.
  const plan = buildGridPlan(subjects, lessons, { startDate: '2026-12-21', seenLessonIds: ['1', '2', '3'] });
  const firstBefore = plan.semanas.flatMap(w => w.materias).filter(i => i.tipo === 'estudo' && i.subject_id === 1)
    .sort((a, b) => a.data.localeCompare(b.data))[0];
  assert.strictEqual(String(firstBefore.lesson_id), '4');
  const next = rescheduleGridPlan(plan, subjects, lessons, '2026-12-22', { seenLessonIds: new Set(['1', '2']) });
  const pi = next.semanas.flatMap(w => w.materias).filter(i => i.tipo === 'estudo' && i.subject_id === 1 && !i.done)
    .sort((a, b) => a.data.localeCompare(b.data));
  assert.strictEqual(String(pi[0].lesson_id), '3');
  assert.ok(!next.aulasVistas.includes('3'));
});
