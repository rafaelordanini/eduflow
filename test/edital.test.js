const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const programa = require('../public/data/edital-2026.json');
const retrato = require('../public/preview/edital.json');
const ed = require('../public/js/edital');

const dados = (vistas, checks) => ({ aulas: Object.fromEntries([1, 2, 3].map(id => [id, { vista: vistas.includes(id) }])), checks: checks || {} });
const t = { id: 'HB-1.1', t: 'x', aulas: [1, 2] };

test('tópico se marca sozinho só quando todas as aulas ligadas foram vistas', () => {
  assert.equal(ed.edEstado(t, dados([])).feito, false);
  const meio = ed.edEstado(t, dados([1]));
  assert.deepEqual([meio.feito, meio.andamento, meio.vistas, meio.total], [false, true, 1, 2]);
  assert.equal(ed.edEstado(t, dados([1, 2])).feito, true);
});

test('o check à mão vale mais que o automático, nos dois sentidos', () => {
  assert.equal(ed.edEstado(t, dados([], { 'HB-1.1': true })).feito, true);
  assert.equal(ed.edEstado(t, dados([1, 2], { 'HB-1.1': false })).feito, false);
  assert.equal(ed.edNovoManual(ed.edEstado(t, dados([]))), true);
  assert.equal(ed.edNovoManual(ed.edEstado(t, dados([1, 2]))), false);
  // clicar de novo volta ao automático, sem deixar linha guardada
  assert.equal(ed.edNovoManual(ed.edEstado(t, dados([1, 2], { 'HB-1.1': false }))), null);
  assert.equal(ed.edNovoManual(ed.edEstado(t, dados([], { 'HB-1.1': true }))), null);
});

test('tópico sem aula ou coberto em parte espera o check à mão', () => {
  const sem = ed.edEstado({ id: 'HM-8', t: 'x' }, dados([]));
  assert.deepEqual([sem.semAula, sem.feito], [true, false]);
  const parcial = { id: 'PI-13.5', t: 'x', aulas: [1], parcial: 'só o mar' };
  assert.deepEqual([ed.edEstado(parcial, dados([1])).feito, ed.edEstado(parcial, dados([1])).andamento], [false, true]);
  assert.equal(ed.edEstado(parcial, dados([1], { 'PI-13.5': true })).feito, true);
});

test('resumo geral soma os tópicos e deixa a língua não escolhida fora', () => {
  const p = { materias: [{ itens: [{ id: 'A', itens: [t, { id: 'HM-8' }] }] }, { foraDaConta: true, itens: [{ id: 'FR-1', aulas: [3] }] }] };
  const r = ed.edResumoGeral(p, dados([1, 2, 3]));
  assert.deepEqual([r.total, r.feitos, r.semAula, r.pct], [2, 1, 1, 50]);
});

test('programa de 2026: dez matérias, ids únicos e aceitos pelo servidor e pela tabela', () => {
  assert.deepEqual(programa.materias.map(m => m.cod), ['PT', 'EN', 'HB', 'HM', 'PI', 'GEO', 'ECO', 'DIR', 'ES', 'FR']);
  assert.deepEqual(programa.materias.filter(m => m.foraDaConta).map(m => m.cod), ['FR']);
  const ids = programa.materias.flatMap(m => ed.edFolhas(m.itens).map(x => x.id));
  assert.equal(new Set(ids).size, ids.length);
  programa.materias.forEach(m => ed.edFolhas(m.itens).forEach(x => assert.ok(!/["<>]/.test(x.t), x.id + ' tem aspas retas ou sinal que quebra a tela')));
  ids.forEach(id => assert.match(id, /^[A-Z]{2,3}-[A-Z0-9.]{1,16}$/));
  assert.match(fs.readFileSync('sql/edital_checks.sql', 'utf8'), /\^\[A-Z\]\{2,3\}-\[A-Z0-9\.\]\{1,16\}\$/);
});

test('toda aula ligada a um tópico existe no Barão', () => {
  programa.materias.forEach(m => ed.edFolhas(m.itens).forEach(x => (x.aulas || []).concat(x.apoio || []).forEach(id =>
    assert.ok(retrato.aulas[id], x.id + ' aponta para a aula ' + id))));
});

test('os temas de Treinar existem no Treino por tema', () => {
  const temas = new Set(require('../public/preview/treino-tema.json').summary.subjects.flatMap(s => s.temas.map(x => s.subject + '|' + x.topic)));
  const visitar = itens => itens.forEach(it => { if (it.treino) it.treino.temas.forEach(x => assert.ok(temas.has(it.treino.materia + '|' + x), x)); visitar(it.itens || []); });
  programa.materias.forEach(m => visitar(m.itens));
});

test('aulas vistas: progresso, Plano Mestre, cópias e aula dividida', () => {
  const { montarAulas } = require('../lib/edital');
  const lessons = [{ id: 1, title: 'A', subject_id: 9 }, { id: 2, title: 'B', subject_id: 9 }, { id: 3, title: 'C', subject_id: 9 }, { id: 4, title: 'cópia de A', subject_id: 9, duplicate_of_id: 1 }];
  const plan = { semanas: [{ materias: [
    { tipo: 'estudo', lesson_id: '2', done: true },
    { tipo: 'estudo', lesson_id: 3, done: true, parte: 1, partes: 2 },
    { tipo: 'revisao', lesson_id: 3, done: true }] }] };
  const aulas = montarAulas(lessons, [{ id: 9, name: 'Economia' }], [{ lesson_id: 4, completed: true }], plan);
  assert.deepEqual(Object.keys(aulas), ['1', '2', '3']);
  assert.deepEqual([aulas[1].vista, aulas[2].vista, aulas[3].vista, aulas[1].materia], [true, true, false, 'Economia']);
});

test('rota, menu e ordem dos scripts; nomes sem repetição', () => {
  const app = fs.readFileSync('public/js/app.js', 'utf8');
  assert.match(fs.readFileSync('api/activity/index.js', 'utf8'), /resource === 'edital'/);
  assert.match(app, /view:'student-edital'/);
  assert.match(app, /case 'student-edital':\s+renderStudentEdital\(\)/);
  const html = fs.readFileSync('public/index.html', 'utf8');
  assert.ok(html.indexOf('js/edital.js') > html.indexOf('js/app.js'));
  const names = f => [...fs.readFileSync('public/js/' + f, 'utf8').matchAll(/^function (\w+)\(/gm)].map(m => m[1]);
  const outros = new Set(['app.js', 'treino-tema.js', 'leitor.js', 'tempo-liquido.js', 'paisagem.js'].flatMap(names));
  names('edital.js').forEach(n => assert.ok(!outros.has(n), n));
});

// Player da aula com vídeo, tela e servidor de mentira.
async function abrirVideo(concluida, opcoes) {
  opcoes = opcoes || {};
  const vm = require('node:vm');
  const app = fs.readFileSync('public/js/app.js', 'utf8');
  const corpo = app.slice(app.indexOf('var _lessonVideoTeardown = null;'), app.indexOf('function findLessonAndRender('));
  const alvo = () => { const l = {}; return { l, addEventListener: (e, f) => (l[e] = l[e] || []).push(f), removeEventListener: (e, f) => { l[e] = (l[e] || []).filter(x => x !== f); }, emitir: e => (l[e] || []).slice().forEach(f => f({ type: e })) }; };
  const video = Object.assign(alvo(), { currentTime: 0, duration: 6000, paused: false, setAttribute() {}, pause() {} });
  const eventos = [];
  const toggle = { checked: concluida, atributos: {}, setAttribute(k, v) { this.atributos[k] = v; }, dispatchEvent(e) { eventos.push([e.type, this.checked, this.atributos['data-sozinha']]); } };
  const caixa = { innerHTML: '', appendChild() {}, setAttribute() {} };
  const relogio = { agora: 1e12 };
  const guardado = opcoes.guardado || {}, envios = [];
  const ctx = {
    state: { user: { id: opcoes.userId != null ? opcoes.userId : 6 } },
    console, clearTimeout() {}, setTimeout() { return 1; }, setInterval() { return 1; }, clearInterval() {}, encodeURIComponent, Math, JSON,
    localStorage: { getItem: k => k in guardado ? guardado[k] : null, setItem: (k, v) => { guardado[k] = v; } },
    Date: { now: () => relogio.agora }, Event: function(type) { this.type = type; },
    document: Object.assign(alvo(), { visibilityState: 'visible', createElement: () => video, getElementById: id => id === 'complete-toggle' ? toggle : id === 'lesson-video-box' ? caixa : null }),
    window: alvo(), formatTime: String, escapeHtml: String, isVisualPreview: () => false,
    API: { request: () => Promise.resolve({ url: 'https://x/v.mp4' }), saveProgress: p => { envios.push(p.current_time_seconds); return Promise.resolve({}); } }
  };
  vm.createContext(ctx);
  vm.runInContext(corpo, ctx);
  ctx.setupLessonVideo({ embed_url: 'x' }, Object.assign({ completed: concluida, current_time_seconds: 0 }, opcoes.prog), 34, 'História do Brasil');
  await new Promise(r => setImmediate(r));
  video.emitir('loadedmetadata');
  return { ctx, video, toggle, eventos, guardado, envios, tocar(seg) { video.currentTime = seg; relogio.agora += 21000; video.emitir('timeupdate'); } };
}

test('vídeo visto até o fim conclui a aula sozinho, uma vez só', async () => {
  const p = await abrirVideo(false);
  p.tocar(3000);
  assert.deepEqual(p.eventos, []);
  p.tocar(5900);
  assert.deepEqual(p.eventos, [['change', true, '1']]);
  p.toggle.checked = false; // ele desmarca à mão: o fim do vídeo não marca de novo
  p.video.emitir('ended');
  assert.equal(p.eventos.length, 1);
  assert.equal(p.toggle.checked, false);
});

test('pausada no fim não conta; o evento de fim conta; aula já concluída fica como está', async () => {
  const pausada = await abrirVideo(false);
  pausada.video.paused = true;
  pausada.tocar(5900);
  assert.deepEqual(pausada.eventos, []);
  pausada.video.emitir('ended');
  assert.equal(pausada.eventos.length, 1);
  const feita = await abrirVideo(true);
  feita.video.emitir('ended');
  assert.deepEqual(feita.eventos, []);
});

test('o fim do vídeo conclui a aula e o minuto continua guardado no aparelho e no servidor', async () => {
  const p = await abrirVideo(false);
  p.tocar(3000);
  assert.equal(JSON.parse(p.guardado['eduflow.lessonPos.6.34']).sec, 3000);
  p.tocar(5900);
  await new Promise(r => setImmediate(r));
  assert.deepEqual(p.envios, [3000, 5900]);
  assert.equal(p.toggle.checked, true);
});

test('ajuste do minuto à mão: fechar o player não grava o minuto antigo por cima', async () => {
  const p = await abrirVideo(false);
  p.tocar(120);
  p.video.paused = true;
  await new Promise(r => setImmediate(r));
  const antes = p.envios.length;
  // o botão de ajuste grava 600 no servidor e fecha o player sem gravar
  p.ctx.stopLessonVideo(true);
  p.ctx.lessonPosStore(34, 600, true);
  await new Promise(r => setImmediate(r));
  assert.equal(p.envios.length, antes);
  assert.equal(JSON.parse(p.guardado['eduflow.lessonPos.6.34']).sec, 600);
  // sem o ajuste, fechar continua gravando onde parou
  const q = await abrirVideo(false);
  q.tocar(130);
  q.ctx.stopLessonVideo();
  await new Promise(r => setImmediate(r));
  assert.equal(q.envios[q.envios.length - 1], 130);
});

test('o minuto guardado no aparelho é de cada usuário', async () => {
  const guardado = {};
  const a = await abrirVideo(false, { guardado, userId: 6 });
  a.video.paused = true;
  a.tocar(900);
  a.ctx.stopLessonVideo();
  // outra pessoa no mesmo navegador, sem progresso nessa aula
  const b = await abrirVideo(false, { guardado, userId: 9 });
  await new Promise(r => setImmediate(r));
  assert.deepEqual(b.envios, []);
  assert.equal(b.ctx.lessonResumePoint(34, { current_time_seconds: 0 }).sec, 0);
  assert.equal(JSON.parse(guardado['eduflow.lessonPos.6.34']).sec, 900);
  assert.equal(guardado['eduflow.lessonPos.9.34'], undefined);
});

test('o menu completo, com Edital, aparece na matéria, na aula e na dissertativa', () => {
  const app = fs.readFileSync('public/js/app.js', 'utf8');
  assert.equal((app.match(/renderNavbar\(studentNav\(\)\)/g) || []).length >= 3, true);
  assert.doesNotMatch(app, /renderNavbar\(\[\{view:'student-dashboard'/);
});

test('concluir no meio do vídeo não redesenha a tela', () => {
  assert.match(fs.readFileSync('public/js/app.js', 'utf8'), /if \(!sozinha\) render\(\);/);
});

// Handler com banco e sessão de mentira, para não depender das bibliotecas instaladas.
function comBanco(tabelas, gravados) {
  const Module = require('node:module');
  const semErro = { data: [], error: null };
  const from = nome => {
    const op = { filtros: {} };
    const q = {
      select: () => q, order: () => q, limit: () => q,
      eq: (c, v) => { op.filtros[c] = v; return q; },
      maybeSingle: () => q,
      upsert: linha => { op.tipo = 'upsert'; op.linha = linha; return q; },
      delete: () => { op.tipo = 'delete'; return q; },
      then: (ok, ruim) => {
        if (op.tipo) gravados.push(Object.assign({ nome }, op));
        return Promise.resolve(tabelas[nome] || semErro).then(ok, ruim);
      }
    };
    return q;
  };
  const load = Module._load;
  Module._load = function(req, parent, isMain) {
    if (req === '../supabase') return { getSupabase: () => ({ from }) };
    if (req === '../middleware') return { cors: () => false, requireAuth: () => ({ id: 6 }) };
    return load.call(this, req, parent, isMain);
  };
  const path = require.resolve('../lib/endpoints/edital');
  delete require.cache[path];
  try { return require(path); } finally { Module._load = load; delete require.cache[path]; }
}
async function chamar(handler, method, body) {
  const res = { status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await handler({ method, query: {}, body }, res);
  return res;
}

test('endpoint: devolve aulas e checks, guarda, volta ao automático e recusa tópico estranho', async () => {
  const gravados = [];
  const h = comBanco({
    lessons: { data: [{ id: 1, title: 'A', subject_id: 2 }], error: null }, subjects: { data: [{ id: 2, name: 'Economia' }], error: null },
    progress: { data: [{ lesson_id: 1, completed: true }], error: null }, macro_plans: { data: null, error: null },
    edital_checks: { data: [{ topico: 'ECO-5', marcado: true }], error: null }
  }, gravados);
  const get = await chamar(h, 'GET');
  assert.deepEqual(get.body, { aulas: { 1: { titulo: 'A', materia: 'Economia', vista: true } }, checks: { 'ECO-5': true }, guardaChecks: true });
  assert.equal((await chamar(h, 'POST', { topico: 'ECO-5', marcado: false })).code, 200);
  assert.deepEqual([gravados[0].tipo, gravados[0].linha.user_id, gravados[0].linha.topico, gravados[0].linha.marcado], ['upsert', 6, 'ECO-5', false]);
  assert.equal((await chamar(h, 'POST', { topico: 'ECO-5', marcado: null })).code, 200);
  assert.deepEqual([gravados[1].tipo, gravados[1].filtros], ['delete', { user_id: 6, topico: 'ECO-5' }]);
  assert.equal((await chamar(h, 'POST', { topico: 'x; drop', marcado: true })).code, 400);
  assert.equal((await chamar(h, 'POST', { topico: 'ECO-5' })).code, 400);
  assert.equal(gravados.length, 2);
});

test('endpoint: sem a tabela no banco, a tela ainda abre com as aulas', async () => {
  const h = comBanco({ edital_checks: { data: null, error: { code: 'PGRST205', message: 'x' } } }, []);
  const get = await chamar(h, 'GET');
  assert.deepEqual([get.code, get.body.guardaChecks, get.body.checks], [200, false, {}]);
  assert.equal((await chamar(h, 'POST', { topico: 'ECO-5', marcado: true })).code, 503);
});

test('foguinhos: cada fase bate com as provas classificadas e fica em minoria', () => {
  const inc = require('../data/edital-incidencia.json');
  const ids = new Set(programa.materias.flatMap(m => ed.edFolhas(m.itens).map(x => x.id)));
  [['tps', 1, 10], ['discursivas', 2, 20]].forEach(([fonte, fase, total]) => {
    const { cortes, provas } = programa.incidencia['fase' + fase];
    assert.equal(provas.length, total);
    const caiu = {};
    Object.entries(inc[fonte]).forEach(([q, lista]) => lista.forEach(id => {
      assert.ok(ids.has(id), id);
      assert.ok(provas.includes(Number(q.slice(0, 4))), q);
      (caiu[id] = caiu[id] || new Set()).add(q.slice(0, 4));
    }));
    programa.materias.forEach(m => {
      const folhas = ed.edFolhas(m.itens);
      if (cortes[m.cod]) folhas.forEach(x => {
        const n = (caiu[x.id] || new Set()).size;
        assert.equal(x['fase' + fase], n, x.id);
        assert.equal(!!x['quente' + fase], n >= cortes[m.cod], x.id);
      });
      const quentes = folhas.filter(x => x['quente' + fase]).length;
      assert.ok(quentes <= folhas.length / 3, m.cod);
      assert.equal(quentes > 0, !!cortes[m.cod] || m.cod === 'PT', m.cod);
    });
  });
  assert.equal(programa.incidencia.fase2.cortes.HM, undefined, 'História Mundial não tem 2ª fase');
});

test('foguinhos nas aulas, nos filtros e no resumo', () => {
  const p = { materias: [{ itens: [{ id: 'A', fase1: 6, quente1: true, aulas: [1], apoio: [3] }, { id: 'B', fase1: 9, fase2: 7, quente1: true, quente2: true, aulas: [1] }, { id: 'C', fase1: 2, fase2: 8, quente2: true, aulas: [2] }, { id: 'D' }] }] };
  const q = ed.edAulasQuentes(p);
  assert.deepEqual(Object.keys(q), ['1', '2']);
  assert.deepEqual([q[1].quente1.map(x => x.id), q[1].quente2.map(x => x.id), q[2].quente1.length], [['B', 'A'], ['B'], 0]);
  const d = dados([1]);
  const passa = f => p.materias[0].itens.filter(x => ed.edPassaFiltro(ed.edEstado(x, d), f, x)).map(x => x.id).join('');
  assert.deepEqual([passa('quente1'), passa('quente2'), passa('quentes')], ['AB', 'BC', 'B']);
  const r = ed.edResumoGeral(p, d);
  assert.deepEqual([r.quente1, r.quente1Feitos, r.quente2, r.quente2Feitos], [2, 2, 2, 1]);
});
