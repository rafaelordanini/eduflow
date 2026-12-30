// Edição da semana do BarãoNews (baraonews.api.br), para a página inicial.
// Lê só o que aponta para o site deles: título e data da edição e, de cada nota,
// título, data e tema. Os resumos, as questões e as efemérides ficam no BarãoNews
// (direitos reservados). O site não tem API nem RSS; o sitemap diz qual é a edição
// mais nova. São duas leituras por semana, porque a resposta fica guardada na CDN.
const crypto = require('node:crypto');

const SITE = 'https://baraonews.api.br';
const TIMEOUT_MS = 8000;
const MAX_BYTES = 2 * 1024 * 1024;
const HORA = 3600;
const DIA = 24 * HORA;

const NOMEADAS = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…', ordf: 'ª', ordm: 'º', deg: '°', ccedil: 'ç', Ccedil: 'Ç' };
const ACENTOS = { acute: '\u0301', grave: '\u0300', circ: '\u0302', tilde: '\u0303', uml: '\u0308' };

function decodificar(texto) {
  return texto.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (tudo, nome) => {
    if (nome[0] === '#') {
      const n = /^#x/i.test(nome) ? parseInt(nome.slice(2), 16) : parseInt(nome.slice(1), 10);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
    }
    if (NOMEADAS[nome]) return NOMEADAS[nome];
    const m = nome.match(/^([a-z])(acute|grave|circ|tilde|uml)$/i);
    return m ? (m[1] + ACENTOS[m[2].toLowerCase()]).normalize('NFC') : tudo;
  });
}

function textoPuro(html) {
  return decodificar(String(html || '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

/** A edição mais nova do sitemap, sem passar de hoje (evita edição ainda não publicada). */
function ultimaEdicao(sitemap, hoje) {
  const datas = [...String(sitemap || '').matchAll(/\/edicoes\/(\d{4}-\d{2}-\d{2})\.html/g)].map(m => m[1]);
  return datas.filter(d => d <= hoje).sort().pop() || null;
}

/** Tira da página da edição o título e a lista de notas. Devolve null se não reconhecer a página. */
function lerEdicao(html, data) {
  const limpo = String(html || '').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ');
  const titulo = textoPuro((limpo.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]).split('|')[0].trim().slice(0, 160);
  const notas = [];
  const vistos = new Set();
  // Cada nota é "17/12/2026 • Leitura estimada: 2 min [tema]" seguida do link com o título.
  const link = /<a\b[^>]*\bhref\s*=\s*["']https:\/\/www\.gov\.br\/[^"']+["'][^>]*>([\s\S]*?)<\/a>/gi;
  let fim = 0;
  let m;
  while ((m = link.exec(limpo))) {
    const antes = textoPuro(limpo.slice(fim, m.index));
    fim = link.lastIndex;
    const cabeca = antes.match(/.*(\d{2})\/(\d{2})\/(\d{4})\D[^\d]*\d+\s*min\b(.*)$/);
    const nome = textoPuro(m[1]).slice(0, 300);
    if (!cabeca || !nome || vistos.has(nome)) continue;
    vistos.add(nome);
    const nota = {
      titulo: nome,
      data: cabeca[3] + '-' + cabeca[2] + '-' + cabeca[1],
      tema: cabeca[4].replace(/^[^\p{L}]+/u, '').trim().slice(0, 60)
    };
    notas.push({ id: idNota(nota), ...nota });
  }
  if (!titulo || !notas.length) return null;
  return { titulo, data, link: SITE + '/edicoes/' + data + '.html', notas };
}

/** Identidade da nota: a data e o título. A mesma nota em duas edições é uma só. */
function idNota(nota) {
  const titulo = String(nota.titulo).normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
  return nota.data + '-' + crypto.createHash('sha1').update(nota.data + '|' + titulo).digest('hex').slice(0, 10);
}

function dataSP(ms) { return new Date(ms - 3 * HORA * 1000).toISOString().slice(0, 10); }

/**
 * Por quantos segundos guardar a resposta. A edição sai às segundas, 17h de Brasília:
 * com a da semana em mãos, só volta a ler na segunda seguinte, às 17h10. Se ela
 * atrasar, tenta a cada 30 min no primeiro dia e depois a cada 6 h.
 */
function segundosAteProxima(edicao, agoraMs) {
  const sp = new Date(agoraMs - 3 * HORA * 1000);
  const minutos = sp.getUTCHours() * 60 + sp.getUTCMinutes();
  let diasDesdeSegunda = (sp.getUTCDay() + 6) % 7;
  if (diasDesdeSegunda === 0 && minutos < 17 * 60 + 10) diasDesdeSegunda = 7;
  const meiaNoite = Date.parse(dataSP(agoraMs) + 'T03:00:00Z');
  const saiu = meiaNoite - diasDesdeSegunda * DIA * 1000 + (17 * HORA + 600) * 1000;
  const proxima = saiu + 7 * DIA * 1000;
  if (edicao >= dataSP(proxima)) return Math.round((proxima - agoraMs) / 1000) + 7 * DIA;
  if (edicao >= dataSP(saiu)) return Math.max(60, Math.round((proxima - agoraMs) / 1000));
  return agoraMs - saiu < DIA * 1000 ? HORA / 2 : Math.min(6 * HORA, Math.max(60, Math.round((proxima - agoraMs) / 1000)));
}

async function baixar(caminho, buscar) {
  const res = await buscar(SITE + caminho, {
    redirect: 'error',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; LeitorSemanal/1.0)', 'Accept': 'text/html,application/xml;q=0.9' }
  });
  if (!res.ok) throw new Error('BarãoNews respondeu ' + res.status + ' em ' + caminho);
  const corpo = await res.text();
  if (corpo.length > MAX_BYTES) throw new Error('Página grande demais em ' + caminho);
  return corpo;
}

async function edicaoDaSemana({ buscar = fetch, agora = Date.now() } = {}) {
  const data = ultimaEdicao(await baixar('/sitemap.xml', buscar), dataSP(agora));
  if (!data) throw new Error('Nenhuma edição no sitemap do BarãoNews');
  const edicao = lerEdicao(await baixar('/edicoes/' + data + '.html', buscar), data);
  if (!edicao) throw new Error('Não reconheci a página da edição ' + data);
  return edicao;
}

module.exports = { edicaoDaSemana, lerEdicao, ultimaEdicao, segundosAteProxima, textoPuro, idNota, SITE };
