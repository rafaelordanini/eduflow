const { cors, requireAuth } = require('../middleware');
const { edicaoDaSemana, segundosAteProxima, SITE } = require('../baraonews');
const { getSupabase } = require('../supabase');
const questoes = require('../noticias-questoes');

const ESPERA_APOS_FALHA = 1800;
const ID = /^\d{4}-\d{2}-\d{2}-[0-9a-f]{10}$/;
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const COLUNAS = 'id,edicao,edicao_titulo,ordem,titulo,data,tema,assunto,categorias,questoes,ineditas,ligada_em';
// Além da CDN, a função lembra a última resposta: um endereço com parâmetros a mais
// não passa a ler o BarãoNews a cada pedido.
let lembrada = null;

/** A última edição guardada no banco, para quando o BarãoNews não responde. */
async function edicaoGuardada() {
  try {
    const supabase = getSupabase();
    const { data: ultima } = await supabase.from('noticias').select('edicao').order('edicao', { ascending: false }).limit(1);
    if (!ultima || !ultima.length) return null;
    const { data } = await supabase.from('noticias').select('id,edicao,edicao_titulo,titulo,data,tema').eq('edicao', ultima[0].edicao).order('ordem');
    if (!data || !data.length) return null;
    return {
      titulo: data[0].edicao_titulo, data: data[0].edicao, link: SITE + '/edicoes/' + data[0].edicao + '.html',
      notas: data.map(n => ({ id: n.id, titulo: n.titulo, data: n.data, tema: n.tema }))
    };
  } catch (error) {
    console.error('[news] sem edição guardada:', error && error.message);
    return null;
  }
}

async function ler(agora) {
  if (lembrada && lembrada.ate > agora) return lembrada;
  let edicao = null;
  let segundos = ESPERA_APOS_FALHA;
  try {
    edicao = await edicaoDaSemana({ agora });
    segundos = segundosAteProxima(edicao.data, agora);
  } catch (error) {
    // Falhou a leitura: vale a última edição guardada; sem nenhuma, a página esconde o bloco.
    console.error('[news]', error && error.message);
    edicao = await edicaoGuardada();
  }
  lembrada = { edicao, ate: agora + segundos * 1000 };
  return lembrada;
}

function falha(res, status, mensagem) { return res.status(status).json({ error: mensagem }); }
function conferir({ data, error }) { if (error) throw new Error(error.message); return data; }

// As notas da edição, já no banco. Só relê o BarãoNews na primeira visita à edição, ou se a
// página mostra mais notas do que as guardadas (edição corrigida depois de sair).
async function notasDaEdicao(supabase, data, naTela) {
  const buscar = async () => conferir(await supabase.from('noticias').select(COLUNAS).eq('edicao', data).order('ordem')) || [];
  const guardadas = await buscar();
  if (guardadas.length && guardadas.length >= naTela) return guardadas;
  const { edicao } = await ler(Date.now());
  if (!edicao || edicao.data !== data) return guardadas;
  conferir(await supabase.from('noticias').upsert(edicao.notas.map((n, ordem) => ({
    id: n.id, edicao: edicao.data, edicao_titulo: edicao.titulo, ordem, titulo: n.titulo, data: n.data, tema: n.tema
  })), { onConflict: 'id' }));
  return buscar();
}

function resumo(nota) {
  return { ligada: !!nota.ligada_em, assunto: nota.assunto || '', prova: (nota.questoes || []).length, ineditas: (nota.ineditas || []).length };
}

/** GET action=estado&edicao=AAAA-MM-DD&notas=11: o que o aluno já leu e o que cada nota tem de questão. */
async function estado(req, res, supabase, user) {
  const data = String(req.query.edicao || '');
  if (!DATA.test(data)) return falha(res, 400, 'Informe a edição.');
  const notas = await notasDaEdicao(supabase, data, Number(req.query.notas) || 0);
  const lidas = notas.length ? conferir(await supabase.from('noticias_lidas').select('noticia_id')
    .eq('user_id', user.id).in('noticia_id', notas.map(n => n.id))) : [];
  return res.status(200).json({ lidas: (lidas || []).map(l => l.noticia_id), notas: Object.fromEntries(notas.map(n => [n.id, resumo(n)])) });
}

async function marcarLida(res, supabase, user, nota, lida) {
  const tabela = supabase.from('noticias_lidas');
  conferir(lida
    ? await tabela.upsert({ user_id: user.id, noticia_id: nota.id, lida_em: new Date().toISOString() }, { onConflict: 'user_id,noticia_id' })
    : await tabela.delete().eq('user_id', user.id).eq('noticia_id', nota.id));
  return res.status(200).json({ ok: true, id: nota.id, lida });
}

// Procura as questões de prova uma única vez por nota; o resultado vale para todos.
async function ligarNota(supabase, nota) {
  if (nota.ligada_em) return nota;
  const { assunto, codigos, questoes: ids } = await questoes.ligar(supabase, nota);
  const campos = { assunto, categorias: codigos, questoes: ids, ligada_em: new Date().toISOString() };
  conferir(await supabase.from('noticias').update(campos).eq('id', nota.id).is('ligada_em', null));
  return { ...nota, ...campos };
}

async function criarSeFaltar(supabase, nota) {
  if (nota.questoes.length || nota.ineditas.length) return nota;
  const criadas = await questoes.criarIneditas(nota, nota.assunto || nota.titulo, nota.categorias);
  if (!criadas.length) return nota;
  // Outro aparelho pode ter criado enquanto a IA escrevia: fica o primeiro conjunto.
  const [agora] = conferir(await supabase.from('noticias').select(COLUNAS).eq('id', nota.id));
  if (agora.ineditas.length) return agora;
  const salvas = conferir(await supabase.from('questions').insert(questoes.linhasIneditas(criadas, nota.categorias)).select('id'));
  const ineditas = salvas.map(q => q.id);
  conferir(await supabase.from('noticias').update({ ineditas }).eq('id', nota.id));
  return { ...nota, ineditas };
}

// Primeiro as que o aluno nunca fez, depois as que errou, por fim as que acertou.
function ordenar(lista, tentativas) {
  const ultima = new Map();
  for (const t of tentativas || []) if (!ultima.has(t.question_id)) ultima.set(t.question_id, t.correct);
  const peso = q => (!ultima.has(q.id) ? 0 : ultima.get(q.id) ? 2 : 1);
  return lista.map((q, i) => ({ q, i })).sort((a, b) => peso(a.q) - peso(b.q) || a.i - b.i)
    .map(({ q }) => ({ ...q, inedita: q.source !== 'exam', anterior: ultima.has(q.id) ? ultima.get(q.id) : null }));
}

async function questoesDaNota(res, supabase, user, nota) {
  const pronta = await criarSeFaltar(supabase, await ligarNota(supabase, nota));
  const ids = pronta.questoes.length ? pronta.questoes : pronta.ineditas;
  if (!ids.length) return falha(res, 503, 'Não há questão de prova sobre esta notícia e não consegui criar uma confiável agora. Tente de novo mais tarde.');
  const [linhas, tentativas] = await Promise.all([
    supabase.from('questions').select('id,source,year,subject,topic,enunciado,opcoes,gabarito,explicacao').in('id', ids),
    supabase.from('question_attempts').select('question_id,correct,attempted_at').eq('user_id', user.id).in('question_id', ids).order('attempted_at', { ascending: false })
  ]).then(rs => rs.map(conferir));
  const porId = new Map((linhas || []).map(q => [q.id, q]));
  return res.status(200).json({ ...resumo(pronta), questoes: ordenar(ids.map(id => porId.get(id)).filter(Boolean), tentativas) });
}

async function doAluno(req, res) {
  const user = requireAuth(req, res);
  if (!user) return undefined;
  const supabase = getSupabase();
  if (req.method === 'GET') return estado(req, res, supabase, user);
  const { action, id, lida } = req.body || {};
  if (!ID.test(String(id || ''))) return falha(res, 400, 'Notícia inválida.');
  const [nota] = conferir(await supabase.from('noticias').select(COLUNAS).eq('id', id));
  if (!nota) return falha(res, 404, 'Notícia não encontrada. Recarregue a página.');
  if (action === 'lida') {
    if (typeof lida !== 'boolean') return falha(res, 400, 'Informe lida como true ou false.');
    return marcarLida(res, supabase, user, nota, lida);
  }
  if (action === 'ligar') return res.status(200).json(resumo(await ligarNota(supabase, nota)));
  if (action === 'questoes') return questoesDaNota(res, supabase, user, nota);
  return falha(res, 400, 'Ação desconhecida.');
}

// Notícias da semana na página inicial. A lista é informação pública e igual para todos, então
// não pede login: assim a CDN da Vercel guarda a resposta e o BarãoNews quase não é lido.
// O que é do aluno (lidas e questões) vem em pedidos à parte, com login.
module.exports = async function newsHandler(req, res) {
  if (cors(req, res)) return undefined;
  // TEMPORÁRIO: só na prévia, mede a ligação automática sem gravar nada.
  if (process.env.VERCEL_ENV === 'preview' && req.query && req.query.action === 'teste') {
    const t0 = Date.now();
    try {
      const { edicao } = await ler(Date.now());
      const nota = edicao.notas[Number(req.query.n)];
      const r = await questoes.ligar(getSupabase(), nota);
      const t1 = Date.now();
      const ineditas = req.query.criar ? await questoes.criarIneditas(nota, r.assunto, r.codigos) : undefined;
      return res.status(200).json({ nota, ...r, ms: t1 - t0, ineditas, msCriar: Date.now() - t1 });
    } catch (e) { return res.status(200).json({ erro: String(e && e.message), ms: Date.now() - t0 }); }
  }
  if (req.method === 'POST' || (req.method === 'GET' && req.query && req.query.action === 'estado')) {
    try {
      return await doAluno(req, res);
    } catch (error) {
      console.error('[news]', error && error.message);
      return falha(res, 500, 'Não consegui completar agora. Tente de novo em instantes.');
    }
  }
  if (req.method !== 'GET') return res.status(405).json({ error: 'Método não permitido.' });
  const agora = Date.now();
  const { edicao, ate } = await ler(agora);
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=' + Math.max(1, Math.round((ate - agora) / 1000)));
  return res.status(200).json({ edicao });
};
module.exports.ordenar = ordenar;
