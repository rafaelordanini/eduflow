/* ============================================================
   META DA SEMANA (Seu Guia) — itens feitos de segunda a domingo, a parte da
   cota nas matérias de foco e o acerto por matéria nas últimas 4 semanas, ao
   lado da prova que serve de base. A conta é feita no servidor
   (lib/weekly-goal.js). Carregado depois de app.js e das prévias.
   ============================================================ */
function msDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? m[3] + '/' + m[2] + '/' + m[1] : '';
}
function msPct(correct, items) { return items ? Math.round(correct / items * 100) : null; }
function msItens(n) { return n + (n === 1 ? ' item' : ' itens'); }
function msLista(names) { return names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' e ' + names[names.length - 1]; }

function msMeterHtml(done, quota, label, left) {
    var pct = quota ? Math.min(100, Math.round(done / quota * 100)) : 0;
    return '<div class="ms-meter"><div class="ms-meter-head"><strong>' + done + ' <span>de ' + quota + '</span></strong><span>' + escapeHtml(label) + '</span></div>' +
        '<div class="ms-bar" role="progressbar" aria-label="' + escapeHtml(label) + '" aria-valuemin="0" aria-valuemax="' + quota + '" aria-valuenow="' + Math.min(done, quota) + '"><span style="width:' + pct + '%"></span></div>' +
        '<small>' + escapeHtml(left) + '</small></div>';
}

// O que o acerto das 4 semanas diz em relação à base; com poucos itens, não compara.
function msVerdict(s, minItems) {
    if (!s.items) return 'nenhum item ainda';
    if (!s.baseItems) return 'sem base na prova';
    if (s.items < minItems) return 'mais ' + msItens(minItems - s.items) + ' para comparar';
    var diff = msPct(s.correct, s.items) - msPct(s.baseCorrect, s.baseItems);
    if (!diff) return 'igual à base';
    return Math.abs(diff) + (Math.abs(diff) === 1 ? ' ponto ' : ' pontos ') + (diff > 0 ? 'acima' : 'abaixo') + ' da base';
}

function msRowHtml(s, minItems) {
    var now = msPct(s.correct, s.items), base = msPct(s.baseCorrect, s.baseItems);
    var title = s.subject + ': ' + (now === null ? 'sem itens nas últimas 4 semanas' : s.correct + ' de ' + s.items + ' certos') + (base === null ? '' : '; base ' + s.baseCorrect + ' de ' + s.baseItems);
    return '<div class="ms-row" title="' + escapeHtml(title) + '">' +
        '<div class="ms-subject">' + escapeHtml(s.subject) + '<small>' + (s.week ? msItens(s.week) + ' nesta semana' : 'nada nesta semana') + '</small></div>' +
        '<div class="ms-track"><div class="ms-bar' + (s.items < minItems ? ' ms-few' : '') + '"><span style="width:' + (now || 0) + '%"></span></div>' +
            (base === null ? '' : '<i class="ms-base" style="left:' + base + '%"></i>') + '</div>' +
        '<div class="ms-nums"><strong>' + (now === null ? '—' : now + '%') + '</strong>' + ' <span>' + [now === null ? '' : s.correct + ' de ' + s.items, base === null ? '' : 'base ' + base + '%'].filter(Boolean).join(' · ') + '</span>' +
            '<small>' + msVerdict(s, minItems) + '</small></div>' +
    '</div>';
}

function msHtml(goal) {
    var left = goal.quota - goal.done, focusLeft = goal.focus.quota - goal.focus.done;
    var focus = goal.subjects.filter(function(s) { return s.focus; });
    var others = goal.subjects.filter(function(s) { return !s.focus; });
    var row = function(s) { return msRowHtml(s, goal.minItems); };
    var baseItems = 0, baseCorrect = 0;
    goal.subjects.forEach(function(s) { baseItems += s.baseItems; baseCorrect += s.baseCorrect; });
    return '<div class="ms-top"><p class="ms-week">' + msDate(goal.week.start) + ' a ' + msDate(goal.week.end) + ' · semana passada: ' + msItens(goal.lastWeek) + '</p>' +
            '<button type="button" id="ms-adjust" class="btn btn-secondary btn-sm" aria-expanded="false" aria-controls="ms-form" onclick="msOpenForm()"><i class="fas fa-sliders"></i> Ajustar</button></div>' +
        '<div id="ms-form"></div>' +
        '<div class="ms-meters">' +
            msMeterHtml(goal.done, goal.quota, 'itens na semana', left > 0 ? (left === 1 ? 'Falta 1 até domingo.' : 'Faltam ' + left + ' até domingo.') : 'Cota cumprida.') +
            (goal.focus.quota ? msMeterHtml(goal.focus.done, goal.focus.quota, 'em ' + msLista(goal.focus.subjects), focusLeft > 0 ? (focusLeft === 1 ? 'Falta 1 ' : 'Faltam ' + focusLeft + ' ') + (goal.focus.subjects.length === 1 ? 'nesta matéria.' : 'nestas matérias.') : 'Parte do foco cumprida.') : '') +
        '</div>' +
        '<div id="ms-training"></div>' +
        '<h3 class="ms-title">Acerto nas últimas 4 semanas</h3>' +
        (baseItems ? '<p class="ms-legend"><i class="ms-base"></i> sua base: ' + escapeHtml(goal.baseName) + ' (' + baseCorrect + ' de ' + baseItems + ', ' + (baseCorrect / baseItems * 100).toFixed(1).replace('.', ',') + '%)</p>' : '') +
        focus.map(row).join('') +
        (others.length ? '<details class="ms-more"' + (_msOpen ? ' open' : '') + ' ontoggle="_msOpen=this.open"><summary>' + (focus.length ? 'Outras matérias' : 'Matérias') + ' (' + others.length + ')</summary>' + others.map(row).join('') + '</details>' : '') +
        '<p class="ms-how">Cada Certo ou Errado é um item. Repetido conta uma vez, e vale a primeira resposta. O simulado fica fora. A comparação com a base aparece a partir de ' + goal.minItems + ' itens na matéria.</p>';
}

/* ---------- ajuste da cota e do foco ---------- */
// Os mesmos limites e matérias são conferidos no servidor (lib/weekly-goal.js).
var MS_LIMITS = { min: 10, max: 300, focus: 4, subjects: ['Português', 'Inglês', 'História do Brasil', 'História Mundial', 'Política Internacional', 'Geografia', 'Economia', 'Direito'] };

// O que a escolha faz, em uma frase; ou o que falta para poder salvar.
function msFormState(quotaText, focus) {
    var text = String(quotaText).trim(), quota = Number(text);
    if (!/^\d+$/.test(text) || quota < MS_LIMITS.min || quota > MS_LIMITS.max) return { error: 'Use um número inteiro de ' + MS_LIMITS.min + ' a ' + MS_LIMITS.max + '.' };
    if (focus.length > MS_LIMITS.focus) return { error: 'Escolha até ' + MS_LIMITS.focus + ' matérias.' };
    return { quota: quota, focus: focus, text: focus.length
        ? Math.ceil(quota / 2) + ' dos ' + quota + ' itens vão para ' + msLista(focus) + '.'
        : 'Sem foco, os ' + quota + ' itens seguem só os temas que você mais errou.' };
}
function msFormHtml(quota, focus, isNew) {
    return '<form class="ms-form" novalidate onsubmit="msSaveForm(event)" oninput="msUpdateForm()">' +
        '<label class="ms-field" for="ms-quota">Itens por semana</label>' +
        '<input type="number" id="ms-quota" inputmode="numeric" min="' + MS_LIMITS.min + '" max="' + MS_LIMITS.max + '" step="1" value="' + Number(quota) + '" aria-describedby="ms-effect">' +
        '<fieldset><legend class="ms-field">Matérias de foco <span>até ' + MS_LIMITS.focus + '</span></legend><div class="ms-chips">' +
            MS_LIMITS.subjects.map(function(s) {
                return '<label class="ms-chip"><input type="checkbox" name="ms-focus" value="' + escapeHtml(s) + '"' + (focus.indexOf(s) >= 0 ? ' checked' : '') + '><span>' + escapeHtml(s) + '</span></label>';
            }).join('') + '</div></fieldset>' +
        '<p id="ms-effect" class="ms-effect" role="status"></p>' +
        (isNew ? '' : '<p class="ms-legend">Vale já nesta semana. O que você respondeu continua contando, e o treino é remontado com a nova escolha.</p>') +
        '<div class="ms-actions"><button type="submit" id="ms-save" class="btn btn-primary btn-sm">' + (isNew ? 'Criar meta' : 'Salvar') + '</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" onclick="msCloseForm()">Cancelar</button></div></form>';
}
function msReadForm() {
    var focus = [].slice.call(document.querySelectorAll('#ms-form input[name="ms-focus"]:checked')).map(function(i) { return i.value; });
    return msFormState(document.getElementById('ms-quota').value, focus);
}
function msUpdateForm() {
    var state = msReadForm(), effect = document.getElementById('ms-effect');
    effect.textContent = state.error || state.text;
    effect.classList.toggle('ms-error', !!state.error);
    document.getElementById('ms-save').disabled = !!state.error || _msSaving;
    return state;
}
function msOpenForm() {
    var box = document.getElementById('ms-form'), button = document.getElementById('ms-adjust');
    if (_msEditing) return msCloseForm();
    _msEditing = true;
    box.innerHTML = msFormHtml(_msGoal ? _msGoal.quota : 50, _msGoal ? _msGoal.focus.subjects : [], !_msGoal);
    button.setAttribute('aria-expanded', 'true');
    msUpdateForm();
    document.getElementById('ms-quota').focus();
}
// Fecha e redesenha: uma resposta dada com o ajuste aberto pode ter mudado a conta.
function msCloseForm() {
    _msEditing = false;
    var box = document.getElementById('ms-form'), button = document.getElementById('ms-adjust');
    if (box) box.innerHTML = '';
    if (button) { button.setAttribute('aria-expanded', 'false'); button.focus(); }
    return renderMetaSemana();
}
function msSaveForm(event) {
    event.preventDefault();
    var state = msUpdateForm();
    if (state.error || _msSaving) return Promise.resolve();
    _msSaving = true;
    msUpdateForm();
    return API.request('POST', '/api/activity?resource=performance&action=weekly-goal', { quota: state.quota, focus: state.focus }).then(function() {
        _msSaving = false;
        _msTraining = null; // o treino antigo não vale mais
        showToast('Meta da semana salva.');
        return msCloseForm();
    }, function(err) {
        _msSaving = false;
        if (!document.getElementById('ms-effect')) return;
        msUpdateForm();
        var effect = document.getElementById('ms-effect');
        effect.textContent = 'Não consegui salvar: ' + err.message;
        effect.classList.add('ms-error');
    });
}
function msNewHtml() {
    return '<div class="ms-top"><p class="ms-week">Escolha quantos itens quer fazer por semana e as matérias que levam metade deles.</p>' +
        '<button type="button" id="ms-adjust" class="btn btn-primary btn-sm" aria-expanded="false" aria-controls="ms-form" onclick="msOpenForm()">Criar meta</button></div><div id="ms-form"></div>';
}

/* ---------- treino da semana ---------- */
function msTema(name) { return name.length > 80 ? name.slice(0, 78).replace(/[\s,;:]+\S*$/, '') + '…' : name; }

function msThemeHtml(t) {
    var done = t.done >= t.total;
    return '<div class="ms-theme' + (done ? ' ms-done' : '') + '"><div class="ms-subject">' + escapeHtml(msTema(t.name)) +
            '<small>' + escapeHtml(t.subject) + ' · você errou ' + t.wrong + ' de ' + t.items + '</small></div>' +
        '<span class="ms-count">' + (done ? '<i class="fas fa-check"></i> ' : '') + t.done + ' de ' + t.total + '</span>' +
        (done ? '' : '<button type="button" class="btn btn-secondary btn-sm" onclick="msTreinar(\'' + escapeHtml(t.code) + '\')" aria-label="Treinar ' + escapeHtml(msTema(t.name)) + '">Treinar</button>') + '</div>';
}

function msTrainingHtml(training) {
    var themes = training.themes || [];
    if (!themes.length) return '<button type="button" class="btn btn-primary btn-sm" onclick="openTreinoTema()"><i class="fas fa-dumbbell"></i> Treinar por tema</button>';
    var next = themes.filter(function(t) { return t.done < t.total; })[0];
    var sum = function(key) { return themes.reduce(function(n, t) { return n + t[key]; }, 0); };
    return '<h3 class="ms-title">Treino da semana</h3>' +
        '<p class="ms-legend">Os temas que você mais errou, com questões de prova que você ainda não respondeu.' + (_msGoal && _msGoal.focus.quota ? ' As matérias do foco vêm primeiro.' : '') + '</p>' +
        themes.slice(0, 5).map(msThemeHtml).join('') +
        (themes.length > 5 ? '<details class="ms-more"' + (_msThemesOpen ? ' open' : '') + ' ontoggle="_msThemesOpen=this.open"><summary>Mais ' + (themes.length - 5) + (themes.length === 6 ? ' tema' : ' temas') + '</summary>' + themes.slice(5).map(msThemeHtml).join('') + '</details>' : '') +
        (next ? '<button type="button" class="btn btn-primary btn-sm ms-go" onclick="msTreinar(\'' + escapeHtml(next.code) + '\')"><i class="fas fa-dumbbell"></i> ' + (sum('done') ? 'Continuar o treino' : 'Começar o treino') + '</button>'
              : '<p class="ms-legend">Treino da semana completo.</p>');
}

function msTreinar(code) {
    var t = ((_msTraining || {}).themes || []).filter(function(x) { return x.code === code; })[0];
    if (!t) return;
    praticaTopico(t.subject, t.name, function() {
        return API.request('GET', '/api/activity?resource=performance&action=weekly-training&tema=' + encodeURIComponent(code))
            .then(function(r) { return (r && r.questions) || []; });
    });
}

// A lista demora um pouco mais que a conta da cota: chega depois, sem segurar a tela.
function msLoadTraining() {
    return API.request('GET', '/api/activity?resource=performance&action=weekly-training').then(function(training) {
        _msTraining = training;
        msPaintTraining();
    }).catch(function() {
        var box = document.getElementById('ms-training');
        if (box && !_msTraining) box.innerHTML = '<p class="ms-legend">Não consegui montar o treino da semana agora.</p>';
    });
}
function msPaintTraining() {
    var box = document.getElementById('ms-training');
    if (box) box.innerHTML = _msTraining ? msTrainingHtml(_msTraining) : '<p class="ms-legend"><i class="fas fa-spinner fa-spin"></i> Separando o treino da semana…</p>';
}

var _msOpen = false, _msThemesOpen = false, _msTraining = null, _msTimer = null, _msGoal = null, _msEditing = false, _msSaving = false;
function renderMetaSemana() {
    if (!document.getElementById('guia-meta')) return Promise.resolve();
    return API.request('GET', '/api/activity?resource=performance&action=weekly-goal').then(function(goal) {
        var section = document.getElementById('guia-meta');
        if (!section) return;
        // Com o ajuste aberto na tela, não apaga o que está sendo escolhido.
        if (_msEditing && document.getElementById('ms-quota')) return;
        _msEditing = false;
        _msGoal = goal;
        section.querySelector('.guia-card').innerHTML = goal ? msHtml(goal) : msNewHtml();
        if (!goal) return;
        msPaintTraining();
        return msLoadTraining();
    }).catch(function() {
        var section = document.getElementById('guia-meta');
        if (!section) return;
        if (_msEditing && document.getElementById('ms-quota')) return;
        section.querySelector('.guia-card').innerHTML = '<p style="margin:0">Não consegui carregar a sua meta agora.</p>';
    });
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { msHtml: msHtml, msVerdict: msVerdict, msTrainingHtml: msTrainingHtml, msFormState: msFormState, msFormHtml: msFormHtml, MS_LIMITS: MS_LIMITS };
}

/* ---------- prévia visual (?preview=1): números inventados, nada é gravado ---------- */
if (typeof window !== 'undefined' && window.EDUFLOW_PREVIEW && typeof API !== 'undefined') {
    (function() {
        var base = API.request;
        var GROUPS = { 'Direito Interno': 'Direito', 'Direito Internacional': 'Direito' };
        // matéria, foco, itens na semana, itens e certos em 4 semanas, itens e certos na base
        var SAMPLE = [['Política Internacional', true, 7, 27, 18, 40, 24], ['Direito', true, 4, 21, 12, 30, 18], ['História do Brasil', true, 3, 12, 8, 40, 26],
            ['Geografia', false, 0, 6, 4, 20, 14], ['Português', false, 5, 24, 18, 40, 30], ['História Mundial', false, 2, 9, 7, 40, 30], ['Inglês', false, 4, 20, 17, 40, 34], ['Economia', false, 0, 0, 0, 30, 24]];
        var chosen = { quota: 50, focus: SAMPLE.filter(function(s) { return s[1]; }).map(function(s) { return s[0]; }) };
        function sample() {
            var seen = {}, extra = (window.__records || []).filter(function(r) {
                if (r.action !== 'record' || seen[r.question_id]) return false;
                if (r.question_id) seen[r.question_id] = true;
                return true;
            });
            var subjects = SAMPLE.map(function(s) {
                var mine = extra.filter(function(r) { return (GROUPS[r.subject] || r.subject) === s[0]; });
                return { subject: s[0], focus: chosen.focus.indexOf(s[0]) >= 0, week: s[2] + mine.length, items: s[3] + mine.length,
                    correct: s[4] + mine.filter(function(r) { return r.correct; }).length, baseItems: s[5], baseCorrect: s[6] };
            }).sort(function(a, b) { return b.focus - a.focus; });
            var sum = function(list) { return list.reduce(function(t, s) { return t + s.week; }, 0); };
            var focus = subjects.filter(function(s) { return s.focus; });
            return { week: { start: '2027-01-04', end: '2027-01-10' }, quota: chosen.quota, done: sum(subjects), lastWeek: 38, minItems: 20, baseName: 'números de exemplo',
                focus: { subjects: focus.map(function(s) { return s.subject; }), quota: focus.length ? Math.ceil(chosen.quota / 2) : 0, done: sum(focus) }, subjects: subjects };
        }
        // Treino de exemplo: temas e erros inventados, com questões das outras amostras da prévia.
        var THEMES = [['T1', 'Direito dos tratados (Convenção de Viena)', 'Direito', 4, 5], ['T2', 'Economia açucareira, escravidão e sociedade colonial', 'História do Brasil', 3, 4],
            ['T3', 'Política externa brasileira', 'Política Internacional', 5, 9], ['T4', 'Era Vargas', 'História do Brasil', 2, 5],
            ['T5', 'Guerra Fria', 'História Mundial', 2, 3], ['T6', 'Vocabulário e expressões no contexto', 'Inglês', 3, 7]];
        var json = function(name) { return fetch('/preview/' + name + '.json').then(function(r) { return r.json(); }); };
        var bank = null;
        function sampleBank() {
            return bank || (bank = Promise.all([json('praticar'), json('treino-tema'), json('ingles')]).then(function(all) {
                var by = function(topic) { return all[1].questions.filter(function(q) { return q.topic === topic; }).slice(0, 5); };
                return { T1: all[0]['Direito Internacional'].slice(0, 5), T2: all[0]['História do Brasil'].slice(0, 5), T3: by('Política Externa Brasileira'),
                    T4: by('Era Vargas'), T5: by('Guerra Fria'), T6: all[2].treino[0] };
            }));
        }
        function sampleTraining(code) {
            return sampleBank().then(function(questions) {
                var done = {};
                (window.__records || []).forEach(function(r) { done[r.question_id] = true; });
                var left = function(c) { return questions[c].filter(function(q) { return !done[q.id]; }); };
                if (code) return { questions: left(code) };
                return { themes: THEMES.slice().sort(function(a, b) { return (chosen.focus.indexOf(b[2]) >= 0) - (chosen.focus.indexOf(a[2]) >= 0); }).map(function(t) {
                    return { code: t[0], name: t[1], subject: t[2], wrong: t[3], items: t[4], total: questions[t[0]].length, done: questions[t[0]].length - left(t[0]).length };
                }) };
            });
        }
        API.request = function(method, url, body) {
            if (method === 'POST' && url.indexOf('/api/activity?resource=performance&action=weekly-goal') === 0) { chosen = body; return Promise.resolve(body); }
            if (url.indexOf('/api/activity?resource=performance&action=weekly-goal') === 0) return Promise.resolve(sample());
            if (url.indexOf('/api/activity?resource=performance&action=weekly-training') === 0) return sampleTraining(new URLSearchParams(url.split('?')[1]).get('tema'));
            return base.apply(API, arguments);
        };
    })();
}

// Respondeu uma questão com o Seu Guia aberto: a meta anda sem recarregar a página.
if (typeof window !== 'undefined' && typeof API !== 'undefined') {
    (function() {
        var send = API.request;
        API.request = function(method, url, body) {
            var sent = send.apply(API, arguments);
            if (method === 'POST' && url === '/api/questions' && body && body.action === 'record') {
                sent.then(function() { clearTimeout(_msTimer); _msTimer = setTimeout(renderMetaSemana, 300); }, function() {});
            }
            return sent;
        };
    })();
}

// O Seu Guia pode ter sido desenhado antes de este arquivo chegar.
if (typeof document !== 'undefined' && document.getElementById) renderMetaSemana();
