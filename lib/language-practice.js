const fs = require('fs');
const path = require('path');
const EXAM_SOURCES = require('./language-exam-sources.json');

// Treino de línguas da 2ª fase do CACD (edital 2026, Cebraspe):
// Espanhol/Francês = resumo + versão; Inglês = redação + versão (e itens C/E na 1ª fase).
const LANGS = {
  ES: { name: 'Espanhol', adj: 'espanhol', kinds: ['versao', 'resumo'] },
  FR: { name: 'Francês', adj: 'francês', kinds: ['versao', 'resumo'] },
  EN: { name: 'Inglês', adj: 'inglês', kinds: ['versao', 'redacao'] }
};
const KIND_LABEL = { versao: 'Versão', resumo: 'Resumo', redacao: 'Redação' };

function normalize(text) {
  return String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function languageOfSubject(name) {
  const n = normalize(name);
  if (n.startsWith('espanhol')) return 'ES';
  if (n.startsWith('frances')) return 'FR';
  if (n.startsWith('ingles')) return 'EN';
  return null;
}

// Nível 1 a 5, sobe a cada 6 exercícios corrigidos naquela língua.
function levelFor(done) {
  return Math.max(1, Math.min(5, 1 + Math.floor(Number(done || 0) / 6)));
}

const LEVEL_TEXT = {
  1: 'frases curtas e vocabulário corrente',
  2: 'frases com uma subordinada e vocabulário corrente',
  3: 'períodos mais longos, alguns conectivos e vocabulário culto',
  4: 'registro culto, períodos longos, expressões idiomáticas e armadilhas de falsos cognatos',
  5: 'nível da prova do CACD: registro literário ou ensaístico, sintaxe elaborada'
};

function specFor(code, kind, size) {
  const lang = LANGS[code];
  const exam = size === 'prova';
  if (kind === 'versao') {
    const lines = code === 'EN' ? '20 a 40 linhas' : '20 a 30 linhas';
    return {
      sourceLanguage: 'português',
      length: exam ? `um texto de ${lines} (cerca de ${code === 'EN' ? '300 a 420' : '250 a 330'} palavras), como na prova` : 'um único parágrafo de 60 a 110 palavras',
      task: `Verta o texto para o ${lang.adj}.`
    };
  }
  if (kind === 'resumo') {
    return {
      sourceLanguage: lang.adj,
      length: exam ? 'um texto de 700 a 900 palavras, como na prova' : 'um texto curto de 150 a 220 palavras',
      task: exam ? `Elabore um resumo em ${lang.adj}, com suas próprias palavras, em até 60 linhas.` : `Resuma o texto em ${lang.adj}, com suas próprias palavras, em 4 a 6 linhas.`
    };
  }
  return {
    sourceLanguage: 'inglês',
    length: '',
    task: exam ? 'Write an essay of 65 to 70 lines on the topic below.' : 'Write one paragraph (100 to 150 words) on the topic below: an introduction or one well-developed argument.'
  };
}

function exercisePrompt({ code, kind, size, level, lessonTitle, summary }) {
  const lang = LANGS[code];
  const spec = specFor(code, kind, size);
  const focus = lessonTitle
    ? `O exercício deve treinar o ponto da aula "${lessonTitle}". Faça o texto exigir esse ponto várias vezes, sem citar a aula nem o resumo.${summary ? `\nConteúdo da aula (use só para saber o ponto gramatical e o vocabulário):\n${String(summary).slice(0, 5000)}` : ''}`
    : 'Escolha um tema típico da prova do CACD (literatura, história, cultura, relações internacionais).';
  let body;
  if (kind === 'redacao') {
    body = `Proponha um tema de redação em inglês no estilo do CACD (tema geral, reflexivo). ${spec.task}`;
  } else {
    body = `Escreva em ${spec.sourceLanguage} ${spec.length}, original, no estilo dos textos da prova do CACD (trechos literários ou ensaísticos). Dificuldade: ${LEVEL_TEXT[level]}.`;
  }
  return [
    { role: 'system', content: `Você prepara exercícios de ${lang.name} para a 2ª fase do CACD. Responda só com JSON válido: {"titulo":"...","instrucao":"...","texto":"...","foco":"ponto treinado, em português"}. Em "instrucao" use: "${spec.task}". Em redação, "texto" é o tema.` },
    { role: 'user', content: `${body}\n${focus}` }
  ];
}

function correctionPrompt({ code, kind, instruction, text, answer, reference }) {
  const lang = LANGS[code];
  const portunhol = code === 'ES' ? ' Aponte cada caso de portunhol (palavra, construção ou regência levada do português) e cada falso cognato.' : '';
  const ref = reference ? `\n\nPADRÃO DE RESPOSTA OFICIAL DA BANCA (trecho do Guia de Estudo; use como referência, aceite outras soluções corretas):\n${reference}` : '';
  return [
    { role: 'system', content: `Você corrige exercícios de ${lang.name} da 2ª fase do CACD como um examinador do Cebraspe, avaliando conteúdo e domínio da língua escrita. Escreva em português, direto e gentil. Liste só erros que existem de fato na resposta do aluno: copie o trecho exatamente como ele escreveu, e não inclua formas que já estão corretas nem variantes aceitas. Não pense em voz alta nem se corrija no meio da resposta. Use este formato:\n**Nota estimada:** x/10\n**Versão corrigida:** o texto do aluno com as correções aplicadas\n**Erros:** lista "trecho do aluno → correção: explicação curta"${portunhol}\n**O que revisar:** 1 ou 2 pontos de gramática para estudar\n${kind === 'versao' ? '**Uma versão modelo:** sua versão completa do texto' : ''}` },
    { role: 'user', content: `Exercício (${KIND_LABEL[kind]}): ${instruction}\n\nTexto de partida:\n${text}\n\nResposta do aluno:\n${answer}${ref}` }
  ];
}

// Trechos das provas anteriores guardados nos Guias de Estudo
function examSourcesFor(code, kind) {
  return EXAM_SOURCES.filter(s => s.lang === code && (kind === 'resumo' ? (s.kind === 'resumo' || s.kind === 'summary') : s.kind === kind));
}

function readExamWindow(source, rootDir = path.join(__dirname, '..'), maxChars = 9000) {
  const file = path.join(rootDir, source.file);
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  return lines.slice(source.line - 1, source.line + 400).join('\n')
    .replace(/<!--[^>]*-->/g, '').slice(0, maxChars);
}

function examExtractPrompt({ code, kind, window, size }) {
  const lang = LANGS[code];
  const what = kind === 'versao'
    ? 'o texto em português que os candidatos tiveram de verter'
    : `o texto em ${lang.adj} que os candidatos tiveram de resumir`;
  const amount = size === 'prova' ? 'o texto inteiro' : (kind === 'versao' ? 'UM parágrafo (de preferência entre 50 e 130 palavras; escolha um do meio do texto se houver vários)' : 'um trecho de 2 parágrafos seguidos (cerca de 150 a 250 palavras)');
  return [
    { role: 'system', content: 'Você extrai trechos de um Guia de Estudo do CACD. Copie palavra por palavra, sem corrigir nem inventar; só junte palavras quebradas por hifenização ou quebra de linha. Responda só com JSON: {"texto":"...","padrao":"trecho correspondente do padrão de resposta da banca, ou vazio se não houver"}.' },
    { role: 'user', content: `Neste trecho do guia, localize ${what} e copie ${amount}. Se houver "padrão de resposta" ou resposta modelo para esse trecho, copie a parte que corresponde ao que você escolheu.\n\n${window}` }
  ];
}

function squash(text) {
  return normalize(text).replace(/[^a-z0-9]+/g, '');
}

// Confere que o trecho veio mesmo do guia (evita texto inventado pelo modelo)
function isVerbatim(excerpt, window) {
  const e = squash(excerpt);
  if (e.length < 80) return false;
  const w = squash(window);
  const probes = [e.slice(0, 60), e.slice(Math.floor(e.length / 2), Math.floor(e.length / 2) + 60), e.slice(-60)];
  return probes.every(p => w.includes(p));
}

function parseJson(text) {
  const raw = String(text || '').replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('Resposta sem JSON');
  return JSON.parse(raw.slice(start, end + 1));
}

// Remove da lista de erros itens cujo trecho não está na resposta do aluno
// ou que "corrigem" para a mesma forma (o modelo às vezes inventa ou hesita).
function cleanCorrection(text, answer) {
  const ans = normalize(answer);
  return String(text || '').split('\n').filter(line => {
    const m = line.match(/^\s*(?:[-*•]|\d+[.)])\s*["“«]([^"”»]+)["”»]\s*→\s*["“«]?([^"”»:]*)/);
    if (!m) return true;
    const wrong = normalize(m[1]);
    const right = normalize(m[2]);
    const esc = wrong.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (!new RegExp('(^|[^a-z0-9])' + esc + '($|[^a-z0-9])').test(ans)) return false;
    if (right && right === wrong) return false;
    return true;
  }).join('\n');
}

const PRACTICE_TAG = /^\[Treino de (Espanhol|Francês|Inglês)/;

module.exports = {
  LANGS, KIND_LABEL, EXAM_SOURCES, languageOfSubject, levelFor, specFor, exercisePrompt, correctionPrompt,
  examSourcesFor, readExamWindow, examExtractPrompt, isVerbatim, parseJson, cleanCorrection, PRACTICE_TAG
};
