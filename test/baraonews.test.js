const test = require('node:test');
const assert = require('node:assert/strict');
const { edicaoDaSemana, lerEdicao, ultimaEdicao, segundosAteProxima, idNota } = require('../lib/baraonews');

global.escapeHtml = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
global.fmtData = v => v.split('-').reverse().join('/');
const front = require('../public/js/baraonews');

const nota = (data, tema, titulo, slug) => `<tr><td><p>${data} &bull; Leitura estimada: 2 min <span>${tema}</span></p>
  <a style="color:#123" href="https://www.gov.br/mre/pt-br/notas-a-imprensa/${slug}">${titulo}</a><p>Resumo de 12/10/2020 que não pode ser copiado.</p>
  <a href="https://baraonews.api.br/questoes/X.html">Ver gabarito</a></td></tr>`;
const PAGINA = `<html><head><title>Semana de exemplo | BarãoNews — CACD</title><style>a{}</style></head><body><h1>Outro</h1>
  <!-- ${nota('01/01/2026', 'X', 'Comentada', 'c')} --><p>3 Notas</p><p>📈 Comércio (1) 🌎 América do Sul (1)</p><table>
  ${nota('17/12/2026', '📈 Comércio / Economia', 'Painel na OMC &amp; tarifas', 'painel')}
  ${nota('15/12/2026', '🏛️ Multilateral / ONU', 'C&uacute;pula do G20 - <b>posi&#231;&atilde;o</b>', 'g20')}
  </table><a href="https://www.gov.br/mre/pt-br/notas-a-imprensa">Fonte oficial: gov.br/mre</a></body></html>`;
const SITEMAP = ['2026-12-14', '2026-12-21', '2026-11-02', '2027-01-04'].map(d => `<url><loc>https://baraonews.api.br/edicoes/${d}.html</loc></url>`).join('');

test('lê título, data e tema de cada nota, sem levar os resumos', () => {
  const e = lerEdicao(PAGINA, '2026-12-21');
  assert.deepEqual(e, {
    titulo: 'Semana de exemplo', data: '2026-12-21', link: 'https://baraonews.api.br/edicoes/2026-12-21.html',
    notas: [
      { id: idNota({ titulo: 'Painel na OMC & tarifas', data: '2026-12-17' }), titulo: 'Painel na OMC & tarifas', data: '2026-12-17', tema: 'Comércio / Economia' },
      { id: idNota({ titulo: 'Cúpula do G20 - posição', data: '2026-12-15' }), titulo: 'Cúpula do G20 - posição', data: '2026-12-15', tema: 'Multilateral / ONU' }
    ]
  });
  assert.doesNotMatch(JSON.stringify(e), /Resumo/);
});

test('página que mudou de formato não vira bloco vazio', () => {
  assert.equal(lerEdicao('<title>Oi</title><p>nada</p>', '2026-12-21'), null);
});

test('escolhe a edição mais nova já publicada', () => {
  assert.equal(ultimaEdicao(SITEMAP, '2026-12-27'), '2026-12-21');
  assert.equal(ultimaEdicao('', '2026-12-27'), null);
});

test('lê só o sitemap e a edição; erro do site vira exceção', async () => {
  const pedidos = [];
  const buscar = async url => { pedidos.push(url); return new Response(url.endsWith('.xml') ? SITEMAP : PAGINA); };
  const e = await edicaoDaSemana({ buscar, agora: Date.parse('2026-12-27T12:00:00Z') });
  assert.equal(e.notas.length, 2);
  assert.deepEqual(pedidos, ['https://baraonews.api.br/sitemap.xml', 'https://baraonews.api.br/edicoes/2026-12-21.html']);
  await assert.rejects(edicaoDaSemana({ buscar: async () => new Response('', { status: 503 }) }), /503/);
});

test('guarda até a segunda seguinte às 17h10 de Brasília', () => {
  const seg = (edicao, agora) => segundosAteProxima(edicao, Date.parse(agora));
  const ate = (agora, fim) => (Date.parse(fim) - Date.parse(agora)) / 1000;
  const domingo = '2026-12-27T12:00:00Z';
  assert.equal(seg('2026-12-21', domingo), ate(domingo, '2026-12-28T20:10:00Z'));
  assert.equal(seg('2026-12-21', '2026-12-28T20:09:00Z'), 60);           // um minuto antes de sair
  assert.equal(seg('2026-12-21', '2026-12-28T20:30:00Z'), 1800);         // atrasou: tenta em 30 min
  assert.equal(seg('2026-12-21', '2026-12-30T12:00:00Z'), 6 * 3600);     // semana sem edição
  assert.equal(seg('2026-12-28', '2026-12-28T20:30:00Z'), ate('2026-12-28T20:30:00Z', '2027-01-04T20:10:00Z'));
  assert.equal(seg('2026-12-28', '2026-12-28T12:00:00Z'), ate('2026-12-28T12:00:00Z', '2027-01-04T20:10:00Z')); // saiu mais cedo
  assert.equal(seg('2026-12-21', '2026-12-29T01:00:00Z'), 1800);         // 22h de segunda em SP
});

test('títulos abrem no BarãoNews, com data em DD/MM/AAAA e texto escapado', () => {
  const e = { titulo: 'A <b>', data: '2026-12-21', notas: [1, 2, 3, 4, 5, 6].map(i => ({ titulo: `Nota ${i} - "x" <i>`, data: '2026-12-15', tema: 'ONU' })) };
  const h = front.html(e);
  const links = [...h.matchAll(/href="([^"]*)"/g)].map(m => m[1]);
  assert.equal(links.length, 7);
  assert.ok(links.every(l => l.startsWith('https://baraonews.api.br/edicoes/2026-12-21.html')));
  assert.equal(links[1], 'https://baraonews.api.br/edicoes/2026-12-21.html#:~:text=Nota%201%20%2D%20%22x%22%20%3Ci%3E');
  assert.match(h, /edição de 21\/12\/2026/);
  assert.match(h, /Ver mais 2 títulos/);
  assert.doesNotMatch(h, /<i>|gov\.br/);
  assert.equal(front.valida({ titulo: 'x', data: '2026-12-21"', notas: [1] }), false);
});

test('carrega antes do app.js, que já desenha o Seu Guia ao abrir', () => {
  const index = require('node:fs').readFileSync('public/index.html', 'utf8');
  assert.ok(index.indexOf('js/baraonews.js') > 0 && index.indexOf('js/baraonews.js') < index.indexOf('js/app.js'));
});

test('falha de leitura: fica a última edição guardada; sem nenhuma, o bloco segue escondido', async () => {
  const caixa = { hidden: true, innerHTML: '' };
  const guardado = {};
  global.document = { getElementById: () => caixa };
  global.localStorage = { getItem: k => guardado[k] || null, setItem: (k, v) => { guardado[k] = v; } };
  const fetchReal = global.fetch;
  const responder = edicao => { global.fetch = async () => ({ ok: true, json: async () => ({ edicao }) }); };
  const edicao = (data, titulo) => ({ titulo, data, notas: [{ titulo: 'N', data, tema: '' }] });
  try {
    global.fetch = async () => { throw new Error('sem rede'); };
    await front.renderBaraoNews();
    assert.equal(caixa.hidden, true);
    responder(null);
    await front.renderBaraoNews();
    assert.equal(caixa.hidden, true);
    responder(edicao('2026-12-21', 'Primeira'));
    await front.renderBaraoNews();
    assert.equal(caixa.hidden, false);
    caixa.hidden = true; caixa.innerHTML = '';
    global.fetch = async () => ({ ok: false, status: 500 });
    await front.renderBaraoNews();
    assert.equal(caixa.hidden, false);
    assert.match(caixa.innerHTML, /Primeira/);
    responder(edicao('2026-12-28', 'Segunda'));
    await front.renderBaraoNews();
    assert.match(caixa.innerHTML, /Segunda/);
  } finally { global.fetch = fetchReal; delete global.document; delete global.localStorage; }
});

test('a questão mostra o item sem o cabeçalho da prova nem a sobra do rodapé', () => {
  assert.deepEqual(front.partes({ enunciado: 'Q32 Item 4 TPS 2022: Sobre a OMC, julgue. | A exceção vale para o artigo. TIPO “A”' }),
    { questao: '32', numero: '4', contexto: 'Sobre a OMC, julgue.', item: 'A exceção vale para o artigo.' });
  assert.deepEqual(front.partes({ enunciado: 'O Tratado vale.' }), { questao: '', numero: '', contexto: '', item: 'O Tratado vale.' });
});

test('notícia lida e botão de questões só aparecem quando a conta respondeu', () => {
  const e = { titulo: 'Edição', data: '2026-12-21', notas: [{ id: 'n1', titulo: 'Um', data: '2026-12-15', tema: 'ONU' }, { id: 'n2', titulo: 'Dois', data: '2026-12-15', tema: '' }] };
  assert.doesNotMatch(front.html(e), /checkbox|news-q/);
  const h = front.html(e, { lidas: { n1: true }, notas: { n1: { ligada: true, prova: 1, ineditas: 0 }, n2: { ligada: true, prova: 0, ineditas: 4 } } });
  assert.match(h, /1 de 2 lidas/);
  assert.equal(h.match(/ checked/g).length, 1);
  assert.match(h, /1 questão de prova/);
  assert.match(h, /4 questões inéditas/);
});
