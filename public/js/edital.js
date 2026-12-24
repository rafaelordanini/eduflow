/* ============================================================
   EDITAL DO CACD — tópicos por matéria, com check
   O programa vem de /data/edital-2026.json (cada tópico já diz quais aulas
   o cobrem). Regra do check: o tópico se marca sozinho quando todas as aulas
   ligadas a ele foram vistas; o check ou o desmarcar feito à mão sempre vale
   mais. Tópico "parcial" (a aula cobre só um pedaço) espera o check à mão.
   Foguinhos: "fase1" e "fase2" dizem em quantas provas de cada fase o tópico
   caiu (10 últimas na 1ª fase, 20 últimas na 2ª); "quente1" (vermelho) e
   "quente2" (azul) marcam os que passaram do corte da matéria. A contagem,
   questão por questão, está em data/edital-incidencia.json. Uma aula leva o
   foguinho de cada cor quando cobre ao menos um tópico daquela cor.
   Carregado depois de app.js.
   ============================================================ */
var ED_ABERTAS_KEY = 'eduflow.edital.abertas.v1';
var ED_FILTROS = [['todos', 'Todos'], ['quente1', 'Fortes na 1ª fase'], ['quente2', 'Fortes na 2ª fase'], ['quentes', 'Nas duas'], ['falta', 'Falta estudar'], ['andamento', 'Em andamento'], ['semaula', 'Sem aula no Barão'], ['feitos', 'Estudados']];
var _ed = { programa: null, dados: null, filtro: 'todos', abertas: null, scroll: 0 };

/* ---------- contas (sem tela) ---------- */
function edFolhas(itens) {
    return (itens || []).reduce(function(out, it) { return out.concat(it.itens ? edFolhas(it.itens) : [it]); }, []);
}

function edEstado(topico, dados) {
    var aulas = topico.aulas || [];
    var vistas = aulas.filter(function(id) { return dados.aulas[id] && dados.aulas[id].vista; }).length;
    var auto = aulas.length > 0 && vistas === aulas.length && !topico.parcial;
    var manual = Object.prototype.hasOwnProperty.call(dados.checks, topico.id) ? dados.checks[topico.id] : null;
    var feito = manual === null ? auto : manual;
    return { feito: feito, auto: auto, manual: manual, vistas: vistas, total: aulas.length, semAula: aulas.length === 0, andamento: !feito && vistas > 0 };
}

function edResumo(itens, dados) {
    var r = { total: 0, feitos: 0, andamento: 0, semAula: 0, quente1: 0, quente1Feitos: 0, quente2: 0, quente2Feitos: 0 };
    edFolhas(itens).forEach(function(t) {
        var e = edEstado(t, dados);
        r.total++;
        if (e.feito) r.feitos++;
        if (e.andamento) r.andamento++;
        if (e.semAula) r.semAula++;
        ['quente1', 'quente2'].forEach(function(q) { if (t[q]) { r[q]++; if (e.feito) r[q + 'Feitos']++; } });
    });
    r.pct = r.total ? Math.round(r.feitos / r.total * 100) : 0;
    return r;
}

// Total do edital: as matérias marcadas como foraDaConta (a língua não escolhida) não entram.
function edResumoGeral(programa, dados) {
    return edResumo(programa.materias.reduce(function(out, m) { return m.foraDaConta ? out : out.concat(m.itens); }, []), dados);
}

// O que guardar quando ele clica: igual ao automático não precisa de linha (null).
function edNovoManual(estado) {
    var novo = !estado.feito;
    return novo === estado.auto ? null : novo;
}

function edPassaFiltro(estado, filtro, topico) {
    if (filtro === 'quente1' || filtro === 'quente2') return !!topico[filtro];
    if (filtro === 'quentes') return !!(topico.quente1 && topico.quente2);
    if (filtro === 'falta') return !estado.feito;
    if (filtro === 'andamento') return estado.andamento;
    if (filtro === 'semaula') return estado.semAula;
    if (filtro === 'feitos') return estado.feito;
    return true;
}

// Tópicos ligados a uma aula, com a matéria do edital.
function edTopicosDaAula(programa, aulaId) {
    var out = [];
    programa.materias.forEach(function(m) {
        edFolhas(m.itens).forEach(function(t) { if ((t.aulas || []).indexOf(aulaId) >= 0) out.push({ materia: m, topico: t }); });
    });
    return out;
}

// Aulas com foguinho: { id da aula: { quente1: [tópicos], quente2: [tópicos] } }, do mais ao menos cobrado.
function edAulasQuentes(programa) {
    var out = {};
    programa.materias.forEach(function(m) {
        edFolhas(m.itens).forEach(function(t) {
            if (t.quente1 || t.quente2) (t.aulas || []).forEach(function(id) {
                var a = out[id] = out[id] || { quente1: [], quente2: [] };
                if (t.quente1) a.quente1.push(t);
                if (t.quente2) a.quente2.push(t);
            });
        });
    });
    Object.keys(out).forEach(function(id) {
        out[id].quente1.sort(function(a, b) { return b.fase1 - a.fase1; });
        out[id].quente2.sort(function(a, b) { return b.fase2 - a.fase2; });
    });
    return out;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { edFolhas: edFolhas, edEstado: edEstado, edResumo: edResumo, edResumoGeral: edResumoGeral, edNovoManual: edNovoManual, edPassaFiltro: edPassaFiltro, edTopicosDaAula: edTopicosDaAula, edAulasQuentes: edAulasQuentes };
}

/* ---------- dados ---------- */
function edPrograma() {
    return _ed.programa ? Promise.resolve(_ed.programa) : fetch('/data/edital-2026.json').then(function(r) {
        if (!r.ok) throw new Error('Não achei o programa do edital.');
        return r.json();
    }).then(function(p) { return (_ed.programa = p); });
}

function edCarregar() {
    return Promise.all([edPrograma(), API.request('GET', '/api/activity?resource=edital')]).then(function(r) {
        _ed.dados = r[1];
        return _ed;
    });
}

function edAbertas() {
    if (!_ed.abertas) { try { _ed.abertas = JSON.parse(localStorage.getItem(ED_ABERTAS_KEY) || '{}') || {}; } catch (e) { _ed.abertas = {}; } }
    return _ed.abertas;
}

/* ---------- tela ---------- */
function renderStudentEdital() {
    var app = document.getElementById('app');
    app.innerHTML = renderNavbar(studentNav()) + '<div class="container"><div class="page-content ed-page">' +
        zenTitle('fa-list-check', 'Edital do CACD 2026', 'Cada tópico do programa, por matéria. Aula vista marca o tópico; o seu check vale mais.') +
        '<div id="ed-area"><div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i> Abrindo o edital…</div></div></div></div>';
    if (_ed.programa && _ed.dados) edDesenhar();
    var volta = _ed.scroll;
    _ed.scroll = 0;
    edCarregar().then(function() {
        if (state.view !== 'student-edital') return;
        edDesenhar();
        if (volta) window.scrollTo(0, volta);
    }).catch(function(err) {
        var area = document.getElementById('ed-area');
        if (area) area.innerHTML = '<div class="card">Não consegui abrir o edital agora. ' + escapeHtml((err && err.message) || '') + ' <button class="btn btn-secondary btn-sm" onclick="renderStudentEdital()">Tentar de novo</button></div>';
    });
}

function edDesenhar() {
    var area = document.getElementById('ed-area');
    if (!area) return;
    area.innerHTML = '<div id="ed-geral">' + edGeralHtml() + '</div>' +
        '<div class="ed-filtros" role="group" aria-label="Mostrar">' + ED_FILTROS.map(function(f) {
            return '<button type="button" class="tt-tab' + (_ed.filtro === f[0] ? ' active' : '') + '" aria-pressed="' + (_ed.filtro === f[0]) + '" onclick="edFiltrar(\'' + f[0] + '\')">' + (f[0] === 'quente1' || f[0] === 'quentes' ? edFogoIcone(1) + ' ' : '') + (f[0] === 'quente2' || f[0] === 'quentes' ? edFogoIcone(2) + ' ' : '') + f[1] + '</button>';
        }).join('') + '</div>' + edLegendaHtml() +
        (_ed.dados.guardaChecks === false ? '<p class="ed-aviso"><i class="fas fa-circle-info"></i> Os checks à mão ainda não são guardados aqui; os das aulas já contam.</p>' : '') +
        '<div id="ed-materias">' + _ed.programa.materias.map(edMateriaHtml).join('') + '</div>' +
        '<p class="ed-fonte">' + escapeHtml(_ed.programa.fonte) + ' Monitorias e aulas de revisão são reforço e não contam para o check.</p>' +
        '<p class="ed-fonte">' + edRegraFogoHtml(_ed.programa.incidencia) + '</p>';
}

function edFogoIcone(fase) { return '<i class="fas fa-fire ed-fogo f' + fase + '" aria-hidden="true"></i>'; }

function edFaseHtml(fase, n, total) {
    return '<span class="ed-quente f' + fase + '">' + edFogoIcone(fase) + ' ' + fase + 'ª fase: ' + n + ' de ' + total + '</span>';
}

// Economia tem uma prova da 2ª fase a menos na conta (o caderno de 2012 não pôde ser lido).
function edTotalFase2(id) {
    var f = _ed.programa.incidencia.fase2;
    return f.provas.length - (f.semProva[id.split('-')[0]] || []).length;
}

function edFogoHtml(t) {
    return (t.quente1 ? ' ' + edFaseHtml(1, t.fase1, _ed.programa.incidencia.fase1.provas.length) : '') +
        (t.quente2 ? ' ' + edFaseHtml(2, t.fase2, edTotalFase2(t.id)) : '');
}

function edLegendaHtml() {
    return '<p class="ed-legenda"><span>' + edFogoIcone(1) + ' cai muito na 1ª fase</span><span>' + edFogoIcone(2) + ' cai muito na 2ª fase</span><span>' + edFogoIcone(1) + edFogoIcone(2) + ' nas duas</span></p>';
}

function edRegraFogoHtml(inc) {
    var a = inc.fase1.cortes, b = inc.fase2.cortes;
    return edFogoIcone(1) + ' caiu em pelo menos ' + a.HB + ' das 10 últimas provas da 1ª fase, de 2016 a 2026 (' + a.PI + ' em Política Internacional e ' + a.ECO + ' em Economia). ' +
        edFogoIcone(2) + ' caiu em pelo menos ' + b.PI + ' das 20 últimas provas da 2ª fase, de 2006 a 2026 (' + b.GEO + ' em Geografia, ' + b.HB + ' em História do Brasil e Economia; falta a prova de Economia de 2012). ' +
        'História Mundial não tem 2ª fase. Em Português, valem a interpretação de texto na 1ª fase e a redação na 2ª. Línguas estrangeiras não têm foguinho, porque o edital só lista as partes da prova.';
}

function edGeralHtml() {
    var g = edResumoGeral(_ed.programa, _ed.dados);
    var linhas = _ed.programa.materias.map(function(m) {
        var r = edResumo(m.itens, _ed.dados);
        return '<button type="button" class="ed-mini" onclick="edIrPara(\'' + m.cod + '\')"><span class="ed-mini-nome">' + escapeHtml(m.nome) + '</span>' +
            '<span class="ed-barra"><span style="width:' + r.pct + '%"></span></span><span class="ed-mini-pct">' + (m.foraDaConta ? 'fora da conta' : r.pct + '%') + '</span></button>';
    }).join('');
    return '<div class="card ed-geral"><div class="ed-geral-num"><div class="ed-pct">' + g.pct + '%</div><div class="ed-pct-leg">do edital estudado</div>' +
        '<p><strong>' + g.feitos + '</strong> de ' + g.total + ' tópicos</p><p>' + g.andamento + ' em andamento</p><p>' + g.semAula + ' sem aula no Barão</p><p>' + edFogoIcone(1) + ' ' + g.quente1Feitos + ' de ' + g.quente1 + ' da 1ª fase</p><p>' + edFogoIcone(2) + ' ' + g.quente2Feitos + ' de ' + g.quente2 + ' da 2ª fase</p></div>' +
        '<div class="ed-geral-mats">' + linhas + '</div></div>';
}

function edMateriaHtml(m) {
    var r = edResumo(m.itens, _ed.dados);
    var corpo = m.itens.map(function(it) { return edNoHtml(it, m, 0); }).join('');
    if (_ed.filtro !== 'todos' && !corpo) return '';
    var aberta = _ed.filtro !== 'todos' || !!edAbertas()[m.cod];
    return '<section class="card ed-materia" id="ed-m-' + m.cod + '">' +
        '<button type="button" class="ed-materia-top" aria-expanded="' + aberta + '" onclick="edAbrir(\'' + m.cod + '\')">' +
            '<i class="fas ' + subjectIcon(m.nome === 'Direito' ? 'Direito Interno' : m.nome) + ' ed-ico"></i>' +
            '<span class="ed-materia-nome"><strong>' + escapeHtml(m.nome) + '</strong><small>' + escapeHtml(m.fases) + (m.foraDaConta ? ' · você escolheu Espanhol, então não entra na conta' : '') + '</small></span>' +
            '<span class="ed-conta" id="ed-c-' + m.cod + '">' + edContaHtml(r) + '</span>' +
            '<i class="fas fa-chevron-down ed-seta"></i></button>' +
        '<div class="ed-topicos"' + (aberta ? '' : ' hidden') + '>' + corpo + '</div></section>';
}

function edContaHtml(r) {
    return '<span class="ed-barra"><span style="width:' + r.pct + '%"></span></span><span>' + r.feitos + ' de ' + r.total + '</span>';
}

function edNoHtml(it, m, nivel) {
    if (!it.itens) return edPassaFiltro(edEstado(it, _ed.dados), _ed.filtro, it) ? edTopicoHtml(it, m) : '';
    var filhos = it.itens.map(function(f) { return edNoHtml(f, m, nivel + 1); }).join('');
    if (!filhos) return '';
    return '<div class="ed-grupo ed-nivel-' + nivel + '"><div class="ed-grupo-top"><h4>' + (it.n ? '<span class="ed-n">' + it.n + '</span> ' : '') + escapeHtml(it.t) + '</h4>' + edTreinoHtml(it) + '</div>' + filhos + '</div>';
}

function edTreinoHtml(it) {
    if (!it.treino) return '';
    return '<div class="ed-treino"><span>Treinar questões:</span> ' + it.treino.temas.map(function(tema) {
        return '<button type="button" onclick="openTreinoTema(' + escapeHtml(_js(it.treino.materia)) + ',' + escapeHtml(_js(tema)) + ')">' + escapeHtml(tema) + '</button>';
    }).join('') + '</div>';
}

function edTopicoHtml(t, m) {
    var e = edEstado(t, _ed.dados);
    // Tópicos longos de Direito: a primeira frase é o título, o resto vem menor.
    var corte = m.cod === 'DIR' ? t.t.search(/\. (?=[A-ZÀ-Ú])/) : -1;
    var titulo = corte > 0 ? t.t.slice(0, corte) : t.t;
    var resto = corte > 0 ? t.t.slice(corte + 2) : '';
    return '<div class="ed-topico' + (e.feito ? ' feito' : '') + '" id="ed-t-' + t.id.replace(/\./g, '_') + '">' +
        '<button type="button" class="ed-check" role="checkbox" aria-checked="' + e.feito + '" aria-label="' + escapeHtml('Estudei: ' + titulo) + '" onclick="edMarcar(\'' + t.id + '\')"><i class="fas fa-check"></i></button>' +
        '<div class="ed-topico-corpo"><div class="ed-topico-t" onclick="edMarcar(\'' + t.id + '\')">' + (t.n ? '<span class="ed-n">' + t.n + '</span> ' : '') + escapeHtml(titulo) + edFogoHtml(t) + (resto ? '<small>' + escapeHtml(resto) + '</small>' : '') + '</div>' +
        edAulasHtml(t, m, e) + '</div></div>';
}

function edAulaLink(id, m) {
    var a = _ed.dados.aulas[id];
    if (!a) return '';
    var outra = m.materiasBarao.indexOf(a.materia) < 0 ? a.materia + ': ' : '';
    return '<button type="button" class="ed-aula' + (a.vista ? ' vista' : '') + '" onclick="edAbrirAula(' + Number(id) + ')" title="' + (a.vista ? 'Aula vista' : 'Abrir a aula') + '"><i class="fas ' + (a.vista ? 'fa-circle-check' : 'fa-circle-play') + '"></i> ' + escapeHtml(outra + a.titulo) + '</button>';
}

function edAulasHtml(t, m, e) {
    var out = '';
    var links = (t.aulas || []).map(function(id) { return edAulaLink(id, m); }).join('');
    if (e.semAula) out += '<span class="ed-selo gap">Sem aula no Barão</span>';
    else if (e.total > 4) out += '<details class="ed-mais"><summary>' + e.vistas + ' de ' + e.total + ' aulas vistas</summary>' + links + '</details>';
    else out += (e.total > 1 ? '<span class="ed-selo">' + e.vistas + ' de ' + e.total + ' aulas vistas</span>' : '') + links;
    var apoio = (t.apoio || []).map(function(id) { return edAulaLink(id, m); }).join('');
    if (apoio) out += '<details class="ed-mais"><summary>' + (e.semAula ? 'Aulas que tocam no assunto' : 'Para aprofundar') + '</summary>' + apoio + '</details>';
    if (t.parcial) out += '<p class="ed-nota">' + escapeHtml(t.parcial) + (e.feito ? '' : ' Marque quando completar.') + '</p>';
    if (e.manual === false && e.auto) out += '<p class="ed-nota">Você desmarcou este tópico; as aulas dele já foram vistas.</p>';
    if (e.manual === true) out += '<p class="ed-nota ed-seu">Marcado por você.</p>';
    return '<div class="ed-aulas">' + out + '</div>';
}

/* ---------- ações ---------- */
function edAchar(id) {
    var achado = null;
    _ed.programa.materias.some(function(m) {
        var t = edFolhas(m.itens).filter(function(x) { return x.id === id; })[0];
        if (t) achado = { materia: m, topico: t };
        return !!t;
    });
    return achado;
}

function edAtualizar(alvo) {
    var linha = document.getElementById('ed-t-' + alvo.topico.id.replace(/\./g, '_'));
    var foco = linha && linha.contains(document.activeElement);
    if (linha) linha.outerHTML = edTopicoHtml(alvo.topico, alvo.materia);
    if (foco) document.getElementById('ed-t-' + alvo.topico.id.replace(/\./g, '_')).querySelector('.ed-check').focus();
    var conta = document.getElementById('ed-c-' + alvo.materia.cod);
    if (conta) conta.innerHTML = edContaHtml(edResumo(alvo.materia.itens, _ed.dados));
    var geral = document.getElementById('ed-geral');
    if (geral) geral.innerHTML = edGeralHtml();
}

function edMarcar(id) {
    var alvo = edAchar(id);
    if (!alvo) return;
    var antes = edEstado(alvo.topico, _ed.dados).manual;
    var novo = edNovoManual(edEstado(alvo.topico, _ed.dados));
    function por(valor) { if (valor === null) delete _ed.dados.checks[id]; else _ed.dados.checks[id] = valor; edAtualizar(alvo); }
    por(novo);
    API.request('POST', '/api/activity?resource=edital', { topico: id, marcado: novo }).catch(function(err) {
        por(antes);
        showToast((err && err.message) || 'Não consegui guardar o check.', 'error');
    });
}

function edFiltrar(f) { _ed.filtro = f; edDesenhar(); }

function edAbrir(cod) {
    if (_ed.filtro !== 'todos') return;
    var abertas = edAbertas();
    abertas[cod] = !abertas[cod];
    try { localStorage.setItem(ED_ABERTAS_KEY, JSON.stringify(abertas)); } catch (e) {}
    var sec = document.getElementById('ed-m-' + cod);
    if (!sec) return;
    sec.querySelector('.ed-topicos').hidden = !abertas[cod];
    sec.querySelector('.ed-materia-top').setAttribute('aria-expanded', String(!!abertas[cod]));
}

function edIrPara(cod) {
    if (_ed.filtro !== 'todos') edFiltrar('todos');
    if (!edAbertas()[cod]) edAbrir(cod);
    var sec = document.getElementById('ed-m-' + cod);
    if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function edAbrirAula(id) {
    _ed.scroll = window.scrollY;
    navigate('student-lesson', { lessonId: id });
}

/* ---------- na página da aula: os tópicos que ela cobre ---------- */
function edMountLesson(lid) {
    edCarregar().then(function() {
        var box = document.getElementById('lesson-edital');
        if (!box || state.selectedLessonId !== lid) return;
        var ligados = edTopicosDaAula(_ed.programa, lid);
        if (!ligados.length) { box.innerHTML = ''; return; }
        box.innerHTML = '<div class="progress-card ed-na-aula"><h3><i class="fas fa-list-check"></i> Esta aula no edital</h3><ul>' + ligados.map(function(l) {
            var e = edEstado(l.topico, _ed.dados);
            var falta = e.feito ? 'estudado' : (l.topico.parcial ? 'a aula cobre só uma parte' : e.vistas + ' de ' + e.total + (e.total === 1 ? ' aula vista' : ' aulas vistas'));
            return '<li class="' + (e.feito ? 'feito' : '') + '"><i class="fas ' + (e.feito ? 'fa-circle-check' : 'fa-circle') + '"></i> <span>' + escapeHtml(l.materia.nome) + ' ' + l.topico.n + ' · ' + escapeHtml(l.topico.t.length > 110 ? l.topico.t.slice(0, 107).replace(/\s+\S*$/, '') + '…' : l.topico.t) + edFogoHtml(l.topico) + ' <small>(' + falta + ')</small></span></li>';
        }).join('') + '</ul><button class="btn btn-secondary btn-sm" onclick="navigate(\'student-edital\')">Ver o edital</button></div>';
    }).catch(function() {});
}

/* ---------- na lista de aulas da matéria: foguinho nas que cobrem os temas mais cobrados ---------- */
function edMountAulas() {
    var linhas = document.querySelectorAll('.lesson-item[data-aula]');
    if (!linhas.length) return;
    edPrograma().then(function(programa) {
        var quentes = edAulasQuentes(programa), algum = false;
        Array.prototype.forEach.call(linhas, function(el) {
            var q = quentes[el.getAttribute('data-aula')];
            if (!q || el.querySelector('.ed-fogo')) return;
            algum = true;
            el.querySelector('.lesson-title').insertAdjacentHTML('afterbegin', (q.quente1.length ? edFogoIcone(1) + ' ' : '') + (q.quente2.length ? edFogoIcone(2) + ' ' : ''));
            el.querySelector('.lesson-meta').insertAdjacentHTML('beforeend', '<span class="ed-fases">' +
                (q.quente1.length ? '<span class="ed-quente f1">1ª fase: ' + q.quente1[0].fase1 + ' de ' + programa.incidencia.fase1.provas.length + ' provas</span>' : '') +
                (q.quente2.length ? '<span class="ed-quente f2">2ª fase: ' + q.quente2[0].fase2 + ' de ' + edTotalFase2(q.quente2[0].id) + ' provas</span>' : '') + '</span>');
            el.title = 'Mais cobrado no edital: ' + q.quente1.concat(q.quente2).filter(function(t, i, l) { return l.indexOf(t) === i; }).map(function(t) { return t.n + ' ' + t.t; }).join('; ');
        });
        if (algum) document.querySelector('.lesson-list').insertAdjacentHTML('beforebegin', edLegendaHtml());
    }).catch(function() {});
}

/* ---------- prévia visual (?preview=1): retrato das aulas, checks só no navegador ---------- */
if (typeof window !== 'undefined' && window.EDUFLOW_PREVIEW && typeof API !== 'undefined') {
    (function() {
        var base = API.request, baseLessons = API.getLessons, baseProgress = API.getProgress, baseSave = API.saveProgress;
        var retrato = null, guardado = {};
        try { guardado = JSON.parse(localStorage.getItem('eduflow.preview.edital') || '{}') || {}; } catch (e) {}
        guardado.checks = guardado.checks || {};
        guardado.vistas = guardado.vistas || {};
        guardado.minutos = guardado.minutos || {};
        var teste = new URLSearchParams(window.location.search).get('videotest') ? 'https://drive.google.com/file/d/preview-sample/preview' : null;
        function guardar() { try { localStorage.setItem('eduflow.preview.edital', JSON.stringify(guardado)); } catch (e) {} }
        function load() {
            return (retrato || (retrato = fetch('/preview/edital.json').then(function(r) { return r.json(); }))).then(function(f) {
                var d = JSON.parse(JSON.stringify(f));
                Object.keys(guardado.vistas).forEach(function(id) { if (d.aulas[id]) d.aulas[id].vista = guardado.vistas[id]; });
                d.checks = Object.assign({}, guardado.checks);
                return d;
            });
        }
        API.request = function(method, url, body) {
            if (url.indexOf('/api/activity?resource=edital') !== 0) return base.apply(API, arguments);
            if (method === 'GET') return load();
            if (body.marcado === null) delete guardado.checks[body.topico]; else guardado.checks[body.topico] = body.marcado;
            guardar();
            return Promise.resolve({ ok: true });
        };
        // Matérias com aulas no retrato mostram os títulos de verdade; vídeo, só o de teste (?videotest).
        API.getLessons = function(subjectId) {
            return Promise.all([baseLessons.apply(API, arguments), API.getSubjects(), load()]).then(function(r) {
                var nome = (r[1].filter(function(s) { return s.id === subjectId; })[0] || {}).name;
                var ids = Object.keys(r[2].aulas).filter(function(id) { return r[2].aulas[id].materia === nome; });
                return ids.length ? ids.map(function(id, i) {
                    return { id: Number(id), subject_id: subjectId, title: r[2].aulas[id].titulo, duration_minutes: 90, order_index: i + 1, embed_url: teste };
                }) : r[0];
            });
        };
        API.getProgress = function(lessonId) {
            return Promise.all([baseProgress.apply(API, arguments), load()]).then(function(r) {
                var aulas = r[1].aulas;
                if (lessonId) return aulas[lessonId] ? [{ lesson_id: lessonId, current_time_seconds: guardado.minutos[lessonId] || 0, completed: aulas[lessonId].vista }] : r[0];
                return r[0].filter(function(p) { return !aulas[p.lesson_id]; }).concat(Object.keys(aulas).filter(function(id) { return aulas[id].vista; }).map(function(id) {
                    return { lesson_id: Number(id), current_time_seconds: 0, completed: true };
                }));
            });
        };
        API.saveProgress = function(data) {
            return load().then(function(d) {
                if (!d.aulas[data.lesson_id]) return baseSave.call(API, data);
                if (data.completed !== undefined) { guardado.vistas[data.lesson_id] = !!data.completed; guardar(); }
                if (data.current_time_seconds === undefined) return { ok: true };
                return baseSave.call(API, data).then(function(r) { guardado.minutos[data.lesson_id] = data.current_time_seconds; guardar(); return r; });
            });
        };
    })();
}
