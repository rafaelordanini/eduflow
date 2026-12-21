// Revisão dos erros: as questões cuja última tentativa do aluno foi errada,
// e os cartões que ele importa no Noji (frente = item, verso = gabarito).

const DAY = 24 * 60 * 60 * 1000;

// attempts: [{question_id, correct, attempted_at}], em qualquer ordem.
// Devolve os ids cuja tentativa mais recente foi errada, a mais recente primeiro.
function latestWrongIds(attempts) {
  const latest = new Map();
  for (const a of attempts || []) {
    if (a.question_id == null) continue;
    const t = new Date(a.attempted_at).getTime();
    const prev = latest.get(a.question_id);
    if (!prev || t > prev.t) latest.set(a.question_id, { t, correct: !!a.correct });
  }
  return [...latest.entries()]
    .filter(([, v]) => !v.correct)
    .sort((x, y) => y[1].t - x[1].t)
    .map(([id]) => id);
}

function sinceIso(days, now = Date.now()) {
  const d = Math.max(1, Math.min(90, Number(days) || 7));
  return new Date(now - d * DAY).toISOString();
}

function isCertoErrado(opcoes) {
  const vals = Object.values(opcoes || {}).map(v => String(v).trim().toLowerCase());
  return vals.length === 2 && vals.includes('certo') && vals.includes('errado');
}

function oneLine(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

// Tira o prefixo "Q22 Item 3 TPS 2014:" e guarda a fonte à parte.
function splitSource(enunciado) {
  const m = oneLine(enunciado).match(/^(Q\d+\s+Item\s+\d+\s+TPS\s+\d{4})\s*:\s*/i);
  return m ? { source: m[1], text: oneLine(enunciado).slice(m[0].length) } : { source: '', text: oneLine(enunciado) };
}

function toCard(q) {
  const { source, text } = splitSource(q.enunciado);
  const opcoes = q.opcoes || {};
  const gab = String(q.gabarito || '').trim().toLowerCase();
  let front = text;
  let answer;
  if (isCertoErrado(opcoes)) {
    front += ' (Certo ou errado?)';
    answer = opcoes[gab] || q.gabarito || '';
  } else {
    const opts = Object.keys(opcoes).sort().map(k => k.toUpperCase() + ') ' + oneLine(opcoes[k]));
    if (opts.length) front += ' ' + opts.join(' ');
    answer = gab ? gab.toUpperCase() + ') ' + oneLine(opcoes[gab] || '') : '';
  }
  const meta = [q.subject, q.topic, source].filter(Boolean).join(' · ');
  const back = [oneLine(answer), oneLine(q.explicacao), meta ? '(' + meta + ')' : ''].filter(Boolean).join(' — ');
  return { front, back };
}

// Uma linha por cartão, frente e verso separados por tabulação: é o formato
// que se cola em "Import Cards" do Noji.
function cardsAsText(questions) {
  return (questions || []).map(toCard)
    .map(c => c.front.replace(/\t/g, ' ') + '\t' + c.back.replace(/\t/g, ' '))
    .join('\n');
}

function csvCell(s) {
  return '"' + String(s).replace(/"/g, '""') + '"';
}

function cardsAsCsv(questions) {
  return (questions || []).map(toCard).map(c => csvCell(c.front) + ',' + csvCell(c.back)).join('\n');
}

module.exports = { latestWrongIds, sinceIso, toCard, cardsAsText, cardsAsCsv, isCertoErrado };
