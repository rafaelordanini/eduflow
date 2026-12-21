const test = require('node:test');
const assert = require('node:assert');
const { temasDaNota, inicioDaSemana, agrupaPorSemana, resumoCurto } = require('../lib/atualidades');

test('temasDaNota liga a nota aos temas do edital', () => {
  const temas = temasDaNota({ titulo: 'Cúpula do Mercosul em Montevidéu', texto: 'Os presidentes da Argentina, do Uruguai e do Paraguai...' });
  assert.strictEqual(temas[0], 'América do Sul e Mercosul');
});

test('inicioDaSemana volta para a segunda-feira', () => {
  assert.strictEqual(inicioDaSemana('2026-12-20'), '2026-12-14');
  assert.strictEqual(inicioDaSemana('2026-12-21'), '2026-12-21');
});

test('agrupaPorSemana põe a semana mais recente primeiro', () => {
  const g = agrupaPorSemana([{ data: '2026-12-10' }, { data: '2026-12-21' }, { data: '2026-12-22' }]);
  assert.deepStrictEqual(g.map(s => s.semana), ['2026-12-21', '2026-12-07']);
  assert.strictEqual(g[0].notas[0].data, '2026-12-22');
});

test('resumoCurto corta em frases inteiras', () => {
  const r = resumoCurto('Primeira frase curta. Segunda frase também curta. ' + 'x'.repeat(300), 60);
  assert.strictEqual(r, 'Primeira frase curta. Segunda frase também curta.');
});
