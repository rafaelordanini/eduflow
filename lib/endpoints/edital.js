const { getSupabase } = require('../supabase');
const { cors, requireAuth } = require('../middleware');
const { montarAulas } = require('../edital');

// Edital do CACD por matéria: devolve as aulas (com as vistas) e os checks feitos à mão.
// A conta de quanto do edital está coberto fica no navegador (public/js/edital.js).
const TOPICO = /^[A-Z]{2,3}-[A-Z0-9.]{1,16}$/;

// A tabela edital_checks ainda não existe neste banco.
function semTabela(error) {
    return !!error && (error.code === '42P01' || error.code === 'PGRST205');
}

async function handler(req, res) {
    try {
        if (cors(req, res)) return;
        const user = requireAuth(req, res);
        if (!user) return;
        const supabase = getSupabase();

        if (req.method === 'GET') {
            const [lessons, subjects, progress, plan, checks] = await Promise.all([
                supabase.from('lessons').select('id,title,subject_id,duplicate_of_id'),
                supabase.from('subjects').select('id,name'),
                supabase.from('progress').select('lesson_id,completed').eq('user_id', user.id).eq('completed', true),
                supabase.from('macro_plans').select('plan_json').eq('user_id', user.id).order('created_at', { ascending: false }).limit(1).maybeSingle(),
                supabase.from('edital_checks').select('topico,marcado').eq('user_id', user.id)
            ]);
            const failed = [lessons, subjects, progress, plan].find(r => r.error);
            if (failed) return res.status(500).json({ error: failed.error.message });
            if (checks.error && !semTabela(checks.error)) return res.status(500).json({ error: checks.error.message });
            const manuais = {};
            (checks.data || []).forEach(c => { manuais[c.topico] = c.marcado; });
            return res.status(200).json({
                aulas: montarAulas(lessons.data || [], subjects.data, progress.data, plan.data && plan.data.plan_json),
                checks: manuais,
                guardaChecks: !checks.error
            });
        }

        // marcado: true ou false guarda o check à mão; null volta para o automático.
        if (req.method === 'POST') {
            const { topico, marcado } = req.body || {};
            if (!TOPICO.test(String(topico || ''))) return res.status(400).json({ error: 'Tópico inválido.' });
            if (marcado !== true && marcado !== false && marcado !== null) return res.status(400).json({ error: 'Informe marcado como true, false ou null.' });
            const table = supabase.from('edital_checks');
            const { error } = marcado === null
                ? await table.delete().eq('user_id', user.id).eq('topico', topico)
                : await table.upsert({ user_id: user.id, topico, marcado, updated_at: new Date().toISOString() }, { onConflict: 'user_id,topico' });
            if (error) return res.status(semTabela(error) ? 503 : 500).json({ error: semTabela(error) ? 'Os checks à mão ainda não estão ligados neste site.' : error.message });
            return res.status(200).json({ ok: true, topico, marcado });
        }

        return res.status(405).json({ error: 'Método não permitido' });
    } catch (err) {
        console.error('Edital error:', err);
        return res.status(500).json({ error: 'Erro interno do servidor: ' + (err.message || 'desconhecido') });
    }
}

module.exports = handler;
