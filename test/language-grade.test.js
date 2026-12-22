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

test('cada erro traz o capítulo do manual quando o tema é conhecido', () => {
  const answer = 'The Brazil has defended peace.';
  const g = p.gradeCorrection({ code: 'EN', kind: 'versao', size: '', answer, parsed: { erros: [
    { trecho: 'The Brazil', correcao: 'Brazil', tipo: 'gramatica', tema: 'articles' },
    { trecho: 'peace', correcao: 'peace and order', tipo: 'vocabulario', tema: 'inventado' }
  ], fto: 15, omissoes: [] } });
  assert.strictEqual(g.errors[0].estudo.ref, 'unidades 72 a 78');
  assert.ok(g.errors[0].estudo.link.startsWith('https://learnenglish.britishcouncil.org/'));
  assert.strictEqual(g.errors[1].estudo, null);
  const ge = p.glossaryEntries(g, 'x');
  assert.strictEqual(ge[0].topic, 'articles');
  assert.strictEqual(ge[1].topic, null);
  const es = p.gradeCorrection({ code: 'ES', kind: 'versao', size: '', answer: 'el que', parsed: { erros: [{ trecho: 'el que', correcao: 'lo que', tipo: 'gramatica', tema: 'articles' }], fto: 20 } });
  assert.strictEqual(es.errors[0].estudo, null);
});

test('espanhol aponta o capítulo da GBE', () => {
  const g = p.gradeCorrection({ code: 'ES', kind: 'versao', size: '', answer: 'grande necessidad', parsed: { erros: [{ trecho: 'grande necessidad', correcao: 'gran necesidad', tipo: 'gramatica', tema: 'apocope' }], fto: 20 } });
  assert.strictEqual(g.errors[0].estudo.book, 'Gramática básica del estudiante de español');
  assert.ok(g.errors[0].estudo.ref.includes('4F'));
});

test('saveAttempt guarda a tentativa com nota e só liga a um treino anterior do mesmo aluno', async () => {
  const practice = require('../lib/language-practice');
  const inserted = [];
  const fake = {
    from() {
      const q = {
        _f: {},
        select() { return q; },
        eq(k, v) { q._f[k] = v; return q; },
        async maybeSingle() { return { data: q._f.id === 7 && q._f.user_id === 6 ? { id: 7 } : null }; },
        insert(row) { inserted.push(row); return { select() { return { async single() { return { data: { id: 42 }, error: null }; } }; } }; }
      };
      return q;
    }
  };
  const grade = { score: 31.5, total: 50 };
  const id = await practice.saveAttempt(fake, 6, { language: 'ES', kind: 'versao', title: 'Prova', text: 'Texto', answer: 'Respuesta', grade, redoOf: 7 });
  assert.strictEqual(id, 42);
  assert.strictEqual(inserted[0].score, 31.5);
  assert.strictEqual(inserted[0].total, 50);
  assert.strictEqual(inserted[0].redo_of, 7);
  await practice.saveAttempt(fake, 5, { language: 'ES', kind: 'versao', answer: 'x', grade, redoOf: 7 });
  assert.strictEqual(inserted[1].redo_of, null);
});
