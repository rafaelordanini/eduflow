const { deduplicateCurriculumLessons } = require('./lesson-deduplication');

const MACRO_PLAN_VERSION = 7;
const DEFAULT_LESSONS_PER_DAY = 2;
const MAX_LESSONS_PER_DAY = 20;
const DEFAULT_REST_DAYS_PER_WEEK = 0;
const MAX_REST_DAYS_PER_WEEK = 6;
const REVIEW_INTERVALS_DAYS = [1, 7, 30];
const PLAN_MODE_LESSONS_PER_DAY = 'aulas_por_dia';
const PLAN_MODE_EXAM_DATE = 'data_prova';

function compareLessons(a, b) {
  const orderA = Number.isFinite(Number(a.order_index)) ? Number(a.order_index) : Number.MAX_SAFE_INTEGER;
  const orderB = Number.isFinite(Number(b.order_index)) ? Number(b.order_index) : Number.MAX_SAFE_INTEGER;
  return orderA - orderB || Number(a.id) - Number(b.id);
}

function clampLessonsPerDay(value) {
  const parsed = parseInt(value, 10);
  if (!Number.isFinite(parsed)) return DEFAULT_LESSONS_PER_DAY;
  return Math.max(1, Math.min(MAX_LESSONS_PER_DAY, parsed));
}

function clampRestDaysPerWeek(value) {
  const parsed = parseInt(value, 10);
  if (!Number.isFinite(parsed)) return DEFAULT_REST_DAYS_PER_WEEK;
  return Math.max(0, Math.min(MAX_REST_DAYS_PER_WEEK, parsed));
}

function isoDate(value) {
  const match = String(value || '').match(/^\d{4}-\d{2}-\d{2}/);
  if (!match) return null;
  const candidate = match[0];
  const date = new Date(candidate + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().split('T')[0] === candidate
    ? candidate
    : null;
}

function todayIso(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
}

// O "dia de estudo" vira às 4h (São Paulo): quem estuda depois da meia-noite
// continua no dia anterior até as 4h.
const STUDY_DAY_START_HOUR = 4;
function studyDayIso(now = new Date()) {
  return todayIso(new Date(now.getTime() - STUDY_DAY_START_HOUR * 3600000));
}

function addDays(dateString, days) {
  const date = new Date(dateString + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().split('T')[0];
}

function daysBetweenInclusive(startDate, endDate) {
  const start = new Date(startDate + 'T00:00:00Z');
  const end = new Date(endDate + 'T00:00:00Z');
  return Math.floor((end - start) / 86400000) + 1;
}

function normalizeMacroPlanRequest(body, currentDate) {
  const input = body || {};
  const mode = input.modoPlanejamento;
  const startDate = isoDate(currentDate) || todayIso();
  const recreationMode = input.modoRecriacao == null ? 'continuar' : input.modoRecriacao;
  if (!['continuar', 'do_zero'].includes(recreationMode)) {
    return { error: 'Escolha continuar sem repetir aulas vistas ou recriar do zero.' };
  }

  if (mode !== PLAN_MODE_LESSONS_PER_DAY && mode !== PLAN_MODE_EXAM_DATE) {
    return { error: 'Escolha o modo aulas por dia ou data da prova.' };
  }

  if (mode === PLAN_MODE_LESSONS_PER_DAY) {
    if (input.dataProva) {
      return { error: 'No modo aulas por dia, não informe a data da prova.' };
    }
    const lessonsPerDay = parseInt(input.aulasPorDia, 10);
    const restDaysPerWeek = parseInt(input.diasDescansoPorSemana == null ? 0 : input.diasDescansoPorSemana, 10);
    if (!Number.isFinite(lessonsPerDay) || lessonsPerDay < 1 || lessonsPerDay > MAX_LESSONS_PER_DAY) {
      return { error: 'Informe entre 1 e ' + MAX_LESSONS_PER_DAY + ' aulas por dia.' };
    }
    if (!Number.isFinite(restDaysPerWeek) || restDaysPerWeek < 0 || restDaysPerWeek > MAX_REST_DAYS_PER_WEEK) {
      return { error: 'Informe entre 0 e ' + MAX_REST_DAYS_PER_WEEK + ' dias de descanso por semana.' };
    }
    return {
      value: {
        modoPlanejamento: mode,
        aulasPorDia: lessonsPerDay,
        diasDescansoPorSemana: restDaysPerWeek,
        dataProva: null,
        modoRecriacao: recreationMode,
      },
    };
  }

  if (input.aulasPorDia != null || input.diasDescansoPorSemana != null) {
    return { error: 'No modo data da prova, o ritmo diário é calculado automaticamente.' };
  }
  const examDate = isoDate(input.dataProva);
  if (!examDate || examDate !== String(input.dataProva)) {
    return { error: 'Informe uma data da prova válida.' };
  }
  if (daysBetweenInclusive(startDate, examDate) < 1) {
    return { error: 'A data da prova não pode ser anterior à data de início.' };
  }
  return {
    value: {
      modoPlanejamento: mode,
      aulasPorDia: null,
      diasDescansoPorSemana: 0,
      dataProva: examDate,
      modoRecriacao: recreationMode,
    },
  };
}

function studyDayIndexes(restDaysPerWeek) {
  const restDays = clampRestDaysPerWeek(restDaysPerWeek);
  const studyDays = 7 - restDays;
  const indexes = new Set();

  for (let slot = 0; slot < studyDays; slot += 1) {
    indexes.add(Math.floor((slot * 7) / studyDays));
  }

  return indexes;
}

function isRestDay(dayIndex, restDaysPerWeek) {
  const studyDays = studyDayIndexes(restDaysPerWeek);
  return !studyDays.has(((dayIndex % 7) + 7) % 7);
}

function nextStudyDayIndex(dayIndex, restDaysPerWeek) {
  let candidate = dayIndex;
  while (isRestDay(candidate, restDaysPerWeek)) candidate += 1;
  return candidate;
}

function buildCurriculum(subjects, lessons) {
  const subjectById = new Map();
  const lessonsBySubject = new Map();

  (subjects || []).forEach(function(subject) {
    subjectById.set(String(subject.id), subject);
    lessonsBySubject.set(String(subject.id), []);
  });

  deduplicateCurriculumLessons(lessons).forEach(function(lesson) {
    const key = String(lesson.subject_id);
    if (subjectById.has(key)) lessonsBySubject.get(key).push(lesson);
  });

  lessonsBySubject.forEach(function(subjectLessons) { subjectLessons.sort(compareLessons); });
  const activeSubjects = (subjects || []).filter(function(subject) {
    return (lessonsBySubject.get(String(subject.id)) || []).length > 0;
  });

  return { activeSubjects, subjectById, lessonsBySubject };
}

// Weighted round-robin: every subject advances at roughly the same percentage,
// while each subject's own lessons always remain in pedagogical order.
function distributeLessons(subjects, lessons) {
  const curriculum = buildCurriculum(subjects, lessons);
  const states = curriculum.activeSubjects.map(function(subject, index) {
    const subjectLessons = curriculum.lessonsBySubject.get(String(subject.id));
    return { subject, lessons: subjectLessons, nextIndex: 0, index };
  });
  const distributed = [];
  let cursor = 0;

  while (states.some(function(state) { return state.nextIndex < state.lessons.length; })) {
    const available = states.filter(function(state) { return state.nextIndex < state.lessons.length; });
    const minProgress = Math.min.apply(null, available.map(function(state) {
      return state.nextIndex / state.lessons.length;
    }));
    const tied = available.filter(function(state) {
      return Math.abs((state.nextIndex / state.lessons.length) - minProgress) < 1e-12;
    });
    tied.sort(function(a, b) {
      const distanceA = (a.index - cursor + states.length) % states.length;
      const distanceB = (b.index - cursor + states.length) % states.length;
      return distanceA - distanceB;
    });

    const selected = tied[0];
    distributed.push({ subject: selected.subject, lesson: selected.lessons[selected.nextIndex] });
    selected.nextIndex += 1;
    cursor = (selected.index + 1) % states.length;
  }

  return distributed;
}

function lessonHours(lesson) {
  const minutes = Number(lesson.duration_minutes) || 0;
  return minutes > 0 ? Math.round((minutes / 60) * 100) / 100 : null;
}

function scheduleLessonDays(distributed, lessonsPerDay, restDaysPerWeek) {
  const slots = [];
  let dayIndex = nextStudyDayIndex(0, restDaysPerWeek);
  let lessonsOnDay = 0;

  distributed.forEach(function(entry) {
    slots.push({ entry, dayIndex });
    lessonsOnDay += 1;
    if (lessonsOnDay >= lessonsPerDay) {
      dayIndex = nextStudyDayIndex(dayIndex + 1, restDaysPerWeek);
      lessonsOnDay = 0;
    }
  });

  return slots;
}

function scheduleLessonDaysByExamDate(distributed, calendarDays) {
  const totalLessons = distributed.length;
  if (!totalLessons) return [];
  if (calendarDays <= 1 || totalLessons === 1) {
    return distributed.map(function(entry) { return { entry, dayIndex: 0 }; });
  }

  return distributed.map(function(entry, sequence) {
    return {
      entry,
      dayIndex: Math.floor((sequence * (calendarDays - 1)) / (totalLessons - 1)),
    };
  });
}

// ── Trilha de línguas ───────────────────────────────────────────────
// Núcleo duro: uma matéria por dia, pesada pelo número de aulas restantes
// (todas terminam juntas) e sem repetir a mesma área em dias seguidos.
// Línguas: dias fixos da semana. Espanhol tem 3 dias até acabarem suas
// aulas gravadas; depois Espanhol e Inglês ficam com 2 dias cada, e os dias
// sem aula gravada viram prática livre. Francês: só aos sábados.
const LANGUAGE_CODES = { ingles: 'EN', espanhol: 'ES', frances: 'FR' };
const LANGUAGE_WEEK_SPANISH_FIRST = { 1: 'ES', 2: 'EN', 4: 'ES', 5: 'ES', 6: 'FR' };
const LANGUAGE_WEEK_BALANCED = { 1: 'ES', 2: 'EN', 4: 'ES', 5: 'EN', 6: 'FR' };
const LANGUAGE_NAMES = { EN: 'Inglês', ES: 'Espanhol', FR: 'Francês' };

function normalizeName(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}

function languageCode(subject) {
  return LANGUAGE_CODES[normalizeName(subject && subject.name)] || null;
}

function subjectArea(subject) {
  return /^historia/.test(normalizeName(subject && subject.name)) ? 'historia' : String(subject && subject.id);
}

function weekdayOf(startDate, dayIndex) {
  return new Date(addDays(startDate, dayIndex) + 'T00:00:00Z').getUTCDay();
}

function scheduleLanguageTrack(subjects, lessons, seenIds, startDate, lessonsPerDay, restDaysPerWeek) {
  const curriculum = buildCurriculum(subjects, lessons);
  const core = [];
  const languages = { EN: null, ES: null, FR: null };
  curriculum.activeSubjects.forEach(function(subject, index) {
    const remaining = curriculum.lessonsBySubject.get(String(subject.id))
      .filter(function(lesson) { return !seenIds.has(String(lesson.id)); });
    const code = languageCode(subject);
    if (code) languages[code] = { subject, lessons: remaining, next: 0 };
    else if (remaining.length) core.push({ subject, lessons: remaining, next: 0, index, area: subjectArea(subject) });
  });

  const coreSlots = [];
  const languageSlots = [];
  const practiceSlots = [];
  const pendingCore = function() { return core.some(function(state) { return state.next < state.lessons.length; }); };
  const pendingLanguage = function(code) { return languages[code] && languages[code].next < languages[code].lessons.length; };
  let previousArea = null;
  let dayIndex = nextStudyDayIndex(0, restDaysPerWeek);
  let guard = 0;
  const carried = [];

  while ((pendingCore() || pendingLanguage('EN') || pendingLanguage('ES') || pendingLanguage('FR')) && guard < 5000) {
    guard += 1;
    for (let slot = 0; slot < lessonsPerDay && pendingCore(); slot += 1) {
      let available = core.filter(function(state) { return state.next < state.lessons.length; });
      const otherArea = available.filter(function(state) { return state.area !== previousArea; });
      if (otherArea.length) available = otherArea;
      available.sort(function(a, b) {
        return ((a.next + 1) / a.lessons.length) - ((b.next + 1) / b.lessons.length) ||
          b.lessons.length - a.lessons.length || a.index - b.index;
      });
      const chosen = available[0];
      coreSlots.push({ entry: { subject: chosen.subject, lesson: chosen.lessons[chosen.next] }, dayIndex });
      chosen.next += 1;
      previousArea = chosen.area;
    }

    const week = pendingLanguage('ES') ? LANGUAGE_WEEK_SPANISH_FIRST : LANGUAGE_WEEK_BALANCED;
    // Um dia de língua que cai em descanso passa para o próximo dia de estudo.
    const todayCode = week[weekdayOf(startDate, dayIndex)] || null;
    let code = todayCode;
    if (!code || !pendingLanguage(code)) {
      const carriedIndex = carried.findIndex(pendingLanguage);
      if (carriedIndex !== -1) code = carried.splice(carriedIndex, 1)[0];
    }
    if (code && pendingLanguage(code)) {
      const state = languages[code];
      languageSlots.push({ entry: { subject: state.subject, lesson: state.lessons[state.next] }, dayIndex });
      state.next += 1;
    } else if (code && code !== 'FR' && languages[code] && pendingCore()) {
      practiceSlots.push({ code, subject: languages[code].subject, dayIndex });
    }
    const nextDay = nextStudyDayIndex(dayIndex + 1, restDaysPerWeek);
    for (let skipped = dayIndex + 1; skipped < nextDay; skipped += 1) {
      const skippedWeek = pendingLanguage('ES') ? LANGUAGE_WEEK_SPANISH_FIRST : LANGUAGE_WEEK_BALANCED;
      const skippedCode = skippedWeek[weekdayOf(startDate, skipped)];
      if (skippedCode && carried.indexOf(skippedCode) === -1) carried.push(skippedCode);
    }
    dayIndex = nextDay;
  }

  return { coreSlots, languageSlots, practiceSlots };
}

function buildCompleteMacroPlan(subjects, lessons, options) {
  const config = options || {};
  const mode = config.modoPlanejamento === PLAN_MODE_EXAM_DATE
    ? PLAN_MODE_EXAM_DATE
    : PLAN_MODE_LESSONS_PER_DAY;
  const startDate = isoDate(config.dataInicio) || todayIso();
  const examDate = mode === PLAN_MODE_EXAM_DATE ? isoDate(config.dataProva) : null;
  const doneByLessonId = config.doneByLessonId instanceof Map ? config.doneByLessonId : new Map();
  const doneByItemId = config.doneByItemId instanceof Map ? config.doneByItemId : new Map();
  const entireCurriculum = distributeLessons(subjects, lessons);
  // Keep a snapshot: later completion marks must not change the schedule on GET.
  const seenIds = config.modoRecriacao === 'continuar'
    ? new Set(Array.isArray(config.aulasVistas)
      ? config.aulasVistas.map(String)
      : entireCurriculum.filter(entry => doneByLessonId.get(String(entry.lesson.id))).map(entry => String(entry.lesson.id)))
    : new Set();
  const seenLessons = entireCurriculum.filter(entry => seenIds.has(String(entry.lesson.id)));
  const distributed = entireCurriculum.filter(entry => !seenIds.has(String(entry.lesson.id)));
  let lessonsPerDay;
  let restDaysPerWeek;
  let lessonSlots;

  if (mode === PLAN_MODE_EXAM_DATE) {
    const calendarDays = examDate ? daysBetweenInclusive(startDate, examDate) : 0;
    if (calendarDays < 1) {
      throw new RangeError('A data da prova deve ser igual ou posterior à data de início.');
    }
    lessonsPerDay = distributed.length ? Math.max(1, Math.ceil(distributed.length / calendarDays)) : 1;
    restDaysPerWeek = 0;
    lessonSlots = scheduleLessonDaysByExamDate(distributed, calendarDays);
  } else {
    lessonsPerDay = clampLessonsPerDay(config.aulasPorDia);
    restDaysPerWeek = clampRestDaysPerWeek(config.diasDescansoPorSemana);
    lessonSlots = scheduleLessonDays(distributed, lessonsPerDay, restDaysPerWeek);
  }
  const languageTrack = Boolean(config.trilhaLinguas) && mode === PLAN_MODE_LESSONS_PER_DAY;
  let languageSlots = [];
  let practiceSlots = [];
  if (languageTrack) {
    const track = scheduleLanguageTrack(subjects, lessons, seenIds, startDate, lessonsPerDay, restDaysPerWeek);
    lessonSlots = track.coreSlots;
    languageSlots = track.languageSlots;
    practiceSlots = track.practiceSlots;
  }
  const scheduledItems = [];

  lessonSlots.concat(languageSlots).forEach(function(slot, sequence) {
    const entry = slot.entry;
    const itemId = 'lesson-' + entry.lesson.id;
    const hours = lessonHours(entry.lesson);
    scheduledItems.push({
      dayIndex: slot.dayIndex,
      sequence,
      item: {
        id: itemId,
        nome: entry.subject.name,
        topico: entry.lesson.title,
        tipo: 'estudo',
        done: Boolean(doneByItemId.get(itemId) || doneByLessonId.get(String(entry.lesson.id))),
        subject_id: entry.subject.id,
        lesson_id: entry.lesson.id,
        lesson_title: entry.lesson.title,
        lesson_order: entry.lesson.order_index,
        data: addDays(startDate, slot.dayIndex),
        dia: slot.dayIndex + 1,
        duration_minutes: Number(entry.lesson.duration_minutes) || 0,
        atividades: [{
          tipo: 'aula',
          descricao: 'Assistir à aula "' + entry.lesson.title + '"',
          horas: hours,
        }],
        leituras: '',
      },
    });
  });

  // Seen lessons have review anchors, but no video study tasks or lesson slots.
  // Spread their new review cycles at the selected pace, independently of new lessons.
  const seenForReviews = languageTrack
    ? seenLessons.filter(function(entry) { return !languageCode(entry.subject); })
    : seenLessons;
  const seenReviewSources = scheduleLessonDays(seenForReviews, lessonsPerDay, restDaysPerWeek)
    .map((slot, index) => ({
      dayIndex: slot.dayIndex,
      sequence: lessonSlots.length + languageSlots.length + index,
      item: {
        id: 'lesson-' + slot.entry.lesson.id,
        nome: slot.entry.subject.name,
        subject_id: slot.entry.subject.id,
        lesson_id: slot.entry.lesson.id,
        lesson_title: slot.entry.lesson.title,
        lesson_order: slot.entry.lesson.order_index,
      },
    }));
  const studyItems = scheduledItems
    .filter(function(scheduled) { return !languageTrack || !languageCode({ name: scheduled.item.nome }); })
    .concat(seenReviewSources);
  studyItems.forEach(function(source) {
    REVIEW_INTERVALS_DAYS.forEach(function(interval, intervalIndex) {
      const reviewDayIndex = nextStudyDayIndex(source.dayIndex + interval, restDaysPerWeek);
      const reviewId = 'review-' + source.item.lesson_id + '-d' + interval;
      scheduledItems.push({
        dayIndex: reviewDayIndex,
        sequence: lessonSlots.length + (source.sequence * REVIEW_INTERVALS_DAYS.length) + intervalIndex,
        item: {
          id: reviewId,
          nome: source.item.nome,
          topico: 'Revisão espaçada (D+' + interval + '): ' + source.item.lesson_title,
          tipo: 'revisao',
          done: Boolean(doneByItemId.get(reviewId)),
          subject_id: source.item.subject_id,
          lesson_id: source.item.lesson_id,
          lesson_title: source.item.lesson_title,
          lesson_order: source.item.lesson_order,
          review_of_id: source.item.id,
          review_interval_days: interval,
          data: addDays(startDate, reviewDayIndex),
          dia: reviewDayIndex + 1,
          duration_minutes: 30,
          atividades: [{
            tipo: 'revisao',
            descricao: 'Revisar a aula "' + source.item.lesson_title + '" após ' + interval + ' dia' + (interval === 1 ? '' : 's'),
            horas: 0.5,
          }],
          leituras: '',
        },
      });
    });
  });

  practiceSlots.forEach(function(slot, index) {
    const practiceId = 'practice-' + slot.code + '-' + addDays(startDate, slot.dayIndex);
    scheduledItems.push({
      dayIndex: slot.dayIndex,
      sequence: 1e9 + index,
      item: {
        id: practiceId,
        nome: slot.subject.name,
        topico: 'Prática de ' + LANGUAGE_NAMES[slot.code] + ': leitura, áudio ou exercícios (30 min)',
        tipo: 'revisao',
        pratica: true,
        done: Boolean(doneByItemId.get(practiceId)),
        subject_id: slot.subject.id,
        lesson_id: null,
        lesson_title: null,
        lesson_order: null,
        review_of_id: null,
        review_interval_days: null,
        data: addDays(startDate, slot.dayIndex),
        dia: slot.dayIndex + 1,
        duration_minutes: 30,
        atividades: [{ tipo: 'pratica', descricao: 'Praticar ' + LANGUAGE_NAMES[slot.code] + ' por 30 minutos', horas: 0.5 }],
        leituras: '',
      },
    });
  });

  scheduledItems.sort(function(a, b) {
    return a.dayIndex - b.dayIndex ||
      (a.item.tipo === b.item.tipo ? 0 : (a.item.tipo === 'estudo' ? -1 : 1)) ||
      a.sequence - b.sequence;
  });

  const allLessonSlots = lessonSlots.concat(languageSlots);
  const totalLessons = allLessonSlots.length;
  const totalStudyDays = totalLessons
    ? new Set(allLessonSlots.map(function(slot) { return slot.dayIndex; })).size
    : 0;
  const lastLessonDayIndex = totalLessons
    ? Math.max.apply(null, allLessonSlots.map(function(slot) { return slot.dayIndex; }))
    : 0;
  const lastPlanDayIndex = scheduledItems.length
    ? scheduledItems[scheduledItems.length - 1].dayIndex
    : 0;
  const totalLessonCalendarDays = totalLessons ? lastLessonDayIndex + 1 : 0;
  const totalPlanDays = scheduledItems.length ? lastPlanDayIndex + 1 : 0;
  const totalWeeks = totalPlanDays ? Math.ceil(totalPlanDays / 7) : 0;
  const weeks = [];

  for (let weekIndex = 0; weekIndex < totalWeeks; weekIndex += 1) {
    const firstDayIndex = weekIndex * 7;
    const finalDayIndex = Math.min(((weekIndex + 1) * 7) - 1, lastPlanDayIndex);
    const restDates = [];
    for (let dayIndex = firstDayIndex; dayIndex <= finalDayIndex; dayIndex += 1) {
      if (isRestDay(dayIndex, restDaysPerWeek)) restDates.push(addDays(startDate, dayIndex));
    }
    weeks.push({
      semana: weekIndex + 1,
      dataInicio: addDays(startDate, firstDayIndex),
      dataFim: addDays(startDate, finalDayIndex),
      datasDescanso: restDates,
      materias: [],
    });
  }

  scheduledItems.forEach(function(scheduled) {
    weeks[Math.floor(scheduled.dayIndex / 7)].materias.push(scheduled.item);
  });

  const totalLessonMinutes = allLessonSlots.reduce(function(total, slot) {
    return total + (Number(slot.entry.lesson.duration_minutes) || 0);
  }, 0);
  const totalReviews = studyItems.length * REVIEW_INTERVALS_DAYS.length + practiceSlots.length;
  const totalReviewMinutes = totalReviews * 30;
  const examDateLabel = examDate ? examDate.split('-').reverse().join('/') : null;

  return {
    macro_plan_version: MACRO_PLAN_VERSION,
    modoPlanejamento: mode,
    trilhaLinguas: languageTrack,
    modoRecriacao: config.modoRecriacao || null,
    aulasVistas: seenLessons.map(entry => String(entry.lesson.id)),
    totalAulasVistas: seenLessons.length,
    aulasPorDia: lessonsPerDay,
    diasDescansoPorSemana: restDaysPerWeek,
    dataProva: examDate,
    totalAulas: totalLessons,
    totalRevisoes: totalReviews,
    totalDiasEstudo: totalStudyDays,
    totalDiasAulas: totalLessonCalendarDays,
    totalDias: totalPlanDays,
    totalSemanas: totalWeeks,
    totalHoras: Math.round(((totalLessonMinutes + totalReviewMinutes) / 60) * 10) / 10,
    dataInicio: startDate,
    dataFimAulas: totalLessons ? addDays(startDate, lastLessonDayIndex) : startDate,
    dataFim: scheduledItems.length ? addDays(startDate, lastPlanDayIndex) : startDate,
    resumo: (totalLessons
      ? (mode === PLAN_MODE_EXAM_DATE
        ? 'Todas as ' + totalLessons + ' aulas foram distribuídas até a prova em ' + examDateLabel + ', com até ' + lessonsPerDay + ' aula' + (lessonsPerDay === 1 ? '' : 's') + ' por dia e revisões em D+1, D+7 e D+30.'
        : 'Todas as ' + totalLessons + ' aulas foram distribuídas com até ' + lessonsPerDay + ' aula' + (lessonsPerDay === 1 ? '' : 's') + ' por dia, ' + restDaysPerWeek + ' dia' + (restDaysPerWeek === 1 ? '' : 's') + ' de descanso por semana e revisões em D+1, D+7 e D+30.')
      : (seenLessons.length ? 'Todas as aulas já foram vistas; o plano contém somente revisões.' : 'Nenhuma aula cadastrada foi encontrada para montar o Plano Mestre.')) +
      (languageTrack && totalLessons ? ' Línguas em dias fixos: Espanhol 3 vezes por semana até acabarem as aulas gravadas, Inglês às terças (depois também às sextas) e Francês aos sábados; o núcleo duro não repete a mesma área em dias seguidos.' : '') +
      (seenLessons.length && totalLessons ? ' As ' + seenLessons.length + ' aulas já vistas entram apenas em novos ciclos de revisão, sem repetir os vídeos.' : ''),
    semanas: weeks,
  };
}


function shiftIsoDate(value, deltaDays) {
  const date = isoDate(value);
  return date ? addDays(date, deltaDays) : value;
}

function flattenPlanItemsWithWeek(plan) {
  const rows = [];
  (plan && plan.semanas || []).forEach(function(week, weekIndex) {
    (week.materias || []).forEach(function(item, itemIndex) {
      rows.push({ week, weekIndex, item, itemIndex });
    });
  });
  return rows;
}

function getSequentialStudyDate(plan, requestedDate) {
  const targetDate = isoDate(requestedDate) || todayIso();
  const pendingStudy = flattenPlanItemsWithWeek(plan)
    .map(function(row) { return row.item; })
    .filter(function(item) { return item && item.tipo === 'estudo' && !item.done && isoDate(item.data); })
    .sort(function(a, b) {
      return String(a.data).localeCompare(String(b.data)) || Number(a.dia || 0) - Number(b.dia || 0);
    });
  if (pendingStudy.length && pendingStudy[0].data <= targetDate) return pendingStudy[0].data;
  return targetDate;
}

function rescheduleMacroPlanFromPendingStudy(plan, requestedDate) {
  const targetDate = isoDate(requestedDate) || todayIso();
  const sourceDate = getSequentialStudyDate(plan, targetDate);
  if (!plan || sourceDate === targetDate) return plan;

  const deltaDays = Math.round((new Date(targetDate + 'T00:00:00Z') - new Date(sourceDate + 'T00:00:00Z')) / 86400000);
  if (!deltaDays) return plan;

  const updated = JSON.parse(JSON.stringify(plan));
  updated.dataInicio = shiftIsoDate(updated.dataInicio, deltaDays);
  updated.dataFimAulas = shiftIsoDate(updated.dataFimAulas, deltaDays);
  updated.dataFim = shiftIsoDate(updated.dataFim, deltaDays);
  updated.dataProva = shiftIsoDate(updated.dataProva, deltaDays);
  (updated.semanas || []).forEach(function(week) {
    week.dataInicio = shiftIsoDate(week.dataInicio, deltaDays);
    week.dataFim = shiftIsoDate(week.dataFim, deltaDays);
    week.datasDescanso = (week.datasDescanso || []).map(function(date) { return shiftIsoDate(date, deltaDays); });
    (week.materias || []).forEach(function(item) {
      item.data = shiftIsoDate(item.data, deltaDays);
    });
  });
  return updated;
}

// Moves the remaining calendar one day forward without changing anything the
// student has already completed today. This is intentionally different from
// rescheduleMacroPlanFromPendingStudy: it brings tomorrow's work into today
// and pulls every later study/review/rest date along with it.
function advanceMacroPlanDay(plan, requestedDate, recordAdvance) {
  const targetDate = isoDate(requestedDate) || todayIso();
  if (!plan) return plan;

  const updated = JSON.parse(JSON.stringify(plan));
  function advanceFutureDate(value) {
    const date = isoDate(value);
    return date && date > targetDate ? addDays(date, -1) : value;
  }

  updated.dataFimAulas = advanceFutureDate(updated.dataFimAulas);
  updated.dataFim = advanceFutureDate(updated.dataFim);
  (updated.semanas || []).forEach(function(week) {
    week.dataInicio = advanceFutureDate(week.dataInicio);
    week.dataFim = advanceFutureDate(week.dataFim);
    week.datasDescanso = (week.datasDescanso || []).map(advanceFutureDate);
    (week.materias || []).forEach(function(item) {
      item.data = advanceFutureDate(item.data);
    });
  });
  if (recordAdvance !== false) {
    updated.calendarAdvanceDates = (updated.calendarAdvanceDates || []).concat(targetDate);
  }
  return updated;
}

function applyRecordedCalendarAdvances(plan, advanceDates) {
  return (advanceDates || []).reduce(function(updated, date) {
    return advanceMacroPlanDay(updated, date, false);
  }, plan);
}

function allPlanItems(plan) {
  return (plan && plan.semanas || []).flatMap(function(week) { return week.materias || []; });
}

function mergeDoneMap(target, source) {
  if (!(source instanceof Map)) return;
  source.forEach(function(done, key) {
    if (done) target.set(String(key), true);
  });
}


// ── Virada diária (rollover) ───────────────────────────────────────
// Às 4h, o que ficou por fazer nos dias anteriores passa para hoje, antes
// do que estava previsto. Cada dia mantém o seu teto (a quantidade de itens
// de cada tipo que já estava prevista nele); o que não couber empurra o
// resto do Plano Mestre para a frente. Itens feitos nunca mudam de data.
// O resultado fica gravado em plan.rolloverDates (id -> data), que o reparo
// do plano reaplica depois de reconstruir o calendário.
const ROLLOVER_REVIEW_FALLBACK = 3;

function rolloverCategory(item) {
  if (item.tipo === 'estudo') {
    const code = languageCode({ name: item.nome });
    return code ? 'lang:' + code : 'core';
  }
  if (item.pratica) {
    const match = String(item.id || '').match(/^practice-([A-Z]{2})-/);
    return 'lang:' + (match ? match[1] : languageCode({ name: item.nome }) || 'XX');
  }
  return 'review';
}

function dayIndexOf(plan, date) {
  return Math.round((new Date(date + 'T00:00:00Z') - new Date(plan.dataInicio + 'T00:00:00Z')) / 86400000);
}

function rebucketPlanWeeks(plan) {
  const restDays = plan.diasDescansoPorSemana;
  const ordered = allPlanItems(plan).map(function(item, order) { return { item, order }; });
  // Ordem canônica (não depende da ordem anterior), para que o reparo do
  // plano chegue sempre ao mesmo resultado.
  const rank = function(item) {
    const category = rolloverCategory(item);
    return category === 'core' ? 0 : category.indexOf('lang:') === 0 && item.tipo === 'estudo' ? 1 : category === 'review' ? 2 : 3;
  };
  ordered.sort(function(a, b) {
    return String(a.item.data).localeCompare(String(b.item.data)) ||
      rank(a.item) - rank(b.item) ||
      (Number(a.item.review_interval_days) || 0) - (Number(b.item.review_interval_days) || 0) ||
      String(a.item.id).localeCompare(String(b.item.id));
  });
  if (!ordered.length) return plan;
  const lastDayIndex = Math.max(0, dayIndexOf(plan, ordered[ordered.length - 1].item.data));
  const weeks = [];
  for (let weekIndex = 0; weekIndex * 7 <= lastDayIndex; weekIndex += 1) {
    const first = weekIndex * 7;
    const last = Math.min(first + 6, lastDayIndex);
    const restDates = [];
    for (let d = first; d <= last; d += 1) if (isRestDay(d, restDays)) restDates.push(addDays(plan.dataInicio, d));
    weeks.push({ semana: weekIndex + 1, dataInicio: addDays(plan.dataInicio, first), dataFim: addDays(plan.dataInicio, last), datasDescanso: restDates, materias: [] });
  }
  ordered.forEach(function(row) {
    const dayIndex = Math.max(0, dayIndexOf(plan, row.item.data));
    row.item.dia = dayIndex + 1;
    weeks[Math.floor(dayIndex / 7)].materias.push(row.item);
  });
  const studyDates = ordered.filter(function(row) { return row.item.tipo === 'estudo'; }).map(function(row) { return row.item.data; });
  plan.semanas = weeks;
  plan.totalSemanas = weeks.length;
  plan.totalDias = lastDayIndex + 1;
  plan.dataFim = addDays(plan.dataInicio, lastDayIndex);
  if (studyDates.length) {
    const lastStudy = studyDates.reduce(function(a, b) { return a > b ? a : b; });
    plan.dataFimAulas = lastStudy;
    plan.totalDiasAulas = dayIndexOf(plan, lastStudy) + 1;
    plan.totalDiasEstudo = new Set(studyDates).size;
  }
  return plan;
}

function applyRolloverDates(plan, rolloverDates) {
  const map = rolloverDates || {};
  if (!plan || !Object.keys(map).length) return plan;
  const updated = JSON.parse(JSON.stringify(plan));
  allPlanItems(updated).forEach(function(item) {
    if (Object.prototype.hasOwnProperty.call(map, item.id) && isoDate(map[item.id])) item.data = map[item.id];
  });
  return rebucketPlanWeeks(updated);
}

// Datas depois do fim do plano: repete o padrão da última semana, para
// que as línguas continuem nos mesmos dias da semana.
function makeCapacity(plan, items, today) {
  const caps = new Map();
  const lastDate = new Map();
  items.forEach(function(item) {
    if (item.done || !item.data || item.data < today) return;
    const category = rolloverCategory(item);
    const key = item.data + '|' + category;
    caps.set(key, (caps.get(key) || 0) + 1);
    if (!lastDate.has(category) || item.data > lastDate.get(category)) lastDate.set(category, item.data);
  });
  const lessonsPerDay = Math.max(1, parseInt(plan.aulasPorDia, 10) || 1);
  return function cap(date, category) {
    const last = lastDate.get(category) || today;
    if (date <= last) return caps.get(date + '|' + category) || 0;
    let weekTotal = 0;
    for (let back = 0; back < 7; back += 1) weekTotal += caps.get(addDays(last, -back) + '|' + category) || 0;
    if (weekTotal > 0) {
      let source = addDays(date, -7);
      while (source > last) source = addDays(source, -7);
      return caps.get(source + '|' + category) || 0;
    }
    if (isRestDay(dayIndexOf(plan, date), plan.diasDescansoPorSemana)) return 0;
    return category === 'core' ? lessonsPerDay : category === 'review' ? ROLLOVER_REVIEW_FALLBACK : 1;
  };
}

function computeDailyRollover(plan, today) {
  if (!plan || !isoDate(today) || !isoDate(plan.dataInicio)) return null;
  const items = allPlanItems(plan);
  const order = new Map(items.map(function(item, index) { return [item.id, index]; }));
  const byOrder = function(a, b) {
    return String(a.data).localeCompare(String(b.data)) || order.get(a.id) - order.get(b.id);
  };
  const pending = items.filter(function(item) { return !item.done && item.data && item.data < today; }).sort(byOrder);
  if (!pending.length) return { placements: {}, pendingIds: [] };

  const cap = makeCapacity(plan, items, today);
  const restDays = plan.diasDescansoPorSemana;
  const todayIsRest = isRestDay(dayIndexOf(plan, today), restDays);
  const placements = {};
  const undone = items.filter(function(item) { return !item.done && item.data; }).sort(byOrder);
  const GUARD_DAYS = 3000;

  function pack(queue, category, firstDate, usedOnFirst) {
    let date = firstDate;
    let used = usedOnFirst || 0;
    let index = 0;
    let guard = 0;
    while (index < queue.length && guard < GUARD_DAYS) {
      const free = cap(date, category) - used;
      for (let k = 0; k < free && index < queue.length; k += 1) placements[queue[index++].id] = date;
      date = addDays(date, 1);
      used = 0;
      guard += 1;
    }
  }

  // Núcleo duro: fila única na ordem do plano, pendências primeiro.
  pack(undone.filter(function(item) { return rolloverCategory(item) === 'core'; }), 'core', today, 0);

  // Línguas: a pendência entra hoje (no máximo o teto de línguas de hoje,
  // ou 1 se hoje não tinha língua); cada língua segue nos seus próprios dias.
  const langItems = undone.filter(function(item) { return rolloverCategory(item).indexOf('lang:') === 0; });
  const codes = Array.from(new Set(langItems.map(rolloverCategory)));
  let todayLangCap = codes.reduce(function(total, category) { return total + cap(today, category); }, 0);
  const pendingLang = langItems.filter(function(item) { return item.data < today; });
  if (!todayLangCap && pendingLang.length && !todayIsRest) todayLangCap = 1;
  const placedToday = new Set();
  pendingLang.concat(langItems.filter(function(item) { return item.data === today; }))
    .slice(0, todayLangCap)
    .forEach(function(item) { placements[item.id] = today; placedToday.add(item.id); });
  codes.forEach(function(category) {
    const queue = langItems.filter(function(item) { return rolloverCategory(item) === category && !placedToday.has(item.id); });
    pack(queue, category, addDays(today, 1), 0);
  });

  // Revisões: mesma ideia, mas nenhuma revisão fica antes do intervalo
  // contado a partir da nova data da aula.
  const studyDate = new Map();
  items.forEach(function(item) {
    if (item.tipo === 'estudo') studyDate.set(item.id, placements[item.id] || item.data);
  });
  const reviews = undone.filter(function(item) { return rolloverCategory(item) === 'review'; });
  const earliest = new Map(reviews.map(function(item) {
    const source = item.review_of_id && studyDate.get(item.review_of_id);
    const interval = Number(item.review_interval_days) || 0;
    let date = source && interval ? addDays(source, interval) : item.data;
    while (isRestDay(dayIndexOf(plan, date), restDays)) date = addDays(date, 1);
    return [item.id, date];
  }));
  let waiting = reviews.slice();
  let date = today;
  let guard = 0;
  while (waiting.length && guard < GUARD_DAYS) {
    let free = cap(date, 'review');
    // Uma revisão que só agora ficou liberada, num dia sem teto, entra mesmo assim.
    if (!free && waiting.some(function(item) { return earliest.get(item.id) === date; }) &&
        !isRestDay(dayIndexOf(plan, date), restDays)) free = 1;
    const next = [];
    waiting.forEach(function(item) {
      if (free > 0 && earliest.get(item.id) <= date) { placements[item.id] = date; free -= 1; }
      else next.push(item);
    });
    waiting = next;
    date = addDays(date, 1);
    guard += 1;
  }

  Object.keys(placements).forEach(function(id) {
    const item = items.find(function(candidate) { return candidate.id === id; });
    if (item && item.data === placements[id]) delete placements[id];
  });
  return { placements, pendingIds: pending.map(function(item) { return item.id; }) };
}

// Aplica a virada do dia de estudo `today` e registra no plano.
function applyDailyRollover(plan, today) {
  if (!plan) return plan;
  const result = computeDailyRollover(plan, today);
  const updated = JSON.parse(JSON.stringify(plan));
  updated.rolloverDate = today;
  if (!result) return updated;
  updated.rolloverPendentes = result.pendingIds;
  if (!Object.keys(result.placements).length) return updated;
  updated.rolloverDates = Object.assign({}, updated.rolloverDates || {}, result.placements);
  const applied = applyRolloverDates(updated, result.placements);
  return applied;
}

function repairMacroPlan(plan, subjects, lessons, options) {
  const doneByLessonId = new Map();
  const doneByItemId = new Map();

  allPlanItems(plan).forEach(function(item) {
    if (!item.done) return;
    if (item.id) doneByItemId.set(String(item.id), true);
    if (item.tipo === 'estudo' && item.lesson_id != null) {
      doneByLessonId.set(String(item.lesson_id), true);
    }

    if (item.tipo === 'revisao' && item.lesson_id != null) {
      const intervalMatch = String(item.id || '').match(/-d(\d+)$/);
      const interval = Number(item.review_interval_days || intervalMatch && intervalMatch[1]);
      if (REVIEW_INTERVALS_DAYS.includes(interval)) {
        doneByItemId.set('review-' + item.lesson_id + '-d' + interval, true);
      }
    }
  });

  if (options) {
    mergeDoneMap(doneByLessonId, options.doneByLessonId);
    mergeDoneMap(doneByItemId, options.doneByItemId);
  }

  const firstWeek = plan && plan.semanas && plan.semanas[0];
  const requestedMode = plan && plan.modoPlanejamento === PLAN_MODE_EXAM_DATE
    ? PLAN_MODE_EXAM_DATE
    : PLAN_MODE_LESSONS_PER_DAY;
  const startDate = plan && plan.dataInicio || firstWeek && firstWeek.dataInicio;
  const examDate = plan && plan.dataProva || options && options.dataProva;
  const repairMode = requestedMode === PLAN_MODE_EXAM_DATE && isoDate(examDate) &&
    daysBetweenInclusive(isoDate(startDate) || todayIso(), isoDate(examDate)) >= 1
    ? PLAN_MODE_EXAM_DATE
    : PLAN_MODE_LESSONS_PER_DAY;
  const repaired = buildCompleteMacroPlan(subjects, lessons, {
    modoPlanejamento: repairMode,
    aulasPorDia: plan && plan.aulasPorDia,
    diasDescansoPorSemana: plan && plan.diasDescansoPorSemana,
    dataInicio: startDate,
    dataProva: repairMode === PLAN_MODE_EXAM_DATE ? examDate : null,
    doneByLessonId,
    doneByItemId,
    modoRecriacao: plan && plan.modoRecriacao,
    aulasVistas: plan && plan.aulasVistas,
    trilhaLinguas: Boolean(plan && plan.trilhaLinguas),
  });
  repaired.calendarAdvanceDates = (plan && plan.calendarAdvanceDates || []).slice();
  const advanced = applyRecordedCalendarAdvances(repaired, repaired.calendarAdvanceDates);
  return withRolloverFields(applyRolloverDates(advanced, plan && plan.rolloverDates), plan);
}

const ROLLOVER_FIELDS = ['rolloverDiario', 'rolloverDate', 'rolloverDates', 'rolloverPendentes'];
function withRolloverFields(target, source) {
  ROLLOVER_FIELDS.forEach(function(field) {
    if (source && source[field] !== undefined) target[field] = JSON.parse(JSON.stringify(source[field]));
  });
  return target;
}

function itemSignature(item) {
  return JSON.stringify([
    item.id,
    item.nome,
    item.topico,
    item.tipo,
    item.subject_id,
    item.lesson_id,
    item.lesson_title,
    item.lesson_order,
    item.review_of_id || null,
    item.review_interval_days || null,
    item.data,
    item.dia,
    item.duration_minutes,
  ]);
}

function planNeedsRepair(plan, subjects, lessons) {
  if (!plan || plan.macro_plan_version !== MACRO_PLAN_VERSION) return true;
  if (!isoDate(plan.dataInicio)) return true;

  const mode = plan.modoPlanejamento;
  if (mode !== PLAN_MODE_LESSONS_PER_DAY && mode !== PLAN_MODE_EXAM_DATE) return true;

  const lessonsPerDay = parseInt(plan.aulasPorDia, 10);
  const restDaysPerWeek = parseInt(plan.diasDescansoPorSemana, 10);
  if (!Number.isFinite(lessonsPerDay) || lessonsPerDay < 1) return true;
  if (mode === PLAN_MODE_LESSONS_PER_DAY && lessonsPerDay > MAX_LESSONS_PER_DAY) return true;
  if (!Number.isFinite(restDaysPerWeek) || restDaysPerWeek < 0 || restDaysPerWeek > MAX_REST_DAYS_PER_WEEK) return true;
  if (mode === PLAN_MODE_EXAM_DATE && (!isoDate(plan.dataProva) ||
      daysBetweenInclusive(plan.dataInicio, plan.dataProva) < 1 ||
      plan.diasDescansoPorSemana !== 0)) return true;
  if (mode === PLAN_MODE_LESSONS_PER_DAY && plan.dataProva != null) return true;

  let expected = buildCompleteMacroPlan(subjects, lessons, {
    modoPlanejamento: mode,
    aulasPorDia: lessonsPerDay,
    diasDescansoPorSemana: restDaysPerWeek,
    dataInicio: plan.dataInicio,
    dataProva: plan.dataProva,
    modoRecriacao: plan.modoRecriacao,
    aulasVistas: plan.aulasVistas,
    trilhaLinguas: Boolean(plan.trilhaLinguas),
  });
  expected = applyRecordedCalendarAdvances(expected, plan.calendarAdvanceDates);
  expected = applyRolloverDates(expected, plan.rolloverDates);
  const scalarFields = [
    'modoPlanejamento', 'aulasPorDia', 'diasDescansoPorSemana', 'dataProva',
    'totalAulas', 'totalAulasVistas', 'totalRevisoes', 'totalDiasEstudo', 'totalDiasAulas',
    'totalDias', 'totalSemanas', 'dataFimAulas', 'dataFim',
  ];
  if (scalarFields.some(function(field) { return plan[field] !== expected[field]; })) return true;
  if (Boolean(plan.trilhaLinguas) !== Boolean(expected.trilhaLinguas)) return true;
  if (!Array.isArray(plan.semanas) || plan.semanas.length !== expected.semanas.length) return true;

  for (let weekIndex = 0; weekIndex < expected.semanas.length; weekIndex += 1) {
    const actualWeek = plan.semanas[weekIndex];
    const expectedWeek = expected.semanas[weekIndex];
    if (actualWeek.semana !== expectedWeek.semana ||
        actualWeek.dataInicio !== expectedWeek.dataInicio ||
        actualWeek.dataFim !== expectedWeek.dataFim ||
        JSON.stringify(actualWeek.datasDescanso || []) !== JSON.stringify(expectedWeek.datasDescanso)) return true;

    const actualItems = actualWeek.materias || [];
    const expectedItems = expectedWeek.materias;
    if (actualItems.length !== expectedItems.length) return true;
    for (let itemIndex = 0; itemIndex < expectedItems.length; itemIndex += 1) {
      if (itemSignature(actualItems[itemIndex]) !== itemSignature(expectedItems[itemIndex])) return true;
      if (typeof actualItems[itemIndex].done !== 'boolean') return true;
    }
  }

  return false;
}

module.exports = {
  DEFAULT_LESSONS_PER_DAY,
  DEFAULT_REST_DAYS_PER_WEEK,
  MACRO_PLAN_VERSION,
  MAX_LESSONS_PER_DAY,
  MAX_REST_DAYS_PER_WEEK,
  PLAN_MODE_EXAM_DATE,
  PLAN_MODE_LESSONS_PER_DAY,
  REVIEW_INTERVALS_DAYS,
  addDays,
  advanceMacroPlanDay,
  applyDailyRollover,
  applyRolloverDates,
  computeDailyRollover,
  buildCompleteMacroPlan,
  buildCurriculum,
  distributeLessons,
  getSequentialStudyDate,
  isRestDay,
  languageCode,
  normalizeMacroPlanRequest,
  planNeedsRepair,
  repairMacroPlan,
  rescheduleMacroPlanFromPendingStudy,
  studyDayIso,
  todayIso,
};
