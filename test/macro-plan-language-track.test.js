const test = require('node:test');
const assert = require('node:assert/strict');
const { buildCompleteMacroPlan, planNeedsRepair } = require('../lib/macro-plan');

const subjects = [
  { id: 1, name: 'História do Brasil' }, { id: 2, name: 'História Mundial' },
  { id: 3, name: 'Economia' }, { id: 7, name: 'Geografia' }, { id: 4, name: 'Inglês' }, { id: 5, name: 'Espanhol' }, { id: 6, name: 'Francês' },
];
const lessons = [];
let id = 1;
[[1, 6], [2, 2], [3, 6], [7, 6], [4, 4], [5, 4], [6, 3]].forEach(function([subjectId, count]) {
  for (let i = 1; i <= count; i += 1) lessons.push({ id: id++, subject_id: subjectId, title: 'Aula ' + subjectId + '.' + i, order_index: i, duration_minutes: 60 });
});

function build() {
  return buildCompleteMacroPlan(subjects, lessons, {
    modoPlanejamento: 'aulas_por_dia', aulasPorDia: 1, diasDescansoPorSemana: 0,
    dataInicio: '2026-12-19', modoRecriacao: 'continuar', aulasVistas: [], trilhaLinguas: true,
  });
}

test('language track: one core lesson a day, no consecutive area, languages on fixed weekdays', function() {
  const plan = build();
  const items = plan.semanas.flatMap(w => w.materias);
  const study = items.filter(i => i.tipo === 'estudo');
  const core = study.filter(i => ![4, 5, 6].includes(i.subject_id));
  const area = i => (i.subject_id === 1 || i.subject_id === 2) ? 'h' : String(i.subject_id);
  for (let k = 1; k < core.length; k += 1) {
    assert.notEqual(area(core[k]), area(core[k - 1]), 'área repetida em ' + core[k].data);
    assert.notEqual(core[k].data, core[k - 1].data);
  }
  const weekday = i => new Date(i.data + 'T00:00:00Z').getUTCDay();
  study.filter(i => i.subject_id === 6).forEach(i => assert.equal(weekday(i), 6));
  study.filter(i => [4, 5].includes(i.subject_id)).forEach(i => assert.ok([1, 2, 4, 5].includes(weekday(i))));
  assert.equal(study.length, lessons.length);
  assert.ok(!items.some(i => i.tipo === 'revisao' && [4, 5, 6].includes(i.subject_id) && !i.pratica), 'línguas sem revisão espaçada');
  assert.equal(planNeedsRepair(plan, subjects, lessons), false);
});

test('language track is off unless requested', function() {
  const plan = buildCompleteMacroPlan(subjects, lessons, { modoPlanejamento: 'aulas_por_dia', aulasPorDia: 1, dataInicio: '2026-12-19' });
  assert.equal(plan.trilhaLinguas, false);
});

test('language track still places every language lesson when rest days fall on language weekdays', function() {
  for (let rest = 1; rest <= 6; rest += 1) {
    const plan = buildCompleteMacroPlan(subjects, lessons, {
      modoPlanejamento: 'aulas_por_dia', aulasPorDia: 1, diasDescansoPorSemana: rest,
      dataInicio: '2026-12-19', modoRecriacao: 'continuar', aulasVistas: [], trilhaLinguas: true,
    });
    const study = plan.semanas.flatMap(w => w.materias).filter(i => i.tipo === 'estudo');
    assert.equal(study.length, lessons.length, 'descanso ' + rest);
    assert.ok(plan.totalDias < 400, 'descanso ' + rest + ': ' + plan.totalDias + ' dias');
  }
});
