const test = require('node:test');
const assert = require('node:assert/strict');
const { spDate, weekStartOf, plannedByWeek, buildNetTimeReport } = require('../lib/net-study-time');
const { tlFmtDur, tlTrackLessonVideo } = require('../public/js/tempo-liquido');

test('datas no horário de São Paulo e semana de segunda a domingo', () => {
  assert.equal(spDate('2026-12-28T02:30:00Z'), '2026-12-27'); // 23h30 de domingo em SP
  assert.equal(weekStartOf('2026-12-27'), '2026-12-21');
  assert.equal(weekStartOf('2026-12-28'), '2026-12-28');
});

test('previsto do Plano Mestre: só itens de estudo, por semana e matéria', () => {
  const plan = { semanas: [{ dataInicio: '2026-12-21', materias: [
    { tipo: 'estudo', nome: 'Economia', data: '2026-12-21', duration_minutes: 105 },
    { tipo: 'estudo', nome: 'Economia', data: '2026-12-23', atividades: [{ horas: 1.5 }] },
    { tipo: 'revisao_diaria', nome: 'Noji', data: '2026-12-21' },
  ] }] };
  assert.deepEqual(plannedByWeek(plan), { '2026-12-21': { Economia: 195 } });
});

test('relatório soma aulas e cronômetro, compara com o previsto e guarda o total geral', () => {
  const plan = { semanas: [
    { dataInicio: '2026-12-21', materias: [{ tipo: 'estudo', nome: 'Economia', data: '2026-12-22', duration_minutes: 120 }] },
    { dataInicio: '2027-01-04', materias: [{ tipo: 'estudo', nome: 'Economia', data: '2027-01-05', duration_minutes: 999 }] },
  ] };
  const sessions = [
    { subject: 'Economia', seconds: 2700, source: 'aula', started_at: '2026-12-22T13:00:00Z' },
    { subject: 'Economia', seconds: 900, source: 'timer', started_at: '2026-12-23T13:00:00Z' },
    { subject: 'Inglês', duration_minutes: 30, started_at: '2026-12-28T13:00:00Z' }, // sessão antiga, sem "seconds"
  ];
  const r = buildNetTimeReport(sessions, plan, Date.parse('2026-12-29T15:00:00Z'));
  assert.equal(r.thisWeek, '2026-12-28');
  assert.deepEqual(r.weeks.map(w => w.start), ['2026-12-28', '2026-12-21']); // semana futura do plano fica de fora
  const eco = r.weeks[1].rows.find(x => x.subject === 'Economia');
  assert.deepEqual([eco.plannedMin, eco.aulaSec, eco.timerSec, eco.netSec], [120, 2700, 900, 3600]);
  assert.equal(r.weeks[0].total.timerSec, 1800);
  assert.equal(r.allTime.total.netSec, 5400);
  assert.equal(r.allTime.total.plannedMin, 120);
});

test('tlFmtDur escreve horas e minutos', () => {
  assert.equal(tlFmtDur(0), '0min');
  assert.equal(tlFmtDur(45 * 60), '45min');
  assert.equal(tlFmtDur(125 * 60), '2h 05min');
  assert.equal(tlFmtDur(120 * 60), '2h');
});

test('aula: só conta o tempo tocando; pausa e cronômetro ligado não contam', () => {
  const sent = [];
  let now = 1_000_000;
  const realNow = Date.now;
  Date.now = () => now;
  const listeners = {};
  const video = { paused: false, seeking: false, ended: false,
    addEventListener: (e, f) => { listeners[e] = f; }, removeEventListener: () => {} };
  global.document = { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} };
  global.window = { addEventListener() {}, removeEventListener() {} };
  global.isVisualPreview = () => false;
  global.API = { request: (m, u, body) => { sent.push(body); return Promise.resolve(); }, getToken: () => 't' };
  global.fetch = (u, o) => { sent.push(JSON.parse(o.body)); return Promise.resolve(); };
  try {
    const stop = tlTrackLessonVideo(video, 'Economia', 279);
    listeners.playing();
    for (let i = 0; i < 120; i++) { now += 1000; listeners.timeupdate(); } // 2 min tocando
    video.paused = true; listeners.pause();                               // pausa: grava 120 s
    now += 600000;                                                        // 10 min pausado
    video.paused = false; listeners.playing();
    for (let i = 0; i < 60; i++) { now += 1000; listeners.timeupdate(); } // +1 min
    global._studyTimerState = { status: 'running' };                       // cronômetro ligado
    for (let i = 0; i < 60; i++) { now += 1000; listeners.timeupdate(); } // não conta
    delete global._studyTimerState;
    stop();
    assert.deepEqual(sent.map(s => s.seconds), [120, 60]);
    assert.equal(sent[0].source, 'aula');
    assert.equal(sent[0].lessonId, 279);
  } finally {
    Date.now = realNow;
  }
});
