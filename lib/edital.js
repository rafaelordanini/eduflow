// Aulas vistas para o edital do CACD, sem banco nem tela.
// Contam as concluídas no progresso e as marcadas como feitas no Plano Mestre.
// Uma cópia vista conta para a aula original; aula dividida só conta na última parte.
function aulasVistas(lessons, progress, plan) {
    const original = new Map(lessons.map(l => [l.id, l.duplicate_of_id || l.id]));
    const vistas = new Set();
    const add = id => { if (original.has(id)) vistas.add(original.get(id)); };
    (progress || []).forEach(p => { if (p.completed) add(p.lesson_id); });
    ((plan && plan.semanas) || []).forEach(week => (week.materias || []).forEach(item => {
        if (item.done && item.tipo === 'estudo' && item.lesson_id != null && (!item.partes || item.parte === item.partes)) add(Number(item.lesson_id));
    }));
    return vistas;
}

function montarAulas(lessons, subjects, progress, plan) {
    const nomes = new Map((subjects || []).map(s => [s.id, s.name]));
    const vistas = aulasVistas(lessons, progress, plan);
    const aulas = {};
    lessons.forEach(l => {
        if (l.duplicate_of_id) return;
        aulas[l.id] = { titulo: l.title, materia: nomes.get(l.subject_id) || '', vista: vistas.has(l.id) };
    });
    return aulas;
}

module.exports = { montarAulas };
