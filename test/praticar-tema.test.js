const test = require('node:test');
const assert = require('node:assert/strict');
const { practiceQuestions } = require('../lib/pratica');
const ingles = require('../lib/ingles');

// Banco falso: aplica os filtros usados pela busca sobre as linhas dadas.
function database(tables) {
  const read = (row, column) => column.split('.').reduce((value, key) => value && value[key], row);
  return { from(table) {
    const filters = [];
    let window = [0, 999];
    const query = {
      select() { return this; }, order() { return this; }, limit() { return this; }, not() { return this; },
      range(from, to) { window = [from, to]; return this; },
      eq(column, value) { filters.push(row => read(row, column) === value); return this; },
      in(column, values) { filters.push(row => values.includes(row[column])); return this; },
      overlaps(column, values) { filters.push(row => row[column].some(code => values.includes(code))); return this; },
      then(resolve, reject) {
        return Promise.resolve({ data: (tables[table] || []).filter(row => filters.every(f => f(row))).slice(window[0], window[1] + 1) }).then(resolve, reject);
      }
    };
    return query;
  } };
}
const item = (id, codes, extra) => ({ id, source: 'exam', year: 2020, subject: 'Direito Internacional', topic: 'x', categorias: codes,
  enunciado: 'Contexto | Item de número ' + id + '.', opcoes: { a: 'Certo', b: 'Errado' }, gabarito: 'a', ...extra });
const lesson = (id, title, name, codes) => ({ id, title, categorias: codes, duplicate_of_id: null, subjects: { name } });

test('o título da aula vira o tema dela, sem a questão já acertada nem a de outra área', async () => {
  const codes = require('../data/aulas-categorias.json')['354'];
  const db = database({
    lessons: [lesson(354, 'Direito dos tratados p1', 'Direito Internacional', null)],
    questions: [item(1, codes), item(2, codes), item(3, ['ECO']), item(4, codes, { source: 'ai' })],
    question_attempts: [{ user_id: 6, question_id: 2, correct: true, attempted_at: new Date().toISOString() }]
  });
  const found = await practiceQuestions(db, 6, 'Direito Internacional', 'Direito dos tratados p1');
  assert.deepEqual(found.map(q => [q.id, q.nivel_busca]), [[1, 0]]);
  assert.ok(found[0].tema);
  assert.deepEqual(await practiceQuestions(db, 6, 'Direito Internacional', 'Organizações internacionais'), []);
});

test('inglês traz dois textos diferentes com quatro assertivas cada', async () => {
  const rows = ingles.conjuntos.flatMap(set => set.itens).map(entry => item(entry.id, ['EN'], { subject: 'Inglês' }));
  const db = database({ lessons: [lesson(1, 'The start', 'Inglês', ['EN'])], questions: rows, question_attempts: [] });
  const found = await practiceQuestions(db, 6, 'Inglês', 'The start');
  assert.equal(found.length, 8);
  assert.equal(new Set(found.map(q => q.id)).size, 8);
  assert.deepEqual([...new Set(found.map(q => q.conjunto.id))].length, 2);
  assert.ok(found.every(q => q.nivel_busca === 0));
});

test('praticar troca a questão de PI que envelheceu pela atual do mesmo tema', async () => {
  const { agedIds } = require('../lib/revisao');
  const pi = extra => ({ subject: 'Política Internacional', ...extra });
  const db = database({
    lessons: [lesson(399, 'Mercosul p1', 'Política Internacional', null)],
    questions: [item(agedIds[0], ['PI-3.3'], pi()), item(1, ['PI-3.3'], pi()), item(2, ['PI-3.3'], pi({ source: 'atual', year: null }))],
    questoes_atuais: [{ question_id: 2, origem_id: agedIds[0], fontes: [], data_fato: '2026-12-04', revisar_em: '2027-07-31' }],
    question_attempts: []
  });
  const found = await practiceQuestions(db, 6, 'Política Internacional', 'Mercosul p1');
  assert.deepEqual(found.map(q => [q.id, q.exam]), [[2, 'ATUALIZADA'], [1, 'TPS']]);
  assert.equal(found[0].fonte, '[Atualizada a partir do TPS 2020]');
});
