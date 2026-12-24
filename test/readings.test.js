const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const readings = require('../lib/endpoints/readings');

test('limites de leituras por ler: 5 espanhol, 5 inglês, 1 francês', () => {
  assert.deepEqual(readings.LIMITES, { es: 5, en: 5, fr: 1 });
  const sql = fs.readFileSync('sql/leituras.sql', 'utf8');
  assert.match(sql, /WHEN 'es' THEN 5 WHEN 'en' THEN 5 WHEN 'fr' THEN 1/);
});

test('conta só os textos ainda não lidos, por idioma', () => {
  const abertos = readings.contar([
    { idioma: 'es', lido: false }, { idioma: 'es', lido: true },
    { idioma: 'en', lido: false }, { idioma: 'fr', lido: false }
  ]);
  assert.deepEqual(abertos, { es: 1, en: 1, fr: 1 });
});

test('a rota de leituras passa pela função activity e aparece no menu', () => {
  const activity = fs.readFileSync('api/activity/index.js', 'utf8');
  assert.match(activity, /resource === 'readings'/);
  const app = fs.readFileSync('public/js/app.js', 'utf8');
  assert.match(app, /view:'student-readings'/);
  assert.match(app, /case 'student-readings':\s+renderStudentReadings\(\)/);
});

test('a prévia tem os textos da semana com link https', () => {
  const data = JSON.parse(fs.readFileSync('public/preview/leituras.json', 'utf8'));
  assert.ok(data.leituras.length >= 1);
  data.leituras.forEach(l => assert.match(l.link, /^https:\/\//));
});

test('as funções da área de Leituras não repetem nome de outra função do app', () => {
  const app = fs.readFileSync('public/js/app.js', 'utf8');
  const names = [...app.matchAll(/^function (\w+)\(/gm)].map(m => m[1]);
  const dup = names.filter((n, i) => names.indexOf(n) !== i);
  ['toggleWeeklyReading', 'renderStudentReadings', 'drawStudentReadings', 'readingItemHtml', 'readingsSectionHtml', 'readingDate', 'previewReadings']
    .forEach(n => assert.ok(!dup.includes(n), n + ' aparece duas vezes'));
});

test('o leitor existe, entra no roteador e carrega depois do app', () => {
  const app = fs.readFileSync('public/js/app.js', 'utf8');
  assert.match(app, /case 'student-reader':\s+renderStudentReader\(\)/);
  const html = fs.readFileSync('public/index.html', 'utf8');
  assert.ok(html.indexOf('js/leitor.js') > html.indexOf('js/app.js'));
  const leitor = fs.readFileSync('public/js/leitor.js', 'utf8');
  ['renderStudentReader', 'openWeeklyReading', 'leitorPintar', 'leitorAjustar'].forEach(n => assert.match(leitor, new RegExp('function ' + n + '\\(')));
});

test('nenhuma função do leitor repete nome do app', () => {
  const names = src => [...src.matchAll(/^function (\w+)\(/gm)].map(m => m[1]);
  const app = new Set(names(fs.readFileSync('public/js/app.js', 'utf8')));
  names(fs.readFileSync('public/js/leitor.js', 'utf8')).forEach(n => assert.ok(!app.has(n), n));
});

test('a importação limpa o HTML e transforma texto colado em parágrafos', () => {
  const imp = require('../lib/article-import');
  assert.equal(imp.htmlFromPlainText('Um\n\nDois <b>'), '<p>Um</p><p>Dois &lt;b&gt;</p>');
  const limpo = imp.cleanStoredHtml('<p onclick="x()">oi<script>alert(1)</script> <a href="javascript:x">l</a> <mark class="a">m</mark></p>');
  assert.doesNotMatch(limpo, /script|onclick|javascript/);
  assert.match(limpo, /<mark>m<\/mark>/);
  assert.equal(imp.readingMinutes('palavra '.repeat(440)), 2);
});

test('a importação recusa endereços internos', async () => {
  const imp = require('../lib/article-import');
  await assert.rejects(imp.assertPublicUrl('http://localhost/x'));
  await assert.rejects(imp.assertPublicUrl('http://10.0.0.1/x'));
  await assert.rejects(imp.assertPublicUrl('file:///etc/passwd'));
});
