// Treinamento de dissertativa (2ª fase do CACD), matéria a matéria.
// Começa por História do Brasil: questões das provas de 2023 a 2025, tiradas
// dos Guias de Estudo dos aprovados, com o padrão de resposta da banca (quando
// o guia traz) e a resposta que tirou a maior nota no guia.
const fs = require('fs');
const path = require('path');

const SUBJECTS = {
  HB: {
    name: 'História do Brasil',
    file: 'historia-do-brasil.json',
    match: n => /hist[oó]ria do brasil/i.test(String(n || ''))
  }
};

const cache = {};
function questionsOf(code, rootDir = path.join(__dirname, '..')) {
  if (!SUBJECTS[code]) return [];
  if (!cache[code]) {
    const file = path.join(rootDir, 'data', 'discursivas', SUBJECTS[code].file);
    cache[code] = JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  return cache[code];
}

function subjectCodeOf(name) {
  return Object.keys(SUBJECTS).find(k => SUBJECTS[k].match(name)) || null;
}

// O que o aluno vê antes de escrever: sem padrão de resposta nem resposta modelo.
function publicList(code) {
  return questionsOf(code).map(q => ({
    id: q.id, ano: q.ano, numero: q.numero, linhas: q.linhas, valor: q.valor,
    tema: firstCommand(q.enunciado), quesitos: q.quesitos.length
  }));
}
function firstCommand(t) {
  const m = String(t).match(/(?:disserte|discorra|redija um texto dissertativo)[^.]*?(?:sobre|a respeito d[aoe]s?|acerca d[aoe]s?|concernente à|concernente ao)\s+([^.:]+)/i);
  const s = m ? m[1] : String(t).split('\n')[0];
  const clean = s.replace(/\s+/g, ' ').replace(/,\s*abordando.*$/i, '').trim();
  return clean.length > 110 ? clean.slice(0, 107).replace(/\s+\S*$/, '') + '…' : clean;
}
function publicQuestion(code, id) {
  const q = questionsOf(code).find(x => x.id === id);
  if (!q) return null;
  return { id: q.id, ano: q.ano, numero: q.numero, linhas: q.linhas, valor: q.valor, enunciado: q.enunciado, quesitos: q.quesitos };
}
function fullQuestion(code, id) { return questionsOf(code).find(x => x.id === id) || null; }

// Régua de História do Brasil. A parte da banca vem do Edital CACD 2026,
// Anexo IV, itens 3.3 a 3.5; a parte de estilo vem dos padrões de resposta e
// dos comentários dos aprovados nos Guias de Estudo.
const RUBRIC = {
  HB: valor => `COMO A BANCA CORRIGE HISTÓRIA DO BRASIL (Edital CACD 2026, Anexo IV, itens 3.3 a 3.5):
- A prova tem duas questões de até 60 linhas (30 pontos cada) e duas de até 40 linhas (20 pontos cada). Esta questão vale ${valor} pontos.
- A nota é só de domínio do conteúdo: soma dos quesitos. Não há desconto separado por erro de português, mas um texto confuso não demonstra domínio.
- O que passar do número máximo de linhas é desconsiderado. Fuga ao tema ou texto ausente valem zero.
- Desde 2024, os quesitos e seus valores vêm no próprio enunciado. Em provas anteriores, o padrão de resposta lista os quesitos (Q1 a Q10) e a banca avisa que a avaliação é comparativa: pesa a capacidade de sustentar uma tese com qualidade intelectual, acadêmica e formal.

O QUE DÁ NOTA ALTA EM HISTÓRIA DO BRASIL (padrões de resposta e respostas nota máxima dos Guias de Estudo):
- Cobrir todos os quesitos, na ordem do enunciado, cada um de forma explícita e reconhecível pelo corretor.
- Precisão factual: datas, nomes, leis, tratados e números certos. Um erro factual num quesito tira pontos desse quesito.
- Contextualização: situar o tema no seu tempo (política interna, economia, cenário internacional) antes de detalhar.
- Análise e argumentação: explicar causas, consequências, continuidades e rupturas, e não só enumerar fatos. Uma tese clara que costura o texto.
- Historiografia: citar autores e interpretações quando ajudam a explicar (por exemplo, Amado Cervo e Clodoaldo Bueno, Boris Fausto, Gerson Moura, José Murilo de Carvalho, Angela de Castro Gomes). É um diferencial, não substitui o conteúdo do quesito.
- Política externa: o CACD valoriza ligar o tema às relações exteriores do Brasil sempre que o enunciado permite.`
};

function correctionPrompt({ code, question, answer }) {
  const q = question;
  const quesitos = q.quesitos.map((x, i) => `${i + 1}. ${x.texto} (vale até ${String(x.max).replace('.', ',')} pontos)`).join('\n');
  const padrao = q.padrao ? `\n\nPADRÃO DE RESPOSTA OFICIAL DA BANCA (copiado do Guia de Estudo; use como referência do que a banca esperava, aceite outras formulações corretas):\n${q.padrao.slice(0, 9000)}` : '';
  return [
    { role: 'system', content: `Você é examinador do Cebraspe e corrige a prova discursiva de ${SUBJECTS[code].name} do CACD exatamente como a banca.\n\n${RUBRIC[code](q.valor)}\n\nCOMO CORRIGIR:\n- Dê uma nota a cada quesito, de 0 até o valor máximo dele, em passos de 0,25. Dê o máximo só se o quesito estiver completo e correto.\n- Em cada quesito, diga em uma ou duas frases o que o aluno acertou e o que faltou ou está errado. Cite o trecho do aluno quando ajudar.\n- Liste os erros factuais que você tem certeza de que são erros (data, nome, lei, sequência). Em dúvida, não marque.\n- Sugira historiografia que caberia no texto, só autores e obras reais que você conhece bem.\n- Escreva em português, de forma direta e gentil.\n\nResponda só com JSON válido, sem texto fora dele:\n{"quesitos": [{"numero": 1, "nota": número, "comentario": "..."}], "erros_factuais": [{"trecho": "como o aluno escreveu", "correcao": "o certo"}], "pontos_fortes": ["..."], "melhorar": ["1 a 3 sugestões concretas para a próxima resposta"], "historiografia": ["Autor, obra: como usaria"], "comentario_geral": "duas ou três frases"}` },
    { role: 'user', content: `QUESTÃO (CACD ${q.ano}, questão ${q.numero}, até ${q.linhas} linhas, ${q.valor} pontos):\n${q.enunciado}\n\nQUESITOS E VALORES:\n${quesitos}${padrao}\n\nRESPOSTA DO ALUNO:\n${answer}` }
  ];
}

// Linhas estimadas: os aprovados escrevem em média 12 palavras por linha à mão.
const WORDS_PER_LINE = 12;
function wordCount(t) { return (String(t || '').trim().match(/\S+/g) || []).length; }
function estimateLines(t) { return Math.ceil(wordCount(t) / WORDS_PER_LINE); }

function roundQuarter(v) { return Math.round(v * 4) / 4; }

function gradeCorrection({ question, answer, parsed }) {
  if (!parsed || !Array.isArray(parsed.quesitos)) throw new Error('correção sem quesitos');
  const byNum = {};
  parsed.quesitos.forEach((x, i) => { const n = parseInt(x.numero, 10) || i + 1; byNum[n] = x; });
  const quesitos = question.quesitos.map((qq, i) => {
    const got = byNum[i + 1] || {};
    const raw = Number(String(got.nota).replace(',', '.'));
    const nota = Number.isFinite(raw) ? Math.min(qq.max, Math.max(0, roundQuarter(raw))) : 0;
    return { numero: i + 1, texto: qq.texto, max: qq.max, nota, comentario: String(got.comentario || '').trim() };
  });
  const lines = estimateLines(answer);
  const total = Math.round(quesitos.reduce((a, b) => a + b.nota, 0) * 100) / 100;
  const list = v => (Array.isArray(v) ? v : []).map(x => String(x || '').trim()).filter(Boolean).slice(0, 6);
  return {
    total, valor: question.valor, linhasEstimadas: lines, linhasMax: question.linhas,
    passouLimite: lines > question.linhas,
    quesitos,
    errosFactuais: (Array.isArray(parsed.erros_factuais) ? parsed.erros_factuais : [])
      .filter(e => e && e.trecho && e.correcao && String(answer).includes(String(e.trecho).trim()))
      .map(e => ({ trecho: String(e.trecho).trim(), correcao: String(e.correcao).trim() })).slice(0, 10),
    pontosFortes: list(parsed.pontos_fortes),
    melhorar: list(parsed.melhorar),
    historiografia: list(parsed.historiografia),
    comentario: String(parsed.comentario_geral || '').trim()
  };
}

function fmt(n) { return String(Math.round(n * 100) / 100).replace('.', ','); }
function gradeToText(g, q) {
  const lines = [`Nota: ${fmt(g.total)} de ${fmt(g.valor)} (CACD ${q.ano}, questão ${q.numero}).`];
  g.quesitos.forEach(x => lines.push(`Quesito ${x.numero}: ${fmt(x.nota)}/${fmt(x.max)}. ${x.comentario}`));
  if (g.melhorar.length) lines.push('Para melhorar: ' + g.melhorar.join(' '));
  return lines.join('\n');
}

module.exports = {
  SUBJECTS, questionsOf, subjectCodeOf, publicList, publicQuestion, fullQuestion,
  correctionPrompt, gradeCorrection, gradeToText, estimateLines, wordCount, WORDS_PER_LINE
};
