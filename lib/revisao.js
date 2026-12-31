// Revisão das questões de prova que dependem do momento em que foram escritas (hoje, só PI).
// O texto e o gabarito oficiais não mudam: a lista em data/pi-revisao.json diz quais itens
// envelheceram (saem do treino comum) e quais valem só como história (ganham uma nota).
// As questões atuais, feitas a partir das que envelheceram, têm source = 'atual' e a ficha
// (origem, fontes e datas) na tabela questoes_atuais.
const { itens } = require('../data/pi-revisao.json');

const ATUAL = 'atual';
const PRACTICE_SOURCES = ['exam', ATUAL];
const agedIds = Object.keys(itens).filter(id => itens[id].situacao === 'envelheceu').map(Number);

function reviewOf(id) { return itens[id] || null; }
function isAged(question) { return Boolean(question) && (itens[question.id] || {}).situacao === 'envelheceu'; }
function isCurrent(question) { return Boolean(question) && question.source === ATUAL; }

// Lugar na fila por ano: a questão atual vem depois da prova de 2026 e antes das de 2024 para trás.
function queueYear(question) { return isCurrent(question) ? 2025.5 : question.year || 0; }

// Põe em cada questão o que a tela precisa: a nota de quem envelheceu ou é história e, na atual, a ficha.
async function withReview(supabase, questions) {
  const ids = questions.filter(isCurrent).map(question => question.id);
  const fichas = new Map();
  if (ids.length) {
    const { data, error } = await supabase.from('questoes_atuais').select('question_id, origem_id, fontes, data_fato, revisar_em').in('question_id', ids);
    if (error) throw new Error(`Não foi possível carregar as fontes das questões atuais: ${error.message}`);
    const origens = new Map();
    if (data && data.length) {
      const found = await supabase.from('questions').select('id, year, enunciado, gabarito').in('id', data.map(row => row.origem_id));
      if (found.error) throw new Error(`Não foi possível carregar as questões de origem: ${found.error.message}`);
      (found.data || []).forEach(row => origens.set(row.id, row));
    }
    (data || []).forEach(row => {
      const origem = origens.get(row.origem_id);
      fichas.set(row.question_id, { fontes: row.fontes || [], data_fato: row.data_fato,
        origem: origem ? { ...origem, motivo: (reviewOf(origem.id) || {}).motivo || '' } : null });
    });
  }
  return questions.map(question => {
    if (isCurrent(question)) return fichas.has(question.id) ? { ...question, atual: fichas.get(question.id) } : question;
    const review = question.source === 'exam' ? reviewOf(question.id) : null;
    return review ? { ...question, revisao: { situacao: review.situacao, motivo: review.motivo } } : question;
  });
}

module.exports = { ATUAL, PRACTICE_SOURCES, agedIds, reviewOf, isAged, isCurrent, queueYear, withReview };
