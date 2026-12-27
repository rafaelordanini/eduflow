const { cors } = require('../middleware');
const { edicaoDaSemana, segundosAteProxima } = require('../baraonews');

const ESPERA_APOS_FALHA = 1800;
// Além da CDN, a função lembra a última resposta: um endereço com parâmetros a mais
// não passa a ler o BarãoNews a cada pedido.
let lembrada = null;

async function ler(agora) {
  if (lembrada && lembrada.ate > agora) return lembrada;
  let edicao = null;
  let segundos = ESPERA_APOS_FALHA;
  try {
    edicao = await edicaoDaSemana({ agora });
    segundos = segundosAteProxima(edicao.data, agora);
  } catch (error) {
    // Falhou a leitura: a página mostra a última edição que já tinha, ou esconde o bloco.
    console.error('[news]', error && error.message);
  }
  lembrada = { edicao, ate: agora + segundos * 1000 };
  return lembrada;
}

// Notícias da semana na página inicial. É informação pública e igual para todos, então
// não pede login: assim a CDN da Vercel guarda a resposta e o BarãoNews quase não é lido.
module.exports = async function newsHandler(req, res) {
  if (cors(req, res)) return undefined;
  if (req.method !== 'GET') return res.status(405).json({ error: 'Método não permitido.' });
  const agora = Date.now();
  const { edicao, ate } = await ler(agora);
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=' + Math.max(1, Math.round((ate - agora) / 1000)));
  return res.status(200).json({ edicao });
};
