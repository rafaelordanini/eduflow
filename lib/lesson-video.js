// Vídeo das aulas tocado no próprio site, para guardar sozinho onde o aluno parou.
// O arquivo continua no Drive: a função busca pedaços de até ~4 MB (limite de
// resposta da Vercel) com a conta de serviço e repassa ao <video> com Range.
const crypto = require('node:crypto');
const { readServiceAccount, getServiceAccountToken, extractDriveFileId } = require('./drive-summary');

const DRIVE_API = 'https://www.googleapis.com/drive/v3/files';
const CHUNK = 4000000;
const TOKEN_HOURS = 8;

let cachedToken = null; // { value, until }
async function driveToken() {
  if (cachedToken && cachedToken.until > Date.now()) return cachedToken.value;
  const credentials = readServiceAccount();
  if (!credentials) { const e = new Error('Conta de serviço do Drive ausente.'); e.code = 'no_credentials'; throw e; }
  const value = await getServiceAccountToken(credentials);
  cachedToken = { value, until: Date.now() + 50 * 60 * 1000 };
  return value;
}

function secret() {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET ausente.');
  return process.env.JWT_SECRET;
}

function sign(lessonId, userId, exp) {
  return crypto.createHmac('sha256', secret()).update('video:' + lessonId + ':' + userId + ':' + exp).digest('base64url');
}

function makeVideoUrl(lessonId, userId, ttlSeconds) {
  const exp = Math.floor(Date.now() / 1000) + (ttlSeconds || TOKEN_HOURS * 3600);
  return '/api/baron-chat?video=' + lessonId + '&u=' + userId + '&exp=' + exp + '&sig=' + sign(lessonId, userId, exp);
}

function checkSignature(q) {
  const lessonId = Number(q.video), userId = Number(q.u), exp = Number(q.exp);
  if (!Number.isInteger(lessonId) || !Number.isInteger(userId) || !Number.isInteger(exp)) return null;
  if (exp < Date.now() / 1000) return null;
  const expected = Buffer.from(sign(lessonId, userId, exp));
  const given = Buffer.from(String(q.sig || ''));
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return null;
  return { lessonId, userId };
}

function parseRange(header) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(header || '').trim());
  if (!m || (m[1] === '' && m[2] === '')) return { start: 0, end: null };
  if (m[1] === '') return { suffix: Number(m[2]) };
  return { start: Number(m[1]), end: m[2] === '' ? null : Number(m[2]) };
}

// Responde a um pedido do <video>. lesson: linha da tabela lessons.
async function streamChunk(lesson, rangeHeader, res) {
  const fileId = extractDriveFileId(lesson && (lesson.drive_url || lesson.embed_url));
  if (!fileId) { res.statusCode = 404; return res.end(); }
  const token = await driveToken();
  const url = DRIVE_API + '/' + encodeURIComponent(fileId) + '?alt=media&supportsAllDrives=true';
  let r = parseRange(rangeHeader);
  if (r.suffix != null) {
    // "últimos N bytes": precisa do tamanho
    const meta = await fetch(DRIVE_API + '/' + encodeURIComponent(fileId) + '?fields=size&supportsAllDrives=true', { headers: { Authorization: 'Bearer ' + token } });
    const size = Number((await meta.json()).size || 0);
    r = { start: Math.max(0, size - r.suffix), end: size - 1 };
  }
  const start = r.start;
  const end = r.end == null ? start + CHUNK - 1 : Math.min(r.end, start + CHUNK - 1);
  const upstream = await fetch(url, { headers: { Authorization: 'Bearer ' + token, Range: 'bytes=' + start + '-' + end } });
  if (upstream.status === 416) {
    res.statusCode = 416;
    const cr = upstream.headers.get('content-range');
    if (cr) res.setHeader('Content-Range', cr);
    return res.end();
  }
  if (!upstream.ok) { res.statusCode = 502; return res.end(); }
  const body = Buffer.from(await upstream.arrayBuffer());
  const total = (/\/(\d+)$/.exec(upstream.headers.get('content-range') || '') || [])[1];
  res.statusCode = 206;
  res.setHeader('Content-Type', upstream.headers.get('content-type') || 'video/mp4');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Length', String(body.length));
  res.setHeader('Content-Range', 'bytes ' + start + '-' + (start + body.length - 1) + '/' + (total || '*'));
  res.setHeader('Cache-Control', 'private, max-age=3600');
  return res.end(body);
}

// Só nas prévias: um vídeo de teste guardado com o site, servido em pedaços pequenos,
// para o link vencer no meio da aula e o player ter de renovar sozinho.
function streamTestFile(rangeHeader, res) {
  const fs = require('node:fs');
  const path = require('node:path');
  const file = path.join(__dirname, '..', 'data', 'preview', 'aula-teste.mp4');
  const size = fs.statSync(file).size;
  let r = parseRange(rangeHeader);
  if (r.suffix != null) r = { start: Math.max(0, size - r.suffix), end: size - 1 };
  const start = r.start;
  if (start >= size) { res.statusCode = 416; res.setHeader('Content-Range', 'bytes */' + size); return res.end(); }
  const end = Math.min(size - 1, r.end == null ? start + 200000 - 1 : Math.min(r.end, start + 200000 - 1));
  const fd = fs.openSync(file, 'r');
  const body = Buffer.alloc(end - start + 1);
  fs.readSync(fd, body, 0, body.length, start);
  fs.closeSync(fd);
  res.statusCode = 206;
  res.setHeader('Content-Type', 'video/mp4');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Length', String(body.length));
  res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + size);
  res.setHeader('Cache-Control', 'no-store');
  return res.end(body);
}

module.exports = { makeVideoUrl, checkSignature, streamChunk, streamTestFile, parseRange, sign, CHUNK };
