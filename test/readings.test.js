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
