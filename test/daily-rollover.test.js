const test = require('node:test');
const assert = require('node:assert/strict');
const {
  addDays, applyDailyRollover, buildCompleteMacroPlan, planNeedsRepair, repairMacroPlan, studyDayIso,
} = require('../lib/macro-plan');

const subjects = [
  { id: 1, name: 'História do Brasil' },
  { id: 2, name: 'Economia' },
  { id: 3, name: 'Espanhol' },
  { id: 4, name: 'Inglês' },
];
const lessons = [];
for (let i = 1; i <= 12; i += 1) {
  lessons.push({ id: 100 + i, subject_id: 1, title: 'HB ' + i, order_index: i, duration_minutes: 50 });
  lessons.push({ id: 200 + i, subject_id: 2, title: 'EC ' + i, order_index: i, duration_minutes: 50 });
  lessons.push({ id: 300 + i, subject_id: 3, title: 'ES ' + i, order_index: i, duration_minutes: 40 });
  lessons.push({ id: 400 + i, subject_id: 4, title: 'EN ' + i, order_index: i, duration_minutes: 40 });
}
const START = '2026-12-21'; // segunda-feira
const items = plan => plan.semanas.flatMap(week => week.materias);
const on = date => plan => items(plan).filter(item => item.data === date);
const count = (list, tipo) => list.filter(item => item.tipo === tipo).length;

function basePlan() {
  const plan = buildCompleteMacroPlan(subjects, lessons, { aulasPorDia: 1, dataInicio: START, trilhaLinguas: true });
  plan.rolloverDiario = true;
  return plan;
}

test('the study day turns at 4 AM in São Paulo', () => {
  assert.equal(studyDayIso(new Date('2026-12-21T06:59:00Z')), '2026-12-20');
  assert.equal(studyDayIso(new Date('2026-12-21T07:00:00Z')), '2026-12-21');
});

test('a day with nothing late changes nothing', () => {
  const plan = basePlan();
  const rolled = applyDailyRollover(plan, START);
  assert.deepEqual(items(rolled).map(i => i.data), items(plan).map(i => i.data));
  assert.equal(rolled.rolloverDate, START);
});

test('what was left goes first, the day keeps its cap and the rest moves on', () => {
  const plan = basePlan();
  const monday = on(START)(plan);
  const tuesdayBefore = on(addDays(START, 1))(plan);
  const core = monday.find(i => i.tipo === 'estudo' && !/Espanhol|Inglês/.test(i.nome));
  core.done = true; // fez a aula do núcleo duro, não fez a de Espanhol
  const rolled = applyDailyRollover(plan, addDays(START, 1));
  const tuesday = on(addDays(START, 1))(rolled);
  assert.equal(count(tuesday, 'estudo'), count(tuesdayBefore, 'estudo'));
  const spanishLeft = monday.find(i => i.nome === 'Espanhol');
  assert.ok(tuesday.some(i => i.id === spanishLeft.id), 'a aula de Espanhol que ficou entra hoje');
  assert.deepEqual(rolled.rolloverPendentes, [spanishLeft.id]);
  assert.equal(items(rolled).filter(i => !i.done && i.data < addDays(START, 1)).length, 0);
  assert.equal(on(START)(rolled).find(i => i.id === core.id).data, START, 'o que foi feito não muda de data');
});

test('a missed day pushes the plan by about one day, never more per day than before', () => {
  const plan = basePlan();
  const rolled = applyDailyRollover(plan, addDays(START, 1));
  const lastCore = p => items(p).filter(i => i.tipo === 'estudo' && !/Espanhol|Inglês/.test(i.nome)).map(i => i.data).sort().pop();
  const lastStudy = p => items(p).filter(i => i.tipo === 'estudo').map(i => i.data).sort().pop();
  assert.ok(lastCore(rolled) <= addDays(lastCore(plan), 1), 'núcleo duro: um dia a mais');
  assert.ok(lastStudy(rolled) <= addDays(lastStudy(plan), 7), 'línguas: no máximo uma semana');
  const perDay = p => items(p).filter(i => i.tipo === 'estudo').reduce((acc, i) => { acc[i.data] = (acc[i.data] || 0) + 1; return acc; }, {});
  assert.ok(Math.max(...Object.values(perDay(rolled))) <= Math.max(...Object.values(perDay(plan))));
});

test('reviews never come before their spaced interval from the new lesson date', () => {
  const plan = basePlan();
  const rolled = applyDailyRollover(plan, addDays(START, 1));
  const byId = new Map(items(rolled).map(i => [i.id, i]));
  items(rolled).filter(i => i.review_of_id && byId.has(i.review_of_id)).forEach(review => {
    const source = byId.get(review.review_of_id);
    assert.ok(review.data >= addDays(source.data, review.review_interval_days), review.id);
  });
});

test('the plan repair keeps the rollover and finds nothing to fix', () => {
  let plan = basePlan();
  for (let day = 1; day <= 5; day += 1) {
    items(plan).filter((i, index) => i.data < addDays(START, day) && index % 2 === 0).forEach(i => { i.done = true; });
    plan = repairMacroPlan(plan, subjects, lessons, {});
    plan = applyDailyRollover(plan, addDays(START, day));
    assert.equal(planNeedsRepair(plan, subjects, lessons), false, 'dia ' + day);
    assert.equal(plan.rolloverDiario, true);
  }
  const repaired = repairMacroPlan(plan, subjects, lessons, {});
  assert.deepEqual(items(repaired).map(i => [i.id, i.data]), items(plan).map(i => [i.id, i.data]));
});

test('plans without the setting are left exactly as they were', () => {
  const plan = buildCompleteMacroPlan(subjects, lessons, { aulasPorDia: 1, dataInicio: START, trilhaLinguas: true });
  assert.equal(planNeedsRepair(plan, subjects, lessons), false);
  const repaired = repairMacroPlan(plan, subjects, lessons, {});
  assert.equal(repaired.rolloverDiario, undefined);
  assert.deepEqual(items(repaired).map(i => i.data), items(plan).map(i => i.data));
});
