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

// "Caderno de Português.pdf" -> matéria Português
function subjectForNotebook(name, subjects) {
  const n = normalize(String(name).replace(/\.pdf$/i, ''));
  const matches = (subjects || []).filter(s => s && s.name && n.includes(normalize(s.name)));
  matches.sort((a, b) => normalize(b.name).length - normalize(a.name).length);
  return matches[0] || null;
}

async function listNotebooks(subjects) {
  const headers = await authHeaders();
  const roots = await driveList(headers, "name = 'GoodNotes' and mimeType = '" + FOLDER_MIME + "' and trashed = false", 'id, name');
  if (!roots.length) {
    throw new NotebookAccessError('no_folder', 'A pasta GoodNotes ainda não está compartilhada com o portal.');
  }
  // Percorre as subpastas (o GoodNotes guarda cadernos em pastas dentro de pastas).
  const folderIds = [];
  let frontier = roots.map(f => f.id);
  for (let depth = 0; depth < 6 && frontier.length && folderIds.length < 300; depth += 1) {
    folderIds.push(...frontier);
    const next = [];
    for (const id of frontier) {
      const subs = await driveList(headers, "'" + id + "' in parents and mimeType = '" + FOLDER_MIME + "' and trashed = false", 'id');
      next.push(...subs.map(f => f.id));
    }
    frontier = next;
  }
  const pdfs = [];
  for (const id of folderIds) {
    pdfs.push(...await driveList(headers, "'" + id + "' in parents and mimeType = 'application/pdf' and trashed = false", 'id, name, modifiedTime, size'));
  }
  return pdfs
    .filter(file => !/^caderno sem t[ií]tulo/i.test(file.name))
    .map(file => {
      const subject = subjectForNotebook(file.name, subjects);
      return {
        id: file.id,
        name: String(file.name).replace(/\.pdf$/i, ''),
        modifiedTime: file.modifiedTime,
        sizeMb: Math.round((Number(file.size) || 0) / 104857.6) / 10,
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
  const meta = await fetch(DRIVE_API + '/' + encodeURIComponent(fileId) + '?fields=id,name,modifiedTime,mimeType&supportsAllDrives=true', { headers });
  if (!meta.ok) throw new NotebookAccessError('no_file', 'O portal não conseguiu abrir esse caderno.');
  const info = await meta.json();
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
  return { name: String(info.name).replace(/\.pdf$/i, ''), modifiedTime: info.modifiedTime, ...lastPagesText(pages, maxChars) };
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

module.exports = { NotebookAccessError, subjectForNotebook, listNotebooks, recentNotebookText, lastPagesText, reviewPrompt, extractPages };
