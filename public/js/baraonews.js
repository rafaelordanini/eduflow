/* ============================================================
   NOTÍCIAS DA SEMANA (Seu Guia): títulos da última edição do BarãoNews.
   Cada título abre a edição no site deles, já na altura da nota (nos
   navegadores que entendem #:~:text=; nos outros, abre no começo da página).
   Abrir o título marca a notícia como lida; a caixinha marca e desmarca à mão,
   e a marca fica na conta do aluno. O botão de cada nota traz questões do mesmo
   assunto: de provas do CACD e, quando não há nenhuma, inéditas. Sem nenhuma
   das duas, mostra itens de prova do tema mais próximo, com esse aviso.
   Se a leitura falhar, fica a última edição vista neste aparelho; sem
   nenhuma, o bloco não aparece.
   ============================================================ */
(function() {
  var CACHE_KEY = 'eduflow.baraonews';
  var ROTA = '/api/activity?resource=news';
  var A_VISTA = 4;
  var POR_VEZ = 4;
  var _edicao = null;   // edição na tela
  var _estado = null;   // { lidas: {id: true}, notas: {id: {ligada, assunto, prova, ineditas}} }; null: ainda sem resposta
  var _ligando = {};    // procuras de questão em andamento, por nota
  var _aberta = null;   // janela de questões aberta

  function valida(e) {
    return !!(e && e.titulo && /^\d{4}-\d{2}-\d{2}$/.test(e.data) && Array.isArray(e.notas) && e.notas.length);
  }
  function linkEdicao(e) { return 'https://baraonews.api.br/edicoes/' + e.data + '.html'; }
  function linkNota(e, nota) {
    // No fragmento de texto o hífen separa partes, então também vai codificado.
    return linkEdicao(e) + '#:~:text=' + encodeURIComponent(nota.titulo).replace(/-/g, '%2D').replace(/'/g, '%27');
  }
  function lerCache() {
    try { var e = JSON.parse(localStorage.getItem(CACHE_KEY)); return valida(e) ? e : null; } catch (x) { return null; }
  }
  function guardar(e) { try { localStorage.setItem(CACHE_KEY, JSON.stringify(e)); } catch (x) { /* sem espaço: segue sem guardar */ } }
  function plural(n, um, varios) { return n + ' ' + (n === 1 ? um : varios); }

  /* ---------- lista ---------- */
  function rotulo(info) {
    if (!info || !info.ligada) return 'Ver questões';
    if (info.prova) return plural(info.prova, 'questão de prova', 'questões de prova');
    return info.ineditas ? plural(info.ineditas, 'questão inédita', 'questões inéditas') : 'Questões de tema próximo';
  }
  function item(e, n, estado) {
    var info = estado && n.id ? estado.notas[n.id] : null;
    var lida = !!(info && estado.lidas[n.id]);
    return '<li class="news-item' + (lida ? ' lida' : '') + '"' + (info ? ' data-nota="' + escapeHtml(n.id) + '"' : '') + '>' +
      (info ? '<label class="news-check"><input type="checkbox"' + (lida ? ' checked' : '') + ' aria-label="Lida: ' + escapeHtml(n.titulo) + '"></label>' : '') +
      '<div class="news-body"><a href="' + linkNota(e, n) + '" target="_blank" rel="noopener">' + escapeHtml(n.titulo) + '</a>' +
      '<span class="news-meta">' + escapeHtml(fmtData(n.data)) + (n.tema ? ' · ' + escapeHtml(n.tema) : '') + (lida ? ' · <span class="news-lida">Lida</span>' : '') + '</span>' +
      (info ? '<button type="button" class="news-q"><i class="fas fa-pen-to-square"></i> <span>' + escapeHtml(rotulo(info)) + '</span></button>' : '') +
      '</div></li>';
  }
  function contagem(e, estado) {
    var ids = e.notas.filter(function(n) { return estado && n.id && estado.notas[n.id]; });
    if (!ids.length) return '';
    var lidas = ids.filter(function(n) { return estado.lidas[n.id]; }).length;
    return ' · <span class="news-count">' + lidas + ' de ' + plural(ids.length, 'lida', 'lidas') + '</span>';
  }
  function html(e, estado, aberto) {
    var resto = e.notas.slice(A_VISTA);
    var li = function(n) { return item(e, n, estado); };
    return '<h2><i class="fas fa-newspaper"></i> Notícias da semana</h2>' +
      '<div class="card guia-card news-card">' +
        '<div class="news-head"><a class="news-title" href="' + linkEdicao(e) + '" target="_blank" rel="noopener">' + escapeHtml(e.titulo) + '</a>' +
          '<span class="news-meta">BarãoNews · edição de ' + escapeHtml(fmtData(e.data)) + contagem(e, estado) + '</span></div>' +
        '<ul class="news-list">' + e.notas.slice(0, A_VISTA).map(li).join('') + '</ul>' +
        (resto.length ? '<details class="news-more"' + (aberto ? ' open' : '') + '><summary>' + (resto.length === 1 ? 'Ver mais 1 título' : 'Ver mais ' + resto.length + ' títulos') + '</summary>' +
          '<ul class="news-list">' + resto.map(li).join('') + '</ul></details>' : '') +
      '</div>';
  }
  function mostrar(e) {
    var box = document.getElementById('guia-news');
    if (!box || !valida(e)) return;
    var more = box.querySelector && box.querySelector('.news-more');
    if (!_edicao || _edicao.data !== e.data) _estado = null;
    _edicao = e;
    box.innerHTML = html(e, _estado, !!(more && more.open));
    box.hidden = false;
    box.onclick = aoClicar;
    box.onauxclick = aoClicar;
    box.onchange = function(ev) {
      var id = notaDe(ev.target);
      if (id && ev.target.type === 'checkbox') marcar(id, ev.target.checked);
    };
  }
  function notaDe(el) {
    var li = el && el.closest && el.closest('[data-nota]');
    return li ? li.getAttribute('data-nota') : null;
  }
  function aoClicar(ev) {
    var id = notaDe(ev.target);
    if (!id) return;
    if (ev.target.closest('.news-q')) { if (ev.type === 'click') abrirQuestoes(id); return; }
    // Abrir a notícia (clique ou botão do meio) conta como leitura; a caixinha desfaz.
    if (ev.target.closest('a') && (ev.type === 'click' || ev.button === 1) && _estado && !_estado.lidas[id]) marcar(id, true);
  }
  // Troca só o que mudou, para não perder o foco nem o lugar na página.
  function atualizar(id) {
    var box = document.getElementById('guia-news');
    var n = _edicao && _edicao.notas.filter(function(x) { return x.id === id; })[0];
    var li = box && box.querySelector('[data-nota="' + id + '"]');
    if (!n || !li || !_estado) return;
    var foco = document.activeElement && li.contains(document.activeElement) ? (document.activeElement.type === 'checkbox' ? 'input' : document.activeElement.className === 'news-q' ? '.news-q' : 'a') : null;
    li.outerHTML = item(_edicao, n, _estado);
    li = box.querySelector('[data-nota="' + id + '"]');
    if (foco) li.querySelector(foco).focus({ preventScroll: true });
    var count = box.querySelector('.news-count');
    if (count) count.outerHTML = contagem(_edicao, _estado).replace(' · ', '');
  }

  /* ---------- o que é do aluno ---------- */
  function emPrevia() { return typeof window !== 'undefined' && !!window.EDUFLOW_PREVIEW; }
  function pedir(method, url, body) { return Promise.resolve().then(function() { return emPrevia() ? previa(method, url, body) : API.request(method, url, body); }); }

  function marcar(id, lida) {
    if (!_estado) return Promise.resolve();
    var estado = _estado;
    var por = function(v) { if (v) estado.lidas[id] = true; else delete estado.lidas[id]; if (_estado === estado) atualizar(id); };
    por(lida);
    return pedir('POST', ROTA, { action: 'lida', id: id, lida: lida }).catch(function() {
      por(!lida);
      showToast('Não consegui guardar a marca de lida. Tente de novo.', 'error');
    });
  }

  function carregarEstado() {
    var e = _edicao;
    if (!e) return Promise.resolve();
    return pedir('GET', ROTA + '&action=estado&edicao=' + e.data + '&notas=' + e.notas.length).then(function(d) {
      if (_edicao !== e || !d || !d.notas) return;
      var lidas = {};
      (d.lidas || []).forEach(function(id) { lidas[id] = true; });
      _estado = { lidas: lidas, notas: d.notas };
      mostrar(e);
      return ligarFaltantes(e);
    }).catch(function() { /* sem conta ou sem rede: ficam só os títulos */ });
  }

  // Edição nova: procura as questões de cada nota, uma por vez, e o resultado fica guardado para todos.
  function ligarFaltantes(e) {
    return e.notas.reduce(function(fila, n) {
      return fila.then(function() {
        var info = _edicao === e && _estado && _estado.notas[n.id];
        if (!info || info.ligada || !document.getElementById('guia-news')) return;
        return ligar(n.id).catch(function() { /* o botão tenta de novo quando for tocado */ });
      });
    }, Promise.resolve());
  }
  function ligar(id) {
    if (!_ligando[id]) {
      var estado = _estado;
      _ligando[id] = pedir('POST', ROTA, { action: 'ligar', id: id }).then(function(info) {
        if (estado) estado.notas[id] = info;
        if (_estado === estado) atualizar(id);
      }).finally(function() { delete _ligando[id]; });
    }
    return _ligando[id];
  }

  /* ---------- janela de questões ---------- */
  function partes(q) {
    var texto = String(q.enunciado || ''), m = texto.match(/^Q(\d+)\s+(?:Item\s+)?(\d+)[^:]{0,14}:\s*/i);
    if (m) texto = texto.slice(m[0].length);
    var corte = texto.lastIndexOf(' | ');
    return { questao: m ? m[1] : '', numero: m ? m[2] : '', contexto: corte >= 0 ? texto.slice(0, corte).trim() : '',
      // "TIPO" no fim é sobra do rodapé do caderno de prova.
      item: (corte >= 0 ? texto.slice(corte + 3) : texto).trim().replace(/([.!?])\s+TIPO(\s.{0,12})?$/, '$1') };
  }
  function certo(v) { v = String(v || '').trim().toLowerCase(); return v === 'a' || v === 'c' || v === 'certo'; }

  function cartao(q, i, anterior) {
    var p = partes(q);
    var repetido = p.contexto && anterior && partes(anterior).contexto === p.contexto;
    var origem = q.inedita ? '<span class="zen-pill"><i class="fas fa-feather"></i> Inédita</span>'
      : '<span class="zen-pill"><i class="fas fa-landmark"></i> TPS ' + escapeHtml(String(q.year || '')) + '</span>' +
        (p.questao ? '<span class="tt-qn">Questão ' + escapeHtml(p.questao) + ', item ' + escapeHtml(p.numero) + '</span>' : '');
    return '<section class="nq-card" data-q="' + i + '"><div class="tt-group-head">' + origem + '<span class="tt-qn">' + escapeHtml(q.subject || '') + '</span></div>' +
      (repetido ? '<p class="nq-mesmo">Mesmo enunciado do item anterior.</p>' : p.contexto ? '<blockquote class="tt-ctx">' + escapeHtml(p.contexto) + '</blockquote>' : '') +
      '<p class="tt-item-text">' + escapeHtml(p.item) + '</p>' +
      '<div class="nq-resposta" aria-live="polite">' + botoes(q) + '</div></section>';
  }
  function botoes(q) {
    return '<div class="tt-btns"><button type="button" class="btn btn-secondary" data-r="a">Certo</button><button type="button" class="btn btn-secondary" data-r="b">Errado</button>' +
      (q.anterior == null ? '' : '<span class="tt-prev">Da última vez você ' + (q.anterior ? 'acertou' : 'errou') + '.</span>') + '</div>';
  }
  function correcao(q, marcou) {
    var ok = certo(marcou) === certo(q.gabarito);
    return '<div class="tt-fb ' + (ok ? 'ok' : 'bad') + '"><i class="fas ' + (ok ? 'fa-check' : 'fa-xmark') + '"></i> ' +
      (ok ? 'Você acertou.' : 'Você marcou ' + (certo(marcou) ? 'Certo' : 'Errado') + '.') + ' Gabarito' + (q.inedita ? '' : ' oficial') + ': <strong>' + (certo(q.gabarito) ? 'Certo' : 'Errado') + '</strong>.</div>' +
      (q.explicacao ? '<p class="nq-exp">' + escapeHtml(q.explicacao) + '</p>' : '');
  }

  function abrirQuestoes(id) {
    var n = _edicao && _edicao.notas.filter(function(x) { return x.id === id; })[0];
    if (!n) return Promise.resolve();
    fechar();
    var volta = document.activeElement;
    var fundo = document.createElement('div');
    fundo.className = 'review-modal-overlay';
    fundo.id = 'news-q-overlay';
    fundo.innerHTML = '<div class="review-modal nq-modal" role="dialog" aria-modal="true" aria-labelledby="nq-titulo" tabindex="-1">' +
      '<div class="nq-head"><div><p class="guia-kicker">Questões sobre a notícia</p><h2 id="nq-titulo">' + escapeHtml(n.titulo) + '</h2></div>' +
      '<button type="button" class="nq-x" aria-label="Fechar">✕</button></div><div class="nq-corpo"></div></div>';
    document.body.appendChild(fundo);
    var janela = _aberta = { fundo: fundo, volta: volta, id: id, questoes: [], ate: POR_VEZ };
    fundo.onclick = function(ev) {
      if (ev.target === fundo || ev.target.closest('.nq-x')) return fechar();
      if (ev.target.closest('.nq-mais')) { janela.ate += POR_VEZ; return maisQuestoes(janela); }
      if (ev.target.closest('.nq-tentar')) return buscarQuestoes(janela);
      var b = ev.target.closest('[data-r]');
      if (b) responder(janela, Number(b.closest('[data-q]').getAttribute('data-q')), b.getAttribute('data-r'));
    };
    document.addEventListener('keydown', aoTeclar);
    fundo.firstChild.focus({ preventScroll: true });
    return buscarQuestoes(janela);
  }
  function fechar() {
    if (!_aberta) return;
    var j = _aberta;
    _aberta = null;
    j.fundo.remove();
    document.removeEventListener('keydown', aoTeclar);
    var botao = document.querySelector('[data-nota="' + j.id + '"] .news-q') || j.volta;
    if (botao && botao.focus) botao.focus({ preventScroll: true });
  }
  function aoTeclar(ev) { if (ev.key === 'Escape') fechar(); }

  function buscarQuestoes(janela) {
    var corpo = janela.fundo.querySelector('.nq-corpo');
    var info = _estado && _estado.notas[janela.id];
    corpo.innerHTML = '<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i> Procurando questões do assunto…</div>';
    return (info && !info.ligada ? ligar(janela.id) : Promise.resolve()).then(function() {
      return pedir('POST', ROTA, { action: 'questoes', id: janela.id });
    }).then(function(d) {
      if (_estado && _estado.notas[janela.id]) { _estado.notas[janela.id] = { ligada: true, assunto: d.assunto, prova: d.prova, ineditas: d.ineditas }; atualizar(janela.id); }
      if (_aberta !== janela) return;
      janela.questoes = d.questoes || [];
      corpo.innerHTML = '<p class="nq-assunto">' + (d.assunto ? 'Assunto: <strong>' + escapeHtml(d.assunto) + '</strong>. ' : '') +
        (d.prova ? 'Itens de provas anteriores do CACD.'
          : d.ineditas ? 'Não achei item de prova sobre este assunto, então as questões são inéditas, com a fonte na correção.'
          : 'Ainda não há questão sobre este assunto. Estas são de prova, do tema mais próximo: <strong>' + escapeHtml(d.proximo || '') + '</strong>.') + '</p><div class="nq-lista"></div><div class="nq-pe"></div>';
      janela.vistas = 0;
      maisQuestoes(janela);
    }).catch(function(err) {
      if (_aberta !== janela) return;
      corpo.innerHTML = '<p>' + escapeHtml(err && err.message || 'Não consegui trazer as questões agora.') + '</p><button type="button" class="btn btn-secondary btn-sm nq-tentar"><i class="fas fa-rotate-right"></i> Tentar de novo</button>';
    });
  }
  function maisQuestoes(janela) {
    var novas = janela.questoes.slice(janela.vistas, janela.ate).map(function(q, i) { return cartao(q, janela.vistas + i, janela.questoes[janela.vistas + i - 1]); }).join('');
    janela.fundo.querySelector('.nq-lista').insertAdjacentHTML('beforeend', novas);
    janela.vistas = Math.min(janela.ate, janela.questoes.length);
    var restam = janela.questoes.length - janela.vistas;
    janela.fundo.querySelector('.nq-pe').innerHTML = restam ? '<button type="button" class="btn btn-secondary nq-mais"><i class="fas fa-chevron-down"></i> Mais ' + plural(restam, 'questão', 'questões') + '</button>' : '';
  }
  // A matéria vai junto da resposta: sem ela o servidor não grava no Desempenho.
  function responder(janela, i, marcou) {
    var q = janela.questoes[i];
    if (!q || q.marcou) return;
    q.marcou = marcou;
    var alvo = janela.fundo.querySelector('[data-q="' + i + '"] .nq-resposta');
    alvo.innerHTML = correcao(q, marcou);
    return pedir('POST', '/api/questions', {
      action: 'record', subject: q.subject, topic: q.topic || null, question_id: q.id, correct: certo(marcou) === certo(q.gabarito)
    }).catch(function() {
      alvo.insertAdjacentHTML('beforeend', '<p class="nq-exp">Não consegui guardar esta resposta no seu Desempenho.</p>');
    });
  }

  function renderBaraoNews() {
    var guardada = lerCache();
    if (guardada) mostrar(guardada);
    if (emPrevia()) return amostra().then(function(a) { mostrar(a.edicao); return carregarEstado(); });
    // Sem o token de login de propósito: a resposta é pública e fica guardada na CDN.
    return fetch(ROTA).then(function(r) {
      if (!r.ok) throw new Error('news ' + r.status);
      return r.json();
    }).then(function(d) {
      var nova = d && d.edicao;
      if (!valida(nova) || (guardada && nova.data < guardada.data)) return;
      if (guardada && JSON.stringify(nova) === JSON.stringify(guardada)) return;
      guardar(nova);
      mostrar(nova);
    }).catch(function() { /* fica a edição guardada, ou o bloco escondido */ }).then(carregarEstado);
  }

  /* ---------- prévia visual (?preview=1): amostra fixa, nada é gravado ---------- */
  var _amostra = null, _lidasAmostra = {};
  function amostra() { return _amostra || (_amostra = fetch('/preview/noticias.json').then(function(r) { return r.json(); })); }
  function previa(method, url, body) {
    return amostra().then(function(a) {
      if (method === 'GET') return { lidas: Object.keys(_lidasAmostra), notas: JSON.parse(JSON.stringify(a.notas)) };
      if (body.action === 'lida') { if (body.lida) _lidasAmostra[body.id] = true; else delete _lidasAmostra[body.id]; return { ok: true }; }
      if (body.action === 'questoes') {
        var ids = a.ids[body.id];
        return Object.assign({}, a.notas[body.id], { questoes: ids.map(function(id) { return Object.assign({ id: id, anterior: null }, a.questoes[id]); }) });
      }
      return { ok: true };
    });
  }

  if (typeof window !== 'undefined') window.renderBaraoNews = renderBaraoNews;
  if (typeof module !== 'undefined') module.exports = { linkNota: linkNota, html: html, valida: valida, partes: partes, renderBaraoNews: renderBaraoNews, abrirQuestoes: abrirQuestoes, marcar: marcar };
})();
