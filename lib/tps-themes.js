// Resumo do banco de provas do TPS por matéria e tema, para o Treino por tema.
// Cada linha da tabela questions é um item de certo ou errado; o tema é o campo topic.

const ingles = require('./ingles');
const revisao = require('./revisao');

const RECENT_EXAMS = 5;

function themeSummary(rows, quarantinedYears) {
  const years = [...new Set(rows.map(r => r.year).filter(Boolean))].sort((a, b) => a - b);
  const recent = years.slice(-RECENT_EXAMS);
  const bySubject = new Map();
  for (const r of rows) {
    if (!r.subject) continue;
    const topic = r.topic || 'Sem tema';
    if (!bySubject.has(r.subject)) bySubject.set(r.subject, new Map());
    const topics = bySubject.get(r.subject);
    if (!topics.has(topic)) topics.set(topic, { topic, itens: 0, atuais: 0, antigas: 0, anos: new Set(), ids: [] });
    const t = topics.get(topic);
    // O que envelheceu ainda mostra que o tema caiu naquela prova, mas não conta como item de treino.
    if (r.year) t.anos.add(r.year);
    if (revisao.isAged(r)) { t.antigas += 1; continue; }
    if (revisao.isCurrent(r)) t.atuais += 1;
    t.itens += 1;
    t.ids.push(r.id);
  }
  const subjects = [...bySubject.entries()].map(([subject, topics]) => {
    const temas = [...topics.values()].map(t => {
      const anos = [...t.anos].sort((a, b) => a - b);
      return {
        topic: t.topic,
        itens: t.itens,
        ...(t.atuais ? { atuais: t.atuais } : {}),
        ...(t.antigas ? { antigas: t.antigas } : {}),
        anos,
        provas: anos.length,
        recentes: anos.filter(y => recent.includes(y)).length,
        ultimo: anos.length ? anos[anos.length - 1] : null,
        // Inglês treina por conjunto: um texto e quatro assertivas.
        ...(ingles.isEnglish(subject) ? { conjuntos: ingles.setsWithItems(t.ids).length } : {}),
      };
    }).sort((a, b) => b.provas - a.provas || b.recentes - a.recentes || b.itens - a.itens || a.topic.localeCompare(b.topic, 'pt'));
    return { subject, itens: temas.reduce((s, t) => s + t.itens, 0), temas };
  }).sort((a, b) => a.subject.localeCompare(b.subject, 'pt'));
  return {
    anos: years,
    recentes: recent,
    fora: [...new Set(quarantinedYears || [])].sort((a, b) => a - b),
    itens: rows.filter(r => !revisao.isAged(r)).length,
    atuais: rows.filter(revisao.isCurrent).length,
    subjects,
  };
}

async function fetchColumn(supabase, source, columns) {
  const rows = [];
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from('questions').select(columns).eq('source', source).order('id').range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < PAGE) return rows;
  }
}

async function loadThemeSummary(supabase) {
  const [rows, atuais, quarantined] = await Promise.all([
    fetchColumn(supabase, 'exam', 'id,source,subject,topic,year'),
    fetchColumn(supabase, revisao.ATUAL, 'id,source,subject,topic'),
    fetchColumn(supabase, 'exam_quarantined', 'year'),
  ]);
  return themeSummary(rows.concat(atuais), quarantined.map(r => r.year).filter(Boolean));
}

module.exports = { themeSummary, loadThemeSummary, RECENT_EXAMS };
