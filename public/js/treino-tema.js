/* ============================================================
   TREINO POR TEMA — questões das provas do TPS por matéria e tema
   Usa o banco de provas (questions, source = exam): cada linha é um item
   de certo ou errado, com o gabarito oficial. Carregado depois de app.js.
   ============================================================ */
var TT_HEADER = /^Q(?:UEST[AÃ]O\s*)?(\d+)\s+(?:Item\s+)?(\d+)(?:\s*\(?(?:TPS\s*)?\d{4}\)?)?\s*:\s*/i;
var TT_STORE_KEY = 'eduflow.treinoTema.v1';
var TT_PAGE = 8;

var _tt = { summary: null, loading: false, error: null, subject: null, topic: null, items: null, groups: [], order: 'recentes', shown: TT_PAGE, hideRight: false, showOld: false, pares: false, session: {} };

// Separa cabeçalho, texto de apoio e o item a julgar ("Q2 Item 4 TPS 2024: texto | item").
function ttParseItem(q) {
    var raw = String(q.enunciado || '');
    var m = raw.match(TT_HEADER);
    var body = m ? raw.slice(m[0].length) : raw;
    var cut = body.lastIndexOf(' | ');
    return {
        id: q.id,
        // A questão atual não é de nenhuma prova: na ordem por ano, fica logo antes da de 2026.
        year: q.source === 'atual' ? 2025.5 : q.year,
        atual: q.source === 'atual' ? (q.atual || {}) : null,
        revisao: q.revisao || null,
        questao: m ? Number(m[1]) : null,
        item: m ? Number(m[2]) : null,
        contexto: cut >= 0 ? body.slice(0, cut).trim() : '',
        texto: (cut >= 0 ? body.slice(cut + 3) : body).trim(),
        gabarito: q.gabarito === 'a' ? 'C' : q.gabarito === 'b' ? 'E' : null,
        explicacao: String(q.explicacao || '').trim(),
        subject: q.subject,
        topic: q.topic
    };
}

// Junta os itens da mesma questão (mesmo ano e número) num bloco só.
function ttGroupItems(questions) {
    var map = {}, list = [];
    (questions || []).forEach(function(q) {
        var it = ttParseItem(q);
        var key = it.year + '-' + (it.questao == null ? 'x' + it.id : it.questao);
        if (!map[key]) { map[key] = { key: key, year: it.year, atual: it.atual, questao: it.questao, contexto: it.contexto, itens: [] }; list.push(map[key]); }
        map[key].itens.push(it);
    });
    list.forEach(function(g) { g.itens.sort(function(a, b) { return (a.item || 0) - (b.item || 0); }); });
    return list;
}

// Inglês: o servidor já manda cada texto com as quatro assertivas; o bloco é o conjunto.
function ttEnglishGroups(questions) {
    return enGroups(questions).filter(function(g) { return g.set; }).map(function(g) {
        return { key: 'tt-' + g.set.id, year: g.set.ano, questao: g.set.questao, set: g.set, entradas: g.itens,
            itens: g.itens.map(function(e, i) { return { id: e.q.id, item: i + 1, gabarito: e.q.gabarito === 'a' ? 'C' : 'E', subject: e.q.subject, topic: e.q.topic }; }) };
    });
}

function ttSortGroups(groups, order) {
    var out = groups.slice();
    if (order === 'aleatoria') {
        for (var i = out.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = out[i]; out[i] = out[j]; out[j] = t; }
        return out;
    }
    var dir = order === 'antigas' ? 1 : -1;
    return out.sort(function(a, b) { return (a.year - b.year) * dir || (a.questao || 0) - (b.questao || 0); });
}

function ttIsOld(q) { return !!(q && q.revisao && q.revisao.situacao === 'envelheceu'); }

// Data do fato conferido, por extenso curto ("4/12/2026").
function ttDate(iso) { var p = String(iso || '').slice(0, 10).split('-'); return p.length === 3 ? Number(p[2]) + '/' + Number(p[1]) + '/' + p[0] : ''; }

// Fontes da questão atual: só links https, com a data em que o fato foi conferido.
function ttSourcesHtml(atual) {
    var fontes = ((atual && atual.fontes) || []).filter(function(f) { return /^https:\/\//.test(f.url || ''); });
    if (!fontes.length) return '';
    return '<div class="tt-src"><strong>Fontes</strong> (situação em ' + ttDate(atual.data_fato) + '): ' + fontes.map(function(f) {
        return '<a href="' + escapeHtml(f.url) + '" target="_blank" rel="noopener">' + escapeHtml(f.nome) + '</a>';
    }).join('; ') + '</div>';
}

// A questão de prova que deu origem à atual, fechada até ele querer comparar.
function ttOriginHtml(atual) {
    var o = atual && atual.origem;
    if (!o) return '';
    var it = ttParseItem(o);
    return '<details class="tt-origin"><summary>Ver a questão original do TPS ' + o.year + '</summary>' +
        (it.contexto ? '<blockquote class="tt-ctx">' + escapeHtml(it.contexto) + '</blockquote>' : '') +
        '<p class="tt-item-text">' + escapeHtml(it.texto) + '</p>' +
        '<p class="tt-src">Gabarito oficial: <strong>' + (it.gabarito === 'C' ? 'Certo' : 'Errado') + '</strong>.' + (o.motivo ? ' Por que saiu do treino: ' + escapeHtml(o.motivo) : '') + '</p></details>';
}

// O que acompanha o comentário depois da resposta: fontes e origem da atual, ou a nota de quem vale como história.
function ttReviewHtml(q) {
    if (q.atual) return ttSourcesHtml(q.atual) + ttOriginHtml(q.atual);
    if (q.revisao && q.revisao.situacao === 'historia') return '<div class="tt-src"><i class="fas fa-clock-rotate-left"></i> <strong>Vale como história.</strong> ' + escapeHtml(q.revisao.motivo) + '</div>';
    return '';
}

// Selo de recorrência: quantas provas do banco trouxeram o tema.
function ttRecurrenceLabel(provas, total) {
    if (!total) return '';
    var r = provas / total;
    if (r >= 0.8) return 'Cai quase sempre';
    if (r >= 0.5) return 'Cai com frequência';
    if (r >= 0.3) return 'Cai às vezes';
    return 'Cai pouco';
}

function ttLoadDone() { try { return JSON.parse(localStorage.getItem(TT_STORE_KEY) || '{}') || {}; } catch (e) { return {}; } }
function ttSaveDone(map) { try { localStorage.setItem(TT_STORE_KEY, JSON.stringify(map)); } catch (e) {} }

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { ttParseItem: ttParseItem, ttGroupItems: ttGroupItems, ttSortGroups: ttSortGroups, ttRecurrenceLabel: ttRecurrenceLabel, ttIsOld: ttIsOld, ttDate: ttDate };
}

/* ---------- tela ---------- */
function openTreinoTema(subject, topic) {
    if (subject) _tt.subject = subject;
    _tt.topic = topic || null;
    if (typeof navigate === 'function' && state.view !== 'student-treino-tema') navigate('student-treino-tema');
    else renderStudentTreinoTema();
}

function renderStudentTreinoTema() {
    var app = document.getElementById('app');
    var head = renderNavbar(studentNav()) + '<div class="container"><div class="page-content tt-page">';
    if (!_tt.summary) {
        app.innerHTML = head + zenTitle('fa-layer-group', 'Treino por tema', 'Questões das provas anteriores do TPS, separadas por matéria e tema, com o gabarito oficial.') +
            (_tt.error ? '<div class="card">Não consegui carregar as provas agora. ' + escapeHtml(_tt.error) + ' <button class="btn btn-secondary" onclick="_tt.error=null;renderStudentTreinoTema()">Tentar de novo</button></div>'
                       : '<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i> Separando as provas por tema…</div>') + '</div></div>';
        if (!_tt.loading && !_tt.error) {
            _tt.loading = true;
            API.getQuestions({ themes: 1 }).then(function(s) { _tt.summary = s; })
                .catch(function(err) { _tt.error = (err && err.message) || ''; })
                .then(function() { _tt.loading = false; if (state.view === 'student-treino-tema') renderStudentTreinoTema(); });
        }
        return;
    }
    if (_tt.pares) { ttRenderPairs(app, head); return; }
    if (_tt.topic) { ttRenderTraining(app, head); return; }
    ttRenderThemes(app, head);
}

function ttRenderThemes(app, head) {
    var s = _tt.summary, total = (s.anos || []).length, done = ttLoadDone();
    var subjects = s.subjects || [];
    if (!_tt.subject || !subjects.some(function(x) { return x.subject === _tt.subject; })) _tt.subject = subjects.length ? subjects[0].subject : null;
    var tabs = '<div class="tt-tabs" role="tablist">' + subjects.map(function(x) {
        var on = x.subject === _tt.subject;
        return '<button type="button" role="tab" aria-selected="' + on + '" class="tt-tab' + (on ? ' active' : '') + '" onclick="_tt.subject=' + escapeHtml(_js(x.subject)) + ';renderStudentTreinoTema()"><i class="fas ' + subjectIcon(x.subject) + '"></i> ' + escapeHtml(x.subject) + '</button>';
    }).join('') + '</div>';
    var subj = subjects.filter(function(x) { return x.subject === _tt.subject; })[0];
    var rows = subj ? subj.temas.map(function(t) {
        var pct = total ? Math.round(t.provas / total * 100) : 0;
        return '<div class="tt-theme">' +
            '<div class="tt-theme-main">' +
                '<div class="tt-theme-name">' + escapeHtml(t.topic) + ' <span class="zen-pill tt-rec">' + escapeHtml(ttRecurrenceLabel(t.provas, total)) + '</span></div>' +
                '<div class="tt-bar" title="Caiu em ' + t.provas + ' de ' + total + ' provas"><span style="width:' + pct + '%"></span></div>' +
                '<div class="tt-theme-meta">Caiu em <strong>' + t.provas + ' de ' + total + '</strong> provas · ' + t.recentes + ' das ' + (s.recentes || []).length + ' mais recentes · ' + t.itens + ' itens' + (t.atuais ? ', ' + t.atuais + (t.atuais === 1 ? ' atualizado' : ' atualizados') : '') + (t.conjuntos ? ' em ' + t.conjuntos + ' questões de um texto e quatro assertivas' : '') + ' · última vez em ' + (t.ultimo || '—') + '</div>' +
            '</div>' +
            '<button class="btn btn-primary tt-go" onclick="openTreinoTema(' + escapeHtml(_js(subj.subject)) + ',' + escapeHtml(_js(t.topic)) + ')"><i class="fas fa-play"></i> Treinar</button>' +
        '</div>';
    }).join('') : '<p>Sem itens de prova nesta matéria.</p>';
    var feitosTotal = Object.keys(done).length;
    var fora = (s.fora || []);
    var note = '<p class="tt-note"><i class="fas fa-circle-info"></i> ' + ((s.itens || 0) - (s.atuais || 0)).toLocaleString('pt-BR') + ' itens de certo ou errado de ' + total + ' provas (' + ttYears(s.anos) + ')' + (s.atuais ? ', mais ' + s.atuais + ' atualizados nos moldes da prova' : '') + '. ' +
        'Os temas estão em ordem do que mais cai. ' +
        (fora.length ? 'As provas de ' + ttYears(fora) + ' ficaram de fora porque o texto delas entrou cortado no banco. ' : '') +
        'Espanhol e Francês ainda não têm itens de prova no banco.' +
        (feitosTotal ? ' Você já respondeu ' + feitosTotal + ' itens aqui.' : '') + '</p>' + ttPairsEntry();
    app.innerHTML = head + zenTitle('fa-layer-group', 'Treino por tema', 'Questões das provas anteriores do TPS, separadas por matéria e tema, com o gabarito oficial.') +
        note + tabs + '<div class="card tt-themes">' + rows + '</div></div></div>';
}

function ttYears(list) {
    list = (list || []).slice();
    if (list.length <= 1) return list.join('');
    return list.slice(0, -1).join(', ') + ' e ' + list[list.length - 1];
}

function ttRenderTraining(app, head) {
    var subject = _tt.subject, topic = _tt.topic;
    var back = '<button class="btn btn-secondary tt-back" onclick="_tt.topic=null;_tt.items=null;renderStudentTreinoTema()"><i class="fas fa-arrow-left"></i> Temas de ' + escapeHtml(subject) + '</button>';
    var title = zenTitle(subjectIcon(subject), topic, subject + ' · questões das provas do TPS com o gabarito oficial');
    if (!_tt.items) {
        app.innerHTML = head + back + title + '<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i> Buscando as questões…</div></div></div>';
        var want = subject + '|' + topic;
        var english = subject === 'Inglês';
        var query = { subject: subject, topic: topic, source: 'exam', exact: 1, atuais: 1, limit: 1000 };
        if (english) query.conjuntos = 1;
        API.getQuestions(query).then(function(d) {
            if (_tt.subject + '|' + _tt.topic !== want) return;
            _tt.items = (d && d.questions) || [];
            _tt.groups = ttSortGroups(english ? ttEnglishGroups(_tt.items) : ttGroupItems(_tt.items), _tt.order);
            // Uma assertiva pode completar o conjunto de outra questão: conta uma vez só.
            if (english) {
                _tt.items = _tt.items.filter(function(q, i, all) { return all.findIndex(function(x) { return x.id === q.id; }) === i; });
                _tt.groups.forEach(function(g) { delete _enSets[g.key]; });
            }
            _tt.shown = TT_PAGE; _tt.session = {};
            if (state.view === 'student-treino-tema') renderStudentTreinoTema();
        }).catch(function(err) {
            app.querySelector('.page-content').insertAdjacentHTML('beforeend', '<div class="card">Não consegui buscar as questões agora. ' + escapeHtml((err && err.message) || '') + '</div>');
        });
        return;
    }
    var done = ttLoadDone();
    // As que envelheceram ficam fora da conta e da lista, a não ser que ele peça para ver.
    var antigas = _tt.items.filter(ttIsOld).length;
    var visiveis = _tt.showOld ? _tt.items : _tt.items.filter(function(q) { return !ttIsOld(q); });
    var todos = _tt.showOld || !antigas ? _tt.groups : _tt.groups.map(function(g) {
        return Object.assign({}, g, { itens: g.itens.filter(function(it) { return !ttIsOld(it); }) });
    }).filter(function(g) { return g.itens.length; });
    var atuais = visiveis.filter(function(q) { return q.source === 'atual'; }).length;
    var groups = todos.filter(function(g) {
        return !_tt.hideRight || g.itens.some(function(it) { return done[it.id] !== 1 || _tt.session[it.id]; });
    });
    var shown = groups.slice(0, _tt.shown);
    var sess = Object.keys(_tt.session).map(function(k) { return _tt.session[k]; });
    var certos = sess.filter(function(x) { return x.ok; }).length, errados = sess.length - certos;
    var feitos = visiveis.filter(function(q) { return done[q.id] != null; }).length;
    var controls = '<div class="tt-controls card">' +
        '<div class="tt-stats"><span><strong>' + todos.length + '</strong> questões · ' + visiveis.length + ' itens' + (atuais ? ' (' + atuais + (atuais === 1 ? ' atualizado' : ' atualizados') + ')' : '') + '</span><span>Você já fez <strong>' + feitos + '</strong> destes itens</span></div>' +
        '<div class="tt-score" aria-live="polite">Nesta rodada: <strong>' + certos + '</strong> ' + (certos === 1 ? 'acerto' : 'acertos') + ' · <strong>' + errados + '</strong> ' + (errados === 1 ? 'erro' : 'erros') + ' · saldo <strong>' + (certos - errados) + '</strong></div>' +
        '<div class="tt-opts"><label>Ordem <select onchange="ttSetOrder(this.value)">' +
            '<option value="recentes"' + (_tt.order === 'recentes' ? ' selected' : '') + '>Provas mais recentes primeiro</option>' +
            '<option value="antigas"' + (_tt.order === 'antigas' ? ' selected' : '') + '>Provas mais antigas primeiro</option>' +
            '<option value="aleatoria"' + (_tt.order === 'aleatoria' ? ' selected' : '') + '>Embaralhar</option></select></label>' +
            '<label class="tt-check"><input type="checkbox"' + (_tt.hideRight ? ' checked' : '') + ' onchange="_tt.hideRight=this.checked;_tt.shown=TT_PAGE;renderStudentTreinoTema()"> Esconder as questões que já acertei inteiras</label>' +
            (antigas ? '<label class="tt-check"><input type="checkbox"' + (_tt.showOld ? ' checked' : '') + ' onchange="_tt.showOld=this.checked;_tt.shown=TT_PAGE;renderStudentTreinoTema()"> ' + (antigas === 1 ? 'Mostrar o item que ficou desatualizado' : 'Mostrar os ' + antigas + ' itens que ficaram desatualizados') + '</label>' : '') + '</div>' +
        '<p class="tt-note">' + (subject === 'Inglês' ? 'Cada texto vem com quatro assertivas, como na prova, e pelo menos uma delas é deste tema.' : 'Só aparecem os itens deste tema; os outros itens da mesma questão estão nos temas deles.') + ' O saldo conta como no TPS: cada erro anula um acerto.</p>' +
    '</div>';
    var cards = shown.map(function(g) { return ttGroupHtml(g, done); }).join('');
    if (!shown.length) cards = '<div class="card">' + (_tt.hideRight ? 'Você já acertou todas as questões deste tema. Desmarque a opção acima para refazer.' : 'Não há itens de prova neste tema.') + '</div>';
    var more = groups.length > _tt.shown ? '<button class="btn btn-secondary tt-more" onclick="_tt.shown+=TT_PAGE;renderStudentTreinoTema()"><i class="fas fa-chevron-down"></i> Mais questões (' + (groups.length - _tt.shown) + ' restantes)</button>' : '';
    var y = window.scrollY;
    app.innerHTML = head + back + title + controls + cards + more + '</div></div>';
    if (_tt.keepScroll) { window.scrollTo(0, y); _tt.keepScroll = false; }
}

function ttEnglishHtml(g, done) {
    return enPracticeHtml({ set: g.set, itens: g.entradas }, {
        key: g.key,
        previous: function(q) { return done[q.id] == null ? '' : 'Da última vez você ' + (done[q.id] === 1 ? 'acertou' : 'errou') + '.'; },
        onAnswer: function(q, ok, marca) {
            _tt.session[q.id] = { ok: ok, marca: marca === 'a' ? 'C' : 'E' };
            var saved = ttLoadDone(); saved[q.id] = ok ? 1 : 0; ttSaveDone(saved);
            enRecord(q, ok);
        },
        onDone: function() { _tt.keepScroll = true; renderStudentTreinoTema(); }
    });
}

function ttGroupHtml(g, done) {
    if (g.set) return ttEnglishHtml(g, done);
    var ctxShown = g.contexto;
    var itens = g.itens.map(function(it) {
        var ctx = it.contexto && it.contexto !== ctxShown ? '<blockquote class="tt-ctx">' + escapeHtml(it.contexto) + '</blockquote>' : '';
        var ans = _tt.session[it.id];
        var prev = done[it.id];
        var body;
        if (!it.gabarito) {
            body = '<div class="tt-fb muted">Sem gabarito no banco para este item.</div>';
        } else if (ans) {
            body = '<div class="tt-fb ' + (ans.ok ? 'ok' : 'bad') + '"><i class="fas ' + (ans.ok ? 'fa-check' : 'fa-xmark') + '"></i> ' +
                (ans.ok ? 'Você acertou.' : 'Você marcou ' + (ans.marca === 'C' ? 'Certo' : 'Errado') + '.') + ' Gabarito' + (it.atual ? '' : ' oficial') + ': <strong>' + (it.gabarito === 'C' ? 'Certo' : 'Errado') + '</strong>.</div>' +
                (it.explicacao ? '<div class="en-why">' + escapeHtml(it.explicacao) + '</div>' : '') + ttReviewHtml(it);
        } else {
            body = '<div class="tt-btns">' +
                '<button class="btn btn-secondary" onclick="ttAnswer(' + it.id + ',\'C\')">Certo</button>' +
                '<button class="btn btn-secondary" onclick="ttAnswer(' + it.id + ',\'E\')">Errado</button>' +
                (prev != null ? '<span class="tt-prev">Da última vez você ' + (prev === 1 ? 'acertou' : 'errou') + '.</span>' : '') +
            '</div>';
        }
        var velho = ttIsOld(it) ? '<div class="tt-old"><strong>Desatualizado.</strong> ' + escapeHtml(it.revisao.motivo) + '</div>' : '';
        return '<div class="tt-item">' + velho + ctx + '<p class="tt-item-text">' + (it.atual ? '' : '<span class="tt-item-n">Item ' + (it.item || '') + '</span> ') + escapeHtml(it.texto) + '</p>' + body + '</div>';
    }).join('');
    return '<div class="card tt-group"><div class="tt-group-head">' + ttGroupPill(g) + (g.questao ? '<span class="tt-qn">Questão ' + g.questao + '</span>' : '') + '</div>' +
        (g.contexto ? '<blockquote class="tt-ctx">' + escapeHtml(g.contexto) + '</blockquote>' : '') + itens + '</div>';
}

function ttGroupPill(g) {
    if (!g.atual) return '<span class="zen-pill"><i class="fas fa-landmark"></i> TPS ' + g.year + '</span>';
    return '<span class="zen-pill tt-new"><i class="fas fa-rotate"></i> Atualizada</span>' + (g.atual.origem ? '<span class="tt-qn">nos moldes do TPS ' + g.atual.origem.year + '</span>' : '');
}

function ttSetOrder(order) {
    _tt.order = order;
    _tt.groups = ttSortGroups(_tt.groups, order);
    _tt.shown = TT_PAGE;
    renderStudentTreinoTema();
}

function ttAnswer(id, marca) {
    var it = null;
    _tt.groups.some(function(g) { return g.itens.some(function(x) { if (x.id === id) { it = x; return true; } return false; }); });
    if (!it || !it.gabarito || _tt.session[id]) return;
    var ok = marca === it.gabarito;
    _tt.session[id] = { ok: ok, marca: marca };
    var done = ttLoadDone(); done[id] = ok ? 1 : 0; ttSaveDone(done);
    API.request('POST', '/api/questions', { action: 'record', subject: it.subject, topic: it.topic, question_id: id, correct: ok }).catch(function() {});
    _tt.keepScroll = true;
    renderStudentTreinoTema();
}

/* ---------- comparação lado a lado, só na prévia, para ele julgar as primeiras ---------- */
function ttPairsEntry() {
    if (!window.EDUFLOW_PREVIEW || _tt.subject !== 'Política Internacional') return '';
    return '<div class="card tt-pairs-entry"><div><strong>As 24 primeiras atualizadas</strong><br>Cada uma ao lado da questão de prova que deu origem a ela, com o gabarito e as fontes.</div>' +
        '<button class="btn btn-primary" onclick="_tt.pares=true;renderStudentTreinoTema();window.scrollTo(0,0)"><i class="fas fa-table-columns"></i> Ver lado a lado</button></div>';
}

function ttRenderPairs(app, head) {
    var back = '<button class="btn btn-secondary tt-back" onclick="_tt.pares=false;renderStudentTreinoTema()"><i class="fas fa-arrow-left"></i> Temas</button>';
    var title = zenTitle('fa-table-columns', 'Antes e depois', 'À esquerda, a questão da prova. À direita, a mesma questão com os fatos de hoje.');
    app.innerHTML = head + back + title + '<div id="tt-pairs"></div></div></div>';
    ttLoadPreview().then(function(f) {
        var box = document.getElementById('tt-pairs');
        if (!box) return;
        var side = function(q, pill, extra) {
            var it = ttParseItem(q);
            return '<div class="tt-side">' + pill + (it.contexto ? '<blockquote class="tt-ctx">' + escapeHtml(it.contexto) + '</blockquote>' : '') +
                '<p class="tt-item-text">' + escapeHtml(it.texto) + '</p><p class="tt-key">Gabarito: <strong>' + (it.gabarito === 'C' ? 'Certo' : 'Errado') + '</strong></p>' + extra + '</div>';
        };
        box.innerHTML = f.questions.filter(function(q) { return q.source === 'atual'; }).map(function(q, i) {
            var o = q.atual.origem;
            return '<div class="card tt-pair"><div class="tt-pair-n">' + (i + 1) + ' · ' + escapeHtml(q.topic) + '</div><div class="tt-pair-cols">' +
                side(o, '<span class="zen-pill"><i class="fas fa-landmark"></i> TPS ' + o.year + '</span>', '<div class="tt-old">' + escapeHtml(o.motivo) + '</div>') +
                side(q, '<span class="zen-pill tt-new"><i class="fas fa-rotate"></i> Atualizada</span>', '<div class="en-why">' + escapeHtml(q.explicacao) + '</div>' + ttSourcesHtml(q.atual)) + '</div></div>';
        }).join('');
    });
}

/* ---------- prévia visual (?preview=1): dados fixos, nada é gravado ---------- */
var _ttFixture = null;
function ttLoadPreview() { return _ttFixture || (_ttFixture = fetch('/preview/treino-tema.json').then(function(r) { return r.json(); })); }
if (typeof window !== 'undefined' && window.EDUFLOW_PREVIEW && typeof API !== 'undefined') {
    (function() {
        var base = API.request;
        var load = ttLoadPreview;
        API.request = function(method, url, body) {
            if (method === 'GET' && url.indexOf('/api/questions?themes=1') === 0) return load().then(function(f) { return f.summary; });
            if (method === 'GET' && url.indexOf('/api/questions?') === 0 && url.indexOf('exact=1') > 0 && url.indexOf('conjuntos=1') < 0) {
                var p = new URLSearchParams(url.split('?')[1]);
                return load().then(function(f) { return { questions: f.questions.filter(function(q) { return q.subject === p.get('subject') && q.topic === p.get('topic'); }) }; });
            }
            if (method === 'POST' && url === '/api/questions') return Promise.resolve({ ok: true });
            return base.apply(API, arguments);
        };
        // ?preview=1&pares=1 abre direto a comparação lado a lado.
        if (/[?&]pares=1/.test(window.location.search)) window.addEventListener('load', function() {
            setTimeout(function() { _tt.subject = 'Política Internacional'; _tt.pares = true; navigate('student-treino-tema'); }, 400);
        });
    })();
}
