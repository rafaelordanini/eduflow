// Resumo do banco de provas do TPS por matéria e tema, para o Treino por tema.
// Cada linha da tabela questions é um item de certo ou errado; o tema é o campo topic.

const ingles = require('./ingles');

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
    if (!topics.has(topic)) topics.set(topic, { topic, itens: 0, anos: new Set(), ids: [] });
    const t = topics.get(topic);
    t.itens += 1;
    t.ids.push(r.id);
    if (r.year) t.anos.add(r.year);
  }
  const subjects = [...bySubject.entries()].map(([subject, topics]) => {
    const temas = [...topics.values()].map(t => {
      const anos = [...t.anos].sort((a, b) => a - b);
      return {
        topic: t.topic,
        itens: t.itens,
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
    itens: rows.length,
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
  const [rows, quarantined] = await Promise.all([
    fetchColumn(supabase, 'exam', 'id,subject,topic,year'),
    fetchColumn(supabase, 'exam_quarantined', 'year'),
  ]);
  return themeSummary(rows, quarantined.map(r => r.year).filter(Boolean));
}

module.exports = { themeSummary, loadThemeSummary, RECENT_EXAMS };
