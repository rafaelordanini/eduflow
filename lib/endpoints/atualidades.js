const { getSupabase } = require('../supabase');
const { cors, requireAuth } = require('../middleware');
const { temasDaNota, agrupaPorSemana, resumoCurto } = require('../atualidades');

// Lista as notas do Itamaraty guardadas pelo EduFlow, agrupadas por semana.
// Enquanto a leitura diária não estiver ligada (e a tabela não existir), devolve lista vazia.
module.exports = async function handler(req, res) {
  try {
    if (cors(req, res)) return;
    if (req.method !== 'GET') return res.status(405).json({ error: 'Método não permitido' });
    const user = requireAuth(req, res);
    if (!user) return;
    const supabase = getSupabase();
    const { data, error } = await supabase.from('itamaraty_notes')
      .select('id, data, titulo, texto, link, tipo')
      .order('data', { ascending: false })
      .limit(120);
    if (error) return res.status(200).json({ semanas: [], fonte: 'indisponivel' });
    const notas = (data || []).map(n => ({ ...n, resumo: resumoCurto(n.texto), temas: temasDaNota(n) }));
    return res.status(200).json({ semanas: agrupaPorSemana(notas), fonte: 'itamaraty' });
  } catch (error) {
    console.error('Atualidades error:', error);
    return res.status(500).json({ error: 'Não foi possível carregar as notícias.' });
  }
};
