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
  assert.ok(items.every(i => i.tipo === 'estudo' || i.tipo === 'leitura'));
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

test('uma leitura por dia útil, alternando inglês e espanhol entre as semanas', () => {
  const plan = buildGridPlan(subjects, lessons, { startDate: '2026-12-21', seenLessonIds: [] });
  const reads = plan.semanas.flatMap(w => w.materias).filter(i => i.tipo === 'leitura');
  assert.deepStrictEqual(reads.slice(0, 7).map(i => i.id), [
    'leitura-ingles-2026-12-21', 'leitura-espanhol-2026-12-22', 'leitura-ingles-2026-12-23',
    'leitura-espanhol-2026-12-24', 'leitura-ingles-2026-12-25', 'leitura-espanhol-2026-12-28', 'leitura-ingles-2026-12-29']);
  reads[1].done = true;
  const next = rescheduleGridPlan(plan, subjects, lessons, '2026-12-22');
  const same = next.semanas.flatMap(w => w.materias).filter(i => i.id === 'leitura-espanhol-2026-12-22');
  assert.strictEqual(same.length, 1);
  assert.ok(same[0].done);
});
