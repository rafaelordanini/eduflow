/* ============================================================
   TEMPO LÍQUIDO DE ESTUDO — quanto se estudou de fato, por matéria
   Soma o tempo em que as aulas tocaram dentro do Barão e o tempo em que o
   cronômetro do "Estudar agora" correu (pausas não contam), ao lado do tempo
   previsto no Plano Mestre. Carregado depois de app.js.
   ============================================================ */
var _tl = { report: null, loading: false, error: null, weekIdx: 0 };

function tlFmtDur(sec) {
    var min = Math.round((sec || 0) / 60);
    var h = Math.floor(min / 60), m = min % 60;
    if (h && m) return h + 'h ' + String(m).padStart(2, '0') + 'min';
    if (h) return h + 'h';
    return m + 'min';
}

function tlFmtDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? m[3] + '/' + m[2] + '/' + m[1] : '';
}

function tlPercent(netSec, plannedMin) {
    if (!plannedMin) return null;
    return Math.round((netSec / 60) / plannedMin * 100);
}

/* ---------- Contagem das aulas tocadas no Barão ---------- */
// Conta o tempo de relógio em que o vídeo está tocando: pausa, busca e
// carregamento não contam; ver em 2x conta o tempo real gasto. Se o cronômetro
// do Estudar agora estiver correndo, ele já conta esse tempo e a aula não soma.
function tlTimerRunning() {
    return typeof _studyTimerState !== 'undefined' && !!_studyTimerState && _studyTimerState.status === 'running';
}

function tlSendSession(payload, keepalive) {
    if (typeof isVisualPreview === 'function' && isVisualPreview()) { _tlPreviewSessions.push(payload); return; }
    if (keepalive) {
        try {
            fetch('/api/activity?resource=performance', {
                method: 'POST', keepalive: true,
                headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + API.getToken() },
                body: JSON.stringify(payload)
            }).catch(function() {});
        } catch (e) {}
        return;
    }
    API.request('POST', '/api/activity?resource=performance', payload).catch(function() {});
}

function tlTrackLessonVideo(video, subject, lessonId) {
    if (!video || !subject) return function() {};
    var accMs = 0, last = 0, startedAt = null, done = false;
    var FLUSH_EVERY_MS = 5 * 60000;

    function tick() {
        var now = Date.now();
        if (video.paused || video.seeking || video.ended || tlTimerRunning()) { last = 0; return; }
        if (last && now - last < 5000) {
            if (!startedAt) startedAt = new Date(last).toISOString();
            accMs += now - last;
        }
        last = now;
    }

    function flush(keepalive, minSec) {
        var sec = Math.floor(accMs / 1000);
        if (sec < (minSec || 15)) return;
        accMs -= sec * 1000;
        tlSendSession({ subject: subject, seconds: sec, source: 'aula', lessonId: lessonId, startedAt: startedAt || new Date(Date.now() - sec * 1000).toISOString(), endedAt: new Date().toISOString() }, keepalive);
        startedAt = null;
    }

    function onTime() { tick(); if (accMs >= FLUSH_EVERY_MS) flush(false); }
    function onPlaying() { last = Date.now(); }
    function onStop() { last = 0; }
    function onPause() { last = 0; flush(false, 30); }
    function onEnded() { last = 0; flush(false); }
    function onHidden() { if (document.visibilityState === 'hidden') { tick(); flush(true); } }
    function onPageHide() { tick(); flush(true); }

    video.addEventListener('timeupdate', onTime);
    video.addEventListener('playing', onPlaying);
    video.addEventListener('waiting', onStop);
    video.addEventListener('seeking', onStop);
    video.addEventListener('pause', onPause);
    video.addEventListener('ended', onEnded);
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', onPageHide);

    return function stopTracking() {
        if (done) return;
        done = true;
        tick();
        flush(true);
        video.removeEventListener('timeupdate', onTime);
        video.removeEventListener('playing', onPlaying);
        video.removeEventListener('waiting', onStop);
        video.removeEventListener('seeking', onStop);
        video.removeEventListener('pause', onPause);
        video.removeEventListener('ended', onEnded);
        document.removeEventListener('visibilitychange', onHidden);
        window.removeEventListener('pagehide', onPageHide);
    };
}

/* ---------- Dados ---------- */
function tlLoad(force) {
    if (_tl.report && !force) return Promise.resolve(_tl.report);
    _tl.loading = true;
    return API.request('GET', '/api/activity?resource=performance&action=net-time').then(function(r) {
        _tl.report = r; _tl.loading = false; _tl.error = null; return r;
    }).catch(function(err) {
        _tl.loading = false; _tl.error = err && err.message || 'Erro ao carregar'; throw err;
    });
}

/* ---------- Pedaços de tela ---------- */
function tlBar(netSec, plannedMin) {
    var pct = tlPercent(netSec, plannedMin);
    if (pct === null) return '<div class="tl-bar tl-bar-free"><span style="width:100%"></span></div>';
    return '<div class="tl-bar' + (pct >= 100 ? ' tl-bar-full' : '') + '"><span style="width:' + Math.min(100, pct) + '%"></span></div>';
}

function tlRowHtml(r) {
    var pct = tlPercent(r.netSec, r.plannedMin);
    var parts = [];
    if (r.aulaSec) parts.push('aulas ' + tlFmtDur(r.aulaSec));
    if (r.timerSec) parts.push('cronômetro ' + tlFmtDur(r.timerSec));
    return '<div class="tl-row">' +
        '<div class="tl-subject">' + escapeHtml(r.subject) + (parts.length ? '<small>' + escapeHtml(parts.join(' · ')) + '</small>' : '') + '</div>' +
        '<div class="tl-bar-wrap">' + tlBar(r.netSec, r.plannedMin) + '</div>' +
        '<div class="tl-nums"><strong>' + tlFmtDur(r.netSec) + '</strong>' +
            '<span>' + (r.plannedMin ? 'de ' + tlFmtDur(r.plannedMin * 60) + ' previstos' + (pct !== null ? ' · ' + pct + '%' : '') : 'fora do plano') + '</span></div>' +
    '</div>';
}

function tlSummaryHtml(total, label) {
    var pct = tlPercent(total.netSec, total.plannedMin);
    return '<div class="tl-summary">' +
        '<div><div class="tl-big">' + tlFmtDur(total.netSec) + '</div><div class="tl-label">' + escapeHtml(label) + '</div></div>' +
        '<div><div class="tl-big tl-big-soft">' + (total.plannedMin ? tlFmtDur(total.plannedMin * 60) : '—') + '</div><div class="tl-label">previsto no Plano Mestre</div></div>' +
        '<div><div class="tl-big tl-big-soft">' + (pct === null ? '—' : pct + '%') + '</div><div class="tl-label">do previsto</div></div>' +
    '</div>';
}

function tlWeekTitle(w) {
    return (w.current ? 'Esta semana' : 'Semana') + ' · ' + tlFmtDate(w.start) + ' a ' + tlFmtDate(w.end);
}

/* ---------- Tela: relatório ---------- */
function renderStudentTempo() {
    var app = document.getElementById('app');
    var nav = renderNavbar(studentNav());
    app.innerHTML = nav + '<div class="container"><div class="page-content">' +
        '<div class="breadcrumb"><a onclick="navigate(\'student-performance\')">Desempenho</a><span class="sep"><i class="fas fa-chevron-right"></i></span><span>Tempo líquido</span></div>' +
        zenHero('Tempo líquido de estudo', 'Quanto você estudou de fato em cada matéria, ao lado do que o Plano Mestre previa. Entram as aulas tocadas aqui no Barão e o cronômetro do Estudar agora. Pausa não conta.', '/baron-reading-sm.png') +
        '<div id="tl-area"><div class="loading-spinner"><i class="fas fa-spinner"></i> Somando o seu tempo...</div></div>' +
        '</div></div>';
    tlLoad(true).then(tlRenderArea).catch(function(err) {
        var area = document.getElementById('tl-area');
        if (area) area.innerHTML = '<div style="color:var(--danger);padding:20px;text-align:center"><i class="fas fa-exclamation-triangle"></i> ' + escapeHtml(err.message || 'Erro') + '</div>';
    });
}

function tlGoWeek(delta) {
    if (!_tl.report) return;
    var n = _tl.report.weeks.length;
    _tl.weekIdx = Math.max(0, Math.min(n - 1, _tl.weekIdx + delta));
    tlRenderArea();
}

function tlRenderArea() {
    var area = document.getElementById('tl-area');
    var rep = _tl.report;
    if (!area || !rep) return;
    var weeks = rep.weeks || [];
    if (_tl.weekIdx >= weeks.length) _tl.weekIdx = 0;
    var w = weeks[_tl.weekIdx];
    var html = '';
    if (w) {
        html += '<div class="perf-card tl-card">' +
            '<div class="tl-week-head">' +
                '<button class="btn btn-secondary btn-sm" onclick="tlGoWeek(1)"' + (_tl.weekIdx >= weeks.length - 1 ? ' disabled' : '') + ' aria-label="Semana anterior"><i class="fas fa-chevron-left"></i></button>' +
                '<h3>' + escapeHtml(tlWeekTitle(w)) + '</h3>' +
                '<button class="btn btn-secondary btn-sm" onclick="tlGoWeek(-1)"' + (_tl.weekIdx <= 0 ? ' disabled' : '') + ' aria-label="Semana seguinte"><i class="fas fa-chevron-right"></i></button>' +
            '</div>' +
            tlSummaryHtml(w.total, 'estudo líquido') +
            (w.rows.length ? w.rows.map(tlRowHtml).join('') : '<p class="tl-empty">Nada registrado nesta semana ainda. Toque uma aula aqui no Barão ou use o Estudar agora, e o tempo aparece aqui.</p>') +
        '</div>';
    }
    var all = rep.allTime;
    html += '<div class="perf-card tl-card"><h3 style="margin-bottom:6px"><i class="fas fa-infinity" style="color:var(--accent);margin-right:8px"></i>Desde o começo</h3>' +
        '<p class="tl-note">' + (all.firstAt ? 'Desde ' + tlFmtDate(new Date(all.firstAt).toISOString()) + '. ' : '') + 'O previsto soma as semanas do Plano Mestre até esta.</p>' +
        tlSummaryHtml(all.total, 'estudo líquido no total') +
        (all.rows.length ? all.rows.map(tlRowHtml).join('') : '') +
    '</div>';
    html += '<div class="perf-card tl-card tl-how"><h3 style="margin-bottom:8px"><i class="fas fa-circle-info" style="color:var(--primary);margin-right:8px"></i>Como o tempo é contado</h3>' +
        '<ul><li><strong>Aulas no Barão:</strong> conta só enquanto o vídeo toca. Pausar, pular ou esperar carregar não conta. Em velocidade 2x, conta o tempo real que você gastou.</li>' +
        '<li><strong>Estudar agora:</strong> conta o tempo em que o cronômetro correu. Pausou, parou de contar. Se encerrar antes do fim, vale o que de fato passou.</li>' +
        '<li><strong>Aulas fora do Barão e leituras:</strong> abra o Estudar agora com a matéria certa e pause quando sair.</li>' +
        '<li>Com o cronômetro ligado, uma aula tocando ao mesmo tempo não soma duas vezes.</li>' +
        '<li>A revisão do Noji não entra no previsto, porque o plano não dá tempo para ela.</li></ul>' +
        '<button class="btn btn-primary btn-sm" onclick="openStudyTimer()"><i class="fas fa-hourglass-start"></i> Estudar agora</button>' +
    '</div>';
    area.innerHTML = html;
}

/* ---------- Cartão na tela de Desempenho ---------- */
function tlPerfCardHtml() {
    return '<div class="perf-card tl-card" id="tl-perf-card"><div class="loading-spinner"><i class="fas fa-spinner"></i> Somando o tempo líquido...</div></div>';
}

function tlMountPerfCard() {
    tlLoad(true).then(function(rep) {
        var box = document.getElementById('tl-perf-card');
        if (!box) return;
        var w = (rep.weeks || [])[0];
        if (!w) { box.innerHTML = ''; return; }
        box.innerHTML = '<div class="tl-week-head tl-week-head-left"><h3><i class="fas fa-hourglass-half" style="color:var(--accent);margin-right:8px"></i>Tempo líquido · ' + escapeHtml(tlWeekTitle(w).replace(/^Esta semana · /, 'esta semana, ')) + '</h3></div>' +
            tlSummaryHtml(w.total, 'estudo líquido') +
            (w.rows.length ? w.rows.slice(0, 5).map(tlRowHtml).join('') : '<p class="tl-empty">Nada registrado nesta semana ainda.</p>') +
            '<div style="margin-top:14px"><button class="btn btn-secondary btn-sm" onclick="_tl.weekIdx=0;navigate(\'student-tempo\')"><i class="fas fa-table-list"></i> Ver relatório completo</button></div>';
    }).catch(function() {
        var box = document.getElementById('tl-perf-card');
        if (box) box.innerHTML = '<p class="tl-empty">Não consegui somar o tempo líquido agora.</p>';
    });
}

/* ---------- Prévia (?preview=1) ---------- */
var _tlPreviewSessions = [];
function previewNetTime() {
    function row(subject, plannedMin, aulaMin, timerMin) { return { subject: subject, plannedMin: plannedMin, aulaSec: aulaMin * 60, timerSec: timerMin * 60, netSec: (aulaMin + timerMin) * 60 }; }
    function total(rows) { return rows.reduce(function(t, r) { t.plannedMin += r.plannedMin; t.aulaSec += r.aulaSec; t.timerSec += r.timerSec; t.netSec += r.netSec; return t; }, { subject: 'Total', plannedMin: 0, aulaSec: 0, timerSec: 0, netSec: 0 }); }
    var w1 = [row('Economia', 315, 190, 25), row('Política Internacional', 315, 140, 0), row('Inglês', 60, 0, 70), row('Geografia', 105, 52, 0), row('História Mundial', 108, 40, 15), row('Espanhol', 60, 0, 0), row('Direito Internacional', 60, 0, 0), row('História do Brasil', 64, 0, 0)];
    var w0 = [row('Economia', 315, 60, 0), row('Política Internacional', 315, 35, 0), row('Inglês', 45, 0, 20), row('Português', 76, 0, 0)];
    var all = [row('Economia', 630, 250, 25), row('Política Internacional', 630, 175, 0), row('Inglês', 105, 0, 90), row('Geografia', 105, 52, 0), row('História Mundial', 108, 40, 15)];
    return { today: '2026-12-29', thisWeek: '2026-12-28', weeks: [
        { start: '2026-12-28', end: '2027-01-03', current: true, rows: w0, total: total(w0) },
        { start: '2026-12-21', end: '2026-12-27', current: false, rows: w1, total: total(w1) }
    ], allTime: { rows: all, total: total(all), firstAt: '2026-12-21T12:00:00Z' } };
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { tlFmtDur: tlFmtDur, tlFmtDate: tlFmtDate, tlPercent: tlPercent, tlTrackLessonVideo: tlTrackLessonVideo };
}
