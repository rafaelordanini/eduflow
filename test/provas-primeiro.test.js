const test = require('node:test');
const assert = require('node:assert');
const { titleKeywords, keywordHits } = require('../api/generate-questions');

test('titleKeywords tira palavras genéricas e números', () => {
  assert.deepStrictEqual(titleKeywords('Aula 03 - Tratados internacionais: introdução (parte 2)'), ['tratados', 'internacionais']);
});

test('keywordHits conta quantas palavras do título aparecem no item', () => {
  const q = { topic: 'Direito dos tratados', enunciado: 'Segundo a Convenção de Viena, os tratados internacionais...' };
  assert.strictEqual(keywordHits(q, ['tratados', 'internacionais', 'costume']), 2);
});

test('dropRecentlyCorrect tira item de prova acertado nos últimos 45 dias', async () => {
  const { dropRecentlyCorrect } = require('../api/generate-questions');
  const now = new Date().toISOString();
  const fake = { from: () => ({ select: () => ({ eq: () => ({ in: () => ({ order: async () => ({ data: [{ question_id: 1, correct: true, attempted_at: now }, { question_id: 2, correct: false, attempted_at: now }], error: null }) }) }) }) }) };
  const out = await dropRecentlyCorrect(fake, [{ id: 1, source: 'exam' }, { id: 2, source: 'exam' }, { id: 3, source: 'exam' }], 6);
  assert.deepStrictEqual(out.map(q => q.id), [2, 3]);
});
