const fs = require('node:fs');
const path = require('node:path');
const { cleanRow } = require('./ingles');

const GUIDE_FILES = [
  '2013 - Filhote de Gnu.md', '2014 - Calango Lumbrera.md',
  '2015 - Orlando Lagartixa.md', '2016 - Texugo Melívoro.md',
  '2017 - Canarinho Pistola.md', '2018 - Capivara Cética.md',
  '2019 - Esperança Equilibrista.md', '2020-21 - Jacaré Esmerado.md',
  '2022 - Ema Oblíqua e Dissimulada.md', '2023 - Vira-Lata Caramelo Descomplexado.md',
  '2024 - Saruê Malabarista.md', '2025 - Carcará Indômita.md'
];
const STOP_WORDS = new Set('a ao aos as com como da das de do dos e em entre essa esse esta este eu guia guias me no nos o os ou para por prova provas que qual quais se sobre sua um uma'.split(' '));
let guideChunks;

function normalize(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function termsFor(query) {
  return [...new Set(normalize(query).match(/[a-z0-9]{3,}/g) || [])]
    .filter(term => !STOP_WORDS.has(term)).slice(0, 12);
}

function score(text, terms) {
  const normalized = normalize(text);
  return terms.reduce((total, term) => total + (normalized.split(term).length - 1), 0);
}

function loadGuideChunks(rootDir = path.join(__dirname, '..')) {
  if (guideChunks && rootDir === path.join(__dirname, '..')) return guideChunks;
  const chunks = [];
  GUIDE_FILES.forEach(file => {
    const content = fs.readFileSync(path.join(rootDir, file), 'utf8');
    const title = file.replace(/\.md$/, '');
    const year = title.match(/^\d{4}(?:-\d{2})?/)?.[0];
    let page = null;
    let buffer = '';
    content.split('\n').forEach(line => {
      const marker = line.match(/<!-- Página (\d+) -->/);
      if (marker) page = Number(marker[1]);
      if (!line.trim() || marker) {
        if (buffer.trim().length >= 80) chunks.push({ type: 'guide', title, year, page, content: buffer.trim() });
        buffer = '';
      } else if (!line.startsWith('---') && !line.startsWith('source_pdf:') && !line.startsWith('conversion:') && !/^>\s*Conversão para Markdown/i.test(line)) {
        buffer += (buffer ? '\n' : '') + line;
      }
    });
    if (buffer.trim().length >= 80) chunks.push({ type: 'guide', title, year, page, content: buffer.trim() });
  });
  if (rootDir === path.join(__dirname, '..')) guideChunks = chunks;
  return chunks;
}

let examCache = null;
let examCacheAt = 0;

// Carrega todas as questões oficiais (em páginas de 1000), com cache por 10 min
// enquanto a função estiver quente. Antes só as primeiras 1000 eram consultadas.
async function loadExamQuestions(supabase) {
  if (examCache && Date.now() - examCacheAt < 600000) return examCache;
  const rows = [];
  for (let from = 0; from < 20000; from += 1000) {
    const { data, error } = await supabase.from('questions')
      .select('id, year, subject, topic, enunciado, opcoes, gabarito, explicacao')
      .eq('source', 'exam').order('id').range(from, from + 999);
    if (error) throw error;
    rows.push(...(data || []).map(cleanRow));
    if (!data || data.length < 1000) break;
  }
  examCache = rows;
  examCacheAt = Date.now();
  return rows;
}

async function searchExams(supabase, terms, options = {}) {
  const data = await loadExamQuestions(supabase);
  const subject = options.subject ? normalize(options.subject) : null;
  return data
    .filter(q => !subject || normalize(q.subject) === subject)
    .map(q => ({
      type: 'exam', title: `Prova CACD ${q.year || ''}`.trim(), year: q.year,
      questionId: q.id, subject: q.subject,
      content: examText(q),
      relevance: score([q.subject, q.topic, q.enunciado, q.explicacao].join(' '), terms) + (Number(q.year) || 0) / 100000
    })).filter(item => item.relevance >= 1).sort((a, b) => b.relevance - a.relevance).slice(0, options.limit || 4);
}

function searchGuides(query, rootDir, limit = 4) {
  const terms = termsFor(query);
  return loadGuideChunks(rootDir).map(item => ({ ...item, relevance: score(item.content, terms) }))
    .filter(item => item.relevance > 0).sort((a, b) => b.relevance - a.relevance).slice(0, limit);
}

// Texto para mostrar na tela: sem marcas de Markdown, números de página soltos,
// sublinhados de diagramação e quebras de linha no meio da frase.
function readableText(text) {
  const lines = String(text || '').replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, '').split('\n')
    .map(l => l.replace(/^\s{0,3}#{1,6}\s+/, '').replace(/^\s*>\s?/, '').replace(/\*\*|__|`/g, '')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/\\([*_#\[\]()>|-])/g, '$1').replace(/^\s*\|/, '').replace(/\|\s*$/, '').replace(/\s*\|\s*/g, ' · ').trim())
    .filter(l => l && !/^[\d\s._\-–—•·]+$/.test(l));
  let out = '';
  lines.forEach(l => {
    if (!out) { out = l; return; }
    const startsBlock = /^(QUESTÃO|PIOR NOTA|MELHOR NOTA|NOTA\b|[-•–]\s|\d+[.)]\s|[a-eA-E]\)\s)/.test(l);
    const endsSentence = /[.:!?…”"]$/.test(out);
    out += (startsBlock || (endsSentence && /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ"“]/.test(l))) ? '\n' + l : ' ' + l;
  });
  return out.replace(/[ \t]{2,}/g, ' ').trim();
}

function examText(q) {
  const opts = q.opcoes && typeof q.opcoes === 'object' ? q.opcoes : null;
  const keys = opts ? Object.keys(opts) : [];
  const trueFalse = keys.length === 2 && /^certo$/i.test(String(opts[keys[0]])) && /^errado$/i.test(String(opts[keys[1]]));
  const parts = [readableText(q.enunciado)];
  if (opts && !trueFalse) parts.push(keys.map(k => k.toUpperCase() + ') ' + readableText(opts[k])).join('\n'));
  if (q.gabarito) {
    const g = String(q.gabarito).toLowerCase();
    parts.push('Gabarito: ' + (opts && opts[g] != null ? (trueFalse ? opts[g] : g.toUpperCase()) : q.gabarito));
  }
  if (q.explicacao) parts.push(readableText(q.explicacao));
  return parts.filter(Boolean).join('\n\n');
}

// Remove códigos de aula (ex.: "M1A6 -") e marcas de parte, que não ajudam a busca.
function cleanFocus(text) {
  return String(text || '').replace(/\bM\d+A\d+\b\s*-?/gi, ' ').replace(/\bp\d+\b/gi, ' ').replace(/\s+/g, ' ').trim();
}

// Material de apoio para um foco de estudo: questões oficiais da mesma matéria
// e trechos dos Guias de Estudo dos aprovados.
async function materialFor(supabase, focus, rootDir) {
  const topic = cleanFocus(focus.topic);
  const terms = termsFor(topic || focus.subject);
  const [exams, guides] = await Promise.all([
    terms.length ? searchExams(supabase, terms, { subject: focus.subject, limit: 2 }) : Promise.resolve([]),
    Promise.resolve(searchGuides([focus.subject, topic].filter(Boolean).join(' '), rootDir, 2)),
  ]);
  return [...guides, ...exams].map(item => ({
    type: item.type, title: item.title, year: item.year || null, page: item.page || null,
    questionId: item.questionId || null, content: (item.type === 'guide' ? readableText(item.content) : item.content).slice(0, 2500),
  }));
}

async function searchWeb(query, fetchImpl = global.fetch) {
  if (!process.env.TAVILY_API_KEY || !fetchImpl) return [];
  const response = await fetchImpl('https://api.tavily.com/search', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ api_key: process.env.TAVILY_API_KEY, query, search_depth: 'advanced', max_results: 4, include_answer: false })
  });
  if (!response.ok) throw new Error(`Pesquisa web respondeu com status ${response.status}`);
  const payload = await response.json();
  return (payload.results || []).map(result => ({ type: 'web', title: result.title, url: result.url, content: result.content, relevance: result.score || 0 }));
}

function formatContext(sources, maxChars = 10000) {
  let remaining = maxChars;
  return sources.map((source, index) => {
    const label = source.type === 'exam' ? `PROVA OFICIAL — ${source.title}, questão ${source.questionId}`
      : source.type === 'guide' ? `GUIA DE APROVADOS — ${source.title}${source.page ? `, p. ${source.page}` : ''}`
        : `FONTE WEB — ${source.title} (${source.url})`;
    const content = source.content.slice(0, Math.max(0, remaining - label.length - 20));
    remaining -= content.length + label.length + 20;
    return remaining >= 0 && content ? `[Fonte ${index + 1}: ${label}]\n${content}` : '';
  }).filter(Boolean).join('\n\n');
}

async function retrieveKnowledge({ query, supabase, rootDir, fetchImpl }) {
  const terms = termsFor(query);
  const [exams, guides] = await Promise.all([searchExams(supabase, terms), Promise.resolve(searchGuides(query, rootDir))]);
  let web = [];
  if (exams.length + guides.length < 2) {
    try {
      web = await searchWeb(query, fetchImpl);
    } catch (error) {
      // Documentary results remain useful even when the optional web provider is unavailable.
      console.error('Baron web search error:', error);
    }
  }
  const sources = [...exams, ...guides, ...web];
  return { context: formatContext(sources), sources: sources.map(({ content, relevance, ...source }) => source) };
}

module.exports = { readableText, examText, cleanFocus, formatContext, loadGuideChunks, materialFor, retrieveKnowledge, searchExams, searchGuides, termsFor };
