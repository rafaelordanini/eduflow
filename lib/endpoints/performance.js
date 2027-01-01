const { getSupabase } = require('../supabase');
const { cors, requireAuth } = require('../middleware');
const { buildNetTimeReport } = require('../net-study-time');
const { weeklyGoalRange, buildWeeklyGoal, parseGoalSettings } = require('../weekly-goal');
const { loadTraining, summary, themeQuestions, fetchPages } = require('../weekly-training');

module.exports = async function handler(req, res) {
  try {
    if (cors(req, res)) return;

    const user = requireAuth(req, res);
    if (!user) return;

    const supabase = getSupabase();
    const action = req.query && req.query.action;

    // GET ?action=macro — return latest macro plan
    if (req.method === 'GET' && action === 'macro') {
      const { data, error } = await supabase
        .from('macro_plans')
        .select('id, plan_json, data_prova, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1);
      if (error) return res.status(500).json({ error: error.message });
      return res.status(200).json(data && data.length > 0 ? data[0] : null);
    }

    // POST ?action=check_macro — check if user has a macro plan
    if (req.method === 'POST' && action === 'check_macro') {
      const { data, error } = await supabase
        .from('macro_plans')
        .select('id, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1);
      if (error) return res.status(500).json({ error: error.message });
      if (data && data.length > 0) {
        return res.status(200).json({ exists: true, created_at: data[0].created_at });
      }
      return res.status(200).json({ exists: false });
    }

    // Also support GET ?action=check_macro for convenience
    if (req.method === 'GET' && action === 'check_macro') {
      const { data, error } = await supabase
        .from('macro_plans')
        .select('id, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1);
      if (error) return res.status(500).json({ error: error.message });
      if (data && data.length > 0) {
        return res.status(200).json({ exists: true, created_at: data[0].created_at });
      }
      return res.status(200).json({ exists: false });
    }

    // POST (no action) — save study session (replaces /api/study-session)
    // Tempo líquido: "seconds" é o tempo que de fato correu (cronômetro) ou que
    // a aula tocou (source = 'aula'). durationMinutes fica por compatibilidade.
    if (req.method === 'POST' && !action) {
      const { subject, durationMinutes, startedAt, endedAt, seconds, source, lessonId } = req.body || {};
      if (!subject || !String(subject).trim()) return res.status(400).json({ error: 'Campo subject é obrigatório.' });
      let sec = Number(seconds);
      if (!Number.isFinite(sec) || sec <= 0) sec = Number(durationMinutes) * 60;
      if (!Number.isFinite(sec) || sec < 1) return res.status(400).json({ error: 'Tempo inválido.' });
      sec = Math.min(Math.round(sec), 6 * 3600);
      const kind = source === 'aula' ? 'aula' : 'timer';
      const row = {
        user_id: user.id,
        subject: String(subject).trim().slice(0, 100),
        duration_minutes: Math.max(0, Math.round(sec / 60)),
        seconds: sec,
        source: kind,
        lesson_id: kind === 'aula' && Number.isInteger(Number(lessonId)) ? Number(lessonId) : null,
        started_at: startedAt || new Date(Date.now() - sec * 1000).toISOString(),
        ended_at: endedAt || new Date().toISOString()
      };
      const { data: sd, error: se } = await supabase.from('study_sessions').insert(row).select('id').single();
      if (se) return res.status(500).json({ error: se.message });
      return res.status(200).json({ ok: true, id: sd.id, seconds: sec });
    }

    // GET ?action=net-time — tempo líquido por semana e matéria, com o previsto do Plano Mestre
    if (req.method === 'GET' && action === 'net-time') {
      const sessions = [];
      for (let from = 0; from < 50000; from += 1000) {
        const { data, error } = await supabase.from('study_sessions')
          .select('subject, duration_minutes, seconds, source, started_at')
          .eq('user_id', user.id).order('started_at', { ascending: true }).range(from, from + 999);
        if (error) return res.status(500).json({ error: error.message });
        sessions.push(...(data || []));
        if (!data || data.length < 1000) break;
      }
      const { data: plans } = await supabase.from('macro_plans')
        .select('plan_json').eq('user_id', user.id).order('created_at', { ascending: false }).limit(1);
      const planJson = plans && plans[0] ? plans[0].plan_json : null;
      return res.status(200).json(buildNetTimeReport(sessions, planJson, Date.now()));
    }

    // GET ?action=weekly-goal — Meta da semana: itens feitos, foco e acerto por matéria.
    // GET ?action=weekly-training — os temas do treino da semana; com &tema=código, as questões dele.
    // Quem não tem meta cadastrada recebe null, e a tela oferece criar uma.
    if (req.method === 'GET' && (action === 'weekly-goal' || action === 'weekly-training')) {
      const { data: metas, error: metaError } = await supabase.from('metas_semanais')
        .select('cota, foco, base_nome, base, base_respostas').eq('user_id', user.id).limit(1);
      if (metaError) return res.status(500).json({ error: metaError.message });
      if (!metas || !metas[0]) return res.status(200).json(null);
      const now = Date.now();
      if (action === 'weekly-training') {
        const themes = await loadTraining(supabase, user.id, metas[0], now);
        return res.status(200).json(req.query.tema ? { questions: await themeQuestions(supabase, themes, String(req.query.tema)) } : summary(themes));
      }
      const attempts = await fetchPages(() => supabase.from('question_attempts')
        .select('id, question_id, subject, correct, simulado_id, attempted_at')
        .eq('user_id', user.id).is('simulado_id', null).gte('attempted_at', weeklyGoalRange(now).sinceIso)
        .order('attempted_at', { ascending: true }).order('id', { ascending: true }));
      return res.status(200).json(buildWeeklyGoal(attempts, metas[0], now));
    }

    // POST ?action=weekly-goal { quota, focus } — ajusta (ou cria) a meta de quem está logado.
    // Só a cota e o foco vão na gravação: a prova de base e as respostas dela ficam como estão.
    if (req.method === 'POST' && action === 'weekly-goal') {
      const settings = parseGoalSettings(req.body);
      if (settings.error) return res.status(400).json({ error: settings.error });
      const { error } = await supabase.from('metas_semanais')
        .upsert({ user_id: user.id, cota: settings.cota, foco: settings.foco }, { onConflict: 'user_id' });
      if (error) return res.status(500).json({ error: error.message });
      return res.status(200).json({ quota: settings.cota, focus: settings.foco });
    }

    // GET ?action=study-sessions
    if (req.method === 'GET' && action === 'study') {
      const { data, error } = await supabase.from('study_sessions')
        .select('*').eq('user_id', user.id).order('started_at', { ascending: false }).limit(30);
      if (error) return res.status(200).json([]); // table may not exist yet
      return res.status(200).json(data || []);
    }

    // GET — performance stats
    if (req.method === 'GET') {
      const { data: attempts, error } = await supabase
        .from('question_attempts')
        .select('subject, topic, correct, attempted_at')
        .eq('user_id', user.id);

      if (error) return res.status(500).json({ error: error.message });

      // Per-subject stats
      const subjectMap = {};
      (attempts || []).forEach(function(a) {
        if (!subjectMap[a.subject]) {
          subjectMap[a.subject] = { total: 0, correct: 0, last_attempted: null };
        }
        subjectMap[a.subject].total++;
        if (a.correct) subjectMap[a.subject].correct++;
        const at = a.attempted_at;
        if (!subjectMap[a.subject].last_attempted || at > subjectMap[a.subject].last_attempted) {
          subjectMap[a.subject].last_attempted = at;
        }
      });

      const subjects = Object.keys(subjectMap).map(function(s) {
        const st = subjectMap[s];
        return {
          subject: s,
          total: st.total,
          correct: st.correct,
          wrong: st.total - st.correct,
          accuracy: st.total > 0 ? Math.round(st.correct / st.total * 100) : 0,
          last_attempted: st.last_attempted
        };
      });

      // Overall stats
      const totalAttempts = (attempts || []).length;
      const totalCorrect = (attempts || []).filter(a => a.correct).length;
      const overall = {
        total: totalAttempts,
        correct: totalCorrect,
        accuracy: totalAttempts > 0 ? Math.round(totalCorrect / totalAttempts * 100) : 0,
        subjects_with_data: subjects.length
      };

      // Weak subjects: accuracy < 60%, sorted by accuracy ASC
      const weakSubjects = subjects
        .filter(s => s.accuracy < 60)
        .sort((a, b) => a.accuracy - b.accuracy);

      // Weak topics: group by (subject, topic), min 3 attempts, accuracy < 70%
      const topicMap = {};
      (attempts || []).forEach(function(a) {
        if (!a.topic) return;
        const key = a.subject + '|||' + a.topic;
        if (!topicMap[key]) topicMap[key] = { subject: a.subject, topic: a.topic, total: 0, correct: 0 };
        topicMap[key].total++;
        if (a.correct) topicMap[key].correct++;
      });
      const weakTopics = Object.values(topicMap)
        .filter(t => t.total >= 3)
        .map(t => ({ ...t, accuracy: Math.round(t.correct / t.total * 100) }))
        .filter(t => t.accuracy < 70)
        .sort((a, b) => a.accuracy - b.accuracy)
        .slice(0, 10);

      // Recent trend: last 7 days attempts count
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      const recentCount = (attempts || []).filter(function(a) {
        return new Date(a.attempted_at) >= sevenDaysAgo;
      }).length;

      return res.status(200).json({
        subjects,
        overall,
        weakSubjects,
        weakTopics,
        recentTrend: { last7Days: recentCount }
      });
    }

    return res.status(405).json({ error: 'Método não permitido' });

  } catch (err) {
    console.error('Performance error:', err);
    return res.status(500).json({ error: 'Erro interno: ' + (err.message || 'desconhecido') });
  }
};
