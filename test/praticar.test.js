// Janela Praticar: cada resposta entra no Desempenho uma vez, na matéria certa.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const app = fs.readFileSync('public/js/app.js', 'utf8');
const between = (start, end) => app.slice(app.indexOf(start), app.indexOf(end));
const SUBJECTS = ['Português', 'História do Brasil', 'História Mundial', 'Política Internacional', 'Geografia',
  'Economia', 'Direito Interno', 'Direito Internacional', 'Espanhol', 'Francês'];
const flush = async () => { for (let i = 0; i < 20; i++) await null; };

function setup(answer) {
  const posts = [], gets = [], nodes = {};
  const node = id => ({ id, style: {}, innerHTML: '', remove() { delete nodes[id]; }, addEventListener() {},
    insertAdjacentHTML(_where, html) { this.innerHTML += html; } });
  const context = {
    window: {}, module: { exports: {} }, console,
    escapeHtml: text => String(text == null ? '' : text).replace(/</g, '&lt;'),
    renderEnunciado: q => q.enunciado, showToast() {},
    document: {
      getElementById: id => nodes[id] || null,
      createElement: () => node('overlay'),
      body: { appendChild(overlay) { nodes['pratica-topico-overlay'] = overlay; nodes['pratica-topico-body'] = node('pratica-topico-body'); } }
    },
    API: { request(method, url, body) {
      if (method === 'POST') { posts.push(body); return answer.post ? answer.post(body) : Promise.resolve({ ok: true }); }
      gets.push(url);
      return Promise.resolve({ questions: answer.get(url) });
    } }
  };
  vm.createContext(context);
  vm.runInContext(between('function practiceLangCode(', '\nfunction practiceTodayLanguage('), context);
  vm.runInContext(fs.readFileSync('public/js/ingles.js', 'utf8'), context);
  vm.runInContext(between('// Questões abertas na janela Praticar', '\nfunction renderReviewQuestionCard('), context);
  return { context, posts, gets, nodes, node, body: () => nodes['pratica-topico-body'].innerHTML };
}

const question = (id, subject, extra) => ({ id, subject, topic: 'Tema ' + id, enunciado: 'Item ' + id,
  opcoes: { a: 'Certo', b: 'Errado' }, gabarito: 'b', ...extra });

for (const subject of SUBJECTS) {
  test('Praticar grava a resposta em ' + subject, async () => {
    const t = setup({ get: () => [question(1, subject), question(2, subject)] });
    t.context.praticaTopico(subject, 'Aula p1');
    await flush();
    t.context.praticaResponder('1', 'b', 'b');
    t.context.praticaResponder('1', 'a', 'b');
    t.context.praticaResponder('2', 'a', 'b');
    assert.deepEqual(t.posts.map(p => ({ ...p })), [
      { action: 'record', subject, topic: 'Tema 1', question_id: 1, correct: true },
      { action: 'record', subject, topic: 'Tema 2', question_id: 2, correct: false }
    ]);
  });
}

test('Praticar em inglês grava as quatro assertivas do texto, uma vez cada', async () => {
  const shared = { id: 'x', ano: 2024, questao: 1, comando: 'Judge.', textos: [] };
  const t = setup({ get: () => [1, 2, 3, 4].map(id => question(id, 'Inglês', { assertiva: 'Item', conjunto: id === 1 ? shared : { id: 'x' } })) });
  t.context.praticaTopico('Inglês', 'The start');
  await flush();
  const key = t.body().match(/en-set-(en\d+)/)[1];
  [0, 1, 2, 3].forEach(i => { t.nodes['en-items-' + key] = t.node('en-items'); t.context._enSets[key].marks[i] = i < 3 ? 'b' : 'a'; });
  t.context.enCheck(key);
  t.context.enCheck(key);
  assert.deepEqual(t.posts.map(p => [p.subject, p.question_id, p.correct]),
    [['Inglês', 1, true], ['Inglês', 2, true], ['Inglês', 3, true], ['Inglês', 4, false]]);
});

test('Praticar avisa quando a resposta não foi salva', async () => {
  const t = setup({ get: () => [question(1, 'Economia')], post: () => Promise.reject(new Error('sem rede')) });
  t.context.praticaTopico('Economia', null);
  await flush();
  t.nodes['pratica-exp-1'] = t.node('pratica-exp-1');
  t.context.praticaResponder('1', 'b', 'b');
  await flush();
  assert.match(t.nodes['pratica-exp-1'].innerHTML, /Correto!.*Não consegui salvar/s);
});

test('Praticar mostra o comentário da questão depois da resposta, sem interpretar HTML', async () => {
  const t = setup({ get: () => [question(1, 'Economia', { explicacao: 'Porque <b>x</b>.' }), question(2, 'Economia')] });
  t.context.praticaTopico('Economia', null);
  await flush();
  assert.doesNotMatch(t.body(), /Porque/);
  ['1', '2'].forEach(id => { t.nodes['pratica-exp-' + id] = t.node('exp'); t.context.praticaResponder(id, 'a', 'b'); });
  assert.match(t.nodes['pratica-exp-1'].innerHTML, /Errado\..*Porque &lt;b>x/s);
  assert.doesNotMatch(t.nodes['pratica-exp-2'].innerHTML, /pre-line/);
});

test('Praticar busca pelo tema da aula; questão do tema conta para o foco e a da área acima não', async () => {
  const t = setup({ get: url => url.includes('pratica=1')
    ? [question(1, 'Direito Internacional', { nivel_busca: 0, tema: 'Direito › Tratados' }), question(2, 'Direito Interno', { nivel_busca: 0 }), question(3, 'Direito Internacional', { nivel_busca: 1 })] : [] });
  t.context.praticaTopico('Direito Internacional', 'Direito dos tratados p1');
  await flush();
  assert.deepEqual(t.gets, ['/api/questions?pratica=1&subject=Direito%20Internacional&topic=Direito%20dos%20tratados%20p1']);
  assert.match(t.body(), /Direito Internacional · Tratados/);
  ['1', '2', '3'].forEach(id => t.context.praticaResponder(id, 'b', 'b'));
  assert.deepEqual(t.posts.map(p => [p.subject, p.topic]),
    [['Direito Internacional', 'Direito dos tratados p1'], ['Direito Interno', 'Tema 2'], ['Direito Internacional', 'Tema 3']]);
});

test('Praticar busca como antes quando o foco não é uma aula', async () => {
  const t = setup({ get: url => url.includes('pratica=1') ? [] : [question(1, 'Economia')] });
  t.context.praticaTopico('Economia', 'Microeconomia');
  await flush();
  assert.equal(t.gets.length, 2);
  assert.match(t.gets[1], /source=exam&topic=Microeconomia/);
  assert.match(t.body(), /Item 1/);
});
