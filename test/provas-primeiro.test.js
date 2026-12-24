const test = require('node:test');
const assert = require('node:assert/strict');
const { pickOfficial, isUsableExamItem } = require('../api/generate-questions');
const categorias = require('../lib/categorias');

const NOW = Date.parse('2026-12-24T12:00:00Z');
const FIRMA = categorias.lessonCodes({ id: 280 });
const q = (id, codes, year = 2012) => ({ id, source: 'exam', year, categorias: codes });
const pool = [
  q(1, ['ECO-2.2.2'], 2025),
  q(2, ['ECO-1.1.4'], 2024),
  q(3, ['ECO-1.2.3'], 2023),
  q(4, ['ECO-1.2.a']),
  q(5, ['ECO-1.2.c']),
  q(6, ['ECO-1.3.1', 'ECO-1.2.b'])
];

test('a árvore tem até 4 níveis e todo pai existe', () => {
  const tree = require('../data/categorias.json');
  const ids = new Set(tree.map(node => node.id));
  assert.equal(ids.size, tree.length);
  for (const node of tree) {
    assert.ok(!node.pai || ids.has(node.pai), node.id);
    assert.ok(categorias.ancestors(node.id).length <= 3, node.id);
  }
});

test('Teoria da firma parte 2 busca o próprio tema, depois a oferta do produtor e a microeconomia', () => {
  assert.deepEqual(FIRMA, ['ECO-1.2.a', 'ECO-1.2.b', 'ECO-1.2.c', 'ECO-1.2.2']);
  assert.deepEqual(categorias.searchLevels(FIRMA).map(level => level.codes), [FIRMA, ['ECO-1.2'], ['ECO-1']]);
});

test('traz primeiro o tema da aula, sobe um nível de cada vez e nunca chega à macroeconomia', () => {
  const picked = pickOfficial(pool, FIRMA, [], [], 10, NOW);
  assert.deepEqual(picked.map(p => p.nivel), [0, 0, 0, 1, 2]);
  assert.deepEqual(picked.slice(0, 3).map(p => p.id).sort(), [4, 5, 6]);
  assert.deepEqual(picked.slice(3).map(p => p.id), [3, 2]);
});

test('tira o já mostrado e o acerto recente; a errada do tema vem antes da área acima', () => {
  const recent = '2026-12-20T12:00:00Z';
  const attempts = [
    { question_id: 4, correct: true, attempted_at: recent },
    { question_id: 5, correct: false, attempted_at: recent }
  ];
  assert.deepEqual(pickOfficial(pool, FIRMA, attempts, [{ id: 6 }], 2, NOW).map(p => p.id), [5, 3]);
});

test('aula repetida usa o tema da original e o tema gravado na aula vale mais', () => {
  assert.deepEqual(categorias.lessonCodes({ id: 142, duplicate_of_id: 56 }), categorias.lessonCodes({ id: 56 }));
  assert.deepEqual(categorias.lessonCodes({ id: 280, categorias: ['ECO-1.2.a', 'XX'] }), ['ECO-1.2.a']);
});

test('aceita item curto de prova e o comando "julgue os itens" no contexto', () => {
  const opcoes = { a: 'Certo', b: 'Errado' };
  assert.equal(isUsableExamItem({ opcoes, enunciado: 'Q54 Item 5 TPS 2009: Julgue os itens a seguir. | R$ 100.' }), true);
  assert.equal(isUsableExamItem({ opcoes, enunciado: 'Q54 Item 5 TPS 2009: Julgue os itens a seguir. | ' }), false);
});

test('tema de outra matéria vale só no primeiro nível', () => {
  const levels = categorias.searchLevels(categorias.lessonCodes({ id: 389 }));
  assert.ok(levels[0].all.has('HB-9.3'));
  assert.deepEqual(levels.slice(1).map(level => level.codes), [['PI-2']]);
});
