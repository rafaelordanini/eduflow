// Treinamento de dissertativa (2ª fase do CACD), matéria a matéria.
// História do Brasil, Geografia, Política Internacional, Economia e Direito: questões das provas do Cespe/Cebraspe (2013 a 2018, 2024 e 2025), tiradas
// dos Guias de Estudo dos aprovados, com o padrão de resposta da banca (quando
// o guia traz) e a resposta que tirou a maior nota no guia.
const fs = require('fs');
const path = require('path');

const SUBJECTS = {
  HB: {
    name: 'História do Brasil',
    file: 'historia-do-brasil.json',
    refs: 'historiografia',
    match: n => /hist[oó]ria do brasil/i.test(String(n || ''))
  },
  GEO: {
    name: 'Geografia',
    file: 'geografia.json',
    refs: 'autores e conceitos da geografia',
    match: n => /^geografia$/i.test(String(n || '').trim())
  },
  PI: {
    name: 'Política Internacional',
    file: 'politica-internacional.json',
    refs: 'autores, documentos e discursos da política externa',
    match: n => /pol[ií]tica internacional/i.test(String(n || ''))
  },
  ECO: {
    name: 'Economia',
    file: 'economia.json',
    refs: 'autores, modelos e dados econômicos',
    match: n => /^economia$/i.test(String(n || '').trim())
  },
  PT: {
    name: 'Português',
    file: 'portugues.json',
    refs: 'repertório (autores, obras e exemplos)',
    match: n => /^portugu[eê]s$/i.test(String(n || '').trim())
  },
  DIR: {
    name: 'Direito',
    file: 'direito.json',
    refs: 'normas, jurisprudência e doutrina',
    // A prova de Direito cobre o direito interno e o internacional
    match: n => /^direito( intern[oa]| internacional)?$/i.test(String(n || '').trim())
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
    id: q.id, ano: q.ano, numero: q.numero, linhas: q.linhas, valor: q.valor, tipo: q.tipo || null,
    tema: q.tema || firstCommand(q.enunciado), quesitos: q.quesitos.length, linhasOriginal: q.linhas_original || q.linhas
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
  return { id: q.id, ano: q.ano, numero: q.numero, tipo: q.tipo || null, tema: q.tema || '', linhas: q.linhas, linhasMin: q.linhas_min || null, linhasOriginal: q.linhas_original || q.linhas, valor: q.valor, cgpl: q.cgpl || null, enunciado: q.enunciado, quesitos: q.quesitos, quesitosFonte: q.quesitos_fonte || 'banca' };
}
function fullQuestion(code, id) { return questionsOf(code).find(x => x.id === id) || null; }

// Régua de História do Brasil. A parte da banca vem do Edital CACD 2026,
// Anexo IV, itens 3.3 a 3.5; a parte de estilo vem dos padrões de resposta e
// dos comentários dos aprovados nos Guias de Estudo.
const COMUM = (nome, valor) => `COMO A BANCA CORRIGE ${nome.toUpperCase()} (Edital CACD 2026, Anexo IV, item 3):
- A prova tem duas questões de até 60 linhas (30 pontos cada) e duas de até 40 linhas (20 pontos cada). Esta questão vale ${valor} pontos.
- A nota é só de domínio do conteúdo: soma dos quesitos. Não há desconto separado por erro de português, mas um texto confuso não demonstra domínio.
- O que passar do número máximo de linhas é desconsiderado. Fuga ao tema ou texto ausente valem zero.
- Desde 2024, os quesitos e seus valores vêm no próprio enunciado. Nas provas do Cespe até 2018, a avaliação trazia os aspectos do tema com pontos para cada um; a banca avisa que a avaliação é comparativa: pesa a capacidade de sustentar uma tese com qualidade intelectual, acadêmica e formal.`;
const RUBRIC = {
  HB: valor => `${COMUM('História do Brasil', valor)}

O QUE DÁ NOTA ALTA EM HISTÓRIA DO BRASIL (padrões de resposta e respostas nota máxima dos Guias de Estudo):
- Cobrir todos os quesitos, na ordem do enunciado, cada um de forma explícita e reconhecível pelo corretor.
- Precisão factual: datas, nomes, leis, tratados e números certos. Um erro factual num quesito tira pontos desse quesito.
- Contextualização: situar o tema no seu tempo (política interna, economia, cenário internacional) antes de detalhar.
- Análise e argumentação: explicar causas, consequências, continuidades e rupturas, e não só enumerar fatos. Uma tese clara que costura o texto.
- Historiografia: citar autores e interpretações quando ajudam a explicar (por exemplo, Amado Cervo e Clodoaldo Bueno, Boris Fausto, Gerson Moura, José Murilo de Carvalho, Angela de Castro Gomes). É um diferencial, não substitui o conteúdo do quesito.
- Política externa: o CACD valoriza ligar o tema às relações exteriores do Brasil sempre que o enunciado permite.`,
  GEO: valor => `${COMUM('Geografia', valor)}

O QUE DÁ NOTA ALTA EM GEOGRAFIA (padrões de resposta e respostas nota máxima dos Guias de Estudo):
- Cobrir todos os quesitos, na ordem do enunciado, cada um de forma explícita.
- Dominar os conceitos da disciplina e defini-los com precisão: espaço, território, região, lugar, paisagem, escala, rede, fluxos e fixos, risco e vulnerabilidade.
- Trabalhar com escalas (local, regional, nacional, global) e relacionar sociedade e natureza, sem descrever só o meio físico.
- Dados e exemplos concretos e corretos: números, regiões, biomas, cidades, políticas públicas e leis (por exemplo, Código Florestal, PNRS, PNMC).
- Pensamento geográfico: citar autores quando ajudam a explicar (Milton Santos, Bertha Becker, Roberto Lobato Corrêa, Ratzel, La Blache, Harvey, Yves Lacoste). É um diferencial, não substitui o conteúdo.
- Ligar o tema ao Brasil e à sua inserção internacional sempre que o enunciado permite.`,
  PI: valor => `${COMUM('Política Internacional', valor)}

O QUE DÁ NOTA ALTA EM POLÍTICA INTERNACIONAL (padrões de resposta e respostas nota máxima dos Guias de Estudo):
- Cobrir todos os quesitos, na ordem do enunciado, cada um de forma explícita.
- Precisão factual: datas, cúpulas, tratados, resoluções, nomes de chanceleres e presidentes, números de votações e de membros. Um erro factual num quesito tira pontos desse quesito.
- Perspectiva da política externa brasileira: princípios do art. 4.º da Constituição, tradição diplomática (universalismo, multilateralismo, autonomia, solução pacífica), posições oficiais recentes e discursos.
- Contexto histórico e sistêmico: situar o tema na ordem internacional do período e explicar interesses e posições dos principais atores.
- Análise: avaliar resultados, limites e desafios, e não só narrar. Uma tese clara que costura o texto.
- Referências: autores de relações internacionais e de política externa (Amado Cervo, Celso Lafer, Rubens Ricupero, Letícia Pinheiro, Keohane, Waltz) e documentos oficiais quando ajudam. É um diferencial.`,
  ECO: valor => `${COMUM('Economia', valor)}

O QUE DÁ NOTA ALTA EM ECONOMIA (padrões de resposta e respostas nota máxima dos Guias de Estudo):
- Cobrir todos os quesitos, na ordem do enunciado. Quando o comando pede um conceito, definir com precisão; quando pede uma fórmula ou um modelo, apresentá-lo e explicar cada variável.
- Rigor teórico: usar o modelo certo (oferta e demanda, elasticidades, IS-LM-BP, Mundell-Fleming, teoria quantitativa, Cournot, Stackelberg, vantagens comparativas) e tirar dele as conclusões corretas.
- Mecanismos causais explícitos: explicar o canal de transmissão (por que uma variável afeta a outra), não só afirmar o resultado.
- História econômica: datas, planos, governos, ministros e indicadores corretos (por exemplo, PAEG, II PND, Cruzado, Real).
- Ligar a teoria ao caso brasileiro e ao contexto internacional quando o enunciado permite.
- Referências: autores e obras (Furtado, Abreu, Giambiagi, Bresser-Pereira, Mankiw, Krugman) quando ajudam. É um diferencial.`,
  DIR: valor => `${COMUM('Direito', valor)}

O QUE DÁ NOTA ALTA EM DIREITO (padrões de resposta e respostas nota máxima dos Guias de Estudo):
- Cobrir todos os quesitos, na ordem do enunciado, cada um de forma explícita.
- Fundamento normativo preciso: citar o dispositivo certo (artigo da Constituição, da Carta da ONU, da Convenção de Viena sobre o Direito dos Tratados, do Estatuto da CIJ, de leis brasileiras) e explicar seu conteúdo.
- Jurisprudência e prática: casos da CIJ, da Corte Interamericana, súmulas e decisões do STF, pareceres e trabalhos da Comissão de Direito Internacional, quando pertinentes.
- Doutrina: conceitos e correntes (voluntarismo e objetivismo, monismo e dualismo) e autores (Cançado Trindade, Rezek, Mazzuoli, Celso de Mello, Shaw) quando ajudam. É um diferencial.
- Em situação hipotética, responder o que se pergunta com conclusão clara, aplicando as normas aos fatos do caso.
- Precisão técnica: termos jurídicos usados no sentido correto. Um erro de norma ou de conceito num quesito tira pontos desse quesito.`
};

// Português: a redação (70 pontos, 65 a 70 linhas) e o resumo (30 pontos, até 30 linhas)
// têm nota de conteúdo e nota de correção gramatical e propriedade da linguagem (CGPL),
// que cai meio ponto por erro. O Guia de Estudo 2025 mostra a conta numa redação:
// "45 pontos de conteúdo; 5 marcações de erros; 22,5 de CGPL" (nota 67,5).
function ptCorrectionPrompt({ question, answer, manuscrita }) {
  const q = question;
  const red = q.tipo === 'redacao';
  const quesitos = q.quesitos.map((x, i) => `${i + 1}. ${x.texto} (vale até ${String(x.max).replace('.', ',')} pontos)`).join('\n');
  const conteudo = q.quesitos.reduce((a, b) => a + b.max, 0);
  const regra = red
    ? `REDAÇÃO DE LÍNGUA PORTUGUESA DO CACD (Edital 2026): vale 70 pontos, com 65 a 70 linhas.
- Conteúdo, até ${conteudo} pontos, nos quesitos abaixo. A banca avalia a apresentação, a impressão geral do texto, a coerência e o estilo, a capacidade de argumentação (objetividade, sistematização, conteúdo e pertinência das informações), a análise e a reflexão. Não há tese certa ou errada: vale a solidez com que ela é sustentada.
- CGPL, correção gramatical e propriedade da linguagem, até ${q.cgpl} pontos: o programa desconta 0,5 ponto por erro de língua que você listar.
- Faltar linhas tira 1 ponto por linha abaixo de 65; o programa calcula. Fuga ao tema vale zero no texto inteiro, inclusive na CGPL: nesse caso responda "fuga_ao_tema": true.`
    : `RESUMO DE LÍNGUA PORTUGUESA DO CACD (Edital 2026): vale 30 pontos, com até 30 linhas.
- Conteúdo, até ${conteudo} pontos, nos quesitos abaixo. O padrão da banca de 2024 diz que o resumo não é um corte de ideias do texto: é uma reestruturação textual que sintetiza as ideias principais, com coesão e coerência, sem enumerar tópicos, sem copiar frases inteiras e sem opinião de quem resume.
- CGPL, até ${q.cgpl} pontos: o programa desconta 0,5 ponto por erro de língua que você listar.
- Texto que não resume o texto dado vale zero no texto inteiro, inclusive na CGPL: nesse caso responda "fuga_ao_tema": true.`;
  const padrao = q.padrao ? `\n\nPADRÃO DE RESPOSTA DA BANCA (do Guia de Estudo):\n${q.padrao.slice(0, 6000)}` : '';
  const ref = q.melhor && q.melhor.texto
    ? `\n\nTEXTO DE REFERÊNCIA DO GUIA DE ESTUDO (tirou ${String(q.melhor.nota).replace('.', ',')} de ${q.melhor.nota_de || q.valor} na correção oficial; é a régua de comparação, não um gabarito):\n${q.melhor.texto.slice(0, 7000)}`
    : '';
  return [
    { role: 'system', content: `Você é examinador do Cebraspe e corrige a prova de Língua Portuguesa do CACD exatamente como a banca.\n\n${regra}\n\nCOMO CORRIGIR:\n- Dê uma nota a cada quesito de conteúdo, de 0 até o valor máximo dele, em passos de 0,25. A banca é exigente: nota máxima exige o quesito pleno; um texto correto mas comum fica, em geral, entre 60% e 85% do valor.\n- Se o comentário aponta algo que faltou ou que podia ser melhor, desconte por isso. Use o texto de referência, com a nota que ele tirou, como régua. Antes de dizer que algo faltou, procure no texto inteiro; nunca diga que o candidato não tratou algo que está no texto.\n- Liste cada erro de língua uma vez: ortografia, acentuação, concordância, regência, crase, pontuação que prejudica o sentido, colocação pronominal, emprego de tempos e modos, vocabulário impróprio, falha de coesão ou de paralelismo. "trecho" é copiado exatamente como o candidato escreveu, o menor trecho que contém o erro. Não marque variantes aceitas nem escolhas de estilo. Em dúvida, não marque.${manuscrita ? '\n- O texto foi lido de uma folha escrita à mão. "[ilegível]" é palavra que a leitura não pegou: não conte como erro.' : ''}\n- ${red ? 'Sugira repertório que caberia (autores, obras, conceitos e exemplos reais que você conhece bem, com os dados certos).' : 'No resumo não se acrescenta nada de fora do texto: devolva a lista de repertório vazia, e não cobre o nome do autor nem o título da obra.'}\n- Escreva em português, de forma direta e gentil.\n\nResponda só com JSON válido, sem texto fora dele:\n{"fuga_ao_tema": false, "quesitos": [{"numero": 1, "nota": número, "comentario": "..."}], "erros_lingua": [{"trecho": "como o candidato escreveu", "correcao": "o certo", "regra": "a regra em poucas palavras"}], "pontos_fortes": ["..."], "melhorar": ["1 a 3 sugestões concretas"], "historiografia": ["Autor, obra ou exemplo: como usaria"], "comentario_geral": "duas ou três frases"}` },
    { role: 'user', content: `${red ? 'REDAÇÃO' : 'RESUMO'} (CACD ${q.ano}):\n${q.enunciado}\n\nQUESITOS DE CONTEÚDO:\n${quesitos}${padrao}${ref}\n\nTEXTO DO CANDIDATO (cerca de ${wordCount(answer)} palavras):\n${answer}` }
  ];
}

function correctionPrompt({ code, question, answer, manuscrita = false }) {
  if (question.cgpl) return ptCorrectionPrompt({ question, answer, manuscrita });
  const q = question;
  const quesitos = q.quesitos.map((x, i) => `${i + 1}. ${x.texto} (vale até ${String(x.max).replace('.', ',')} pontos)`).join('\n');
  const origem = q.quesitos_fonte === 'comando'
    ? '\n(A banca daquele ano não publicou os quesitos. Estes foram montados a partir do comando da questão: use-os para organizar a nota, mas avalie o domínio do tema como um todo e não tire pontos de algo que o comando não pediu.)'
    : '';
  const padrao = q.padrao ? `\n\nPADRÃO DE RESPOSTA OFICIAL DA BANCA (copiado do Guia de Estudo; use como referência do que a banca esperava, aceite outras formulações corretas):\n${q.padrao.slice(0, 9000)}` : '';
  const ref = q.melhor && q.melhor.texto
    ? `\n\nRESPOSTA DE REFERÊNCIA DO GUIA DE ESTUDO (tirou ${String(q.melhor.nota).replace('.', ',')} de ${q.valor} na correção oficial, com cerca de ${wordCount(q.melhor.texto)} palavras; é a régua de comparação, não um gabarito):\n${q.melhor.texto.slice(0, 7000)}`
    : '';
  return [
    { role: 'system', content: `Você é examinador do Cebraspe e corrige a prova discursiva de ${SUBJECTS[code].name} do CACD exatamente como a banca.\n\n${RUBRIC[code](q.valor)}\n\nCOMO CORRIGIR:\n- Dê uma nota a cada quesito, de 0 até o valor máximo dele, em passos de 0,25.
- A banca é exigente: a nota máxima num quesito é rara e exige o quesito completo, correto, desenvolvido com profundidade e com análise, não só narrado. Cobrir o assunto de forma correta mas resumida fica, em geral, entre 60% e 85% do valor do quesito.
- Se o seu comentário aponta qualquer coisa que faltou, que podia ser mais desenvolvida ou que está imprecisa, desconte por isso. Comentário com ressalva e nota máxima no mesmo quesito é contradição.
- A avaliação é comparativa. Use a resposta de referência do Guia de Estudo, com a nota que ela tirou, como régua: uma resposta com bem menos fatos, menos contexto ou menos análise do que ela não pode tirar nota igual ou maior.
- Linhas não usadas não tiram ponto por si, mas texto curto costuma deixar quesitos rasos: considere isso no desenvolvimento.\n- Antes de dizer que algo faltou, procure no texto inteiro: o aluno pode ter tratado o ponto em outro parágrafo, e o que está lá conta para o quesito. Nunca diga que ele não citou algo que aparece na resposta.\n- Em cada quesito, diga em uma ou duas frases o que o aluno acertou e o que faltou ou está errado. Cite o trecho do aluno quando ajudar.\n- Liste só os erros factuais de verdade: uma data, um nome, uma lei, um número, um conceito ou uma sequência que está errada. Não liste o que está certo, nem uma questão de redação ou de ênfase, nem algo que faltou (isso vai no quesito). Em dúvida, não marque. Se não houver erro, devolva a lista vazia. Na correção do erro, diga só o fato certo, curto, sem acrescentar outros fatos de que você não tenha certeza. Um trecho que você marcou como erro não pode ser elogiado no comentário do quesito.\n- Sugira ${SUBJECTS[code].refs || 'referências'} que caberiam no texto, só autores, obras, normas ou casos reais que você conhece bem, com o tribunal, o ano e o nome certos; em dúvida sobre um dado, deixe-o de fora.\n- Escreva em português, de forma direta e gentil.\n\nResponda só com JSON válido, sem texto fora dele:\n{"quesitos": [{"numero": 1, "nota": número, "comentario": "..."}], "erros_factuais": [{"trecho": "como o aluno escreveu", "correcao": "o certo"}], "pontos_fortes": ["..."], "melhorar": ["1 a 3 sugestões concretas para a próxima resposta"], "historiografia": ["Autor, obra, norma ou caso: como usaria"], "comentario_geral": "duas ou três frases"}` },
    { role: 'user', content: `QUESTÃO (CACD ${q.ano}, questão ${q.numero}, até ${q.linhas} linhas, ${q.valor} pontos):\n${q.enunciado}\n\nQUESITOS E VALORES:\n${quesitos}${origem}${padrao}${ref}\n\nRESPOSTA DO ALUNO (cerca de ${wordCount(answer)} palavras)${manuscrita ? ' (escrita à mão e transcrita da folha; "[ilegível]" é palavra que a leitura não pegou, não é erro do aluno)' : ''}:\n${answer}` }
  ];
}

// Leitura da folha de resposta escrita à mão (fotos ou PDF digitalizado).
// O modelo devolve linha a linha, como na folha, para a contagem de linhas
// sair exata e o que passar do limite poder ser desconsiderado, como na prova.
function ocrPrompt({ question, images }) {
  const content = [{
    type: 'text',
    text: `Estas são fotos ou páginas digitalizadas de uma folha de resposta da prova discursiva do CACD, escrita à mão em português. A folha tem linhas numeradas de 1 a ${question.linhas}.

Transcreva exatamente o que o candidato escreveu, linha por linha, na ordem das linhas numeradas.
- Uma entrada da lista por linha escrita da folha. Não junte nem divida linhas.
- Comece a entrada com "§ " quando a linha abrir um parágrafo (recuo no início).
- Palavra cortada no fim da linha com hífen: deixe o hífen na linha, como está.
- Não corrija nada: mantenha erros de grafia, de data e de nome como o candidato escreveu.
- Palavra que você não consegue ler: escreva [ilegível].
- Ignore os números das linhas, o cabeçalho, os avisos impressos e rasuras riscadas.
- Linhas em branco no fim não entram.

Responda só com JSON válido: {"linhas": ["texto da linha 1", "texto da linha 2", ...], "observacao": ""}
Em "observacao", escreva uma frase para o candidato só se algo atrapalhou a leitura (foto torta, borrão, página faltando). Caso contrário, deixe vazio. Não comente linhas em branco.`
  }];
  for (const url of images) content.push({ type: 'image_url', image_url: { url } });
  return [{ role: 'user', content }];
}
function parseOcr(parsed) {
  const raw = parsed && Array.isArray(parsed.linhas) ? parsed.linhas : [];
  const linhas = raw.map(x => String(x == null ? '' : x).replace(/\s+/g, ' ').trim());
  while (linhas.length && !linhas[linhas.length - 1]) linhas.pop();
  return { linhas, observacao: String((parsed && parsed.observacao) || '').trim().slice(0, 300) };
}
// Junta as linhas da folha em texto corrido (parágrafos pelo "§", hífen de fim de linha).
function linesToText(linhas) {
  let txt = '';
  for (const raw of linhas) {
    const l = String(raw || '').trim();
    if (!l) continue;
    const para = /^§\s*/.test(l), body = l.replace(/^§\s*/, '');
    if (!txt) { txt = body; continue; }
    if (para) { txt += '\n' + body; continue; }
    if (/[A-Za-zÀ-ú]-$/.test(txt)) txt = txt.slice(0, -1) + body; else txt += ' ' + body;
  }
  return txt.trim();
}

// Linhas estimadas: os aprovados escrevem em média 12 palavras por linha à mão.
const WORDS_PER_LINE = 12;
function wordCount(t) { return (String(t || '').trim().match(/\S+/g) || []).length; }
function estimateLines(t) { return Math.ceil(wordCount(t) / WORDS_PER_LINE); }

function roundQuarter(v) { return Math.round(v * 4) / 4; }

function gradeCorrection({ question, answer, parsed, linhasFolha }) {
  if (!parsed || !Array.isArray(parsed.quesitos)) throw new Error('correção sem quesitos');
  const byNum = {};
  parsed.quesitos.forEach((x, i) => { const n = parseInt(x.numero, 10) || i + 1; byNum[n] = x; });
  const quesitos = question.quesitos.map((qq, i) => {
    const got = byNum[i + 1] || {};
    const raw = Number(String(got.nota).replace(',', '.'));
    const nota = Number.isFinite(raw) ? Math.min(qq.max, Math.max(0, roundQuarter(raw))) : 0;
    return { numero: i + 1, texto: qq.texto, max: qq.max, nota, comentario: String(got.comentario || '').trim() };
  });
  const lines = Number.isInteger(linhasFolha) && linhasFolha > 0 ? linhasFolha : estimateLines(answer);
  let total = Math.round(quesitos.reduce((a, b) => a + b.nota, 0) * 100) / 100;
  // Português: CGPL = máximo − 0,5 × NE; na redação, 1 ponto a menos por linha abaixo de 65
  let lingua = null;
  if (question.cgpl) {
    const erros = (Array.isArray(parsed.erros_lingua) ? parsed.erros_lingua : [])
      .filter(e => e && e.trecho && e.correcao && String(answer).includes(String(e.trecho).trim()))
      .map(e => ({ trecho: String(e.trecho).trim(), correcao: String(e.correcao).trim(), regra: String(e.regra || '').trim() }));
    // Todos os erros contam no desconto; a lista que aparece na tela mostra só os 40 primeiros.
    const ne = erros.length;
    // Fuga ao tema, ou conteúdo zerado, zera o texto inteiro, sem os pontos de língua (Edital 2026).
    const fuga = parsed.fuga_ao_tema === true || String(parsed.fuga_ao_tema).toLowerCase() === 'true';
    const conteudo = fuga ? 0 : total;
    const zerado = conteudo <= 0;
    if (fuga) quesitos.forEach(x => { x.nota = 0; });
    const cgpl = zerado ? 0 : Math.max(0, question.cgpl - 0.5 * ne);
    const ptl = zerado ? 0 : (question.linhas_min ? Math.max(0, question.linhas_min - lines) : 0);
    total = zerado ? 0 : Math.max(0, Math.round((conteudo + cgpl - ptl) * 100) / 100);
    lingua = { conteudo, conteudoMax: question.quesitos.reduce((a, b) => a + b.max, 0), cgpl, cgplMax: question.cgpl, ne, erros: erros.slice(0, 40), ptl, linhasMin: question.linhas_min || null, zerado, fuga };
  }
  const list = v => (Array.isArray(v) ? v : []).map(x => String(x || '').trim()).filter(Boolean).slice(0, 6);
  return {
    total, valor: question.valor, linhasEstimadas: lines, linhasContadas: Number.isInteger(linhasFolha) && linhasFolha > 0, linhasMax: question.linhas,
    passouLimite: lines > question.linhas,
    quesitos, lingua,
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
  const lines = [`Nota: ${fmt(g.total)} de ${fmt(g.valor)} (CACD ${q.ano}, ${q.tipo === 'redacao' ? 'redação' : q.tipo === 'resumo' ? 'resumo' : 'questão ' + q.numero}).`];
  g.quesitos.forEach(x => lines.push(`Quesito ${x.numero}: ${fmt(x.nota)}/${fmt(x.max)}. ${x.comentario}`));
  if (g.lingua) lines.push(`CGPL: ${fmt(g.lingua.cgpl)}/${fmt(g.lingua.cgplMax)} (${g.lingua.ne} erros)${g.lingua.ptl ? `; faltaram linhas: −${fmt(g.lingua.ptl)}` : ''}.`);
  if (g.melhorar.length) lines.push('Para melhorar: ' + g.melhorar.join(' '));
  return lines.join('\n');
}

module.exports = {
  SUBJECTS, questionsOf, subjectCodeOf, publicList, publicQuestion, fullQuestion,
  correctionPrompt, gradeCorrection, gradeToText, estimateLines, wordCount, WORDS_PER_LINE,
  ocrPrompt, parseOcr, linesToText
};
