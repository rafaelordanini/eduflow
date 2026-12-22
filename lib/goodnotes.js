// Cadernos do GoodNotes: o backup automático do GoodNotes grava, numa pasta
// "GoodNotes" do Google Drive, um PDF de cada caderno. Esse PDF já traz o
// texto reconhecido da letra à mão, então dá para ler sem OCR.
// A pasta precisa estar compartilhada (Leitor) com a conta de serviço do portal.
const { readServiceAccount, getServiceAccountToken } = require('./drive-summary');

const DRIVE_API = 'https://www.googleapis.com/drive/v3/files';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const textCache = new Map();

class NotebookAccessError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

async function authHeaders() {
  const credentials = readServiceAccount();
  if (!credentials) throw new NotebookAccessError('no_credentials', 'O acesso ao Google Drive só está configurado no site principal.');
  return { Authorization: 'Bearer ' + await getServiceAccountToken(credentials) };
}

async function driveList(headers, q, fields) {
  const files = [];
  let pageToken = '';
  do {
    const url = DRIVE_API + '?' + new URLSearchParams({
      q, fields: 'nextPageToken, files(' + fields + ')', pageSize: '200',
      supportsAllDrives: 'true', includeItemsFromAllDrives: 'true', ...(pageToken ? { pageToken } : {}),
    });
    const response = await fetch(url, { headers });
    if (!response.ok) throw new NotebookAccessError('drive_error', 'O Google Drive respondeu com erro ' + response.status + '.');
    const payload = await response.json();
    files.push(...(payload.files || []));
    pageToken = payload.nextPageToken || '';
  } while (pageToken);
  return files;
}

function normalize(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

// Siglas e apelidos comuns de pastas e cadernos
const SUBJECT_ALIASES = {
  esp: 'espanhol', espanol: 'espanhol', spanish: 'espanhol',
  ing: 'ingles', english: 'ingles',
  fr: 'frances', fra: 'frances', francais: 'frances', french: 'frances',
  port: 'portugues', pt: 'portugues', lp: 'portugues',
  hb: 'historia do brasil', hbr: 'historia do brasil',
  hm: 'historia mundial', hg: 'historia mundial',
  geo: 'geografia', eco: 'economia',
  dip: 'direito internacional', di: 'direito internacional',
  pi: 'politica internacional', ri: 'politica internacional',
};

// Liga um nome (de pasta ou de caderno) a uma matéria do portal.
function subjectForName(name, subjects) {
  const n = normalize(String(name).replace(/\.pdf$/i, ''));
  if (!n) return null;
  const alias = SUBJECT_ALIASES[n];
  const list = (subjects || []).filter(s => s && s.name);
  const byLength = (a, b) => normalize(b.name).length - normalize(a.name).length;
  if (alias) {
    const hit = list.filter(s => normalize(s.name) === alias || normalize(s.name).startsWith(alias)).sort(byLength)[0];
    if (hit) return hit;
  }
  const contains = list.filter(s => n.includes(normalize(s.name))).sort(byLength);
  if (contains.length) return contains[0];
  // "Direito Internacional" vs pasta "Direito Internacional Público": a pasta contém a matéria (acima);
  // "História" vs matéria "História do Brasil": só aceita se for a única que começa assim.
  const starts = list.filter(s => normalize(s.name).startsWith(n));
  return starts.length === 1 ? starts[0] : null;
}

// A matéria vem da pasta mais próxima que tenha nome de matéria; se nenhuma
// pasta servir, tenta o nome do próprio caderno.
function subjectForNotebook(name, subjects, folderPath) {
  // Com o caminho das pastas, a matéria vem só da pasta (o nome do caderno
  // engana: "Revolução Francesa" não é Francês). Sem caminho, usa o nome.
  if (!Array.isArray(folderPath)) return subjectForName(name, subjects);
  for (let i = folderPath.length - 1; i >= 0; i -= 1) {
    const hit = subjectForName(folderPath[i], subjects);
    if (hit) return hit;
  }
  return null;
}

const listCache = { at: 0, value: null };
async function listNotebooks(subjects) {
  if (listCache.value && Date.now() - listCache.at < 5 * 60 * 1000) return listCache.value;
  const value = await listNotebooksUncached(subjects);
  listCache.at = Date.now();
  listCache.value = value;
  return value;
}

async function listNotebooksUncached(subjects) {
  const headers = await authHeaders();
  const roots = await driveList(headers, "name = 'GoodNotes' and mimeType = '" + FOLDER_MIME + "' and trashed = false", 'id, name');
  if (!roots.length) {
    throw new NotebookAccessError('no_folder', 'A pasta GoodNotes ainda não está compartilhada com o portal.');
  }
  // Poucas chamadas: lista de uma vez todas as pastas e todos os PDFs que a
  // conta do portal enxerga e monta a árvore a partir da pasta GoodNotes.
  const allFolders = await driveList(headers, "mimeType = '" + FOLDER_MIME + "' and trashed = false", 'id, name, parents');
  const folders = new Map(roots.map(f => [f.id, { name: f.name, parent: null }]));
  const byParent = new Map();
  allFolders.forEach(f => (f.parents || []).forEach(p => {
    if (!byParent.has(p)) byParent.set(p, []);
    byParent.get(p).push(f);
  }));
  let frontier = roots.map(f => f.id);
  for (let depth = 0; depth < 8 && frontier.length; depth += 1) {
    const next = [];
    frontier.forEach(id => (byParent.get(id) || []).forEach(f => {
      if (!folders.has(f.id)) { folders.set(f.id, { name: f.name, parent: id }); next.push(f.id); }
    }));
    frontier = next;
  }
  // Só os cadernos de dentro da pasta CACD contam.
  const normalize = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  const cacdIds = new Set([...folders.entries()]
    .filter(([, f]) => f.parent && !folders.get(f.parent).parent && normalize(f.name) === 'cacd')
    .map(([id]) => id));
  if (!cacdIds.size) {
    throw new NotebookAccessError('no_cacd', 'Não achei a pasta CACD dentro da pasta GoodNotes.');
  }
  const pathOf = id => {
    const names = [];
    for (let cur = id, guard = 0; cur && folders.has(cur) && guard < 12; guard += 1) {
      if (cacdIds.has(cur)) return names; // caminho a partir da pasta CACD
      names.unshift(folders.get(cur).name);
      cur = folders.get(cur).parent;
    }
    return null; // fora da pasta CACD
  };
  const allPdfs = await driveList(headers, "mimeType = 'application/pdf' and trashed = false", 'id, name, modifiedTime, size, parents');
  const pdfs = [];
  allPdfs.forEach(file => {
    const parent = (file.parents || []).find(p => folders.has(p));
    const folderPath = parent ? pathOf(parent) : null;
    if (folderPath) pdfs.push({ ...file, folderPath });
  });
  return pdfs
    .filter(file => !/^caderno sem t[ií]tulo/i.test(file.name))
    .map(file => {
      const subject = subjectForNotebook(file.name, subjects, file.folderPath);
      return {
        id: file.id,
        name: String(file.name).replace(/\.pdf$/i, ''),
        folder: file.folderPath.join(' / '),
        modifiedTime: file.modifiedTime,
        sizeMb: Math.round((Number(file.size) || 0) / 104857.6) / 10,
        size: Number(file.size) || 0,
        subject_id: subject ? subject.id : null,
        subject_name: subject ? subject.name : null,
      };
    })
    .sort((a, b) => String(b.modifiedTime).localeCompare(String(a.modifiedTime)));
}

async function extractPages(buffer) {
  const { extractText, getDocumentProxy } = await import('unpdf');
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const { text } = await extractText(pdf, { mergePages: false });
  return text.map(page => String(page || '').replace(/[ \t]+\n/g, '\n').trim());
}

// Texto das últimas páginas (as anotações mais recentes), até maxChars.
async function recentNotebookText(fileId, maxChars = 9000) {
  const headers = await authHeaders();
  const meta = await fetch(DRIVE_API + '/' + encodeURIComponent(fileId) + '?fields=id,name,modifiedTime,mimeType,parents&supportsAllDrives=true', { headers });
  if (!meta.ok) throw new NotebookAccessError('no_file', 'O portal não conseguiu abrir esse caderno.');
  const info = await meta.json();
  // Nomes das pastas acima do caderno, até a pasta GoodNotes
  const folderPath = [];
  let parent = info.parents && info.parents[0];
  for (let guard = 0; parent && guard < 8; guard += 1) {
    const r = await fetch(DRIVE_API + '/' + encodeURIComponent(parent) + '?fields=name,parents&supportsAllDrives=true', { headers });
    if (!r.ok) break;
    const folder = await r.json();
    if (folder.name === 'GoodNotes') break;
    folderPath.unshift(folder.name);
    parent = folder.parents && folder.parents[0];
  }
  if (info.mimeType !== 'application/pdf') throw new NotebookAccessError('not_pdf', 'Esse arquivo não é o PDF de um caderno.');
  const key = info.id + '|' + info.modifiedTime;
  let pages = textCache.get(key);
  if (!pages) {
    const response = await fetch(DRIVE_API + '/' + encodeURIComponent(fileId) + '?alt=media&supportsAllDrives=true', { headers });
    if (!response.ok) throw new NotebookAccessError('download_error', 'O portal não conseguiu baixar esse caderno.');
    pages = await extractPages(Buffer.from(await response.arrayBuffer()));
    textCache.clear();
    textCache.set(key, pages);
  }
  return { name: String(info.name).replace(/\.pdf$/i, ''), folderPath, modifiedTime: info.modifiedTime, ...lastPagesText(pages, maxChars) };
}

function lastPagesText(pages, maxChars) {
  const picked = [];
  let total = 0;
  for (let i = pages.length - 1; i >= 0; i -= 1) {
    const page = pages[i];
    if (!page) continue;
    if (total + page.length > maxChars && picked.length) break;
    picked.unshift({ number: i + 1, text: page.slice(-maxChars) });
    total += page.length;
  }
  const readable = pages.filter(Boolean).length;
  return {
    totalPages: pages.length,
    pagesWithText: readable,
    firstPage: picked.length ? picked[0].number : null,
    lastPage: picked.length ? picked[picked.length - 1].number : null,
    text: picked.map(p => '[Página ' + p.number + ']\n' + p.text).join('\n\n'),
  };
}

function reviewPrompt(notebookName, subjectName, text) {
  return [
    {
      role: 'system',
      content: 'Você é o Barão, tutor de um candidato ao CACD (concurso de diplomata). Você recebe as anotações do próprio aluno, ' +
        'tiradas do caderno dele no GoodNotes. Boa parte foi escrita à mão e o texto veio de reconhecimento automático da letra: ' +
        'palavras podem estar emendadas, trocadas ou sem acento. Entenda o sentido e não corrija a letra. ' +
        'Use só o que está nas anotações; se algo estiver ilegível, ignore. Responda em português do Brasil.',
    },
    {
      role: 'user',
      content: 'Caderno: ' + notebookName + (subjectName ? ' (matéria: ' + subjectName + ')' : '') + '.\n\n' +
        'Anotações mais recentes:\n"""\n' + text + '\n"""\n\n' +
        'Faça, nesta ordem:\n' +
        '**O que você anotou**: 3 a 5 tópicos curtos com os assuntos dessas páginas.\n' +
        '**Revise agora**: 5 perguntas para ele responder de cabeça, do mais simples ao mais difícil, no estilo do CACD.\n' +
        '**Respostas**: as respostas curtas, numeradas, baseadas nas anotações.\n' +
        '**Vale conferir**: até 2 pontos que parecem incompletos ou duvidosos nas anotações, se houver.',
    },
  ];
}

// Um pedaço do PDF de um caderno, para o site montar o arquivo e mostrar numa janela.
// Só abre PDFs que estão na lista de cadernos (pasta GoodNotes/CACD).
const PDF_CHUNK = 3500000;
async function notebookPdfChunk(fileId, part, subjects) {
  const list = await listNotebooks(subjects);
  const nb = list.find(n => n.id === fileId);
  if (!nb) throw new NotebookAccessError('no_file', 'Esse caderno não está na pasta GoodNotes do portal.');
  const parts = Math.max(1, Math.ceil(nb.size / PDF_CHUNK));
  if (!Number.isInteger(part) || part < 0 || part >= parts) throw new NotebookAccessError('bad_part', 'Pedaço inválido do caderno.');
  const start = part * PDF_CHUNK;
  const end = Math.min(nb.size, start + PDF_CHUNK) - 1;
  const headers = { ...(await authHeaders()), Range: 'bytes=' + start + '-' + end };
  const response = await fetch(DRIVE_API + '/' + encodeURIComponent(fileId) + '?alt=media&supportsAllDrives=true', { headers });
  if (!response.ok) throw new NotebookAccessError('download_error', 'O portal não conseguiu abrir esse caderno.');
  return { buffer: Buffer.from(await response.arrayBuffer()), parts, size: nb.size, name: nb.name };
}

module.exports = { notebookPdfChunk, NotebookAccessError, subjectForNotebook, subjectForName, listNotebooks, recentNotebookText, lastPagesText, reviewPrompt, extractPages };
