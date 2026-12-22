const test = require('node:test');
const assert = require('node:assert');
const p = require('../lib/language-practice');

test('versão em espanhol segue as fórmulas do edital e a versão corrigida aplica cada erro', () => {
  const answer = 'En esta pesquisa, atentase para el uso de los personages y los personages.';
  const g = p.gradeCorrection({ code: 'ES', kind: 'versao', answer, parsed: {
    erros: [
      { trecho: 'pesquisa', correcao: 'investigación', tipo: 'falso cognato' },
      { trecho: 'atentase para', correcao: 'se atiende a', tipo: 'gramatica' },
      { trecho: 'personages', correcao: 'personajes', tipo: 'ortografia' },
      { trecho: 'personages', correcao: 'personajes', tipo: 'ortografia' },
      { trecho: 'inexistente', correcao: 'x', tipo: 'gramatica' },
      { trecho: 'uso', correcao: 'uso', tipo: 'gramatica' }
    ],
    omissoes: [{ trecho_original: 'a', tipo: 1 }, { trecho_original: 'b', tipo: 2 }],
    fto: 17
  } });
  assert.strictEqual(g.ne, 4);
  assert.strictEqual(g.cgpl, 23);
  assert.strictEqual(g.fto, 15);
  assert.strictEqual(g.omissionPenalty, 1.5);
  assert.strictEqual(g.score, 36.5);
  assert.strictEqual(g.corrected, 'En esta investigación, se atiende a el uso de los personajes y los personajes.');
  assert.ok(!/pesquisa|personages/.test(g.corrected));
});

test('erro de sentido não conta no NE e inglês usa a escala de 30 pontos', () => {
  const g = p.gradeCorrection({ code: 'EN', kind: 'versao', answer: 'The man sees the sea.', parsed: {
    erros: [{ trecho: 'sees', correcao: 'looks at', tipo: 'sentido' }], fto: 12.3
  } });
  assert.strictEqual(g.total, 30);
  assert.strictEqual(g.ne, 0);
  assert.strictEqual(g.cgpl, 15);
  assert.strictEqual(g.fto, 12.5);
});

test('resumo arredonda a CSC em múltiplos de 5', () => {
  const g = p.gradeCorrection({ code: 'FR', kind: 'resumo', answer: 'Un texte.', parsed: { erros: [], csc: 18 } });
  assert.strictEqual(g.csc, 20);
  assert.strictEqual(g.score, 45);
});

test('caderno de correções não repete o mesmo erro na mesma correção', () => {
  const g = { language: 'ES', errors: [
    { trecho: 'personages', correcao: 'personajes', tipo: 'ortografia', explicacao: 'j', original: 'personagens' },
    { trecho: 'Personages', correcao: 'personajes', tipo: 'ortografia', explicacao: 'j', original: 'personagens' },
    { trecho: 'pesquisa', correcao: 'investigación', tipo: 'falso cognato', explicacao: 'x', original: 'pesquisa' }
  ] };
  const entries = p.glossaryEntries(g, 'Versão');
  assert.strictEqual(entries.length, 2);
  assert.strictEqual(entries[0].original, 'personagens');
  assert.strictEqual(entries[0].wrong_key, 'personages');
});
