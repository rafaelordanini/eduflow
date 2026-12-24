// Tempo líquido de estudo: soma, por semana e por matéria, o tempo que o
// cronômetro do "Estudar agora" correu e o tempo em que as aulas tocaram
// dentro do Barão, ao lado do tempo previsto no Plano Mestre.
// As semanas vão de segunda a domingo, no horário de São Paulo (UTC-3, sem
// horário de verão desde 2019).

const SP_OFFSET_MS = 3 * 3600 * 1000;
const DAY_MS = 86400000;

function pad(n) { return String(n).padStart(2, '0'); }

// Data (AAAA-MM-DD) em São Paulo de um instante.
function spDate(value) {
  const t = new Date(value).getTime();
  if (!Number.isFinite(t)) return null;
  const d = new Date(t - SP_OFFSET_MS);
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
}

// Segunda-feira (AAAA-MM-DD) da semana de uma data AAAA-MM-DD.
function weekStartOf(dateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateStr || ''));
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  const back = (d.getUTCDay() + 6) % 7; // segunda = 0
  const s = new Date(d.getTime() - back * DAY_MS);
  return s.getUTCFullYear() + '-' + pad(s.getUTCMonth() + 1) + '-' + pad(s.getUTCDate());
}

function addDays(dateStr, n) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]) + n * DAY_MS);
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
}

// Segundos de uma sessão: a coluna nova "seconds" ou, nas antigas, os minutos.
function sessionSeconds(s) {
  const sec = Number(s && s.seconds);
  if (Number.isFinite(sec) && sec > 0) return Math.round(sec);
  const min = Number(s && s.duration_minutes);
  return Number.isFinite(min) && min > 0 ? Math.round(min * 60) : 0;
}

// Minutos previstos de um item de estudo do Plano Mestre.
function plannedMinutes(item) {
  const dm = Number(item && item.duration_minutes);
  if (Number.isFinite(dm) && dm > 0) return dm;
  const horas = (item && item.atividades || []).reduce((acc, a) => acc + (Number(a && a.horas) || 0), 0);
  return horas > 0 ? Math.round(horas * 60) : 0;
}

// { 'AAAA-MM-DD (segunda)': { matéria: minutos } } a partir do plan_json.
// Conta só itens de estudo (aulas da grade); a revisão diária do Noji não tem tempo previsto.
function plannedByWeek(planJson) {
  const out = {};
  ((planJson && planJson.semanas) || []).forEach(function(sem) {
    ((sem && sem.materias) || []).forEach(function(item) {
      if (!item || item.tipo !== 'estudo' || !item.nome) return;
      const min = plannedMinutes(item);
      if (!min) return;
      const wk = weekStartOf(item.data || sem.dataInicio);
      if (!wk) return;
      out[wk] = out[wk] || {};
      out[wk][item.nome] = (out[wk][item.nome] || 0) + min;
    });
  });
  return out;
}

function emptyRow(subject) { return { subject, plannedMin: 0, aulaSec: 0, timerSec: 0, netSec: 0 }; }

function finishRows(map) {
  const rows = Object.values(map);
  rows.forEach(r => { r.netSec = r.aulaSec + r.timerSec; });
  rows.sort((a, b) => (b.netSec - a.netSec) || (b.plannedMin - a.plannedMin) || a.subject.localeCompare(b.subject, 'pt-BR'));
  const total = rows.reduce((t, r) => {
    t.plannedMin += r.plannedMin; t.aulaSec += r.aulaSec; t.timerSec += r.timerSec; t.netSec += r.netSec; return t;
  }, emptyRow('Total'));
  return { rows, total };
}

// Monta o relatório: semanas (da mais recente para a mais antiga) e o total geral.
// sessions: linhas de study_sessions; planJson: plan_json do Plano Mestre (ou null).
function buildNetTimeReport(sessions, planJson, now) {
  const today = spDate(now || Date.now());
  const thisWeek = weekStartOf(today);
  const planned = plannedByWeek(planJson);
  const weeks = {};
  const all = {};
  let firstAt = null;

  function week(wk) {
    if (!weeks[wk]) weeks[wk] = {};
    return weeks[wk];
  }

  (sessions || []).forEach(function(s) {
    const sec = sessionSeconds(s);
    const subject = s && s.subject ? String(s.subject).trim() : '';
    if (!sec || !subject) return;
    const day = spDate(s.started_at);
    const wk = weekStartOf(day);
    if (!wk) return;
    if (!firstAt || s.started_at < firstAt) firstAt = s.started_at;
    const kind = s.source === 'aula' ? 'aulaSec' : 'timerSec';
    const w = week(wk);
    w[subject] = w[subject] || emptyRow(subject);
    w[subject][kind] += sec;
    all[subject] = all[subject] || emptyRow(subject);
    all[subject][kind] += sec;
  });

  // Semanas do plano até a atual entram mesmo sem estudo registrado.
  Object.keys(planned).forEach(function(wk) {
    if (wk > thisWeek) return;
    const w = week(wk);
    Object.keys(planned[wk]).forEach(function(subject) {
      w[subject] = w[subject] || emptyRow(subject);
      w[subject].plannedMin += planned[wk][subject];
      all[subject] = all[subject] || emptyRow(subject);
      all[subject].plannedMin += planned[wk][subject];
    });
  });
  week(thisWeek);

  const weekList = Object.keys(weeks).sort().reverse().map(function(wk) {
    const r = finishRows(weeks[wk]);
    return { start: wk, end: addDays(wk, 6), current: wk === thisWeek, rows: r.rows, total: r.total };
  });
  const allTime = finishRows(all);
  return { today, thisWeek, weeks: weekList, allTime: { rows: allTime.rows, total: allTime.total, firstAt } };
}

module.exports = { spDate, weekStartOf, sessionSeconds, plannedMinutes, plannedByWeek, buildNetTimeReport };
