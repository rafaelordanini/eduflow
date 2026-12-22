// Plano Mestre a partir de uma grade semanal fixa (a do mentor).
//
// A grade diz, para cada dia da semana, quais horários existem e de que
// matéria. Um horário com `minutos` recebe aulas até completar o tempo; se a
// aula for maior, ela é dividida e continua no próximo horário da mesma
// matéria, com o mesmo tema e "(continuação)". Um horário `inteira` recebe uma
// aula inteira (a videoaula do trabalho). Não há revisões D+1/D+7/D+30: a
// grade revisa pelo Anki todos os dias.
const { buildCurriculum, addDays, studyDayIso } = require('./macro-plan');

const DEFAULT_LESSON_MINUTES = 105; // aulas sem duração cadastrada
const MIN_LEFTOVER_MINUTES = 20; // sobra menor que isso não abre outra aula
const MAX_DAYS = 3650;

// Grade do mentor (planilha "Grade de estudos CACD 8h-16h"), com Português uma
// vez por semana no trabalho, na segunda. Chave: dia da semana (0 = domingo).
const GRADE_MENTOR = {
  nome: 'Grade do mentor (8h-16h)',
  dias: {
    1: [{ area: 'economia', inteira: true, onde: 'trabalho' }, { area: 'portugues', inteira: true, onde: 'trabalho' },
        { area: 'politica internacional', minutos: 60, onde: 'noite' }, { area: 'historia do brasil', minutos: 60, onde: 'noite' }],
    2: [{ area: 'politica internacional', inteira: true, onde: 'trabalho' },
        { area: 'economia', minutos: 60, onde: 'noite' }, { area: 'direito', minutos: 60, onde: 'noite' }],
    3: [{ area: 'economia', inteira: true, onde: 'trabalho' },
        { area: 'politica internacional', minutos: 60, onde: 'noite' }, { area: 'historia mundial', minutos: 60, onde: 'noite' }],
    4: [{ area: 'politica internacional', inteira: true, onde: 'trabalho' },
        { area: 'economia', minutos: 60, onde: 'noite' }, { area: 'geografia', minutos: 60, onde: 'noite' }],
    5: [{ area: 'politica internacional', inteira: true, onde: 'trabalho' },
        { area: 'historia do brasil', minutos: 60, onde: 'noite' }, { area: 'direito', minutos: 60, onde: 'noite' }],
    6: [{ area: 'economia', minutos: 30, onde: 'manhã' }, { area: 'historia mundial', minutos: 60, onde: 'manhã' },
        { area: 'geografia', minutos: 60, onde: 'manhã' }],
    0: [{ area: 'ingles', minutos: 60, onde: 'manhã' }, { area: 'espanhol', minutos: 60, onde: 'manhã' }],
  },
  // Revisão diária de flashcards no Noji (no lugar do Anki da grade), todos os dias.
  revisaoDiaria: { id: 'noji', nome: 'Noji', topico: 'Revisão no Noji', dias: [0, 1, 2, 3, 4, 5, 6], link: 'https://noji.io/decks',
    descricao: 'Fazer as revisões do dia no Noji, como o Anki da grade: de manhã e à noite.' },
  // Leituras de línguas ficam fora do plano (Rafael faz por conta no trabalho).
  // Para pô-las de volta: leituraDiaria: { dias: [1,2,3,4,5], areas: ['ingles','espanhol'], minutos: 30, onde: 'trabalho', inicio: 'AAAA-MM-DD' }.
};

// Leitura do dia pela regra da grade (estável: não muda quando o plano é refeito).
function readingSlotsFor(grid, date, weekday) {
  const rule = grid.leituraDiaria;
  if (rule && rule.dias.indexOf(weekday) >= 0 && date >= rule.inicio) {
    let count = 0;
    for (let d = rule.inicio; d < date; d = addDays(d, 1)) {
      if (rule.dias.indexOf(new Date(d + 'T12:00:00Z').getUTCDay()) >= 0) count += 1;
    }
    return [{ area: rule.areas[count % rule.areas.length], minutos: rule.minutos, onde: rule.onde }];
  }
  return (grid.leituras || {})[weekday] || [];
}

const LEITURA_TEXTO = {
  ingles: { nome: 'Inglês', o_que: 'um artigo de política internacional ou economia em inglês, como os da The Economist ou da Foreign Affairs', foco: 'Anote 5 palavras novas e resuma a ideia central em duas frases em inglês.' },
  espanhol: { nome: 'Espanhol', o_que: 'uma notícia ou artigo de opinião em espanhol, como os do El País', foco: 'Anote os falsos cognatos e resuma o texto em um parágrafo em espanhol.' },
};

const LANGUAGE_AREAS = new Set(['ingles', 'espanhol', 'frances']);

function norm(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}

function areaSubjects(area, subjects) {
  if (area === 'direito') {
    return subjects.filter(s => /^direito/.test(norm(s.name)))
      .sort((a, b) => (/internacional/.test(norm(a.name)) ? -1 : 1) - (/internacional/.test(norm(b.name)) ? -1 : 1));
  }
  return subjects.filter(s => norm(s.name) === area);
}

function lessonMinutes(lesson) {
  const value = Number(lesson && lesson.duration_minutes);
  return value > 0 ? value : DEFAULT_LESSON_MINUTES;
}

// Fila de aulas por área, em ordem pedagógica. "Direito" alterna Direito
// Internacional e Direito Interno, uma aula de cada vez.
function buildQueues(grid, subjects, lessons, skipLessonIds, minutesDone) {
  const curriculum = buildCurriculum(subjects, lessons);
  const areas = new Set();
  Object.values(grid.dias).forEach(slots => slots.forEach(slot => areas.add(slot.area)));
  const queues = {};
  areas.forEach(function(area) {
    const lists = areaSubjects(area, curriculum.activeSubjects).map(subject =>
      (curriculum.lessonsBySubject.get(String(subject.id)) || [])
        .filter(lesson => !skipLessonIds.has(String(lesson.id)))
        .map(lesson => ({ subject, lesson })));
    const merged = [];
    for (let i = 0; lists.some(list => i < list.length); i += 1) lists.forEach(list => { if (i < list.length) merged.push(list[i]); });
    queues[area] = merged.map(function(entry) {
      const total = lessonMinutes(entry.lesson);
      const done = Math.min(total, Number(minutesDone.get(String(entry.lesson.id)) || 0));
      return { subject: entry.subject, lesson: entry.lesson, total, offset: done, estimated: !(Number(entry.lesson.duration_minutes) > 0) };
    });
  });
  return queues;
}

function remainingMinutes(queue) {
  return queue.reduce((sum, entry) => sum + (entry.total - entry.offset), 0);
}

// Matéria que acabou: o horário vai para a área (do mesmo tipo) com mais tempo
// de aula sobrando.
function fallbackArea(area, queues) {
  const isLanguage = LANGUAGE_AREAS.has(area);
  let best = null;
  Object.keys(queues).forEach(function(candidate) {
    if (LANGUAGE_AREAS.has(candidate) !== isLanguage || candidate === 'portugues') return;
    const left = remainingMinutes(queues[candidate]);
    if (left > 0 && (!best || left > best.left)) best = { area: candidate, left };
  });
  return best && best.area;
}

function fmtMin(minutes) {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return h ? h + 'h' + (m ? String(m).padStart(2, '0') : '') : m + ' min';
}

// Monta os itens a partir de `startDate`. `minutesDone`: lessonId -> minutos já
// vistos (partes concluídas); `partsDone`: lessonId -> partes já concluídas.
function scheduleGrid(grid, subjects, lessons, options) {
  const opts = options || {};
  const startDate = opts.startDate;
  const minutesDone = opts.minutesDone || new Map();
  const partsDone = opts.partsDone || new Map();
  const queues = buildQueues(grid, subjects, lessons, opts.skipLessonIds || new Set(), minutesDone);
  const pieces = []; // { date, slotIndex, entry, from, to }
  const readings = [];
  const skipItemIds = opts.skipItemIds || new Set();
  for (let dayIndex = 0; dayIndex < MAX_DAYS; dayIndex += 1) {
    if (!Object.values(queues).some(queue => queue.length)) break;
    const date = addDays(startDate, dayIndex);
    const weekday = new Date(date + 'T12:00:00Z').getUTCDay();
    const daily = grid.revisaoDiaria;
    if (daily && daily.dias.indexOf(weekday) >= 0 && !skipItemIds.has(daily.id + '-' + date)) {
      readings.push({
        id: daily.id + '-' + date,
        nome: daily.nome,
        topico: daily.topico,
        tipo: 'revisao_diaria',
        done: false,
        subject_id: null,
        lesson_id: null,
        data: date,
        dia: dayIndex + 1,
        duration_minutes: null,
        parte: null,
        partes: null,
        horario: null,
        grade_slot: -1,
        link: daily.link,
        atividades: [{ tipo: 'revisão', descricao: daily.descricao, horas: null }],
        leituras: '',
      });
    }
    readingSlotsFor(grid, date, weekday).forEach(function(slot, index) {
      const text = LEITURA_TEXTO[slot.area];
      const id = 'leitura-' + slot.area + '-' + date;
      if (!text || skipItemIds.has(id)) return;
      readings.push({
        id,
        nome: text.nome,
        topico: 'Leitura em ' + text.nome.toLowerCase(),
        tipo: 'leitura',
        done: false,
        subject_id: null,
        lesson_id: null,
        data: date,
        dia: dayIndex + 1,
        duration_minutes: Number(slot.minutos) || 30,
        parte: null,
        partes: null,
        horario: slot.onde || null,
        grade_slot: 0.5 + index / 100,
        atividades: [{ tipo: 'leitura', descricao: 'Ler ' + text.o_que + '. ' + text.foco, horas: Math.round((Number(slot.minutos) || 30) / 6) / 10 }],
        leituras: '',
      });
    });
    (grid.dias[weekday] || []).forEach(function(slot, slotIndex) {
      let area = slot.area;
      if (!queues[area] || !queues[area].length) area = fallbackArea(area, queues);
      if (!area) return;
      const queue = queues[area];
      if (slot.inteira) {
        const entry = queue.shift();
        pieces.push({ date, dayIndex, slotIndex, slot, entry, from: entry.offset, to: entry.total });
        return;
      }
      let budget = Number(slot.minutos) || 0;
      while (budget >= MIN_LEFTOVER_MINUTES && queue.length) {
        const entry = queue[0];
        const left = entry.total - entry.offset;
        // Não deixa sobrar um pedaço pequeno: termina a aula agora.
        const take = left - budget < MIN_LEFTOVER_MINUTES ? left : budget;
        pieces.push({ date, dayIndex, slotIndex, slot, entry, from: entry.offset, to: entry.offset + take });
        entry.offset += take;
        budget -= take;
        if (entry.offset >= entry.total - 0.5) queue.shift();
      }
    });
  }

  // Numera as partes de cada aula (contando as já concluídas antes).
  const byLesson = new Map();
  pieces.forEach(function(piece) {
    const key = String(piece.entry.lesson.id);
    if (!byLesson.has(key)) byLesson.set(key, []);
    byLesson.get(key).push(piece);
  });
  const lastStudyDate = pieces.length ? pieces[pieces.length - 1].date : null;
  const studies = pieces.map(function(piece) {
    const key = String(piece.entry.lesson.id);
    const siblings = byLesson.get(key);
    const before = Number(partsDone.get(key) || 0);
    const partNumber = before + siblings.indexOf(piece) + 1;
    const totalParts = before + siblings.length;
    const lesson = piece.entry.lesson;
    const split = totalParts > 1;
    const continuation = partNumber > 1;
    const minutes = Math.round(piece.to - piece.from);
    const id = 'lesson-' + lesson.id + (split ? '-p' + partNumber : '');
    return {
      id,
      nome: piece.entry.subject.name,
      topico: lesson.title + (continuation ? ' (continuação)' : ''),
      tipo: 'estudo',
      done: false,
      subject_id: piece.entry.subject.id,
      lesson_id: lesson.id,
      lesson_title: lesson.title,
      lesson_order: lesson.order_index,
      data: piece.date,
      dia: piece.dayIndex + 1,
      duration_minutes: minutes,
      parte: split ? partNumber : null,
      partes: split ? totalParts : null,
      horario: piece.slot.onde || null,
      grade_slot: piece.slotIndex,
      duracao_estimada: piece.entry.estimated || undefined,
      atividades: [{
        tipo: 'aula',
        descricao: 'Assistir à aula "' + lesson.title + '"' +
          (split ? ', parte ' + partNumber + ' de ' + totalParts + ' (do minuto ' + Math.round(piece.from) + ' ao ' + Math.round(piece.to) + ')' : '') +
          (piece.slot.onde === 'trabalho' ? ', no horário do trabalho' : ''),
        horas: Math.round(minutes / 6) / 10,
      }],
      leituras: '',
    };
  });
  // As leituras seguem até o fim das aulas.
  return studies.concat(readings.filter(r => lastStudyDate && r.data <= lastStudyDate));
}

function weeksFrom(items, firstDate) {
  const sorted = items.slice().sort((a, b) => a.data.localeCompare(b.data) || (a.grade_slot || 0) - (b.grade_slot || 0));
  const weeks = [];
  sorted.forEach(function(item) {
    const index = Math.max(0, Math.floor((Date.parse(item.data) - Date.parse(firstDate)) / 86400000 / 7));
    while (weeks.length <= index) {
      const start = addDays(firstDate, weeks.length * 7);
      weeks.push({ semana: weeks.length + 1, dataInicio: start, dataFim: addDays(start, 6), datasDescanso: [], materias: [] });
    }
    weeks[index].materias.push(item);
  });
  if (weeks.length) {
    const last = sorted[sorted.length - 1].data;
    weeks[weeks.length - 1].dataFim = last < weeks[weeks.length - 1].dataFim ? last : weeks[weeks.length - 1].dataFim;
  }
  return weeks;
}

function summarize(plan, grid) {
  const items = plan.semanas.flatMap(w => w.materias);
  const lessonIds = new Set(items.filter(i => i.tipo === 'estudo').map(i => String(i.lesson_id)));
  const last = items.length ? items[items.length - 1].data : plan.dataInicio;
  const core = items.filter(i => i.tipo === 'estudo' && !LANGUAGE_AREAS.has(norm(i.nome)));
  const lastCore = core.length ? core[core.length - 1].data : plan.dataInicio;
  plan.totalAulas = lessonIds.size;
  plan.totalRevisoes = 0;
  plan.totalDiasEstudo = new Set(items.map(i => i.data)).size;
  plan.totalDias = Math.round((Date.parse(last) - Date.parse(plan.dataInicio)) / 86400000) + 1;
  plan.totalDiasAulas = plan.totalDias;
  plan.totalSemanas = plan.semanas.length;
  plan.totalHoras = Math.round(items.reduce((s, i) => s + (i.duration_minutes || 0), 0) / 6) / 10;
  plan.dataFim = last;
  plan.dataFimAulas = last;
  plan.dataFimNucleo = lastCore;
  plan.resumo = 'Plano montado pela ' + grid.nome + ': aulas no horário de cada matéria, divididas em partes quando passam do tempo e continuadas no próximo horário da mesma matéria. ' +
    'Uma aula por dia no trabalho (Português às segundas), duas à noite, três no sábado e Inglês e Espanhol no domingo. A revisão fica com o Noji, todo dia, sem revisões D+1, D+7 e D+30.';
  return plan;
}

// Plano novo pela grade. `seenLessonIds`: aulas já vistas (ficam de fora).
function buildGridPlan(subjects, lessons, options) {
  const opts = options || {};
  const grid = opts.grid || GRADE_MENTOR;
  const startDate = opts.startDate || studyDayIso();
  const items = scheduleGrid(grid, subjects, lessons, { startDate, skipLessonIds: new Set((opts.seenLessonIds ? Array.from(opts.seenLessonIds) : []).map(String)) });
  const plan = {
    macro_plan_version: opts.version,
    modoPlanejamento: 'aulas_por_dia',
    modoGrade: true,
    gradeSemanal: grid,
    gradeDate: startDate,
    trilhaLinguas: true,
    modoRecriacao: 'continuar',
    aulasVistas: Array.from(opts.seenLessonIds || []).map(String),
    totalAulasVistas: Array.from(opts.seenLessonIds || []).length,
    aulasPorDia: 1,
    diasDescansoPorSemana: 0,
    dataProva: null,
    dataInicio: startDate,
    semanas: weeksFrom(items, startDate),
  };
  return summarize(plan, grid);
}

// Virada do dia na grade: o que foi feito fica como histórico; o que não foi
// feito volta para a fila e o plano é refeito a partir de hoje, sempre no
// horário da matéria. Uma aula com partes já vistas continua de onde parou.
// `opts.seenLessonIds`: aulas marcadas como vistas no progresso do aluno. Quando
// vem, é a fonte da verdade do que já foi visto: uma aula só sai da fila se foi
// vista de fato, e não porque um plano antigo a dava como vista.
function rescheduleGridPlan(plan, subjects, lessons, todayArg, opts) {
  opts = opts || {};
  // Um plano que começa no futuro só é refeito a partir do seu primeiro dia.
  const today = plan.dataInicio && plan.dataInicio > todayArg ? plan.dataInicio : todayArg;
  // Grade salva no plano + o que a grade do mentor ganhou depois (ex.: revisão no Noji).
  const grid = Object.assign({}, GRADE_MENTOR, plan.gradeSemanal || {});
  if (!plan.gradeSemanal || !('revisaoDiaria' in plan.gradeSemanal)) grid.revisaoDiaria = GRADE_MENTOR.revisaoDiaria;
  const items = (plan.semanas || []).flatMap(w => w.materias || []);
  const history = items.filter(i => i.done);
  const doneItemIds = new Set(history.map(i => i.id));
  const doneWhole = new Set();
  const minutesDone = new Map();
  const partsDone = new Map();
  items.forEach(function(item) {
    if (!item.done || item.tipo !== 'estudo' || item.lesson_id == null) return;
    const key = String(item.lesson_id);
    if (!item.partes) { doneWhole.add(key); return; }
    minutesDone.set(key, (minutesDone.get(key) || 0) + (Number(item.duration_minutes) || 0));
    partsDone.set(key, (partsDone.get(key) || 0) + 1);
  });
  // Aula com todas as partes feitas conta como vista.
  items.forEach(function(item) {
    const key = String(item.lesson_id);
    if (item.partes && partsDone.get(key) >= item.partes) doneWhole.add(key);
  });
  const seenSource = opts.seenLessonIds ? Array.from(opts.seenLessonIds) : (plan.aulasVistas || []);
  const skip = new Set(seenSource.map(String));
  doneWhole.forEach(id => skip.add(id));
  const future = scheduleGrid(grid, subjects, lessons, { startDate: today, skipLessonIds: skip, minutesDone, partsDone, skipItemIds: doneItemIds });
  const kept = history;
  const firstDate = plan.dataInicio || today;
  const changes = { gradeDate: today, semanas: weeksFrom(kept.concat(future), firstDate) };
  if (opts.seenLessonIds) changes.aulasVistas = Array.from(skip);
  const updated = Object.assign({}, plan, changes);
  return summarize(updated, grid);
}

module.exports = { GRADE_MENTOR, DEFAULT_LESSON_MINUTES, buildGridPlan, rescheduleGridPlan, scheduleGrid };
