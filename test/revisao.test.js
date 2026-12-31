// Questões de PI que envelheceram saem do treino; as atuais, feitas no mesmo molde, entram no lugar.
const test = require('node:test');
const assert = require('node:assert/strict');
const revisao = require('../lib/revisao');
const { itens } = require('../data/pi-revisao.json');
const { questoes } = require('../data/pi-atuais.json');
const { themeSummary } = require('../lib/tps-themes');
const { ttParseItem, ttGroupItems, ttSortGroups, ttIsOld, ttDate } = require('../public/js/treino-tema');

const aged = revisao.agedIds[0];
const history = Number(Object.keys(itens).find(id => itens[id].situacao === 'historia'));

test('toda questão revista tem situação e motivo', () => {
  for (const [id, entry] of Object.entries(itens)) {
    assert.ok(['envelheceu', 'historia'].includes(entry.situacao), id);
    assert.ok(entry.motivo && entry.motivo.length > 15, id);
  }
});

test('cada questão atual parte de uma que envelheceu, com fonte, data e comentário coerente com o gabarito', () => {
  assert.equal(new Set(questoes.map(q => q.origem_id)).size, questoes.length);
  for (const q of questoes) {
    assert.ok(revisao.agedIds.includes(q.origem_id), String(q.origem_id));
    assert.equal(q.enunciado.split(' | ').length, 2);
    assert.ok(q.explicacao.startsWith(q.gabarito === 'a' ? 'Certo.' : 'Errado.'));
    assert.ok(q.fontes.length && q.fontes.every(f => f.nome && f.url.startsWith('https://')));
    assert.ok(q.data_fato <= '2026-12-31' && q.revisar_em > q.data_fato);
  }
});

test('o resumo por tema tira as antigas da conta de itens, mas a prova continua contando', () => {
  const s = themeSummary([
    { id: aged, source: 'exam', subject: 'Política Internacional', topic: 'T', year: 2008 },
    { id: 1, source: 'exam', subject: 'Política Internacional', topic: 'T', year: 2024 },
    { id: 2, source: 'atual', subject: 'Política Internacional', topic: 'T' }
  ], []);
  const tema = s.subjects[0].temas[0];
  assert.deepEqual([tema.itens, tema.atuais, tema.antigas, tema.provas, s.itens], [2, 1, 1, 2, 2]);
});

test('a questão atual leva fontes e origem; a de prova leva a nota da revisão', async () => {
  const tables = {
    questoes_atuais: [{ question_id: 9, origem_id: aged, fontes: [{ nome: 'F', url: 'https://x.org' }], data_fato: '2026-12-04', revisar_em: '2027-07-31' }],
    questions: [{ id: aged, year: 2008, enunciado: 'c | i', gabarito: 'a' }]
  };
  const db = { from: table => ({ select() { return this; }, in: (column, ids) => Promise.resolve({ data: tables[table].filter(row => ids.includes(row[column])) }) }) };
  const [atual, velha, historica, outra] = await revisao.withReview(db, [{ id: 9, source: 'atual' }, { id: aged, source: 'exam' }, { id: history, source: 'exam' }, { id: 1, source: 'exam' }]);
  assert.equal(atual.atual.origem.year, 2008);
  assert.ok(atual.atual.origem.motivo);
  assert.equal(velha.revisao.situacao, 'envelheceu');
  assert.equal(historica.revisao.situacao, 'historia');
  assert.equal(outra.revisao, undefined);
});

test('no treino, a atual fica entre a prova de 2026 e a de 2024 e não se junta a outra questão', () => {
  const groups = ttSortGroups(ttGroupItems([
    { id: 1, year: 2024, gabarito: 'a', enunciado: 'Q1 Item 1 TPS 2024: T | a' },
    { id: 2, source: 'atual', year: null, gabarito: 'b', enunciado: 'T | b', atual: {} },
    { id: 3, source: 'atual', year: null, gabarito: 'b', enunciado: 'T | c', atual: {} },
    { id: 4, year: 2026, gabarito: 'a', enunciado: 'Q1 Item 1 TPS 2026: T | d' }
  ]), 'recentes');
  assert.deepEqual(groups.map(g => g.itens.map(i => i.id)), [[4], [2], [3], [1]]);
  assert.equal(ttIsOld({ revisao: { situacao: 'envelheceu' } }), true);
  assert.equal(ttIsOld(ttParseItem({ id: 1, enunciado: 'x' })), false);
  assert.equal(ttDate('2026-12-04'), '4/12/2026');
});
