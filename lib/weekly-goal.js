// Meta da semana: quantos itens de Certo ou Errado foram respondidos de segunda a
// domingo (horário de São Paulo), quanto da cota foi para as matérias de foco e o
// acerto por matéria nas últimas quatro semanas, ao lado da prova que serve de base.
// Simulado não entra. Item repetido conta uma vez, e vale a primeira resposta: refazer
// um erro logo depois de ver o gabarito não sobe o acerto.

const { spDate, weekStartOf } = require('./net-study-time');

const DAY_MS = 86400000;
const WINDOW_WEEKS = 4;
const MIN_ITEMS = 20; // com menos itens que isso, o acerto da matéria ainda oscila por acaso
const DEFAULT_QUOTA = 50;
// O que o aluno pode escolher no ajuste da meta.
const QUOTA_MIN = 10;
const QUOTA_MAX = 300;
const FOCUS_MAX = 4;
const SUBJECTS = ['Português', 'Inglês', 'História do Brasil', 'História Mundial', 'Política Internacional', 'Geografia', 'Economia', 'Direito'];

// A prova tem uma nota só de Direito; no Barão são duas matérias.
const GROUPS = { 'Direito Interno': 'Direito', 'Direito Internacional': 'Direito' };

function groupOf(subject) {
  const name = String(subject || '').trim();
  return GROUPS[name] || name;
}

function addDays(dateStr, n) {
  return new Date(Date.parse(dateStr + 'T00:00:00Z') + n * DAY_MS).toISOString().slice(0, 10);
}

// Meia-noite de São Paulo (UTC-3) em UTC.
function spMidnight(dateStr) { return dateStr + 'T03:00:00.000Z'; }

function weeklyGoalRange(now) {
  const week = weekStartOf(spDate(now));
  const from = addDays(week, -7 * (WINDOW_WEEKS - 1));
  return { week, end: addDays(week, 6), from, sinceIso: spMidnight(from) };
}

// Primeira resposta de cada item. Resposta antiga sem o número da questão conta sozinha.
function firstAnswers(attempts) {
  const seen = new Set();
  return attempts.filter(a => {
    if (a.question_id == null) return true;
    if (seen.has(a.question_id)) return false;
    seen.add(a.question_id);
    return true;
  });
}

// attempts: linhas de question_attempts; meta: linha de metas_semanais.
function buildWeeklyGoal(attempts, meta, now) {
  const range = weeklyGoalRange(now);
  const rows = (attempts || [])
    .filter(a => a && a.simulado_id == null && groupOf(a.subject))
    .map(a => ({ ...a, group: groupOf(a.subject), week: weekStartOf(spDate(a.attempted_at)) }))
    .filter(a => a.week && a.week >= range.from && a.week <= range.week)
    .sort((a, b) => new Date(a.attempted_at) - new Date(b.attempted_at) || (a.id || 0) - (b.id || 0));

  const quota = Number(meta.cota) > 0 ? Number(meta.cota) : DEFAULT_QUOTA;
  const focus = meta.foco || [];
  const base = meta.base || [];
  const thisWeek = firstAnswers(rows.filter(a => a.week === range.week));
  const lastStart = addDays(range.week, -7);

  const bySubject = {};
  const row = name => bySubject[name] || (bySubject[name] = {
    subject: name, focus: focus.includes(name), week: 0, items: 0, correct: 0, baseItems: 0, baseCorrect: 0
  });
  base.forEach(b => Object.assign(row(b.materia), { baseItems: b.itens, baseCorrect: b.certos }));
  focus.forEach(row);
  thisWeek.forEach(a => { row(a.group).week += 1; });
  firstAnswers(rows).forEach(a => {
    const r = row(a.group);
    r.items += 1;
    if (a.correct) r.correct += 1;
  });

  const baseRate = r => (r.baseItems ? r.baseCorrect / r.baseItems : 2); // sem base vai para o fim
  const subjects = Object.values(bySubject).sort((a, b) =>
    (b.focus - a.focus) || (baseRate(a) - baseRate(b)) || a.subject.localeCompare(b.subject, 'pt-BR'));

  return {
    week: { start: range.week, end: range.end },
    window: { start: range.from, weeks: WINDOW_WEEKS },
    quota,
    done: thisWeek.length,
    focus: {
      subjects: focus,
      quota: focus.length ? Math.ceil(quota / 2) : 0,
      done: thisWeek.filter(a => focus.includes(a.group)).length
    },
    lastWeek: firstAnswers(rows.filter(a => a.week === lastStart)).length,
    minItems: MIN_ITEMS,
    baseName: meta.base_nome || '',
    subjects
  };
}

// Confere o ajuste que veio da tela. Devolve { cota, foco } ou { error }.
function parseGoalSettings(body) {
  const { quota, focus } = body || {};
  if (!Number.isInteger(quota) || quota < QUOTA_MIN || quota > QUOTA_MAX) {
    return { error: `A cota precisa ser um número inteiro de ${QUOTA_MIN} a ${QUOTA_MAX}.` };
  }
  if (!Array.isArray(focus) || focus.some(name => !SUBJECTS.includes(name))) return { error: 'Matéria de foco inválida.' };
  if (new Set(focus).size > FOCUS_MAX) return { error: `Escolha até ${FOCUS_MAX} matérias de foco.` };
  return { cota: quota, foco: SUBJECTS.filter(name => focus.includes(name)) };
}

module.exports = { groupOf, weeklyGoalRange, buildWeeklyGoal, parseGoalSettings, SUBJECTS, QUOTA_MIN, QUOTA_MAX, FOCUS_MAX };
