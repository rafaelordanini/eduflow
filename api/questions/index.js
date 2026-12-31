const { getSupabase } = require('../../lib/supabase');
const { cors, requireAuth, requireAdmin } = require('../../lib/middleware');
const { classifyQuestion } = require('../../lib/question-classifier');
const errorReview = require('../../lib/error-review');
const { loadThemeSummary } = require('../../lib/tps-themes');
const ingles = require('../../lib/ingles');
const revisao = require('../../lib/revisao');
const { practiceQuestions } = require('../../lib/pratica');

const DEEPSEEK_MODEL = 'deepseek-flash';
const DEEPSEEK_MAX_TOKENS = 16000;

async function extractQuestionsFromExam(examText, gabaritoText, year, turno) {
  const prompt = `Você é um especialista no CACD (Concurso de Admissão à Carreira Diplomática).

Abaixo está o texto de uma prova TPS do CACD do ano ${year} (${turno}) e seu gabarito oficial.

TEXTO DA PROVA:
${examText.substring(0, 15000)}

GABARITO:
${gabaritoText.substring(0, 3000)}

Extraia TODAS as questões no formato JSON abaixo. Cada QUESTÃO do CACD tem múltiplos itens (geralmente 5, numerados ou com letras). Cada item é uma afirmação a ser julgada como Certo ou Errado.

Para cada item, extraia:
- subject: matéria (Português, Inglês, História do Brasil, História Mundial, Política Internacional, Economia, Direito Interno, Direito Internacional, Geografia)
- topic: tópico específico dentro da matéria (ex: "Linguística textual", "Guerra Fria", "Política Externa Brasileira")
- questao_num: número da questão (1-30 ou similar)
- item_num: número do item dentro da questão (1, 2, 3, 4, 5)
- enunciado: texto da questão/contexto (máx 500 chars) — pode incluir o enunciado da questão pai
- item_text: o texto específico do item a ser julgado (afirmação)
- gabarito: "C" ou "E" (conforme gabarito oficial)

Responda APENAS com JSON válido (sem markdown):
{
  "questoes": [
    {
      "subject": "Português",
      "topic": "Interpretação de texto",
      "questao_num": 1,
      "item_num": 1,
      "enunciado": "Texto sobre X. Julgue os itens a seguir.",
      "item_text": "A afirmação Y está correta porque...",
      "gabarito": "C"
    }
  ]
}`;

  const deepseekApiKey = process.env.DEEPSEEK_API_KEY;
  if (!deepseekApiKey) {
    throw new Error('DEEPSEEK_API_KEY não configurada.');
  }

  const response = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${deepseekApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: DEEPSEEK_MODEL,
      messages: [{ role: 'user', content: prompt }],
      response_format: { type: 'json_object' },
      thinking: { type: 'disabled' },
      temperature: 0.1,
      max_tokens: DEEPSEEK_MAX_TOKENS,
    }),
  });

  if (!response.ok) throw new Error('DeepSeek error: ' + response.status);
  const data = await response.json();
  const content = data.choices?.[0]?.message?.content || '';
  const match = content.match(/\{[\s\S]+\}/) || [];
  const parsed = JSON.parse(match[0] || content);
  return parsed.questoes || [];
}

module.exports = async function handler(req, res) {
  try {
    if (cors(req, res)) return;

    const user = requireAuth(req, res);
    if (!user) return;

    const supabase = getSupabase();

    if (req.method === 'GET') {
      const { subject, topic, limit = 20, offset = 0, source, year, count_only } = req.query;

      // ?errors=1&days=7 — questões que o aluno errou na última tentativa,
      // com os cartões para o Noji.
      if (req.query.errors === '1') {
        const days = Number(req.query.days) || 7;
        const { data: attempts, error: aErr } = await supabase.from('question_attempts')
          .select('question_id, correct, attempted_at')
          .eq('user_id', user.id)
          .gte('attempted_at', errorReview.sinceIso(days))
          .order('attempted_at', { ascending: false })
          .limit(1000);
        if (aErr) throw aErr;
        const ids = errorReview.latestWrongIds(attempts).slice(0, 50);
        let questions = [];
        if (ids.length) {
          const { data: qs, error: qErr } = await supabase.from('questions')
            .select('id, source, year, subject, topic, enunciado, opcoes, gabarito, explicacao')
            .in('id', ids);
          if (qErr) throw qErr;
          const byId = new Map((qs || []).map(q => [q.id, q]));
          questions = ids.map(id => ingles.cleanRow(byId.get(id))).filter(Boolean);
        }
        return res.status(200).json({
          days,
          erros: questions,
          cartoes: errorReview.cardsAsText(questions),
          csv: errorReview.cardsAsCsv(questions)
        });
      }

      // ?themes=1 — resumo das provas do TPS por matéria e tema (Treino por tema)
      if (req.query.themes === '1') {
        const summary = await loadThemeSummary(supabase);
        return res.status(200).json(summary);
      }

      // ?pratica=1 — questões de prova do tema da aula que deu nome ao foco (janela Praticar)
      if (req.query.pratica === '1') {
        return res.status(200).json({ questions: await practiceQuestions(supabase, user.id, subject, topic) });
      }

      if (count_only === 'true') {
        let q = supabase.from('questions').select('id', { count: 'exact', head: true });
        if (subject) q = q.ilike('subject', `%${subject}%`);
        if (source) q = q.eq('source', source);
        if (year) q = q.eq('year', Number(year));
        const { count, error } = await q;
        if (error) throw error;
        return res.status(200).json({ count: count || 0 });
      }

      // Inglês no formato da prova (conjuntos=1): o texto e as quatro assertivas de cada
      // conjunto que cobra o tema pedido, mesmo que as outras assertivas sejam de outro tema.
      if (req.query.conjuntos === '1' && ingles.isEnglish(subject) && source === 'exam') {
        let ids = supabase.from('questions').select('id').eq('source', 'exam').eq('subject', ingles.SUBJECT);
        if (topic) ids = req.query.exact === '1' ? ids.eq('topic', topic) : ids.ilike('topic', `%${topic}%`);
        const { data: found, error: idsError } = await ids.limit(1000);
        if (idsError) throw idsError;
        const from = Math.floor(Number(offset) / ingles.SET_SIZE) || 0;
        const amount = Math.max(1, Math.ceil(Number(limit) / ingles.SET_SIZE) || 1);
        const picks = ingles.setsWithItems((found || []).map(row => row.id)).slice(from, from + amount);
        return res.status(200).json({ questions: await ingles.loadExamSets(supabase, picks, { light: true }) });
      }

      let query = supabase
        .from('questions')
        .select('*')
        .range(Number(offset), Number(offset) + Number(limit) - 1)
        .order('year', { ascending: true })
        .order('created_at', { ascending: true });

      // exact=1 compara matéria e tema por inteiro (Treino por tema)
      const exact = req.query.exact === '1';
      if (subject) query = exact ? query.eq('subject', subject) : query.ilike('subject', `%${subject}%`);
      if (topic) query = exact ? query.eq('topic', topic) : query.ilike('topic', `%${topic}%`);
      if (source) query = query.eq('source', source);
      if (year) query = query.eq('year', Number(year));
      // Item de prova que envelheceu só aparece no Treino por tema, marcado e a pedido.
      if (source === 'exam' && !exact) query = query.not('id', 'in', `(${revisao.agedIds.join(',')})`);

      const { data, error } = await query;
      if (error) throw error;

      // atuais=1 — Treino por tema: junta as questões atuais do tema e as notas de revisão
      if (exact && req.query.atuais === '1' && subject && topic) {
        const { data: atuais, error: atuaisError } = await supabase.from('questions').select('*')
          .eq('source', revisao.ATUAL).eq('subject', subject).eq('topic', topic).order('id').limit(1000);
        if (atuaisError) throw atuaisError;
        return res.status(200).json({ questions: await revisao.withReview(supabase, (data || []).concat(atuais || [])) });
      }

      return res.status(200).json({ questions: data || [] });
    }

    if (req.method === 'POST') {
      const { action } = req.body || {};

      // action=record — save a question attempt
      if (action === 'record') {
        const { subject, topic, question_id, correct } = req.body;
        if (!subject) return res.status(400).json({ error: 'Campo subject é obrigatório.' });
        if (typeof correct !== 'boolean') return res.status(400).json({ error: 'Campo correct deve ser boolean.' });
        const { error } = await supabase.from('question_attempts').insert({
          user_id: user.id, subject, topic: topic || null, question_id: question_id || null, correct
        });
        if (error) return res.status(500).json({ error: error.message });
        return res.status(200).json({ ok: true });
      }

      // action=update-topic — any authenticated user can classify a topic
      if (action === 'update-topic') {
        const { id, topic } = req.body;
        if (!id) return res.status(400).json({ error: 'id é obrigatório.' });
        const { error } = await supabase.from('questions').update({ topic: topic || null }).eq('id', id);
        if (error) return res.status(500).json({ error: error.message });
        return res.status(200).json({ ok: true });
      }

      // action=import-exam permite autenticação por IMPORT_SECRET (sem JWT)
      const importSecret = process.env.IMPORT_SECRET;
      const providedSecret = req.headers['x-import-secret'];
      const hasSecretAuth = importSecret && providedSecret && providedSecret === importSecret;

      if (!hasSecretAuth) {
        const admin = requireAdmin(req, res);
        if (!admin) return;
      }

      // action=import-exam — AI-assisted import from raw exam text
      if (action === 'import-exam') {
        const { examText, gabaritoText, year, turno = 'manhã' } = req.body;
        if (!examText || !gabaritoText || !year) {
          return res.status(400).json({ error: 'examText, gabaritoText e year são obrigatórios.' });
        }

        // Check if this year is already imported
        const { count: existing } = await supabase
          .from('questions')
          .select('id', { count: 'exact', head: true })
          .eq('source', 'exam')
          .eq('year', Number(year));

        const questoes = await extractQuestionsFromExam(examText, gabaritoText, year, turno);

        if (!questoes || questoes.length === 0) {
          return res.status(422).json({ error: 'Nenhuma questão extraída. Verifique o texto.' });
        }

        const rows = questoes.map(q => {
          const enunciado = `Q${q.questao_num} Item ${q.item_num} (TPS ${year}): ${q.enunciado || ''} | ${q.item_text || ''}`.substring(0, 2000);
          const classification = classifyQuestion({ ...q, enunciado });
          return ({
            source: 'exam',
            year: Number(year),
            subject: classification.subject,
            topic: classification.topic,
            enunciado,
            opcoes: { a: 'Certo', b: 'Errado' },
            gabarito: q.gabarito === 'C' ? 'a' : 'b',
            explicacao: null,
          });
        });

        // Insert in batches
        const BATCH = 50;
        let inserted = 0;
        for (let i = 0; i < rows.length; i += BATCH) {
          const { error } = await supabase.from('questions').insert(rows.slice(i, i + BATCH));
          if (error) throw error;
          inserted += Math.min(BATCH, rows.length - i);
        }

        return res.status(200).json({
          ok: true,
          inserted,
          year,
          already_had: existing || 0,
          message: `${inserted} questões importadas do TPS ${year}.`
        });
      }

      // Default: insert single question
      const { source = 'exam', year, subject, topic, enunciado, opcoes, gabarito, explicacao } = req.body || {};

      if (!subject || !enunciado || !opcoes || !gabarito) {
        return res.status(400).json({ error: 'Campos obrigatórios: subject, enunciado, opcoes, gabarito.' });
      }

      const { data, error } = await supabase
        .from('questions')
        .insert({ source, year, subject, topic, enunciado, opcoes, gabarito, explicacao })
        .select()
        .single();

      if (error) throw error;

      return res.status(201).json({ question: data });
    }

    return res.status(405).json({ error: 'Método não permitido' });

  } catch (err) {
    console.error('Questions error:', err);
    return res.status(500).json({ error: 'Erro interno: ' + (err.message || 'desconhecido') });
  }
};
