const test = require('node:test');
const assert = require('node:assert/strict');
const er = require('../lib/error-review');

test('keeps only questions whose latest attempt was wrong, newest first', () => {
  const ids = er.latestWrongIds([
    { question_id: 1, correct: false, attempted_at: '2026-12-18T01:00:00Z' },
    { question_id: 1, correct: true, attempted_at: '2026-12-19T01:00:00Z' },
    { question_id: 2, correct: true, attempted_at: '2026-12-17T01:00:00Z' },
    { question_id: 2, correct: false, attempted_at: '2026-12-18T02:00:00Z' },
    { question_id: 3, correct: false, attempted_at: '2026-12-20T01:00:00Z' },
    { question_id: null, correct: false, attempted_at: '2026-12-20T02:00:00Z' }
  ]);
  assert.deepEqual(ids, [3, 2]);
});

test('certo/errado card strips the exam prefix and keeps the source on the back', () => {
  const c = er.toCard({ subject: 'Direito Internacional', topic: 'Direito do mar', enunciado: 'Q22 Item 3 TPS 2014: O Brasil tem\n um extenso litoral.', opcoes: { a: 'Certo', b: 'Errado' }, gabarito: 'a', explicacao: null });
  assert.equal(c.front, 'O Brasil tem um extenso litoral. (Certo ou errado?)');
  assert.equal(c.back, 'Certo — (Direito Internacional · Direito do mar · Q22 Item 3 TPS 2014)');
});

test('multiple choice card lists the options and the answer', () => {
  const c = er.toCard({ subject: 'Economia', enunciado: 'Qual?', opcoes: { b: 'Dois', a: 'Um' }, gabarito: 'b', explicacao: 'Porque sim.' });
  assert.equal(c.front, 'Qual? A) Um B) Dois');
  assert.equal(c.back, 'B) Dois — Porque sim. — (Economia)');
});

test('text export is one tab-separated card per line; csv quotes cells', () => {
  const qs = [{ enunciado: 'Diz "x"\tok', opcoes: { a: 'Certo', b: 'Errado' }, gabarito: 'b' }];
  assert.equal(er.cardsAsText(qs), 'Diz "x" ok (Certo ou errado?)\tErrado');
  assert.equal(er.cardsAsCsv(qs), '"Diz ""x"" ok (Certo ou errado?)","Errado"');
});

test('window is clamped between 1 and 90 days', () => {
  const now = Date.parse('2026-12-21T00:00:00Z');
  assert.equal(er.sinceIso(7, now), '2026-12-14T00:00:00.000Z');
  assert.equal(er.sinceIso(0, now), '2026-12-14T00:00:00.000Z');
  assert.equal(er.sinceIso(500, now), '2026-09-22T00:00:00.000Z');
});
