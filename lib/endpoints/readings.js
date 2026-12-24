const { getSupabase } = require('../supabase');
const { cors, requireAuth } = require('../middleware');

// Leituras da semana (lista com caixinha de lido) e o leitor do Barão, que veio do
// Minhas Leituras: biblioteca de textos (reading_texts), destaques com nota
// (reading_highlights) e progresso. Os textos da semana entram pela reposição
// semanal direto no banco (tabela leituras), respeitando o limite por idioma.
const LIMITES = { es: 5, en: 5, fr: 1 };
const COLUNAS = 'id,idioma,titulo,autor,fonte,link,publicado_em,tema,motivo,paywall,lido,lido_em,created_at,texto_id';
const COLUNAS_TEXTO = 'id,title,subtitle,author,source_type,source_url,excerpt,reading_minutes,reading_progress,is_read,read_at,last_opened_at,created_at,metadata';
const COLUNAS_DESTAQUE = 'id,text_id,selected_text,note,color,char_start,char_end,created_at';
const CORES = ['#ffe66d', '#b8e0c8', '#bcd7f5', '#f5c6c0'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function contar(leituras) {
    const abertos = { es: 0, en: 0, fr: 0 };
    leituras.forEach(function(l) { if (!l.lido && abertos[l.idioma] !== undefined) abertos[l.idioma] += 1; });
    return abertos;
}

function importer() { return require('../article-import'); }

function fail(res, status, message) { return res.status(status).json({ error: message }); }

function textoLimpo(value, max) {
    return String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max || 500);
}

// Guarda um artigo importado (ou colado) na biblioteca do aluno.
async function salvarTexto(supabase, userId, art, extra) {
    const { readingMinutes } = importer();
    const row = {
        user_id: userId,
        title: textoLimpo(art.title, 300) || 'Texto sem título',
        author: textoLimpo(art.byline, 200) || null,
        excerpt: textoLimpo(art.excerpt, 600) || null,
        content_html: art.content,
        content_text: art.textContent,
        source_type: art.url ? 'link' : 'manual',
        source_url: art.url || null,
        reading_minutes: readingMinutes(art.textContent),
        metadata: Object.assign({ siteName: textoLimpo(art.siteName, 120), origem: 'barao' }, extra || {})
    };
    const { data, error } = await supabase.from('reading_texts').insert(row).select('id').single();
    if (error) throw error;
    return data.id;
}

async function lerTexto(supabase, userId, id) {
    const { data, error } = await supabase.from('reading_texts').select(COLUNAS_TEXTO + ',content_html')
        .eq('id', id).eq('user_id', userId).maybeSingle();
    if (error) throw error;
    return data;
}

async function handleGet(req, res, supabase, user) {
    const action = req.query.action;
    if (action === 'library') {
        const { data, error } = await supabase.from('reading_texts').select(COLUNAS_TEXTO)
            .eq('user_id', user.id).eq('archived', false).order('created_at', { ascending: false }).limit(200);
        if (error) return fail(res, 500, error.message);
        return res.status(200).json({ textos: data || [] });
    }
    if (action === 'text') {
        const id = String(req.query.id || '');
        if (!UUID.test(id)) return fail(res, 400, 'Texto inválido.');
        const texto = await lerTexto(supabase, user.id, id);
        if (!texto) return fail(res, 404, 'Texto não encontrado.');
        const { data: destaques, error } = await supabase.from('reading_highlights').select(COLUNAS_DESTAQUE)
            .eq('text_id', id).eq('user_id', user.id).order('created_at', { ascending: true });
        if (error) return fail(res, 500, error.message);
        const { data: leitura } = await supabase.from('leituras').select('id,idioma,lido').eq('texto_id', id).eq('user_id', user.id).maybeSingle();
        texto.content_html = importer().cleanStoredHtml(texto.content_html);
        await supabase.from('reading_texts').update({ last_opened_at: new Date().toISOString() }).eq('id', id).eq('user_id', user.id);
        return res.status(200).json({ texto, destaques: destaques || [], leitura: leitura || null });
    }
    const { data, error } = await supabase.from('leituras').select(COLUNAS)
        .eq('user_id', user.id).order('lido', { ascending: true }).order('created_at', { ascending: false });
    if (error) return fail(res, 500, error.message);
    const leituras = data || [];
    return res.status(200).json({ limites: LIMITES, abertos: contar(leituras), leituras });
}

async function marcarLeitura(supabase, userId, id, lido) {
    return supabase.from('leituras')
        .update({ lido, lido_em: lido ? new Date().toISOString() : null })
        .eq('id', id).eq('user_id', userId).select(COLUNAS).single();
}

async function handlePost(req, res, supabase, user) {
    const body = req.body || {};
    const action = body.action;

    // Abre uma leitura da semana no leitor: importa o texto na primeira vez.
    if (action === 'open') {
        const id = parseInt(body.id, 10);
        if (!id) return fail(res, 400, 'id é obrigatório.');
        const { data: leitura, error } = await supabase.from('leituras').select(COLUNAS).eq('id', id).eq('user_id', user.id).maybeSingle();
        if (error) return fail(res, 500, error.message);
        if (!leitura) return fail(res, 404, 'Leitura não encontrada.');
        if (leitura.texto_id) return res.status(200).json({ texto_id: leitura.texto_id });
        const art = await importer().importArticle(leitura.link);
        if (!art.byline && leitura.autor) art.byline = leitura.autor;
        const textoId = await salvarTexto(supabase, user.id, art, { leituraId: leitura.id, idioma: leitura.idioma });
        await supabase.from('leituras').update({ texto_id: textoId }).eq('id', leitura.id).eq('user_id', user.id);
        return res.status(200).json({ texto_id: textoId });
    }

    // Acrescenta um link qualquer à biblioteca.
    if (action === 'import') {
        const art = await importer().importArticle(String(body.url || '').trim());
        const textoId = await salvarTexto(supabase, user.id, art);
        return res.status(200).json({ texto_id: textoId });
    }

    // Texto colado à mão (por exemplo, de uma assinatura).
    if (action === 'paste') {
        const titulo = textoLimpo(body.title, 300);
        const texto = String(body.text || '').trim();
        if (texto.length < 40) return fail(res, 400, 'Cole um texto com pelo menos algumas frases.');
        if (texto.length > 300000) return fail(res, 413, 'O texto é grande demais.');
        const { htmlFromPlainText } = importer();
        const textoId = await salvarTexto(supabase, user.id, { title: titulo || texto.slice(0, 60), content: htmlFromPlainText(texto), textContent: texto, byline: textoLimpo(body.author, 200) });
        return res.status(200).json({ texto_id: textoId });
    }

    if (action === 'highlight') {
        const textId = String(body.text_id || '');
        if (!UUID.test(textId)) return fail(res, 400, 'Texto inválido.');
        const start = parseInt(body.char_start, 10), end = parseInt(body.char_end, 10);
        const selected = String(body.selected_text || '').slice(0, 5000);
        if (!(start >= 0) || !(end > start) || !selected.trim()) return fail(res, 400, 'Trecho inválido.');
        const texto = await lerTexto(supabase, user.id, textId);
        if (!texto) return fail(res, 404, 'Texto não encontrado.');
        const color = CORES.indexOf(body.color) >= 0 ? body.color : CORES[0];
        const { data, error } = await supabase.from('reading_highlights').insert({
            text_id: textId, user_id: user.id, selected_text: selected, note: String(body.note || '').slice(0, 5000), color,
            char_start: start, char_end: end, anchor_json: { start, end, origem: 'barao' }
        }).select(COLUNAS_DESTAQUE).single();
        if (error) return fail(res, 500, error.message);
        return res.status(200).json(data);
    }

    if (action === 'highlight_update' || action === 'highlight_delete') {
        const id = String(body.id || '');
        if (!UUID.test(id)) return fail(res, 400, 'Destaque inválido.');
        if (action === 'highlight_delete') {
            const { error } = await supabase.from('reading_highlights').delete().eq('id', id).eq('user_id', user.id);
            if (error) return fail(res, 500, error.message);
            return res.status(200).json({ ok: true });
        }
        const patch = { updated_at: new Date().toISOString() };
        if (body.note !== undefined) patch.note = String(body.note || '').slice(0, 5000);
        if (body.color !== undefined && CORES.indexOf(body.color) >= 0) patch.color = body.color;
        const { data, error } = await supabase.from('reading_highlights').update(patch).eq('id', id).eq('user_id', user.id).select(COLUNAS_DESTAQUE).single();
        if (error) return fail(res, 500, error.message);
        return res.status(200).json(data);
    }

    if (action === 'progress') {
        const textId = String(body.text_id || '');
        if (!UUID.test(textId)) return fail(res, 400, 'Texto inválido.');
        const p = Math.max(0, Math.min(1, Number(body.progress) || 0));
        const { error } = await supabase.from('reading_texts').update({ reading_progress: Math.round(p * 1000) / 1000, updated_at: new Date().toISOString() })
            .eq('id', textId).eq('user_id', user.id);
        if (error) return fail(res, 500, error.message);
        return res.status(200).json({ ok: true });
    }

    // Lido no leitor: marca o texto e, se veio da lista da semana, a leitura também.
    if (action === 'read') {
        const textId = String(body.text_id || '');
        if (!UUID.test(textId)) return fail(res, 400, 'Texto inválido.');
        const lido = !!body.lido;
        const { data: leitura } = await supabase.from('leituras').select('id').eq('texto_id', textId).eq('user_id', user.id).maybeSingle();
        if (leitura) {
            const r = await marcarLeitura(supabase, user.id, leitura.id, lido);
            if (r.error) {
                const limite = /Limite de leituras/.test(r.error.message || '');
                return fail(res, limite ? 409 : 500, limite ? 'Esse idioma já está com o máximo de textos por ler.' : r.error.message);
            }
        }
        const { error } = await supabase.from('reading_texts').update({ is_read: lido, read_at: lido ? new Date().toISOString() : null })
            .eq('id', textId).eq('user_id', user.id);
        if (error) return fail(res, 500, error.message);
        return res.status(200).json({ ok: true, lido });
    }

    // Caixinha de lido na lista da semana.
    const id = parseInt(body.id, 10);
    if (!id) return fail(res, 400, 'id é obrigatório.');
    const lido = !!body.lido;
    const { data, error } = await marcarLeitura(supabase, user.id, id, lido);
    if (error) {
        const limite = /Limite de leituras/.test(error.message || '');
        return fail(res, limite ? 409 : 500, limite ? 'Esse idioma já está com o máximo de textos por ler.' : error.message);
    }
    if (data && data.texto_id) {
        await supabase.from('reading_texts').update({ is_read: lido, read_at: lido ? new Date().toISOString() : null }).eq('id', data.texto_id).eq('user_id', user.id);
    }
    return res.status(200).json(data);
}

async function handler(req, res) {
    try {
        if (cors(req, res)) return;
        const user = requireAuth(req, res);
        if (!user) return;
        const supabase = getSupabase();
        if (req.method === 'GET') return await handleGet(req, res, supabase, user);
        if (req.method === 'POST') return await handlePost(req, res, supabase, user);
        return fail(res, 405, 'Método não permitido');
    } catch (err) {
        if (err && err.name === 'ImportError') return fail(res, err.statusCode || 502, err.message);
        console.error('Readings error:', err);
        return fail(res, 500, 'Erro interno do servidor: ' + (err.message || 'desconhecido'));
    }
}

module.exports = handler;
module.exports.LIMITES = LIMITES;
module.exports.CORES = CORES;
module.exports.contar = contar;
