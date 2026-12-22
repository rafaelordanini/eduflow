/* ============================================================
   Paisagem do topo que acompanha a hora e o clima, e a linha
   com a data do dia e a temperatura.
   Clima: Open-Meteo (gratuito, sem chave), para São Paulo.
   ============================================================ */
(function() {
  var LAT = -23.55, LON = -46.63; // São Paulo (centro)
  var CACHE_KEY = 'eduflow.clima.sp3';
  var CACHE_MS = 15 * 60 * 1000;
  var DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

  function agoraSP() {
    // Data e hora de São Paulo, qualquer que seja o fuso do aparelho.
    var parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false, weekday: 'short'
    }).formatToParts(new Date());
    var o = {};
    parts.forEach(function(p) { o[p.type] = p.value; });
    var wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(o.weekday);
    return { ano: o.year, mes: o.month, dia: o.day, min: (Number(o.hour) % 24) * 60 + Number(o.minute), semana: wd };
  }

  function minutosDe(iso) {
    // "2026-12-22T05:14" -> minutos do dia
    var m = /T(\d{2}):(\d{2})/.exec(iso || '');
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  }

  // Escolhe a paisagem. Clima pesa mais que a hora; a hora decide dia ou noite.
  function escolherPaisagem(minAgora, clima) {
    var nascer = (clima && minutosDe(clima.nascer)) || 5 * 60 + 15;
    var por = (clima && minutosDe(clima.por)) || 18 * 60 + 45;
    var noite = minAgora < nascer - 30 || minAgora > por + 45;
    var codigo = clima ? clima.codigo : null;
    if (codigo != null) {
      if (codigo === 45 || codigo === 48) return noite ? '12-noite-com-neblina' : '09-neblina';
      // Chuva só quando está chovendo agora: o código de chuva do serviço vem
      // também com pancadas previstas para a hora, mesmo com sol e 0 mm.
      var codigoChuva = (codigo >= 51 && codigo <= 67) || (codigo >= 80 && codigo <= 82) || codigo >= 95;
      var nuvens = clima.nuvens;
      // Pede prova forte: chuva de pelo menos 0,5 mm agora e céu bem coberto.
      // Garoa prevista pelo modelo num dia de sol não troca a paisagem.
      if (codigoChuva && clima.chuvaMm != null && clima.chuvaMm >= 0.5 && nuvens != null && nuvens >= 80) return noite ? '11-noite-chuvosa' : '08-chuva';
      // Céu encoberto só quando quase não se vê sol: o código 3 do serviço
      // aparece mesmo com sol entre nuvens, então a cobertura precisa passar de 85%.
      if ((codigo === 3 || codigoChuva) && nuvens != null && nuvens >= 90) return noite ? '10-noite-nublada' : '07-nublado';
    }
    if (noite) return '06-noite';
    if (minAgora < nascer + 60) return '01-amanhecer';
    if (minAgora < 11 * 60) return '02-manha';
    if (minAgora < por - 90) return '03-meio-dia';
    if (minAgora <= por + 10) return '04-por-do-sol';
    return '05-crepusculo';
  }

  function lerCache() {
    try {
      var c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (c && Date.now() - c.quando < CACHE_MS) return c.dados;
    } catch (e) {}
    return null;
  }

  function buscarClima() {
    var cached = lerCache();
    if (cached) return Promise.resolve(cached);
    var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + LAT + '&longitude=' + LON +
      '&current=temperature_2m,weather_code,cloud_cover,precipitation&daily=sunrise,sunset&timezone=America%2FSao_Paulo&forecast_days=1';
    return fetch(url).then(function(r) {
      if (!r.ok) throw new Error('clima ' + r.status);
      return r.json();
    }).then(function(j) {
      var dados = {
        temp: j.current && typeof j.current.temperature_2m === 'number' ? Math.round(j.current.temperature_2m) : null,
        codigo: j.current ? j.current.weather_code : null,
        nuvens: j.current && typeof j.current.cloud_cover === 'number' ? j.current.cloud_cover : null,
        chuvaMm: j.current && typeof j.current.precipitation === 'number' ? j.current.precipitation : null,
        nascer: j.daily && j.daily.sunrise ? j.daily.sunrise[0] : null,
        por: j.daily && j.daily.sunset ? j.daily.sunset[0] : null
      };
      try { localStorage.setItem(CACHE_KEY, JSON.stringify({ quando: Date.now(), dados: dados })); } catch (e) {}
      return dados;
    });
  }

  var atual = null;
  function aplicarPaisagem(id) {
    if (id === atual) return;
    var url = '/img/paisagens/' + id + '.svg';
    var img = new Image();
    img.onload = function() {
      atual = id;
      document.documentElement.style.setProperty('--paisagem', 'url("' + url + '")');
    };
    img.src = url;
  }

  function linhaData(t) {
    return DIAS[t.semana] + ', ' + t.dia + '/' + t.mes + '/' + t.ano;
  }

  function preencherTopo(t, clima) {
    var el = document.getElementById('topo-clima');
    if (!el) return;
    var temp = clima && clima.temp != null ? ' · ' + clima.temp + ' °C' : '';
    el.textContent = linhaData(t) + temp;
    // Detalhe do clima ao passar o dedo ou o mouse, para conferir o que o serviço mandou.
    if (clima) el.title = 'Clima em São Paulo: código ' + clima.codigo + ', nuvens ' + clima.nuvens + '%, chuva agora ' + clima.chuvaMm + ' mm';
    if (el.dataset.detalhe === '1' && el.title) el.textContent += ' · ' + el.title.replace('Clima em São Paulo: ', '') + ' · imagem ' + (atual || '');
    if (!el.dataset.toque) {
      el.dataset.toque = '1';
      el.style.cursor = 'pointer';
      el.addEventListener('click', function() {
        el.dataset.detalhe = el.dataset.detalhe === '1' ? '' : '1';
        preencherTopo(agoraSP(), lerCache());
      });
    }
  }

  function atualizarPaisagemEClima() {
    var t = agoraSP();
    aplicarPaisagem(escolherPaisagem(t.min, lerCache()));
    preencherTopo(t, lerCache());
    buscarClima().then(function(clima) {
      var t2 = agoraSP();
      aplicarPaisagem(escolherPaisagem(t2.min, clima));
      preencherTopo(t2, clima);
    }).catch(function() { /* sem clima: fica a paisagem pela hora */ });
  }

  window.escolherPaisagem = escolherPaisagem;
  window.atualizarPaisagemEClima = atualizarPaisagemEClima;
  atualizarPaisagemEClima();
  setInterval(atualizarPaisagemEClima, 10 * 60 * 1000);
})();
