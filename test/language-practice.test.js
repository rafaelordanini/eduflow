const test = require('node:test');
const assert = require('node:assert');
const p = require('../lib/language-practice');

test('classifica as línguas pelo nome da matéria', () => {
  assert.equal(p.languageOfSubject('Espanhol'), 'ES');
  assert.equal(p.languageOfSubject('Francês'), 'FR');
  assert.equal(p.languageOfSubject('Inglês'), 'EN');
  assert.equal(p.languageOfSubject('Geografia'), null);
});

test('espanhol e francês treinam versão e resumo; inglês, versão e redação', () => {
  assert.deepEqual(p.LANGS.ES.kinds, ['versao', 'resumo']);
  assert.deepEqual(p.LANGS.FR.kinds, ['versao', 'resumo']);
  assert.deepEqual(p.LANGS.EN.kinds, ['versao', 'redacao']);
});

test('nível sobe devagar e para em 5', () => {
  assert.equal(p.levelFor(0), 1);
  assert.equal(p.levelFor(6), 2);
  assert.equal(p.levelFor(100), 5);
});

test('exercício diário é um parágrafo; simulado tem tamanho de prova', () => {
  assert.match(p.specFor('ES', 'versao', 'curto').length, /parágrafo/);
  assert.match(p.specFor('ES', 'versao', 'prova').length, /20 a 30 linhas/);
  assert.match(p.specFor('EN', 'versao', 'prova').length, /20 a 40 linhas/);
});

test('cada fonte de prova aponta para um guia que existe', () => {
  for (const s of p.EXAM_SOURCES) {
    const text = p.readExamWindow(s);
    assert.ok(text.length > 500, s.file + ':' + s.line);
  }
  assert.ok(p.examSourcesFor('ES', 'versao').length >= 3);
  assert.ok(p.examSourcesFor('FR', 'versao').length >= 3);
});

test('só aceita trechos que estão de fato no guia', () => {
  const s = p.examSourcesFor('ES', 'versao')[0];
  const w = p.readExamWindow(s);
  assert.ok(p.isVerbatim(w.slice(300, 700), w));
  assert.ok(!p.isVerbatim('Um parágrafo inventado que nunca apareceu em guia nenhum, só para conferir que o filtro recusa.', w));
});

test('correção de espanhol pede para apontar portunhol', () => {
  const msgs = p.correctionPrompt({ code: 'ES', kind: 'versao', instruction: 'x', text: 'y', answer: 'z' });
  assert.match(msgs[0].content, /portunhol/);
});

test('correção descarta erro que não está na resposta e item que não muda nada', () => {
  const answer = 'Mi abuelo se desperta. Ambos creen que los pequeños gestos forman el carácter.';
  const text = [
    '**Erros:**',
    '- "se desperta" → "se despierta": e → ie.',
    '- "os pequenos gestos" → "los pequeños gestos": artigo português.',
    '- "conversa" → "conversa": igual.',
    '**O que revisar:** verbos com ditongo'
  ].join('\n');
  const out = p.cleanCorrection(text, answer);
  assert.match(out, /se despierta/);
  assert.doesNotMatch(out, /os pequenos/);
  assert.doesNotMatch(out, /"conversa"/);
  assert.match(out, /O que revisar/);
});
