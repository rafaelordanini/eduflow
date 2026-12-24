// Importação de artigos para o leitor do Barão (vinda do Minhas Leituras).
// Busca a página no servidor, com proteção contra endereços internos, e tira o
// texto principal com o Readability da Mozilla. Não passa por paywall: traz só o
// que o site mostra a quem não é assinante.
const dns = require('node:dns').promises;
const net = require('node:net');
const { Agent, fetch: undiciFetch } = require('undici');

const MAX_BYTES = 4 * 1024 * 1024;
const MAX_REDIRECTS = 4;
const FETCH_TIMEOUT_MS = 9000;

class ImportError extends Error {
  constructor(message, { code = 'IMPORT_ERROR', statusCode = 500, sourceStatus = null, url = '' } = {}) {
    super(message);
    this.name = 'ImportError';
    this.code = code;
    this.statusCode = statusCode;
    this.sourceStatus = sourceStatus;
    this.url = url;
  }
}

let parserDeps;
function getParserDeps() {
  if (parserDeps) return parserDeps;
  try {
    const { JSDOM } = require('jsdom');
    const { Readability } = require('@mozilla/readability');
    const sanitizeHtml = require('sanitize-html');
    parserDeps = { JSDOM, Readability, sanitizeHtml };
    return parserDeps;
  } catch (error) {
    const detail = error && error.message ? error.message : String(error || 'erro desconhecido');
    throw new ImportError(`O servidor não conseguiu carregar o extrator de texto: ${detail}`);
  }
}

function isPrivateIpv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some(n => Number.isNaN(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  return (
    a === 0 || a === 10 || a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 192 && b === 2) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51) ||
    (a === 203 && b === 0) ||
    a >= 224
  );
}

function isPrivateIpv6(ip) {
  const normalized = ip.toLowerCase();
  if (normalized === '::' || normalized === '::1') return true;
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
  if (/^fe[89ab]/.test(normalized)) return true;
  if (normalized.startsWith('::ffff:')) {
    const mapped = normalized.slice(7);
    return net.isIP(mapped) === 4 ? isPrivateIpv4(mapped) : true;
  }
  return false;
}

function isPrivateIp(ip) {
  const version = net.isIP(ip);
  if (version === 4) return isPrivateIpv4(ip);
  if (version === 6) return isPrivateIpv6(ip);
  return true;
}

async function assertPublicUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new ImportError('URL inválida.', { code: 'INVALID_URL', statusCode: 400 });
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new ImportError('Apenas links HTTP e HTTPS podem ser importados.', { code: 'INVALID_URL', statusCode: 400 });
  }

  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new ImportError('Esse endereço não pode ser importado.', { code: 'BLOCKED_URL', statusCode: 400 });
  }

  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) throw new ImportError('Esse endereço não pode ser importado.', { code: 'BLOCKED_URL', statusCode: 400 });
    return parsed;
  }

  let records;
  try {
    records = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new ImportError('Não foi possível localizar esse site.', { code: 'DNS_ERROR', statusCode: 502 });
  }

  if (!records.length || records.some(record => isPrivateIp(record.address))) {
    throw new ImportError('Esse endereço não pode ser importado.', { code: 'BLOCKED_URL', statusCode: 400 });
  }

  return parsed;
}

// A conexão usa só endereços conferidos aqui, para que o DNS não possa trocar
// um endereço público por um interno entre a checagem e a conexão.
function safeLookup(hostname, options, callback) {
  dns.lookup(hostname, { all: true, verbatim: true }).then(records => {
    if (!records.length || records.some(record => isPrivateIp(record.address))) {
      const err = new Error('Endereço interno bloqueado.');
      err.code = 'BLOCKED_URL';
      callback(err);
      return;
    }
    if (options && options.all) callback(null, records);
    else callback(null, records[0].address, records[0].family);
  }, err => callback(err));
}

const safeAgent = new Agent({ connect: { lookup: safeLookup } });

async function fetchPage(initialUrl) {
  let currentUrl = initialUrl;

  for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount += 1) {
    const parsed = await assertPublicUrl(currentUrl);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    let response;
    try {
      response = await undiciFetch(parsed.toString(), {
        redirect: 'manual',
        signal: controller.signal,
        dispatcher: safeAgent,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; BaraoLeituras/1.0)',
          'Accept': 'text/html,application/xhtml+xml,text/plain;q=0.8,*/*;q=0.2',
          'Accept-Language': 'pt-BR,pt;q=0.9,es;q=0.8,en;q=0.7'
        }
      });
    } catch (error) {
      clearTimeout(timeout);
      throw networkError(error, parsed);
    }

    try {
      return await readPage(response, parsed);
    } catch (error) {
      if (error && error.redirectTo) { currentUrl = error.redirectTo; continue; }
      if (error instanceof ImportError) throw error;
      throw networkError(error, parsed);
    } finally {
      clearTimeout(timeout);
    }
  }

  throw new ImportError('O site redirecionou vezes demais.', { code: 'TOO_MANY_REDIRECTS', statusCode: 502, url: currentUrl });
}

function networkError(error, parsed) {
  const cause = error && error.cause;
  if ((error && error.code === 'BLOCKED_URL') || (cause && cause.code === 'BLOCKED_URL')) {
    return new ImportError('Esse endereço não pode ser importado.', { code: 'BLOCKED_URL', statusCode: 400 });
  }
  if (error && error.name === 'AbortError') {
    return new ImportError('O site demorou demais para responder.', { code: 'UPSTREAM_TIMEOUT', statusCode: 504, url: parsed.toString() });
  }
  return new ImportError(`Não foi possível acessar esse site${error && error.message ? `: ${error.message}` : '.'}`, {
    code: 'UPSTREAM_NETWORK_ERROR', statusCode: 502, url: parsed.toString()
  });
}

async function readPage(response, parsed) {
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) throw new ImportError('O site respondeu com um redirecionamento inválido.', { code: 'UPSTREAM_REDIRECT_ERROR', statusCode: 502, url: parsed.toString() });
      try { await response.body?.cancel(); } catch {}
      const redirect = new Error('redirect');
      redirect.redirectTo = new URL(location, parsed).toString();
      throw redirect;
    }

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new ImportError('O site de origem bloqueou a importação automática.', {
          code: 'UPSTREAM_BLOCKED',
          statusCode: 502,
          sourceStatus: response.status,
          url: parsed.toString()
        });
      }
      if (response.status === 429) {
        throw new ImportError('O site de origem limitou temporariamente as importações.', {
          code: 'UPSTREAM_RATE_LIMITED',
          statusCode: 502,
          sourceStatus: response.status,
          url: parsed.toString()
        });
      }
      throw new ImportError(`O site respondeu com status ${response.status}.`, {
        code: 'UPSTREAM_HTTP_ERROR',
        statusCode: 502,
        sourceStatus: response.status,
        url: parsed.toString()
      });
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (contentType && !contentType.includes('text/html') && !contentType.includes('application/xhtml+xml') && !contentType.includes('text/plain')) {
      throw new ImportError('O link não parece apontar para uma página de texto.', { code: 'UNSUPPORTED_CONTENT', statusCode: 422, url: parsed.toString() });
    }

    const declaredLength = Number(response.headers.get('content-length') || 0);
    if (declaredLength > MAX_BYTES) throw new ImportError('A página é grande demais para importar.', { code: 'CONTENT_TOO_LARGE', statusCode: 413, url: parsed.toString() });
    if (!response.body) throw new ImportError('O site não retornou conteúdo legível.', { code: 'EMPTY_RESPONSE', statusCode: 422, url: parsed.toString() });

    const reader = response.body.getReader();
    const chunks = [];
    let total = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BYTES) {
        try { await reader.cancel(); } catch {}
        throw new ImportError('A página é grande demais para importar.', { code: 'CONTENT_TOO_LARGE', statusCode: 413, url: parsed.toString() });
      }
      chunks.push(Buffer.from(value));
    }

    const buffer = Buffer.concat(chunks);
    const charsetMatch = contentType.match(/charset\s*=\s*([^;\s]+)/i);
    const charset = charsetMatch ? charsetMatch[1].replace(/["']/g, '') : 'utf-8';
    let html;
    try {
      html = new TextDecoder(charset).decode(buffer);
    } catch {
      html = buffer.toString('utf8');
    }

    return { html, finalUrl: parsed.toString() };
}

function cleanArticleHtml(content, sanitizeHtml) {
  return sanitizeHtml(content || '', {
    allowedTags: ['p', 'br', 'h2', 'h3', 'h4', 'blockquote', 'ul', 'ol', 'li', 'pre', 'code', 'em', 'strong', 'b', 'i', 'a', 'hr', 'mark'],
    allowedAttributes: { a: ['href'] },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowProtocolRelative: false,
    transformTags: {
      a: (tagName, attribs) => ({
        tagName,
        attribs: attribs.href ? { href: attribs.href } : {}
      })
    }
  });
}

function fallbackArticle(document) {
  const root = document.querySelector('article, main, [role="main"]') || document.body;
  if (!root) return null;

  root.querySelectorAll('script, style, nav, footer, header, aside, form, iframe, noscript').forEach(node => node.remove());
  const title = (document.querySelector('h1') || document.querySelector('title'))?.textContent?.trim() || 'Texto importado';
  const textContent = root.textContent?.replace(/\s+/g, ' ').trim() || '';
  if (textContent.length < 200) return null;

  return {
    title,
    byline: '',
    excerpt: '',
    siteName: '',
    length: textContent.length,
    content: root.innerHTML,
    textContent
  };
}


async function importArticle(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') throw new ImportError('Informe uma URL para importar.', { code: 'INVALID_URL', statusCode: 400 });
  const { JSDOM, Readability, sanitizeHtml } = getParserDeps();
  const { html, finalUrl } = await fetchPage(rawUrl);
  const dom = new JSDOM(html, { url: finalUrl });
  const document = dom.window.document;
  let article = null;
  try { article = new Readability(document.cloneNode(true), { charThreshold: 200 }).parse(); } catch {}
  if (!article) article = fallbackArticle(document);
  if (!article) throw new ImportError('Não consegui identificar um texto principal nessa página.', { code: 'ARTICLE_NOT_FOUND', statusCode: 422, url: finalUrl });
  const content = cleanArticleHtml(article.content, sanitizeHtml);
  const textContent = (article.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
  if (!content || textContent.length < 150) throw new ImportError('O texto encontrado é curto demais ou não pôde ser extraído.', { code: 'ARTICLE_TOO_SHORT', statusCode: 422, url: finalUrl });
  return {
    title: (article.title || '').trim() || new URL(finalUrl).hostname,
    byline: (article.byline || '').trim(),
    excerpt: (article.excerpt || '').trim(),
    siteName: (article.siteName || '').trim() || new URL(finalUrl).hostname.replace(/^www\./, ''),
    content,
    textContent,
    url: finalUrl
  };
}

// Limpa de novo um HTML já guardado (textos antigos do Minhas Leituras) antes de mostrar.
function cleanStoredHtml(html) {
  const { sanitizeHtml } = getParserDeps();
  return cleanArticleHtml(html, sanitizeHtml);
}

// Texto colado à mão: cada linha em branco separa um parágrafo.
function htmlFromPlainText(text) {
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return String(text || '').replace(/\r\n?/g, '\n').split(/\n{2,}/).map(p => p.trim()).filter(Boolean)
    .map(p => '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>').join('');
}

function readingMinutes(text) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 220));
}

module.exports = { importArticle, cleanStoredHtml, htmlFromPlainText, readingMinutes, ImportError, assertPublicUrl, isPrivateIp, safeLookup };
