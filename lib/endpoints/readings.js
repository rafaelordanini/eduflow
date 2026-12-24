const { getSupabase } = require('../supabase');
const { cors, requireAuth } = require('../middleware');

// Leituras da semana: lista e caixinha de lido. Os textos entram pela reposição
// semanal direto no banco (tabela leituras), respeitando o limite por idioma.
const LIMITES = { es: 5, en: 5, fr: 1 };
const COLUNAS = 'id,idioma,titulo,autor,fonte,link,publicado_em,tema,motivo,paywall,lido,lido_em,created_at';

function contar(leituras) {
    const abertos = { es: 0, en: 0, fr: 0 };
    leituras.forEach(function(l) { if (!l.lido && abertos[l.idioma] !== undefined) abertos[l.idioma] += 1; });
    return abertos;
}

async function handler(req, res) {
    try {
        if (cors(req, res)) return;
        const user = requireAuth(req, res);
        if (!user) return;
        const supabase = getSupabase();

        if (req.method === 'GET') {
            const { data, error } = await supabase.from('leituras').select(COLUNAS)
                .eq('user_id', user.id).order('lido', { ascending: true }).order('created_at', { ascending: false });
            if (error) return res.status(500).json({ error: error.message });
            const leituras = data || [];
            return res.status(200).json({ limites: LIMITES, abertos: contar(leituras), leituras });
        }

        if (req.method === 'POST') {
            const body = req.body || {};
            const id = parseInt(body.id, 10);
            if (!id) return res.status(400).json({ error: 'id é obrigatório.' });
            const lido = !!body.lido;
            const { data, error } = await supabase.from('leituras')
                .update({ lido, lido_em: lido ? new Date().toISOString() : null })
                .eq('id', id).eq('user_id', user.id).select(COLUNAS).single();
            if (error) {
                const limite = /Limite de leituras/.test(error.message || '');
                return res.status(limite ? 409 : 500).json({ error: limite ? 'Esse idioma já está com o máximo de textos por ler.' : error.message });
            }
            return res.status(200).json(data);
        }

        return res.status(405).json({ error: 'Método não permitido' });
    } catch (err) {
        console.error('Readings error:', err);
        return res.status(500).json({ error: 'Erro interno do servidor: ' + (err.message || 'desconhecido') });
    }
}

module.exports = handler;
module.exports.LIMITES = LIMITES;
module.exports.contar = contar;
