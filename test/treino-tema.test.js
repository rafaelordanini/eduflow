const test = require('node:test');
const assert = require('node:assert');
const { themeSummary } = require('../lib/tps-themes');
const { ttParseItem, ttGroupItems, ttSortGroups, ttRecurrenceLabel } = require('../public/js/treino-tema');

test('ttParseItem separa cabeçalho, texto de apoio e item', () => {
  const it = ttParseItem({ id: 7, year: 2024, gabarito: 'b', enunciado: 'Q2 Item 4 TPS 2024: Texto II e o comando. | O autor defende X.' });
  assert.deepStrictEqual([it.questao, it.item, it.contexto, it.texto, it.gabarito], [2, 4, 'Texto II e o comando.', 'O autor defende X.', 'E']);
  const old = ttParseItem({ id: 8, year: 2017, gabarito: 'a', enunciado: 'Q51 Item 4 (TPS 2017): Comando. | Item.' });
  assert.deepStrictEqual([old.questao, old.item, old.gabarito], [51, 4, 'C']);
});

test('ttParseItem leva o comentário da questão', () => {
  assert.strictEqual(ttParseItem({ id: 9, year: 2024, gabarito: 'a', enunciado: 'Q1 Item 1 TPS 2024: T | i', explicacao: ' Certo. Motivo. ' }).explicacao, 'Certo. Motivo.');
  assert.strictEqual(ttParseItem({ id: 9, year: 2024, gabarito: 'a', enunciado: 'Q1 Item 1 TPS 2024: T | i', explicacao: null }).explicacao, '');
});

test('ttGroupItems junta itens da mesma questão e ordena por item', () => {
  const g = ttGroupItems([
    { id: 2, year: 2024, gabarito: 'a', enunciado: 'Q3 Item 2 TPS 2024: T | b' },
    { id: 1, year: 2024, gabarito: 'a', enunciado: 'Q3 Item 1 TPS 2024: T | a' },
    { id: 3, year: 2023, gabarito: 'b', enunciado: 'Q3 Item 1 TPS 2023: T | c' },
  ]);
  assert.strictEqual(g.length, 2);
  assert.deepStrictEqual(g[0].itens.map(i => i.id), [1, 2]);
  assert.deepStrictEqual(ttSortGroups(g, 'antigas').map(x => x.year), [2023, 2024]);
  assert.deepStrictEqual(ttSortGroups(g, 'recentes').map(x => x.year), [2024, 2023]);
});

test('themeSummary conta provas, provas recentes e ordena pelo que mais cai', () => {
  const rows = [
    { subject: 'Economia', topic: 'Micro', year: 2010 },
    { subject: 'Economia', topic: 'Macro', year: 2010 },
    { subject: 'Economia', topic: 'Macro', year: 2026 },
    { subject: 'Economia', topic: 'Macro', year: 2026 },
  ];
  const s = themeSummary(rows, [2025, 2017, 2025]);
  assert.deepStrictEqual(s.anos, [2010, 2026]);
  assert.deepStrictEqual(s.fora, [2017, 2025]);
  const temas = s.subjects[0].temas;
  assert.deepStrictEqual(temas.map(t => [t.topic, t.provas, t.itens, t.ultimo]), [['Macro', 2, 3, 2026], ['Micro', 1, 1, 2010]]);
});

test('ttRecurrenceLabel', () => {
  assert.strictEqual(ttRecurrenceLabel(17, 18), 'Cai quase sempre');
  assert.strictEqual(ttRecurrenceLabel(3, 18), 'Cai pouco');
});
