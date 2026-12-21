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
