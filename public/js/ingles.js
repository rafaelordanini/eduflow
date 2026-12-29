/* ============================================================
   INGLÊS NO FORMATO DA PROVA — um texto e quatro assertivas de Certo ou Errado.
   O servidor manda cada assertiva como uma questão, com o mesmo conjunto.id; a primeira
   traz o texto. Aqui o texto aparece uma vez, com as assertivas juntas embaixo.
   Carregado depois de app.js.
   ============================================================ */
var _enSets = {};
var _enSeq = 0;

// Junta as assertivas seguidas do mesmo conjunto; o resto passa como veio, com o índice original.
function enGroups(questions, start) {
    var out = [], last = null;
    (questions || []).forEach(function(q, i) {
        var index = (start || 0) + i;
        var id = q && q.conjunto && q.conjunto.id;
        if (!id) { last = null; out.push({ q: q, index: index }); return; }
        if (last && last.set.id === id) { last.itens.push({ q: q, index: index }); return; }
        last = { set: q.conjunto, itens: [{ q: q, index: index }] };
        out.push(last);
    });
    return out;
}

function enNormal(value) {
    var v = String(value == null ? '' : value).trim().toLowerCase();
    return v === 'c' || v === 'certo' ? 'a' : v === 'e' || v === 'errado' ? 'b' : v;
}
function enLabel(value) { return enNormal(value) === 'a' ? 'Certo' : 'Errado'; }

// ** negrito ** e __ sublinhado __ vêm do caderno de prova.
function enFormat(text) {
    return escapeHtml(text).replace(/\*\*([\s\S]+?)\*\*/g, '<strong>$1</strong>').replace(/__([\s\S]+?)__/g, '<u>$1</u>');
}

// Um trecho em negrito pode atravessar a quebra de linha: fecha numa linha e reabre na outra.
function enBalance(lines) {
    var open = false;
    return lines.map(function(line) {
        var marks = (line.match(/\*\*/g) || []).length;
        var out = (open ? '**' : '') + line;
        if (marks % 2) open = !open;
        return open ? out + '**' : out;
    });
}

// Com espaço, as linhas ficam como no caderno, numeradas de três em três; no celular o texto
// corre e os números entram no meio dele, para achar a "line 21" que a assertiva cita.
function enTextHtml(text, name) {
    var n = 0;
    var body = (text.paragrafos || []).map(function(lines) {
        return '<p class="en-par">' + enBalance(lines).map(function(line) {
            n += 1;
            var mark = text.linhas && (n === 1 || n % 3 === 1) ? '<span class="en-n" aria-hidden="true">' + n + '</span>' : '';
            return '<span class="en-line">' + mark + enFormat(line) + (/-$/.test(line) ? '' : ' ') + '</span>';
        }).join('') + '</p>';
    }).join('');
    return '<div class="en-text' + (text.linhas ? ' en-numbered' : '') + (text.verso ? ' en-verse' : '') + '" lang="en">' +
        (name ? '<div class="en-name">' + escapeHtml(name) + '</div>' : '') +
        (text.titulo ? '<div class="en-title">' + enFormat(text.titulo) + '</div>' : '') + body +
        (text.fonte ? '<div class="en-source">' + enFormat(text.fonte) + '</div>' : '') + '</div>';
}

function enHeadHtml(set, title) {
    var origin = set.inedito
        ? '<span class="zen-pill"><i class="fas fa-feather"></i> Inédita</span>'
        : '<span class="zen-pill"><i class="fas fa-landmark"></i> TPS ' + escapeHtml(String(set.ano || '—')) + '</span>' +
          (set.questao ? '<span class="tt-qn">Questão ' + escapeHtml(String(set.questao)) + ' da prova</span>' : '');
    var note = set.adaptado ? '<div class="en-note">Na prova, esta questão era de múltipla escolha. Aqui cada alternativa virou uma assertiva, com o gabarito oficial.</div>' : '';
    var theme = set.tema ? '<div class="questao-tema"><i class="fas fa-sitemap"></i> ' + escapeHtml(String(set.tema).split(' › ').slice(-2).join(' › ')) +
        (set.nivel_busca > 0 ? ' <span>· da área acima do tema da aula</span>' : '') + '</div>' : '';
    return '<div class="en-head">' + (title ? '<strong class="en-num">' + escapeHtml(title) + '</strong>' : '') + origin + '</div>' + theme + note;
}

function enCardHtml(set, title, itemsHtml, attrs) {
    // O comando diz "text IV": o texto leva o mesmo nome que tinha no caderno.
    var name = (set.textos || []).length === 1 && String(set.comando).match(/\btext ([IVX]+)\b/i);
    return '<section class="en-set"' + (attrs || '') + '>' + enHeadHtml(set, title) +
        (set.textos || []).map(function(text) { return enTextHtml(text, name && 'Text ' + name[1].toUpperCase()); }).join('') +
        '<p class="en-command" lang="en">' + enFormat(set.comando) + '</p>' + itemsHtml + '</section>';
}

function enItemText(q, n) {
    return '<p class="en-item-text"><span class="tt-item-n">Item ' + n + '</span> <span lang="en">' + enFormat(q.assertiva || q.enunciado) + '</span></p>';
}

function enChoices(marked, call) {
    return '<div class="en-choices" role="group" aria-label="Julgue o item">' + ['a', 'b'].map(function(value) {
        var on = marked === value;
        return '<button type="button" class="en-choice' + (on ? ' on' : '') + '" aria-pressed="' + on + '" onclick="' + call(value) + '">' + enLabel(value) + '</button>';
    }).join('') + '</div>';
}

/* ---------- conjunto com correção na hora (aula, revisão, prática, Treino por tema) ----------
   opts: title, key, onAnswer(q, acertou, marca), onDone(), previous(q) */
function enPracticeHtml(group, opts) {
    var key = opts.key || 'en' + (++_enSeq);
    var kept = opts.key && _enSets[key];
    var state = _enSets[key] = kept || { marks: {}, done: false };
    state.itens = group.itens.map(function(entry) { return entry.q; });
    state.opts = opts;
    return enCardHtml(group.set, opts.title, '<div class="en-items" id="en-items-' + key + '">' + enPracticeItems(key) + '</div>', ' id="en-set-' + key + '"');
}

function enPracticeItems(key) {
    var state = _enSets[key];
    var right = 0;
    var html = state.itens.map(function(q, i) {
        var mark = state.marks[i];
        if (!state.done) {
            var before = state.opts.previous ? state.opts.previous(q) : '';
            return '<div class="en-item">' + enItemText(q, i + 1) + enChoices(mark, function(value) {
                return 'enMark(\'' + key + '\',' + i + ',\'' + value + '\')';
            }) + (before ? '<span class="tt-prev">' + escapeHtml(before) + '</span>' : '') + '</div>';
        }
        var ok = mark === enNormal(q.gabarito);
        if (ok) right += 1;
        return '<div class="en-item done' + (ok ? ' right' : '') + '">' + enItemText(q, i + 1) + enFeedback(q, mark, ok) + '</div>';
    }).join('');
    var marked = Object.keys(state.marks).length, total = state.itens.length;
    if (state.done) return html + '<div class="en-foot"><span><strong>' + right + ' de ' + total + '</strong> ' + (right === 1 ? 'acerto' : 'acertos') + ' neste texto · saldo como no TPS: <strong>' + (2 * right - total) + '</strong></span></div>';
    return html + '<div class="en-foot"><button type="button" class="btn btn-primary" onclick="enCheck(\'' + key + '\')"><i class="fas fa-check"></i> Conferir respostas</button>' +
        '<span class="en-count">' + marked + ' de ' + total + ' marcadas</span>' +
        '<button type="button" class="en-up" onclick="document.getElementById(\'en-set-' + key + '\').scrollIntoView({behavior:\'smooth\',block:\'start\'})"><i class="fas fa-arrow-up"></i> Voltar ao texto</button></div>';
}

function enFeedback(q, mark, ok) {
    return '<div class="tt-fb ' + (ok ? 'ok' : 'bad') + '"><i class="fas ' + (ok ? 'fa-check' : 'fa-xmark') + '"></i> ' +
        (ok ? 'Você acertou.' : mark ? 'Você marcou ' + enLabel(mark) + '.' : 'Em branco.') + ' Gabarito: <strong>' + enLabel(q.gabarito) + '</strong>.</div>' +
        (q.explicacao ? '<div class="en-why">' + escapeHtml(q.explicacao) + '</div>' : '');
}

function enPaint(key) {
    var box = document.getElementById('en-items-' + key);
    if (box) box.innerHTML = enPracticeItems(key);
}

function enMark(key, i, value) {
    var state = _enSets[key];
    if (!state || state.done) return;
    state.marks[i] = value;
    enPaint(key);
    // Redesenhar tira o foco do teclado: devolve ao botão que acabou de ser usado.
    var box = document.getElementById('en-items-' + key);
    var on = box && box.querySelectorAll && box.querySelectorAll('.en-item')[i];
    if (on) on.querySelector('.en-choice.on').focus({ preventScroll: true });
}

function enCheck(key) {
    var state = _enSets[key];
    if (!state || state.done) return;
    var missing = state.itens.map(function(q, i) { return i; }).filter(function(i) { return !state.marks[i]; });
    if (missing.length) {
        showToast(missing.length === 1 ? 'Falta julgar o item ' + (missing[0] + 1) + '.' : 'Faltam ' + missing.length + ' itens para julgar.', 'error');
        return;
    }
    state.done = true;
    state.itens.forEach(function(q, i) {
        var ok = state.marks[i] === enNormal(q.gabarito);
        if (state.opts.onAnswer) state.opts.onAnswer(q, ok, state.marks[i]);
    });
    enPaint(key);
    if (state.opts.onDone) state.opts.onDone();
    // A correção é mais curta que os botões: volta ao primeiro item para ler desde o começo.
    var box = document.getElementById('en-items-' + key);
    if (box && box.getBoundingClientRect && box.getBoundingClientRect().top < 120) box.scrollIntoView({ block: 'start' });
}

// Cada assertiva conta como uma resposta no desempenho, com o id e o tema dela.
function enRecord(q, ok, topic) {
    return API.request('POST', '/api/questions', {
        action: 'record', subject: q.subject || 'Inglês', topic: q.topic || topic || null,
        question_id: q.question_id || q.id || null, correct: ok
    }).catch(function() {});
}

// Lista de questões de qualquer tela: conjunto de inglês vira um cartão só; o resto usa o cartão da tela.
function enList(questions, start, single, opts) {
    var sets = 0;
    var before = (start || 0) / 4;
    return enGroups(questions, start).map(function(group) {
        if (!group.set) return single(group.q, group.index);
        sets += 1;
        return enPracticeHtml(group, {
            title: 'Questão ' + (Math.floor(before) + sets),
            onAnswer: function(q, ok) { enRecord(q, ok, opts && opts.topic); },
            onDone: opts && opts.onDone
        });
    }).join('');
}

/* ---------- simulado: sem correção até o fim ---------- */
function enRange(group) {
    var first = group.itens[0].index + 1, last = group.itens[group.itens.length - 1].index + 1;
    return first === last ? 'Questão ' + first : 'Questões ' + first + ' a ' + last;
}

function enExamHtml(group, answers) {
    return enCardHtml(group.set, enRange(group), group.itens.map(function(entry, i) {
        var marked = enNormal(answers && answers[entry.index] || entry.q.user_answer);
        return '<div class="en-item" id="sqcard-' + entry.index + '">' + enItemText(entry.q, i + 1) +
            enChoices(marked, function(value) { return 'enExamMark(this,' + entry.index + ',\'' + value + '\')'; }) + '</div>';
    }).join(''));
}

function enExamMark(button, index, value) {
    button.parentNode.querySelectorAll('.en-choice').forEach(function(other) {
        other.classList.toggle('on', other === button);
        other.setAttribute('aria-pressed', String(other === button));
    });
    registrarResposta(index, value);
}

function enResultHtml(group) {
    return enCardHtml(group.set, enRange(group), group.itens.map(function(entry, i) {
        var q = entry.q;
        return '<div class="en-item done' + (q.is_correct ? ' right' : '') + '">' + enItemText(q, i + 1) + enFeedback(q, q.user_answer, Boolean(q.is_correct)) + '</div>';
    }).join(''));
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { enGroups: enGroups, enBalance: enBalance, enNormal: enNormal, enTextHtml: enTextHtml, enPracticeHtml: enPracticeHtml,
        enMark: enMark, enCheck: enCheck, enList: enList, enExamHtml: enExamHtml, enResultHtml: enResultHtml, enPracticeItems: enPracticeItems };
}

/* ---------- prévia visual (?preview=1): amostra fixa, nada é gravado ---------- */
if (typeof window !== 'undefined' && window.EDUFLOW_PREVIEW && typeof API !== 'undefined') {
    (function() {
        var sample = null;
        function load() { return sample || (sample = fetch('/preview/ingles.json').then(function(r) { return r.json(); })); }
        var generate = API.generateQuestions, request = API.request;
        API.generateQuestions = function(data) {
            if (!data || !/ingl/i.test(data.subjectName || '')) return generate.apply(API, arguments);
            return load().then(function(f) {
                var seen = (data.excludeQuestions || []).map(function(q) { return q.id; });
                var next = f.aula.filter(function(set) { return !set.some(function(q) { return seen.indexOf(q.id) >= 0; }); })[0];
                if (next) return { questoes: next };
                // Acabou a amostra: na prévia da Vercel a IA cria um conjunto de verdade, sem gravar.
                return fetch('/api/generate-questions', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-ingles-test': '1' }, body: '{}' }).then(function(r) {
                    return r.json().then(function(j) { if (!r.ok) throw new Error(j.error || 'erro'); return j; });
                });
            });
        };
        API.createSimulado = function(body) {
            return load().then(function(f) {
                var config = body && body.config || {}, list = f.simulado;
                if (config.subjects) {
                    var want = config.subjects.map(function(s) { return s.subject; });
                    list = list.filter(function(q) { return want.indexOf(q.subject) >= 0; });
                }
                window.__previewSimulado = list;
                return { simuladoId: 1, tipo: body && body.tipo, started_at: new Date().toISOString(), questoes: list.map(function(q) { return Object.assign({}, q, { gabarito: undefined, explicacao: null }); }) };
            });
        };
        API.submitSimulado = function(id, answers) {
            var stats = {}, score = 0;
            var list = (window.__previewSimulado || []).map(function(q, i) {
                var ok = Boolean(answers && answers[i] === q.gabarito);
                var s = stats[q.subject] || (stats[q.subject] = { correct: 0, total: 0 });
                s.total += 1; if (ok) { s.correct += 1; score += 1; }
                return Object.assign({}, q, { user_answer: answers && answers[i] || null, is_correct: ok });
            });
            return Promise.resolve({ score: score, total: list.length, questoes_with_gabarito: list, subject_stats: stats });
        };
        API.request = function(method, url, body) {
            if (method === 'GET' && url.indexOf('/api/questions?') === 0 && url.indexOf('conjuntos=1') > 0) {
                var topic = new URLSearchParams(url.split('?')[1]).get('topic');
                return load().then(function(f) {
                    return { questions: [].concat.apply([], f.treino.filter(function(set) { return !topic || set.some(function(q) { return q.topic === topic; }); })) };
                });
            }
            if (method === 'POST' && url === '/api/questions') { (window.__records = window.__records || []).push(body); return Promise.resolve({ ok: true }); }
            return request.apply(API, arguments);
        };
    })();
}
