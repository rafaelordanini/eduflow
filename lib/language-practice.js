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

// Critérios oficiais da banca (Edital nº 1/2026 do CACD, Cebraspe, Anexo IV).
// Espanhol e Francês: item 3.8 a 3.11. Inglês: itens 2.4 e 2.5.
// O Guia de Estudo 2024 (Saruê Malabarista, p. 15) conta que em 2024 as notas de
// fidelidade (FID/FTO) e de síntese (CSC) de Espanhol e Francês saíram em múltiplos de 5.
const CRITERIA = {
  versao: {
    ES: { total: 50, fto: 25, ftoStep: 5, cgpl: 25 },
    FR: { total: 50, fto: 25, ftoStep: 5, cgpl: 25 },
    EN: { total: 30, fto: 15, ftoStep: 0.5, cgpl: 15 }
  },
  resumo: {
    ES: { total: 50, csc: 25, cscStep: 5, cgpl: 25 },
    FR: { total: 50, csc: 25, cscStep: 5, cgpl: 25 }
  },
  redacao: {
    EN: { total: 70, a: 10, b: 10, c: 25, cgpl: 25, minLines: 65 }
  }
};

const { topicKeys, topicPromptList, studyFor } = require('./study-refs');

const ERROR_TYPES = ['sentido', 'gramatica', 'ortografia', 'acentuacao', 'vocabulario', 'regencia', 'portunhol', 'falso cognato', 'registro', 'pontuacao'];

function criteriaText(code, kind) {
  const c = CRITERIA[kind][code];
  if (kind === 'versao') {
    return `CRITÉRIOS DA BANCA (Edital CACD 2026, Anexo IV) para a versão do português para o ${LANGS[code].adj}, valendo ${c.total} pontos:
- FTO, fidelidade ao texto original, de 0 a ${c.fto} pontos${c.ftoStep === 5 ? ', em múltiplos de 5 (0, 5, 10, 15, 20 ou 25)' : ''}. Compare frase por frase com o texto em português: sentido preservado, nada acrescentado, nuances, tempo verbal, registro e tom do original. Mude de faixa só por perda real de sentido, não por escolhas de estilo aceitáveis.
- CGPL, correção gramatical e propriedade da linguagem = ${c.cgpl} − 0,5 × NE, em que NE é o número de erros de língua. O programa calcula; você só lista os erros.
- Omissões: 0,5 ponto por omissão do tipo 1 (substantivo comum, verbo ou texto pequeno que não prejudica a compreensão) e 1 ponto por omissão do tipo 2 (período, frase ou trecho que prejudica a compreensão).
- A banca avalia se a escolha de tradução é adequada ao original, e não só se a língua está correta. Uma frase gramaticalmente perfeita que muda o sentido é erro de tipo "sentido".`;
  }
  if (kind === 'resumo') {
    return `CRITÉRIOS DA BANCA (Edital CACD 2026, Anexo IV) para o resumo em ${LANGS[code].adj}, valendo ${c.total} pontos:
- CSC, capacidade de síntese e concisão, de 0 a ${c.csc} pontos, em múltiplos de 5. Confira se as ideias principais do texto original estão todas lá, na ordem lógica, sem detalhes acessórios, sem opinião do aluno e sem cópia de frases inteiras do original.
- CGPL = ${c.cgpl} − 0,5 × NE, em que NE é o número de erros de língua. O programa calcula; você só lista os erros.
- Ideia do original mal entendida ou deturpada é erro de tipo "sentido" (pesa na CSC, não no NE).`;
  }
  return `CRITÉRIOS DA BANCA (Edital CACD 2026, Anexo IV, item 2.4) para a redação em inglês, valendo ${c.total} pontos:
- A, apresentação e impressão geral do texto, legibilidade, estilo e coerência: 0 a ${c.a}.
- B, capacidade de argumentação (objetividade, sistematização, conteúdo e pertinência das informações): 0 a ${c.b}.
- C, capacidade de análise e reflexão: 0 a ${c.c}.
- CGPL = ${c.cgpl} − 0,5 × NE, em que NE é o número de erros de língua. O programa calcula; você só lista os erros.`;
}

function correctionPrompt({ code, kind, instruction, text, answer, reference }) {
  const lang = LANGS[code];
  const portunhol = code === 'ES' ? ' Marque cada caso de portunhol (palavra, construção ou regência levada do português) e cada falso cognato.' : '';
  const temas = topicPromptList(code);
  const temaRule = temas ? `\n- "tema" é o ponto de gramática do erro, para indicar o capítulo do manual. Use exatamente uma destas chaves: ${temas}. Use "" quando o erro for de vocabulário, falso cognato, registro, pontuação ou sentido sem regra gramatical por trás.` : '';
  const temaField = temas ? ', "tema": "chave da lista ou vazio"' : '';
  const ref = reference ? `\n\nPADRÃO DE RESPOSTA OFICIAL DA BANCA (trecho do Guia de Estudo; use como referência, aceite outras soluções corretas):\n${reference}` : '';
  const scoreFields = kind === 'versao'
    ? '"fto": número, "fto_justificativa": "uma ou duas frases", "omissoes": [{"trecho_original": "trecho do texto em português que o aluno não verteu", "tipo": 1 ou 2}], "modelo": "sua versão completa do texto"'
    : kind === 'resumo'
      ? '"csc": número, "csc_justificativa": "uma ou duas frases", "modelo": "um resumo modelo curto"'
      : '"a": número, "b": número, "c": número, "justificativa": "duas ou três frases sobre A, B e C"';
  return [
    { role: 'system', content: `Você é examinador do Cebraspe e corrige exercícios de ${lang.name} da 2ª fase do CACD exatamente como a banca.\n\n${criteriaText(code, kind)}\n\nRegras para a lista de erros:\n- Liste cada erro uma vez, na ordem em que aparece na resposta.\n- "trecho" é copiado EXATAMENTE como o aluno escreveu, letra por letra, e é o menor trecho que contém o erro (de preferência uma palavra ou expressão curta). Trechos não podem se sobrepor.\n- "correcao" é a forma certa que entra no lugar do trecho, pronta para substituí-lo no texto.\n- Se a correção alterar uma palavra vizinha (por exemplo, a contração a + el = al), inclua essa palavra no trecho, para que o texto corrigido fique certo.\n- "tipo" é um destes: ${ERROR_TYPES.join(', ')}. Use "sentido" para tradução infiel ao original (ou, no resumo, ideia deturpada); os outros tipos são erros de língua e contam no NE.\n- Não marque o que já está correto nem variantes aceitas. Em dúvida, não marque. Confira acentos e grafias antes de afirmar que algo está errado.${portunhol}\n- Explique em português, curto e gentil.${temaRule}\n\nResponda só com JSON válido, sem texto fora dele:\n{"erros": [{"trecho": "...", "correcao": "...", "tipo": "...", "explicacao": "uma linha em português com a regra, por exemplo: Em espanhol, atentar-se a é prestar atención a...", "exemplo": "uma frase curta e simples usando a forma certa na língua estrangeira", "original": "trecho correspondente do texto de partida (na versão, as palavras em português que o aluno verteu ali)"${temaField}}], ${scoreFields}, "revisar": ["1 ou 2 pontos de gramática ou de tradução para estudar"]}` },
    { role: 'user', content: `Exercício (${KIND_LABEL[kind]}): ${instruction}\n\nTexto de partida:\n${text}\n\nResposta do aluno:\n${answer}${ref}` }
  ];
}

function roundStep(value, step, max) {
  const n = Number(value);
  if (!isFinite(n)) return 0;
  return Math.max(0, Math.min(max, Math.round(n / step) * step));
}

// Acha cada erro no texto do aluno, na ordem, e descarta o que não está lá
// (o modelo às vezes inventa ou "corrige" para a mesma forma).
function alignErrors(answer, erros, code) {
  const temas = topicKeys(code);
  const lower = answer.toLowerCase();
  const found = [];
  let cursor = 0;
  (Array.isArray(erros) ? erros : []).forEach(e => {
    const trecho = String((e && e.trecho) || '').trim();
    const correcao = String((e && e.correcao) || '').trim();
    if (!trecho || normalize(trecho) === normalize(correcao)) return;
    let idx = answer.indexOf(trecho, cursor);
    if (idx < 0) idx = lower.indexOf(trecho.toLowerCase(), cursor);
    if (idx < 0) idx = answer.indexOf(trecho);
    if (idx < 0) idx = lower.indexOf(trecho.toLowerCase());
    if (idx < 0) return;
    const end = idx + trecho.length;
    if (found.some(f => idx < f.end && end > f.start)) return;
    const tipo = ERROR_TYPES.includes(normalize(e.tipo)) ? normalize(e.tipo) : 'gramatica';
    found.push({ start: idx, end, trecho: answer.slice(idx, end), correcao, tipo, explicacao: String(e.explicacao || '').trim(), exemplo: String(e.exemplo || '').trim().slice(0, 300), original: String(e.original || '').trim().slice(0, 300), tema: temas.includes(String(e.tema || '').trim()) ? String(e.tema).trim() : '' });
    cursor = end;
  });
  return found.sort((a, b) => a.start - b.start);
}

function segmentsOf(answer, errors) {
  const segs = [];
  let pos = 0;
  errors.forEach(e => {
    if (e.start > pos) segs.push({ t: answer.slice(pos, e.start) });
    segs.push({ t: e.trecho, certo: e.correcao, tipo: e.tipo });
    pos = e.end;
  });
  if (pos < answer.length) segs.push({ t: answer.slice(pos) });
  return segs;
}

function wordCount(text) {
  return (String(text || '').match(/\S+/g) || []).length;
}

// Nota na escala da banca, calculada aqui com as fórmulas do edital.
function gradeCorrection({ code, kind, size, answer, parsed }) {
  const c = CRITERIA[kind] && CRITERIA[kind][code];
  if (!c) throw new Error('Tipo de exercício sem critério da banca.');
  const errors = alignErrors(answer, parsed.erros, code);
  const ne = errors.filter(e => e.tipo !== 'sentido').length;
  const cgpl = Math.max(0, c.cgpl - 0.5 * ne);
  const grade = {
    language: code, kind, total: c.total, ne, cgpl, cgplMax: c.cgpl,
    errors: errors.map(e => ({ trecho: e.trecho, correcao: e.correcao, tipo: e.tipo, explicacao: e.explicacao, exemplo: e.exemplo, original: e.original, tema: e.tema || '', estudo: studyFor(code, e.tema) })),
    segments: segmentsOf(answer, errors),
    corrected: segmentsOf(answer, errors).map(s => s.certo != null ? s.certo : s.t).join(''),
    revisar: (Array.isArray(parsed.revisar) ? parsed.revisar : []).map(String).slice(0, 3),
    modelo: String(parsed.modelo || '').trim()
  };
  if (kind === 'versao') {
    const omissoes = (Array.isArray(parsed.omissoes) ? parsed.omissoes : [])
      .filter(o => o && String(o.trecho_original || '').trim())
      .map(o => ({ trecho: String(o.trecho_original).trim(), tipo: Number(o.tipo) === 2 ? 2 : 1 }));
    const no1 = omissoes.filter(o => o.tipo === 1).length;
    const no2 = omissoes.filter(o => o.tipo === 2).length;
    grade.fto = roundStep(parsed.fto, c.ftoStep, c.fto);
    grade.ftoMax = c.fto;
    grade.ftoNote = String(parsed.fto_justificativa || '').trim();
    grade.omissoes = omissoes;
    grade.omissionPenalty = 0.5 * no1 + no2;
    grade.score = Math.max(0, grade.fto + cgpl - grade.omissionPenalty);
  } else if (kind === 'resumo') {
    grade.csc = roundStep(parsed.csc, c.cscStep, c.csc);
    grade.cscMax = c.csc;
    grade.cscNote = String(parsed.csc_justificativa || '').trim();
    grade.score = Math.max(0, grade.csc + cgpl);
  } else {
    grade.a = roundStep(parsed.a, 0.5, c.a); grade.aMax = c.a;
    grade.b = roundStep(parsed.b, 0.5, c.b); grade.bMax = c.b;
    grade.c = roundStep(parsed.c, 0.5, c.c); grade.cMax = c.c;
    grade.abcNote = String(parsed.justificativa || '').trim();
    // PTL: 1 ponto por linha abaixo de 65. Sem a folha, estimamos ~11 palavras por linha,
    // e só na redação completa (o treino de um parágrafo não tem mínimo de linhas).
    grade.ptl = 0;
    if (size === 'prova') {
      const lines = Math.ceil(wordCount(answer) / 11);
      grade.linesEstimate = lines;
      grade.ptl = Math.max(0, c.minLines - lines);
    }
    grade.score = Math.max(0, grade.a + grade.b + grade.c + cgpl - grade.ptl);
  }
  grade.score = Math.round(grade.score * 100) / 100;
  return grade;
}

const TYPE_LABEL = {
  sentido: 'sentido', gramatica: 'gramática', ortografia: 'ortografia', acentuacao: 'acentuação', vocabulario: 'vocabulário',
  regencia: 'regência', portunhol: 'portunhol', 'falso cognato': 'falso cognato', registro: 'registro', pontuacao: 'pontuação'
};

// Caderno de correções: cada erro vira uma entrada do aluno; o mesmo erro
// com a mesma correção soma uma vez a mais em vez de repetir a linha.
function glossaryKey(text) {
  return normalize(text).replace(/\s+/g, ' ').replace(/^[\s"'“”«».,;:!?¿¡()-]+|[\s"'“”«».,;:!?¿¡()-]+$/g, '');
}

function glossaryEntries(grade, source) {
  const seen = new Set();
  return (grade.errors || []).map(e => ({
    language: grade.language,
    original: e.original || null,
    wrong: e.trecho.slice(0, 300),
    correct: e.correcao.slice(0, 300),
    note: (e.explicacao || '').slice(0, 500) || null,
    example: (e.exemplo || '').slice(0, 300) || null,
    error_type: e.tipo,
    topic: e.tema || null,
    source: source ? String(source).slice(0, 200) : null,
    wrong_key: glossaryKey(e.trecho),
    correct_key: glossaryKey(e.correcao)
  })).filter(e => {
    const k = e.wrong_key + '|' + e.correct_key;
    if (!e.wrong_key || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// A coluna topic entra numa migração própria; até lá o caderno salva sem ela.
let topicColumn = true;
function isMissingTopic(err) { return /topic/i.test(String((err && (err.message || err.details)) || '')); }
function stripTopic(r) { const c = Object.assign({}, r); delete c.topic; return c; }
function withTopic(obj, topic) { return topicColumn ? Object.assign({ topic: topic || null }, obj) : obj; }

async function saveGlossary(supabase, userId, grade, source) {
  const entries = glossaryEntries(grade, source);
  if (!entries.length) return 0;
  const now = new Date().toISOString();
  const { data: existing, error } = await supabase.from('language_glossary')
    .select('id, wrong_key, correct_key, times')
    .eq('user_id', userId).eq('language', grade.language)
    .in('wrong_key', entries.map(e => e.wrong_key));
  if (error) throw error;
  const byKey = new Map((existing || []).map(r => [r.wrong_key + '|' + r.correct_key, r]));
  const fresh = [];
  for (const e of entries) {
    const old = byKey.get(e.wrong_key + '|' + e.correct_key);
    if (old) {
      const { error: upErr } = await supabase.from('language_glossary')
        .update(withTopic({ times: (old.times || 1) + 1, last_seen: now, note: e.note, example: e.example, original: e.original, source: e.source }, e.topic))
        .eq('id', old.id);
      if (upErr && isMissingTopic(upErr)) {
        topicColumn = false;
        const retry = await supabase.from('language_glossary')
          .update({ times: (old.times || 1) + 1, last_seen: now, note: e.note, example: e.example, original: e.original, source: e.source })
          .eq('id', old.id);
        if (retry.error) throw retry.error;
      } else if (upErr) throw upErr;
    } else {
      fresh.push(Object.assign({ user_id: userId, times: 1, first_seen: now, last_seen: now }, e));
    }
  }
  if (fresh.length) {
    let { error: insErr } = await supabase.from('language_glossary').insert(fresh.map(r => topicColumn ? r : stripTopic(r)));
    if (insErr && isMissingTopic(insErr)) {
      topicColumn = false;
      ({ error: insErr } = await supabase.from('language_glossary').insert(fresh.map(stripTopic)));
    }
    if (insErr) throw insErr;
  }
  return entries.length;
}

function fmtN(n) { return String(Math.round(n * 100) / 100).replace('.', ','); }

// Texto da correção para o histórico do Barão (e para quem não tem o app novo)
function gradeToText(g) {
  const parts = [`**Nota na escala da banca:** ${fmtN(g.score)}/${g.total}`];
  if (g.kind === 'versao') parts.push(`FTO ${fmtN(g.fto)}/${g.ftoMax} · CGPL ${fmtN(g.cgpl)}/${g.cgplMax} (NE ${g.ne}) · omissões −${fmtN(g.omissionPenalty)}`);
  if (g.kind === 'resumo') parts.push(`CSC ${fmtN(g.csc)}/${g.cscMax} · CGPL ${fmtN(g.cgpl)}/${g.cgplMax} (NE ${g.ne})`);
  if (g.kind === 'redacao') parts.push(`A ${fmtN(g.a)}/${g.aMax} · B ${fmtN(g.b)}/${g.bMax} · C ${fmtN(g.c)}/${g.cMax} · CGPL ${fmtN(g.cgpl)}/${g.cgplMax} (NE ${g.ne})${g.ptl ? ' · PTL −' + fmtN(g.ptl) : ''}`);
  parts.push('**Versão corrigida:** ' + g.corrected);
  if (g.errors.length) parts.push('**Erros:**\n' + g.errors.map(e => `- "${e.trecho}" → "${e.correcao}" (${TYPE_LABEL[e.tipo] || e.tipo}): ${e.explicacao}${e.estudo ? ` Estude: ${e.estudo.book}, ${e.estudo.ref}.` : ''}`).join('\n'));
  if (g.revisar.length) parts.push('**O que revisar:** ' + g.revisar.join('; '));
  return parts.join('\n');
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
  LANGS, KIND_LABEL, EXAM_SOURCES, CRITERIA, languageOfSubject, levelFor, specFor, exercisePrompt, correctionPrompt,
  alignErrors, gradeCorrection, gradeToText, glossaryEntries, glossaryKey, saveGlossary,
  examSourcesFor, readExamWindow, examExtractPrompt, isVerbatim, parseJson, cleanCorrection, PRACTICE_TAG
};

// ── Histórico dos treinos ───────────────────────────────────────────
// Guarda cada tentativa corrigida. Se a tabela ainda não existe, não quebra a correção.
async function saveAttempt(supabase, userId, a) {
  const row = {
    user_id: userId, language: a.language, kind: a.kind, size: a.size || null,
    title: a.title ? String(a.title).slice(0, 300) : null,
    instruction: a.instruction ? String(a.instruction).slice(0, 2000) : null,
    source_text: a.text ? String(a.text).slice(0, 9000) : null,
    reference: a.reference ? String(a.reference).slice(0, 6000) : null,
    origem: a.origem ? String(a.origem).slice(0, 12) : null,
    fonte: a.fonte ? String(a.fonte).slice(0, 300) : null,
    answer: String(a.answer || '').slice(0, 12000),
    grade: a.grade || null,
    score: a.grade ? a.grade.score : null,
    total: a.grade ? a.grade.total : null,
    redo_of: Number.isInteger(a.redoOf) && a.redoOf > 0 ? a.redoOf : null
  };
  if (row.redo_of) {
    const { data: prev } = await supabase.from('language_attempts').select('id').eq('id', row.redo_of).eq('user_id', userId).maybeSingle();
    if (!prev) row.redo_of = null;
  }
  const { data, error } = await supabase.from('language_attempts').insert(row).select('id').single();
  if (error) throw error;
  return data.id;
}

module.exports.saveAttempt = saveAttempt;
