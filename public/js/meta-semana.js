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
        '<div class="ms-nums"><strong>' + (now === null ? '—' : now + '%') + '</strong>' + (now === null ? '' : ' <span>' + s.correct + ' de ' + s.items + '</span>') +
            (base === null ? '' : '<span class="ms-base-num">base ' + base + '%</span>') +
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
    return '<p class="ms-week">' + msDate(goal.week.start) + ' a ' + msDate(goal.week.end) + ' · semana passada: ' + msItens(goal.lastWeek) + '</p>' +
        '<div class="ms-meters">' +
            msMeterHtml(goal.done, goal.quota, 'itens na semana', left > 0 ? (left === 1 ? 'Falta 1 até domingo.' : 'Faltam ' + left + ' até domingo.') : 'Cota cumprida.') +
            (goal.focus.quota ? msMeterHtml(goal.focus.done, goal.focus.quota, 'em ' + msLista(goal.focus.subjects), focusLeft > 0 ? (focusLeft === 1 ? 'Falta 1 nestas matérias.' : 'Faltam ' + focusLeft + ' nestas matérias.') : 'Parte do foco cumprida.') : '') +
        '</div>' +
        '<button type="button" class="btn btn-primary btn-sm" onclick="navigate(\'student-treino-tema\')"><i class="fas fa-dumbbell"></i> Treinar por tema</button>' +
        '<h3 class="ms-title">Acerto nas últimas 4 semanas</h3>' +
        (baseItems ? '<p class="ms-legend"><i class="ms-base"></i> sua base: ' + escapeHtml(goal.baseName) + ' (' + baseCorrect + ' de ' + baseItems + ', ' + (baseCorrect / baseItems * 100).toFixed(1).replace('.', ',') + '%)</p>' : '') +
        focus.map(row).join('') +
        (others.length ? '<details class="ms-more"' + (_msOpen ? ' open' : '') + ' ontoggle="_msOpen=this.open"><summary>' + (focus.length ? 'Outras matérias' : 'Matérias') + ' (' + others.length + ')</summary>' + others.map(row).join('') + '</details>' : '') +
        '<p class="ms-how">Cada Certo ou Errado é um item. Repetido conta uma vez, e vale a primeira resposta. O simulado fica fora. A comparação com a base aparece a partir de ' + goal.minItems + ' itens na matéria.</p>';
}

var _msOpen = false, _msTimer = null;
function renderMetaSemana() {
    if (!document.getElementById('guia-meta')) return Promise.resolve();
    return API.request('GET', '/api/activity?resource=performance&action=weekly-goal').then(function(goal) {
        var section = document.getElementById('guia-meta');
        if (!section) return;
        section.hidden = !goal;
        if (goal) section.querySelector('.guia-card').innerHTML = msHtml(goal);
    }).catch(function() {
        var section = document.getElementById('guia-meta');
        if (!section) return;
        section.hidden = false;
        section.querySelector('.guia-card').innerHTML = '<p style="margin:0">Não consegui carregar a sua meta agora.</p>';
    });
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { msHtml: msHtml, msVerdict: msVerdict };
}

/* ---------- prévia visual (?preview=1): números inventados, nada é gravado ---------- */
if (typeof window !== 'undefined' && window.EDUFLOW_PREVIEW && typeof API !== 'undefined') {
    (function() {
        var base = API.request;
        var GROUPS = { 'Direito Interno': 'Direito', 'Direito Internacional': 'Direito' };
        // matéria, foco, itens na semana, itens e certos em 4 semanas, itens e certos na base
        var SAMPLE = [['Política Internacional', true, 7, 27, 18, 40, 24], ['Direito', true, 4, 21, 12, 30, 18], ['História do Brasil', true, 3, 12, 8, 40, 26],
            ['Geografia', false, 0, 6, 4, 20, 14], ['Português', false, 5, 24, 18, 40, 30], ['História Mundial', false, 2, 9, 7, 40, 30], ['Inglês', false, 4, 20, 17, 40, 34], ['Economia', false, 0, 0, 0, 30, 27]];
        function sample() {
            var seen = {}, extra = (window.__records || []).filter(function(r) {
                if (r.action !== 'record' || seen[r.question_id]) return false;
                if (r.question_id) seen[r.question_id] = true;
                return true;
            });
            var subjects = SAMPLE.map(function(s) {
                var mine = extra.filter(function(r) { return (GROUPS[r.subject] || r.subject) === s[0]; });
                return { subject: s[0], focus: s[1], week: s[2] + mine.length, items: s[3] + mine.length,
                    correct: s[4] + mine.filter(function(r) { return r.correct; }).length, baseItems: s[5], baseCorrect: s[6] };
            });
            var sum = function(list) { return list.reduce(function(t, s) { return t + s.week; }, 0); };
            var focus = subjects.filter(function(s) { return s.focus; });
            return { week: { start: '2027-01-04', end: '2027-01-10' }, quota: 50, done: sum(subjects), lastWeek: 38, minItems: 20, baseName: 'números de exemplo',
                focus: { subjects: focus.map(function(s) { return s.subject; }), quota: 25, done: sum(focus) }, subjects: subjects };
        }
        API.request = function(method, url) {
            if (url.indexOf('/api/activity?resource=performance&action=weekly-goal') === 0) return Promise.resolve(sample());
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
