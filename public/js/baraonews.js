/* ============================================================
   NOTÍCIAS DA SEMANA (Seu Guia): títulos da última edição do BarãoNews.
   Cada título abre a edição no site deles, já na altura da nota (nos
   navegadores que entendem #:~:text=; nos outros, abre no começo da página).
   Se a leitura falhar, fica a última edição vista neste aparelho; sem
   nenhuma, o bloco não aparece.
   ============================================================ */
(function() {
  var CACHE_KEY = 'eduflow.baraonews';
  var A_VISTA = 4;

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

  function item(e, n) {
    return '<li><a href="' + linkNota(e, n) + '" target="_blank" rel="noopener">' + escapeHtml(n.titulo) + '</a>' +
      '<span class="news-meta">' + escapeHtml(fmtData(n.data)) + (n.tema ? ' · ' + escapeHtml(n.tema) : '') + '</span></li>';
  }
  function html(e) {
    var resto = e.notas.slice(A_VISTA);
    return '<h2><i class="fas fa-newspaper"></i> Notícias da semana</h2>' +
      '<div class="card guia-card news-card">' +
        '<div class="news-head"><a class="news-title" href="' + linkEdicao(e) + '" target="_blank" rel="noopener">' + escapeHtml(e.titulo) + '</a>' +
          '<span class="news-meta">BarãoNews · edição de ' + escapeHtml(fmtData(e.data)) + '</span></div>' +
        '<ul class="news-list">' + e.notas.slice(0, A_VISTA).map(function(n) { return item(e, n); }).join('') + '</ul>' +
        (resto.length ? '<details class="news-more"><summary>' + (resto.length === 1 ? 'Ver mais 1 título' : 'Ver mais ' + resto.length + ' títulos') + '</summary>' +
          '<ul class="news-list">' + resto.map(function(n) { return item(e, n); }).join('') + '</ul></details>' : '') +
      '</div>';
  }
  function mostrar(e) {
    var box = document.getElementById('guia-news');
    if (!box || !valida(e)) return;
    box.innerHTML = html(e);
    box.hidden = false;
  }

  function renderBaraoNews() {
    var guardada = lerCache();
    if (guardada) mostrar(guardada);
    // Sem o token de login de propósito: a resposta é pública e fica guardada na CDN.
    return fetch('/api/activity?resource=news').then(function(r) {
      if (!r.ok) throw new Error('news ' + r.status);
      return r.json();
    }).then(function(d) {
      var nova = d && d.edicao;
      if (!valida(nova) || (guardada && nova.data < guardada.data)) return;
      if (guardada && JSON.stringify(nova) === JSON.stringify(guardada)) return;
      guardar(nova);
      mostrar(nova);
    }).catch(function() { /* fica a edição guardada, ou o bloco escondido */ });
  }

  if (typeof window !== 'undefined') window.renderBaraoNews = renderBaraoNews;
  if (typeof module !== 'undefined') module.exports = { linkNota: linkNota, html: html, valida: valida, renderBaraoNews: renderBaraoNews };
})();
