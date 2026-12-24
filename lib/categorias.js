// Árvore de temas do CACD em até 4 níveis (matéria > área > subárea > tópico).
// Base: itens do edital de 2026, com desdobramentos próprios (códigos terminados em letra).
// questions.categorias guarda os códigos de cada questão; o primeiro é o tema principal.
const TREE = require('../data/categorias.json');
// Temas de cada aula, dos mais aos menos centrais.
const LESSONS = require('../data/aulas-categorias.json');

const byId = new Map();
for (const node of TREE) {
  const parent = node.pai ? byId.get(node.pai) : null;
  byId.set(node.id, { ...node, nivel: parent ? parent.nivel + 1 : 1, filhos: [] });
  if (parent) parent.filhos.push(node.id);
}

const SUBJECT_CODES = {
  'Português': 'PT', 'Inglês': 'EN', 'História do Brasil': 'HB', 'História Mundial': 'HM',
  'Política Internacional': 'PI', 'Geografia': 'GEO', 'Economia': 'ECO',
  'Direito Interno': 'DIR', 'Direito Internacional': 'DIR', 'Espanhol': 'ES', 'Francês': 'FR'
};

function isValid(code) { return byId.has(code); }

function ancestors(code) {
  const list = [];
  for (let node = byId.get(code); node && node.pai; node = byId.get(node.pai)) list.push(node.pai);
  return list;
}

function rootOf(code) { return ancestors(code).pop() || code; }

// Tira o tema que já está representado por um desdobramento mais específico.
function mostSpecific(codes) {
  const valid = [...new Set(codes || [])].filter(isValid);
  const covered = new Set(valid.flatMap(ancestors));
  return valid.filter(code => !covered.has(code));
}

// O que está gravado na aula vale mais que o mapa do arquivo. Aula repetida usa o tema da original.
function lessonCodes(lesson) {
  const saved = mostSpecific(lesson && lesson.categorias);
  if (saved.length) return saved;
  return mostSpecific(lesson && (LESSONS[lesson.id] || LESSONS[lesson.duplicate_of_id]) || []);
}

function withDescendants(codes) {
  const out = new Set();
  const visit = code => {
    if (out.has(code) || !byId.has(code)) return;
    out.add(code);
    byId.get(code).filhos.forEach(visit);
  };
  codes.forEach(visit);
  return out;
}

// Do tema da aula para cima, parando na área (nível 2): misturar a matéria inteira
// traria macroeconomia para uma aula de microeconomia. Tema de outra matéria (o da política
// externa em História do Brasil, por exemplo) só vale no primeiro nível.
function searchLevels(codes) {
  const levels = [];
  let current = mostSpecific(codes);
  const root = current.length ? rootOf(current[0]) : '';
  while (current.length) {
    levels.push({ codes: current, all: withDescendants(current) });
    const next = [...new Set(current.filter(code => rootOf(code) === root).map(code => {
      const node = byId.get(code);
      return node.nivel > 2 ? node.pai : code;
    }))];
    if (next.every(code => current.includes(code))) break;
    current = mostSpecific(next.filter(code => !next.some(other => other !== code && ancestors(code).includes(other))));
  }
  return levels;
}

function levelOf(questionCodes, levels) {
  return levels.findIndex(level => (questionCodes || []).some(code => level.all.has(code)));
}

// "Economia › Microeconomia › Oferta do produtor › Custos de produção"
function path(code) {
  if (!byId.has(code)) return '';
  return [code, ...ancestors(code)].reverse().map(id => byId.get(id).nome).join(' › ');
}

function name(code) { return byId.has(code) ? byId.get(code).nome : ''; }

function subjectTree(subjectName) {
  const root = SUBJECT_CODES[subjectName];
  return root ? [...withDescendants([root])].filter(code => code !== root) : [];
}

module.exports = { isValid, ancestors, mostSpecific, lessonCodes, withDescendants, searchLevels, levelOf, path, name, subjectTree, SUBJECT_CODES };
