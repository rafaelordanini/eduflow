/* ============================================================
   LEITOR — o Minhas Leituras dentro do Barão.
   Abre os textos das Leituras e da biblioteca num modo de leitura limpo,
   com fonte, tamanho, espaçamento, largura e fundo ajustáveis (guardados
   neste aparelho) e destaques com nota (guardados no banco, em qualquer
   aparelho). Carregado depois de app.js.
   ============================================================ */
var LEITOR_PREFS_KEY = 'barao.leitor.prefs.v1';
var LEITOR_CORES = [['#ffe66d', 'Amarelo'], ['#b8e0c8', 'Verde'], ['#bcd7f5', 'Azul'], ['#f5c6c0', 'Rosa']];
var LEITOR_FUNDOS = { papel: 'Papel', sepia: 'Sépia', noite: 'Noite' };
var LEITOR_LARGURAS = { estreita: 600, media: 700, larga: 820 };
var LEITOR_PADRAO = { fonte: 'serifa', tamanho: 21, linha: 1.75, largura: 'media', fundo: 'papel' };

var _leitor = { id: null, texto: null, destaques: [], leitura: null, selecao: null, salvarProgresso: null };
var _biblioteca = null;

function leitorPrefs() {
    try { return Object.assign({}, LEITOR_PADRAO, JSON.parse(localStorage.getItem(LEITOR_PREFS_KEY) || '{}')); }
    catch (e) { return Object.assign({}, LEITOR_PADRAO); }
}
function leitorSalvarPrefs(p) { try { localStorage.setItem(LEITOR_PREFS_KEY, JSON.stringify(p)); } catch (e) {} }

function leitorHost(url) { try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return ''; } }

/* ---------- Abrir ---------- */
function openWeeklyReading(id, btn) {
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Preparando…'; }
    API.request('POST', '/api/activity?resource=readings', { action: 'open', id: id }).then(function(r) {
        openReader(r.texto_id);
    }).catch(function(err) {
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-book-open"></i> Ler aqui'; }
        showToast(((err && err.message) || 'Não consegui abrir o texto.') + ' Você ainda pode abrir no site original.', 'error');
    });
}
function openReader(textId) {
    state.readerTextId = textId;
    navigate('student-reader');
}

/* ---------- Biblioteca (na página Leituras) ---------- */
function libraryItemHtml(t) {
    var meta = [escapeHtml((t.metadata && t.metadata.siteName) || leitorHost(t.source_url) || 'Texto colado')];
    if (t.author) meta.push(escapeHtml(t.author));
    meta.push((t.reading_minutes || 1) + ' min');
    var prog = Math.round(Number(t.reading_progress || 0) * 100);
    var estado = t.is_read ? '<span class="rd-tag">lido</span>' : (prog > 2 ? '<span class="rd-tag">' + prog + '% lido</span>' : '');
    return '<button type="button" class="lib-item" onclick="openReader(\'' + t.id + '\')"><span class="lib-title">' + escapeHtml(t.title) + '</span>' +
        '<span class="rd-meta">' + meta.join(' · ') + '</span>' + (estado ? '<span class="rd-tags">' + estado + '</span>' : '') + '</button>';
}
function drawLibrary() {
    var box = document.getElementById('library-box');
    if (!box) return;
    if (!_biblioteca) { box.innerHTML = '<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i></div>'; return; }
    var weekly = {};
    ((_readings && _readings.leituras) || []).forEach(function(l) { if (l.texto_id) weekly[l.texto_id] = true; });
    var list = _biblioteca.filter(function(t) { return !weekly[t.id]; });
    box.innerHTML = list.length ? '<div class="lib-grid">' + list.map(libraryItemHtml).join('') + '</div>'
        : '<p class="rd-empty">Nenhum texto guardado ainda. Acrescente um link ou cole um texto.</p>';
}
function loadLibrary() {
    API.request('GET', '/api/activity?resource=readings&action=library').then(function(d) {
        _biblioteca = d.textos || []; drawLibrary();
    }).catch(function(err) {
        var box = document.getElementById('library-box');
        if (box) box.innerHTML = '<p class="rd-empty">Não consegui carregar a biblioteca. ' + escapeHtml((err && err.message) || '') + '</p>';
    });
}
function librarySectionHtml() {
    return '<section class="card rd-section"><div class="rd-head"><h2>Sua biblioteca</h2>' +
        '<span class="lib-actions"><button type="button" class="btn btn-secondary btn-sm" onclick="openLibraryForm(\'link\')"><i class="fas fa-link"></i> Acrescentar link</button>' +
        '<button type="button" class="btn btn-secondary btn-sm" onclick="openLibraryForm(\'paste\')"><i class="fas fa-paste"></i> Colar texto</button></span></div>' +
        '<p class="rd-why" style="margin-bottom:10px">Textos que você guardou, inclusive os que vieram do Minhas Leituras. Sites com paywall só trazem o começo; nesses casos, cole o texto.</p>' +
        '<div id="library-form"></div><div id="library-box"></div></section>';
}
function openLibraryForm(kind) {
    var box = document.getElementById('library-form');
    if (!box) return;
    box.innerHTML = kind === 'link'
        ? '<div class="lib-form"><input id="lib-url" type="url" placeholder="Cole o link do artigo (https://…)"><div class="lib-form-actions"><button type="button" class="btn btn-secondary btn-sm" onclick="closeLibraryForm()">Cancelar</button><button type="button" class="btn btn-primary btn-sm" onclick="submitLibraryForm(\'link\', this)">Trazer texto</button></div></div>'
        : '<div class="lib-form"><input id="lib-title" type="text" placeholder="Título"><textarea id="lib-text" rows="7" placeholder="Cole aqui o texto. Uma linha em branco separa os parágrafos."></textarea><div class="lib-form-actions"><button type="button" class="btn btn-secondary btn-sm" onclick="closeLibraryForm()">Cancelar</button><button type="button" class="btn btn-primary btn-sm" onclick="submitLibraryForm(\'paste\', this)">Guardar</button></div></div>';
    var first = box.querySelector('input'); if (first) first.focus();
}
function closeLibraryForm() { var box = document.getElementById('library-form'); if (box) box.innerHTML = ''; }
function submitLibraryForm(kind, btn) {
    var body = kind === 'link'
        ? { action: 'import', url: (document.getElementById('lib-url').value || '').trim() }
        : { action: 'paste', title: document.getElementById('lib-title').value, text: document.getElementById('lib-text').value };
    if (kind === 'link' && !/^https?:\/\//i.test(body.url)) { showToast('Cole um link que comece com https://', 'error'); return; }
    btn.disabled = true; var label = btn.innerHTML; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
    API.request('POST', '/api/activity?resource=readings', body).then(function(r) {
        openReader(r.texto_id);
    }).catch(function(err) {
        btn.disabled = false; btn.innerHTML = label;
        showToast((err && err.message) || 'Não consegui guardar o texto.', 'error');
    });
}

/* ---------- Leitor ---------- */
function leitorAplicarPrefs() {
    var p = leitorPrefs();
    var page = document.getElementById('leitor-page');
    if (!page) return;
    page.className = 'leitor-page leitor-' + p.fundo + ' leitor-' + p.fonte;
    page.style.setProperty('--leitor-tamanho', p.tamanho + 'px');
    page.style.setProperty('--leitor-linha', String(p.linha));
    page.style.setProperty('--leitor-largura', (LEITOR_LARGURAS[p.largura] || 700) + 'px');
    document.body.classList.toggle('leitor-noite-body', p.fundo === 'noite');
    var painel = document.getElementById('leitor-ajustes');
    if (painel) painel.innerHTML = leitorAjustesHtml(p);
}
function leitorAjustar(campo, valor) {
    var p = leitorPrefs();
    if (campo === 'tamanho') p.tamanho = Math.max(16, Math.min(28, p.tamanho + valor));
    else if (campo === 'linha') p.linha = Math.round(Math.max(1.4, Math.min(2.2, p.linha + valor)) * 100) / 100;
    else p[campo] = valor;
    leitorSalvarPrefs(p); leitorAplicarPrefs();
}
function leitorAjustesHtml(p) {
    function opt(campo, valor, rotulo) {
        return '<button type="button" class="leitor-opt' + (p[campo] === valor ? ' active' : '') + '" onclick="leitorAjustar(\'' + campo + '\',\'' + valor + '\')">' + rotulo + '</button>';
    }
    return '<div class="leitor-aj-row"><span>Fonte</span>' + opt('fonte', 'serifa', '<span style="font-family:var(--leitor-serifa)">Serifa</span>') + opt('fonte', 'sem', '<span style="font-family:var(--leitor-sem)">Sem serifa</span>') + '</div>' +
        '<div class="leitor-aj-row"><span>Tamanho</span><button type="button" class="leitor-opt" onclick="leitorAjustar(\'tamanho\',-1)" aria-label="Diminuir letra">A−</button><b>' + p.tamanho + '</b><button type="button" class="leitor-opt" onclick="leitorAjustar(\'tamanho\',1)" aria-label="Aumentar letra">A+</button></div>' +
        '<div class="leitor-aj-row"><span>Espaço entre linhas</span><button type="button" class="leitor-opt" onclick="leitorAjustar(\'linha\',-0.1)" aria-label="Menos espaço">−</button><b>' + p.linha.toFixed(2).replace('.', ',') + '</b><button type="button" class="leitor-opt" onclick="leitorAjustar(\'linha\',0.1)" aria-label="Mais espaço">+</button></div>' +
        '<div class="leitor-aj-row"><span>Largura</span>' + opt('largura', 'estreita', 'Estreita') + opt('largura', 'media', 'Média') + opt('largura', 'larga', 'Larga') + '</div>' +
        '<div class="leitor-aj-row"><span>Fundo</span>' + Object.keys(LEITOR_FUNDOS).map(function(k) { return opt('fundo', k, '<i class="leitor-swatch leitor-sw-' + k + '"></i>' + LEITOR_FUNDOS[k]); }).join('') + '</div>' +
        '<div class="leitor-aj-row"><button type="button" class="leitor-link" onclick="leitorSalvarPrefs({});leitorAplicarPrefs()">Voltar ao padrão</button></div>';
}
function toggleLeitorAjustes(ev) {
    var el = document.getElementById('leitor-ajustes');
    if (!el) return;
    el.classList.toggle('open');
    if (ev) ev.stopPropagation();
}
document.addEventListener('click', function(e) {
    var el = document.getElementById('leitor-ajustes');
    if (el && el.classList.contains('open') && !el.contains(e.target) && !(e.target.closest && e.target.closest('.leitor-aa'))) el.classList.remove('open');
});

function renderStudentReader() {
    var app = document.getElementById('app');
    applyTrackTheme(true);
    var id = state.readerTextId;
    if (!id) { navigate('student-readings'); return; }
    clearTimeout(_leitor.salvarProgresso);
    _leitor = { id: id, texto: null, destaques: [], leitura: null, selecao: null, salvarProgresso: null };
    app.innerHTML = renderNavbar(studentNav()) + '<div id="leitor-page" class="leitor-page"><div class="leitor-bar">' +
        '<button type="button" class="leitor-icon" onclick="navigate(\'student-readings\')" title="Voltar às Leituras"><i class="fas fa-arrow-left"></i></button>' +
        '<span class="leitor-progress"><span id="leitor-progress-fill"></span></span>' +
        '<button type="button" class="leitor-icon" onclick="toggleLeitorNotas()" title="Destaques e notas"><i class="fas fa-highlighter"></i><span id="leitor-notas-n"></span></button>' +
        '<button type="button" class="leitor-icon leitor-aa" onclick="toggleLeitorAjustes(event)" title="Ajustar a leitura">Aa</button>' +
        '<div id="leitor-ajustes" class="leitor-ajustes"></div></div>' +
        '<article id="leitor-artigo" class="leitor-artigo"><div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i> Abrindo o texto…</div></article>' +
        '<aside id="leitor-notas" class="leitor-notas"></aside>' +
        '<div id="leitor-toolbar" class="leitor-toolbar"></div></div>';
    leitorAplicarPrefs();
    API.request('GET', '/api/activity?resource=readings&action=text&id=' + encodeURIComponent(id)).then(function(d) {
        if (state.view !== 'student-reader' || state.readerTextId !== id) return;
        _leitor.texto = d.texto; _leitor.destaques = d.destaques || []; _leitor.leitura = d.leitura;
        leitorDesenhar();
    }).catch(function(err) {
        var a = document.getElementById('leitor-artigo');
        if (a) a.innerHTML = '<div class="card">Não consegui abrir o texto. ' + escapeHtml((err && err.message) || '') + '</div>';
    });
}

function leitorDesenhar() {
    var t = _leitor.texto;
    var art = document.getElementById('leitor-artigo');
    if (!art || !t) return;
    var host = (t.metadata && t.metadata.siteName) || leitorHost(t.source_url);
    var meta = [];
    if (host) meta.push(escapeHtml(host));
    if (t.author) meta.push(escapeHtml(t.author));
    meta.push((t.reading_minutes || 1) + ' min de leitura');
    art.innerHTML = '<header class="leitor-head"><h1>' + escapeHtml(t.title) + '</h1>' +
        (t.excerpt && t.excerpt.length < 400 ? '<p class="leitor-dek">' + escapeHtml(t.excerpt) + '</p>' : '') +
        '<div class="leitor-meta">' + meta.join(' · ') + (t.source_url ? ' · <a href="' + escapeHtml(t.source_url) + '" target="_blank" rel="noopener">site original <i class="fas fa-arrow-up-right-from-square"></i></a>' : '') + '</div></header>' +
        '<div id="leitor-corpo" class="leitor-corpo">' + (t.content_html || '<p>Sem conteúdo.</p>') + '</div>' +
        '<footer class="leitor-fim"><label class="leitor-lido"><input type="checkbox" id="leitor-lido"' + (t.is_read ? ' checked' : '') + ' onchange="leitorMarcarLido(this)"> Terminei de ler</label></footer>';
    var corpo = document.getElementById('leitor-corpo');
    corpo.querySelectorAll('a[href]').forEach(function(a) { a.target = '_blank'; a.rel = 'noopener'; });
    _leitor.destaques.forEach(leitorPintar);
    leitorDesenharNotas();
    corpo.addEventListener('mouseup', leitorAoSelecionar);
    corpo.addEventListener('touchend', function() { setTimeout(leitorAoSelecionar, 30); });
    corpo.addEventListener('click', leitorAoClicarMarca);
    var p = Number(t.reading_progress || 0);
    if (p > 0.02 && p < 0.98) {
        requestAnimationFrame(function() {
            var max = document.documentElement.scrollHeight - window.innerHeight;
            window.scrollTo(0, Math.round(p * max));
            showToast('Voltei para onde você parou.', 'success');
        });
    }
    window.removeEventListener('scroll', leitorAoRolar);
    window.addEventListener('scroll', leitorAoRolar, { passive: true });
    leitorAoRolar();
}

function leitorAoRolar() {
    if (state.view !== 'student-reader') { window.removeEventListener('scroll', leitorAoRolar); return; }
    var max = document.documentElement.scrollHeight - window.innerHeight;
    var p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 1;
    var fill = document.getElementById('leitor-progress-fill');
    if (fill) fill.style.width = Math.round(p * 100) + '%';
    if (!_leitor.texto) return;
    var textoId = _leitor.id, texto = _leitor.texto;
    clearTimeout(_leitor.salvarProgresso);
    _leitor.salvarProgresso = setTimeout(function() {
        if (_leitor.id !== textoId || _leitor.texto !== texto) return;
        if (Math.abs(p - Number(texto.reading_progress || 0)) < 0.02) return;
        texto.reading_progress = p;
        API.request('POST', '/api/activity?resource=readings', { action: 'progress', text_id: textoId, progress: p }).catch(function() {});
    }, 1500);
}

/* Posição de um ponto do texto contada em caracteres do corpo (como textContent). */
function leitorOffset(corpo, node, offset) {
    var r = document.createRange();
    r.setStart(corpo, 0);
    try { r.setEnd(node, offset); } catch (e) { return -1; }
    return r.toString().length;
}
function leitorAoSelecionar() {
    var corpo = document.getElementById('leitor-corpo');
    var sel = window.getSelection();
    var bar = document.getElementById('leitor-toolbar');
    if (!corpo || !sel || sel.rangeCount === 0 || sel.isCollapsed) { if (bar) bar.classList.remove('open'); return; }
    var range = sel.getRangeAt(0);
    if (!corpo.contains(range.commonAncestorContainer)) { bar.classList.remove('open'); return; }
    var texto = range.toString();
    if (!texto.trim()) { bar.classList.remove('open'); return; }
    var start = leitorOffset(corpo, range.startContainer, range.startOffset);
    var end = leitorOffset(corpo, range.endContainer, range.endOffset);
    if (start < 0 || end <= start) return;
    _leitor.selecao = { start: start, end: end, texto: texto };
    bar.innerHTML = LEITOR_CORES.map(function(c) { return '<button type="button" class="leitor-cor" style="background:' + c[0] + '" title="Destacar em ' + c[1].toLowerCase() + '" onmousedown="event.preventDefault()" onclick="leitorDestacar(\'' + c[0] + '\', false)"></button>'; }).join('') +
        '<button type="button" class="leitor-tb-btn" onmousedown="event.preventDefault()" onclick="leitorDestacar(\'' + LEITOR_CORES[0][0] + '\', true)"><i class="fas fa-pen"></i> Nota</button>';
    var rect = range.getBoundingClientRect();
    bar.style.top = Math.max(64, rect.top - 52) + 'px';
    bar.style.left = Math.max(10, Math.min(window.innerWidth - 230, rect.left + rect.width / 2 - 110)) + 'px';
    bar.classList.add('open');
}
function leitorDestacar(cor, comNota) {
    var s = _leitor.selecao;
    var bar = document.getElementById('leitor-toolbar');
    if (bar) bar.classList.remove('open');
    if (!s) return;
    API.request('POST', '/api/activity?resource=readings', { action: 'highlight', text_id: _leitor.id, char_start: s.start, char_end: s.end, selected_text: s.texto, color: cor, note: '' }).then(function(h) {
        _leitor.destaques.push(h);
        leitorPintar(h);
        leitorDesenharNotas();
        try { window.getSelection().removeAllRanges(); } catch (e) {}
        if (comNota) {
            toggleLeitorNotas(true);
            var ta = document.querySelector('.leitor-nota[data-id="' + h.id + '"] textarea');
            if (ta) { ta.scrollIntoView({ block: 'center' }); ta.focus(); }
        }
    }).catch(function(err) { showToast((err && err.message) || 'Não consegui guardar o destaque.', 'error'); });
    _leitor.selecao = null;
}
/* Envolve o trecho [char_start, char_end) com <mark>, nó de texto por nó de texto. */
function leitorPintar(h) {
    var corpo = document.getElementById('leitor-corpo');
    if (!corpo || h.char_start == null || h.char_end == null) return;
    var walker = document.createTreeWalker(corpo, NodeFilter.SHOW_TEXT, null);
    var pos = 0, alvos = [], n;
    while ((n = walker.nextNode())) {
        var ini = pos, fim = pos + n.nodeValue.length;
        if (fim > h.char_start && ini < h.char_end) alvos.push({ node: n, a: Math.max(0, h.char_start - ini), b: Math.min(n.nodeValue.length, h.char_end - ini) });
        pos = fim;
        if (pos >= h.char_end) break;
    }
    alvos.forEach(function(t) {
        var node = t.node;
        if (t.b < node.nodeValue.length) node.splitText(t.b);
        if (t.a > 0) node = node.splitText(t.a);
        var mark = document.createElement('mark');
        mark.className = 'leitor-marca' + (h.note ? ' com-nota' : '');
        mark.dataset.id = h.id;
        mark.style.background = h.color || LEITOR_CORES[0][0];
        node.parentNode.insertBefore(mark, node);
        mark.appendChild(node);
    });
}
function leitorAoClicarMarca(e) {
    var mark = e.target.closest && e.target.closest('mark.leitor-marca');
    if (!mark) return;
    toggleLeitorNotas(true);
    var item = document.querySelector('.leitor-nota[data-id="' + mark.dataset.id + '"]');
    if (item) { item.scrollIntoView({ block: 'center', behavior: 'smooth' }); item.classList.add('flash'); setTimeout(function() { item.classList.remove('flash'); }, 1200); }
}
function toggleLeitorNotas(forceOpen) {
    var el = document.getElementById('leitor-notas');
    if (!el) return;
    if (forceOpen === true) el.classList.add('open'); else el.classList.toggle('open');
}
function leitorDesenharNotas() {
    var el = document.getElementById('leitor-notas');
    var n = document.getElementById('leitor-notas-n');
    if (n) n.textContent = _leitor.destaques.length ? String(_leitor.destaques.length) : '';
    if (!el) return;
    var itens = _leitor.destaques.slice().sort(function(a, b) { return (a.char_start || 0) - (b.char_start || 0); });
    el.innerHTML = '<div class="leitor-notas-head"><b>Destaques</b><button type="button" class="leitor-icon" onclick="toggleLeitorNotas()" title="Fechar"><i class="fas fa-xmark"></i></button></div>' +
        (itens.length ? itens.map(function(h) {
            return '<div class="leitor-nota" data-id="' + h.id + '"><blockquote style="border-color:' + (h.color || LEITOR_CORES[0][0]) + '">' + escapeHtml(h.selected_text) + '</blockquote>' +
                '<textarea rows="2" placeholder="Escreva uma nota…" onchange="leitorSalvarNota(\'' + h.id + '\', this.value)">' + escapeHtml(h.note || '') + '</textarea>' +
                '<div class="leitor-nota-acoes">' + (h.char_start != null ? '<button type="button" class="leitor-link" onclick="leitorIrPara(\'' + h.id + '\')">Ir ao trecho</button>' : '<span></span>') + '<button type="button" class="leitor-link danger" onclick="leitorApagarDestaque(\'' + h.id + '\')">Apagar</button></div></div>';
        }).join('') : '<p class="leitor-vazio">Selecione um trecho do texto para destacar ou anotar.</p>');
}
function leitorIrPara(id) {
    var m = document.querySelector('mark.leitor-marca[data-id="' + id + '"]');
    if (m) m.scrollIntoView({ block: 'center', behavior: 'smooth' });
    if (window.innerWidth < 1100) toggleLeitorNotas();
}
function leitorSalvarNota(id, nota) {
    API.request('POST', '/api/activity?resource=readings', { action: 'highlight_update', id: id, note: nota }).then(function(h) {
        var it = _leitor.destaques.find(function(x) { return x.id === id; });
        if (it) it.note = h.note;
        document.querySelectorAll('mark.leitor-marca[data-id="' + id + '"]').forEach(function(m) { m.classList.toggle('com-nota', !!h.note); });
        showToast('Nota guardada.', 'success');
    }).catch(function(err) { showToast((err && err.message) || 'Não consegui guardar a nota.', 'error'); });
}
function leitorApagarDestaque(id) {
    API.request('POST', '/api/activity?resource=readings', { action: 'highlight_delete', id: id }).then(function() {
        _leitor.destaques = _leitor.destaques.filter(function(x) { return x.id !== id; });
        document.querySelectorAll('mark.leitor-marca[data-id="' + id + '"]').forEach(function(m) {
            var parent = m.parentNode;
            while (m.firstChild) parent.insertBefore(m.firstChild, m);
            parent.removeChild(m); parent.normalize();
        });
        leitorDesenharNotas();
    }).catch(function(err) { showToast((err && err.message) || 'Não consegui apagar.', 'error'); });
}
function leitorMarcarLido(input) {
    var lido = !!input.checked;
    input.disabled = true;
    API.request('POST', '/api/activity?resource=readings', { action: 'read', text_id: _leitor.id, lido: lido }).then(function() {
        input.disabled = false;
        if (_leitor.texto) _leitor.texto.is_read = lido;
        showToast(lido ? 'Leitura marcada como lida.' : 'Leitura desmarcada.', 'success');
    }).catch(function(err) {
        input.checked = !lido; input.disabled = false;
        showToast((err && err.message) || 'Não consegui salvar agora.', 'error');
    });
}
