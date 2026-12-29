const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
process.env.JWT_SECRET = process.env.JWT_SECRET || 'teste';

// Banco de mentira, com o que o endpoint usa do Supabase.
let banco;
function tabela(nome) {
  const linhas = banco[nome] = banco[nome] || [];
  const filtros = [];
  let ordens = [], limite = Infinity, acao = null;
  const q = {
    select() { return q; },
    eq(c, v) { filtros.push(l => l[c] === v); return q; },
    is(c, v) { filtros.push(l => (l[c] == null ? null : l[c]) === v); return q; },
    in(c, vs) { filtros.push(l => vs.includes(l[c])); return q; },
    overlaps(c, vs) { filtros.push(l => l[c].some(v => vs.includes(v))); return q; },
    ilike(c, v) { const t = v.slice(1, -1).replace(/\\(.)/g, '$1').toLowerCase(); filtros.push(l => l[c].toLowerCase().includes(t)); return q; },
    order(c, o) { ordens.push([c, o && o.ascending === false ? -1 : 1]); return q; },
    limit(n) { limite = n; return q; },
    update(campos) { acao = achadas => achadas.forEach(l => Object.assign(l, campos)); return q; },
    delete() { acao = achadas => { banco[nome] = linhas.filter(l => !achadas.includes(l)); }; return q; },
    upsert(novas, { onConflict }) {
      const chaves = onConflict.split(',');
      acao = () => [].concat(novas).forEach(n => {
        const velha = linhas.find(l => chaves.every(k => l[k] === n[k]));
        if (velha) Object.assign(velha, n); else linhas.push({ ...(nome === 'noticias' ? { categorias: [], questoes: [], ineditas: [], ligada_em: null } : {}), ...n });
      });
      return q;
    },
    then(ok, erro) {
      if (banco.erro) return Promise.resolve({ data: null, error: { message: banco.erro } }).then(ok, erro);
      const achadas = linhas.filter(l => filtros.every(f => f(l)));
      if (acao) { acao(achadas); return Promise.resolve({ data: null, error: null }).then(ok, erro); }
      const data = [...achadas].sort((a, b) => { for (const [c, s] of ordens) if (a[c] !== b[c]) return a[c] < b[c] ? -s : s; return 0; }).slice(0, limite).map(l => ({ ...l }));
      return Promise.resolve({ data, error: null }).then(ok, erro);
    }
  };
  return q;
}
require('../lib/supabase').getSupabase = () => ({ from: tabela });
const nq = require('../lib/noticias-questoes');
const { idNota } = require('../lib/baraonews');

const TITULO = 'Painel na OMC';
const ID = idNota({ titulo: TITULO, data: '2026-12-17' });
const PAGINA = '<title>Edição | BarãoNews</title><p>17/12/2026 &bull; Leitura estimada: 2 min <span>Comércio</span></p><a href="https://www.gov.br/x">' + TITULO + '</a>';
const item = (id, categorias, enunciado, extra) => ({ id, source: 'exam', year: 2020, subject: 'Política Internacional', topic: 'Organizações internacionais', categorias, enunciado, opcoes: { a: 'Certo', b: 'Errado' }, gabarito: 'a', explicacao: null, ...extra });

// Cada teste começa com a função "fria", como numa instância nova da Vercel.
function endpoint() { delete require.cache[require.resolve('../lib/endpoints/news')]; return require('../lib/endpoints/news'); }
async function pedir(handler, { method = 'GET', query = {}, body, user = 6 }) {
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }, end() { return this; } };
  await handler({ method, query, body, headers: user ? { authorization: 'Bearer ' + jwt.sign({ id: user }, process.env.JWT_SECRET) } : {} }, res);
  return res;
}
// ia: função que recebe o pedido e devolve o JSON da IA; site: false derruba o BarãoNews.
function rede({ site = true, ia } = {}) {
  const pedidos = [];
  global.fetch = async (url, opts) => {
    pedidos.push(url);
    if (/deepseek/.test(url)) return Response.json({ choices: [{ message: { content: JSON.stringify(ia(JSON.parse(opts.body).messages.map(m => m.content).join('\n'))) } }] });
    if (!site) throw new Error('fora do ar');
    return new Response(/sitemap/.test(url) ? '<loc>https://baraonews.api.br/edicoes/2026-12-21.html</loc>' : PAGINA);
  };
  return pedidos;
}
const fetchReal = global.fetch;
test.beforeEach(() => { banco = { noticias: [], noticias_lidas: [], questions: [], question_attempts: [] }; process.env.DEEPSEEK_API_KEY = 'x'; });
test.afterEach(() => { global.fetch = fetchReal; });

test('marca e desmarca na conta do aluno, uma vez só, sem misturar alunos', async () => {
  rede();
  const news = endpoint();
  const estado = user => pedir(news, { query: { action: 'estado', edicao: '2026-12-21', notas: '1' }, user });
  assert.deepEqual((await estado(6)).body, { lidas: [], notas: { [ID]: { ligada: false, assunto: '', prova: 0, ineditas: 0 } } });
  const marcar = lida => pedir(news, { method: 'POST', body: { action: 'lida', id: ID, lida } });
  assert.equal((await marcar(true)).code, 200);
  await marcar(true);
  assert.equal(banco.noticias_lidas.length, 1);
  assert.deepEqual((await estado(6)).body.lidas, [ID]);
  assert.deepEqual((await estado(7)).body.lidas, []);
  await marcar(false);
  assert.deepEqual((await estado(6)).body.lidas, []);
});

test('a marca exige login e uma notícia que existe', async () => {
  rede();
  const news = endpoint();
  assert.equal((await pedir(news, { method: 'POST', body: { action: 'lida', id: ID, lida: true }, user: null })).code, 401);
  assert.equal((await pedir(news, { query: { action: 'estado', edicao: '2026-12-21' }, user: null })).code, 401);
  assert.equal((await pedir(news, { method: 'POST', body: { action: 'lida', id: 'x', lida: true } })).code, 400);
  assert.equal((await pedir(news, { method: 'POST', body: { action: 'lida', id: '2026-12-17-0123456789', lida: true } })).code, 404);
});

test('com o BarãoNews fora do ar, a edição guardada, as marcas e as questões continuam', async () => {
  banco.noticias.push({ id: ID, edicao: '2026-12-21', edicao_titulo: 'Edição', ordem: 0, titulo: TITULO, data: '2026-12-17', tema: 'Comércio', assunto: 'OMC', categorias: ['PI-13.8'], questoes: [1], ineditas: [], ligada_em: 'x' });
  banco.noticias_lidas.push({ user_id: 6, noticia_id: ID });
  banco.questions.push(item(1, ['PI-13.8'], 'Q1 Item 1 TPS 2020: Sobre a OMC | O painel é uma fase.'));
  rede({ site: false });
  const news = endpoint();
  const lista = await pedir(news, { user: null });
  assert.equal(lista.body.edicao.notas[0].titulo, TITULO);
  assert.match(lista.headers['Cache-Control'], /s-maxage=1800/);
  assert.deepEqual((await pedir(news, { query: { action: 'estado', edicao: '2026-12-21', notas: '1' } })).body.lidas, [ID]);
  assert.equal((await pedir(news, { method: 'POST', body: { action: 'questoes', id: ID } })).body.questoes.length, 1);
});

test('banco fora do ar: a lista pública segue e o pedido do aluno falha com aviso', async () => {
  rede();
  const news = endpoint();
  banco.erro = 'indisponível';
  assert.equal((await pedir(news, { user: null })).body.edicao.notas.length, 1);
  const r = await pedir(news, { query: { action: 'estado', edicao: '2026-12-21' } });
  assert.equal(r.code, 500);
  assert.doesNotMatch(r.body.error, /indisponível/);
});

test('liga uma vez só à prova do mesmo assunto, e nunca a id que a IA inventou', async () => {
  banco.questions.push(
    item(1, ['PI-13.8'], 'Q1 Item 1 TPS 2020: Sobre a OMC | O Órgão de Apelação da OMC revê painéis.'),
    item(2, ['PI-13.8'], 'Q1 Item 2 TPS 2020: Comércio | A soja é exportada.'),
    item(3, ['DIR-31.a'], 'Q2 Item 1 TPS 2021: Direito | A OMC admite terceiras partes.', { subject: 'Direito Internacional' }),
    item(4, ['EN'], 'Q9 Item 1 TPS 2021: Text | The OMC is mentioned.', { subject: 'Inglês' }));
  let chamadas = 0;
  rede({ ia: texto => { chamadas += 1; return /TEMAS\n/.test(texto) ? { assunto: 'OMC', codigos: ['PI-13.8', 'INVENTADO'], termos: ['OMC', 'Estados Unidos'] } : (assert.doesNotMatch(texto, /\[4\]/), { tres: [3, 999], dois: [1] }); } });
  const news = endpoint();
  await pedir(news, { query: { action: 'estado', edicao: '2026-12-21', notas: '1' } });
  const r = await pedir(news, { method: 'POST', body: { action: 'ligar', id: ID } });
  assert.deepEqual(r.body, { ligada: true, assunto: 'OMC', prova: 2, ineditas: 0 });
  assert.deepEqual(banco.noticias[0].questoes, [3, 1]);
  await pedir(news, { method: 'POST', body: { action: 'ligar', id: ID } });
  assert.equal(chamadas, 2);
});

test('questões: prova antes de inédita; nunca feitas, depois erradas, depois certas', async () => {
  banco.noticias.push({ id: ID, titulo: TITULO, data: '2026-12-17', categorias: ['PI-13.8'], questoes: [1, 2, 3], ineditas: [9], ligada_em: 'x', assunto: 'OMC' });
  banco.questions.push(...[1, 2, 3].map(id => item(id, ['PI-13.8'], 'Q1 Item 1 TPS 2020: x | item ' + id)), item(9, ['PI-13.8'], 'Inédita sobre a OMC.', { source: 'noticia', year: null }));
  banco.question_attempts.push({ user_id: 6, question_id: 1, correct: true, attempted_at: '2026-12-02' }, { user_id: 6, question_id: 1, correct: false, attempted_at: '2026-12-01' },
    { user_id: 6, question_id: 2, correct: false, attempted_at: '2026-12-01' }, { user_id: 7, question_id: 3, correct: true, attempted_at: '2026-12-01' });
  const news = endpoint();
  const pedirQ = () => pedir(news, { method: 'POST', body: { action: 'questoes', id: ID } });
  let r = await pedirQ();
  assert.deepEqual(r.body.questoes.map(q => [q.id, q.anterior, q.inedita]), [[3, null, false], [2, false, false], [1, true, false]]);
  banco.noticias[0].questoes = [];
  r = await pedirQ();
  assert.deepEqual(r.body.questoes.map(q => [q.id, q.inedita]), [[9, true]]);
  assert.equal(r.body.proximo, '');
});

test('sem prova nem inédita, traz o tema mais próximo e diz qual é', async () => {
  banco.noticias.push({ id: ID, titulo: TITULO, data: '2026-12-17', categorias: ['PI-13.10'], questoes: [], ineditas: [], ligada_em: 'x', assunto: 'CPAB' });
  banco.questions.push(item(1, ['PI-13.10'], 'Q1 Item 1 TPS 2020: x | TNP'), item(2, ['PI-6', 'PI-13.10'], 'Q1 Item 2 TPS 2020: x | EUA'));
  const r = await pedir(endpoint(), { method: 'POST', body: { action: 'questoes', id: ID } });
  assert.deepEqual(r.body.questoes.map(q => q.id), [1]);
  assert.equal(r.body.proximo, 'Desarmamento e não proliferação');
});

test('o nome do assunto casa por palavra inteira, sem acento, e país não serve de termo', () => {
  assert.equal(nq.temTermo('É preciso afirmar isso', 'firma'), false);
  assert.equal(nq.temTermo('A Convenção de Palermo vale', 'convencao de palermo'), true);
  assert.equal(nq.temTermo('no G-20, o Brasil', 'G-20'), true);
  assert.equal(nq.temTermo('G201', 'G20'), false);
  assert.deepEqual(['Paraguai', 'Estados Unidos', 'comércio', 'OMC', 'Marco de Sendai'].map(nq.termoUtil), [false, false, false, true, true]);
});

test('a amostra da prévia é coerente: toda nota tem questões, com matéria e gabarito', () => {
  const a = require('../public/preview/noticias.json');
  for (const n of a.edicao.notas) {
    const info = a.notas[n.id];
    assert.equal(n.id, idNota(n));
    assert.equal(a.ids[n.id].length, info.prova + info.ineditas);
    for (const id of a.ids[n.id]) {
      const q = a.questoes[id];
      assert.ok(q.subject && /^[ab]$/.test(q.gabarito), String(id));
      assert.equal(q.inedita, info.prova === 0);
      if (q.inedita) assert.match(q.explicacao, /Fonte: /);
    }
  }
});
