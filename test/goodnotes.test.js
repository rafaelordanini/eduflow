const test = require('node:test');
const assert = require('node:assert/strict');
const { subjectForNotebook, subjectForName, lastPagesText, reviewPrompt } = require('../lib/goodnotes');

const subjects = [{ id: 1, name: 'Português' }, { id: 2, name: 'História do Brasil' }, { id: 3, name: 'História' }];

test('a notebook is linked to the subject in its name', () => {
  assert.equal(subjectForNotebook('Caderno de Português.pdf', subjects).id, 1);
  assert.equal(subjectForNotebook('Caderno de Historia do Brasil.pdf', subjects).id, 2);
  assert.equal(subjectForNotebook('caderno.pdf', subjects), null);
});

test('the most recent pages are taken first, within the size limit', () => {
  const pages = ['a'.repeat(50), '', 'b'.repeat(50), 'c'.repeat(50)];
  const r = lastPagesText(pages, 120);
  assert.equal(r.totalPages, 4);
  assert.equal(r.pagesWithText, 3);
  assert.equal(r.firstPage, 3);
  assert.equal(r.lastPage, 4);
  assert.ok(r.text.includes('[Página 4]'));
  assert.ok(!r.text.includes('a'.repeat(50)));
});

test('the review prompt warns that handwriting recognition is imperfect', () => {
  const prompt = reviewPrompt('Caderno de Português', 'Português', 'texto');
  assert.match(prompt[0].content, /reconhecimento automático da letra/);
  assert.match(prompt[1].content, /Revise agora/);
});

test('the subject comes from the folder the notebook sits in', () => {
  const all = subjects.concat([{ id: 4, name: 'Espanhol' }, { id: 5, name: 'Direito Internacional' }]);
  assert.equal(subjectForNotebook('Independência.pdf', all, ['CACD', 'História do Brasil']).id, 2);
  assert.equal(subjectForNotebook('Caderno 3.pdf', all, ['CACD', 'ESP', 'ESP']).id, 4);
  assert.equal(subjectForNotebook('aula 1.pdf', all, ['CACD', 'Direito Internacional Público']).id, 5);
  assert.equal(subjectForNotebook('Yin Yang.pdf', all, ['TAO']), null);
  // Com o caminho, o nome do arquivo não decide: "Revolução Francesa" fora da pasta de Francês não é Francês.
  assert.equal(subjectForNotebook('Revolução Francesa.pdf', all.concat([{ id: 9, name: 'Francês' }]), ['Outros']), null);
  assert.equal(subjectForNotebook('Caderno de Português.pdf', all, []), null);
  assert.equal(subjectForName('História', [{ id: 2, name: 'História do Brasil' }, { id: 6, name: 'História Mundial' }]), null, 'ambíguo entre duas Histórias');
});
