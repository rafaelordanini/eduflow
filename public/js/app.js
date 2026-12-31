/* ============================================================
   API CLIENT
   ============================================================ */
var _store = window['local' + 'Storage'];
var API = {
    getToken: function() { try { return _store.getItem('eduflow_token'); } catch(e) { return null; } },
    setToken: function(t) { try { _store.setItem('eduflow_token', t); } catch(e) { /* noop */ } },
    clearToken: function() { try { _store.removeItem('eduflow_token'); } catch(e) { /* noop */ } },

    request: function(method, url, body) {
        var headers = { 'Content-Type': 'application/json' };
        var token = this.getToken();
        if (token) headers['Authorization'] = 'Bearer ' + token;
        var opts = { method: method, headers: headers };
        if (body) opts.body = JSON.stringify(body);
        return fetch(url, opts).then(function(res) {
            var contentType = res.headers.get('content-type') || '';
            if (contentType.indexOf('application/json') === -1) {
                return res.text().then(function(text) {
                    throw new Error(res.ok ? text : 'Erro do servidor (HTTP ' + res.status + '): ' + (text || '').substring(0, 120));
                });
            }
            return res.json().then(function(data) {
                if (!res.ok) throw new Error(data.error || 'Erro na requisição');
                return data;
            });
        });
    },

    login: function(username, password) { return this.request('POST', '/api/auth', { action: 'login', username: username, password: password }); },
    getMe: function() { return this.request('GET', '/api/auth'); },

    getUsers: function() { return this.request('GET', '/api/users'); },
    createUser: function(data) { return this.request('POST', '/api/users', data); },
    updateUser: function(id, data) { return this.request('PUT', '/api/users?id=' + id, data); },
    deleteUser: function(id) { return this.request('DELETE', '/api/users?id=' + id); },

    getSubjects: function() { return this.request('GET', '/api/subjects'); },
    createSubject: function(data) { return this.request('POST', '/api/subjects', data); },
    updateSubject: function(id, data) { return this.request('PUT', '/api/subjects?id=' + id, data); },
    deleteSubject: function(id) { return this.request('DELETE', '/api/subjects?id=' + id); },

    getLessons: function(subjectId) { return this.request('GET', '/api/lessons?subjectId=' + subjectId); },
    createLesson: function(data) { return this.request('POST', '/api/lessons', data); },
    updateLesson: function(id, data) { return this.request('PUT', '/api/lessons?id=' + id, data); },
    deleteLesson: function(id) { return this.request('DELETE', '/api/lessons?id=' + id); },
    reorderLesson: function(lessonId, direction) { return this.request('PUT', '/api/lessons', { lessonId: lessonId, direction: direction }); },
    moveLesson: function(lessonId, position) { return this.request('PUT', '/api/lessons', { lessonId: lessonId, position: position }); },

    getProgress: function(lessonId) { return this.request('GET', '/api/activity?resource=progress' + (lessonId ? '&lessonId=' + lessonId : '')); },
    saveProgress: function(data) { return this.request('POST', '/api/activity?resource=progress', data); },

    resetPassword: function(token, username, newPassword) { return this.request('POST', '/api/auth', { action: 'reset', token: token, username: username, newPassword: newPassword }); },

    generateMacroPlan: function(data) { return this.request('POST', '/api/plans?kind=macro', data); },
    getPlansHistory: function() { return this.request('GET', '/api/plans?kind=daily'); },
    generateQuestions: function(data) { return this.request('POST', '/api/generate-questions', data); },
    getQuestions: function(params) {
        var qs = Object.keys(params||{}).map(function(k){return k+'='+encodeURIComponent(params[k]);}).join('&');
        return this.request('GET', '/api/questions' + (qs ? '?' + qs : ''));
    },
    createSimulado: function(data) { return this.request('POST', '/api/simulado', Object.assign({action:'create'}, data)); },
    submitSimulado: function(simuladoId, respostas) { return this.request('POST', '/api/simulado', {action:'submit', simuladoId:simuladoId, respostas:respostas}); },
    saveSimulado: function(simuladoId, respostas, elapsedSeconds) { return this.request('POST', '/api/simulado', {action:'save', simuladoId:simuladoId, respostas:respostas, elapsedSeconds:elapsedSeconds}); },
    cancelSimulado: function(simuladoId) { return this.request('POST', '/api/simulado', {action:'cancel', simuladoId:simuladoId}); },
    getActiveSimulado: function() { return this.request('GET', '/api/simulado?active=true'); },
    getOngoingSimulados: function() { return this.request('GET', '/api/simulado?ongoing=true'); },
    getSimulados: function(limit) { return this.request('GET', '/api/simulado' + (limit ? '?limit='+limit : '')); }
};

/* ============================================================
   LOCAL VISUAL PREVIEW
   ============================================================ */
function isVisualPreview() {
    try {
        return window.location.protocol === 'file:' || new URLSearchParams(window.location.search).get('preview') === '1';
    } catch(e) {
        return false;
    }
}

function enableVisualPreview() {
    window.EDUFLOW_PREVIEW = true;
    if (new URLSearchParams(window.location.search).get('failsaves') === '1') window.__failSaves = true;
    var previewUser = { id: 1, name: 'Rafael Ordinani', username: 'rafael', role: 'student' };
    var subjects = [
        {id:1,name:'Português',description:'Gramática, literatura, interpretação e redação.'},
        {id:2,name:'História do Brasil',description:'Do período colonial à política externa brasileira.'},
        {id:3,name:'História Mundial',description:'Processos históricos e relações internacionais.'},
        {id:4,name:'Inglês',description:'Leitura, vocabulário e interpretação diplomática.'},
        {id:5,name:'Francês',description:'Leitura e domínio instrumental.'},
        {id:6,name:'Espanhol',description:'Compreensão e vocabulário de prova.'},
        {id:7,name:'Economia',description:'Micro, macro e economia brasileira.'},
        {id:8,name:'Direito Interno',description:'Constitucional, administrativo e organização do Estado.'},
        {id:9,name:'Geografia',description:'Geopolítica, território, ambiente e urbanização.'},
        {id:10,name:'Direito Internacional',description:'Tratados, organizações e prática diplomática.'},
        {id:11,name:'Política Internacional',description:'Teoria, organismos, integração e conflitos.'}
    ];
    var counts = {1:24,2:60,3:26,4:24,5:24,6:24,7:30,8:16,9:30,10:24,11:34};
    var complete = {1:0,2:1,3:1,4:0,5:0,6:0,7:0,8:0,9:0,10:0,11:0};
    var lessonsBySubject = {};
    var progress = [];
    subjects.forEach(function(s) {
        var total = counts[s.id] || 12;
        lessonsBySubject[s.id] = Array.from({length: total}, function(_, i) {
            return { id: s.id * 1000 + i + 1, subject_id: s.id, title: i === 0 ? 'Ciclo do Ouro e Reformas Pombalinas' : 'Aula ' + (i + 1), duration_minutes: 45, order_index: i + 1, embed_url: 'https://drive.google.com/file/d/preview-sample/preview' };
        });
        for (var i = 0; i < (complete[s.id] || 0); i++) {
            progress.push({ lesson_id: s.id * 1000 + i + 1, current_time_seconds: 1200, completed: true, last_accessed: '2026-06-16' });
        }
    });
    progress.push({ lesson_id: 2002, current_time_seconds: 75, completed: false, last_accessed: '2026-06-16' });
    var macroPlan = {
        resumo:'Todas as 4 aulas foram distribuídas com até 2 aulas por dia, 1 dia de descanso por semana e revisões em D+1, D+7 e D+30.',
        macro_plan_version:5,modoPlanejamento:'aulas_por_dia',aulasPorDia:2,diasDescansoPorSemana:1,dataProva:null,totalAulas:4,totalRevisoes:12,totalDiasEstudo:2,totalDiasAulas:2,totalDias:32,totalSemanas:5,totalHoras:10,dataInicio:'2026-06-06',dataFimAulas:'2026-06-07',dataFim:'2026-07-07',
        semanas:[
            {semana:1,dataInicio:'2026-06-06',dataFim:'2026-06-12',datasDescanso:['2026-06-12'],materias:[
                {id:'lesson-2001',subject_id:2,lesson_id:2001,lesson_title:'Ciclo do Ouro e Reformas Pombalinas',tipo:'estudo',nome:'História do Brasil',topico:'Ciclo do Ouro e Reformas Pombalinas',data:'2026-06-06',dia:1,atividades:[{tipo:'aula',descricao:'Assistir à aula',horas:1}],done:true},
                {id:'lesson-3001',subject_id:3,lesson_id:3001,lesson_title:'Aula introdutória',tipo:'estudo',nome:'História Mundial',topico:'Aula introdutória',data:'2026-06-06',dia:1,atividades:[{tipo:'aula',descricao:'Assistir à aula',horas:1}],done:false},
                {id:'lesson-1001',subject_id:1,lesson_id:1001,lesson_title:'Aula introdutória',tipo:'estudo',nome:'Português',topico:'Aula introdutória',data:'2026-06-07',dia:2,atividades:[{tipo:'aula',descricao:'Assistir à aula',horas:1}],done:false},
                {id:'lesson-2002',subject_id:2,lesson_id:2002,lesson_title:'Aula 2',tipo:'estudo',nome:'História do Brasil',topico:'Aula 2',data:'2026-06-07',dia:2,atividades:[{tipo:'aula',descricao:'Assistir à aula',horas:1}],done:false},
                {id:'review-2001-d1',subject_id:2,lesson_id:2001,lesson_title:'Ciclo do Ouro e Reformas Pombalinas',review_of_id:'lesson-2001',review_interval_days:1,tipo:'revisao',nome:'História do Brasil',topico:'Revisão espaçada (D+1): Ciclo do Ouro e Reformas Pombalinas',data:'2026-06-07',dia:2,atividades:[{tipo:'revisao',descricao:'Revisar a aula',horas:.5}],done:false}
            ]}
        ]
    };
    var todayPlan = {
        plan_date:'2026-06-16',hours_available:3,focus_subjects:'História do Brasil, História Mundial, Português',
        plan_json:{saudacao:'Bom estudo. Hoje o foco é avançar com serenidade.',resumoDia:'Três blocos objetivos para consolidar a semana do Plano Mestre.',totalHorasEstudo:3,blocos:[
            {horario:'08:00 - 09:00',duracaoMin:60,titulo:'História do Brasil',descricao:'Ciclo do Ouro e Reformas Pombalinas',materia:'História do Brasil',tipo:'Estudo'},
            {horario:'09:15 - 10:15',duracaoMin:60,titulo:'História Mundial',descricao:'Iluminismo e Revolução Francesa',materia:'História Mundial',tipo:'Estudo'},
            {horario:'10:30 - 11:30',duracaoMin:60,titulo:'Português',descricao:'Coesão, coerência e figuras de linguagem',materia:'Português',tipo:'Estudo'}
        ],dicaDoDia:'Finalize cada bloco anotando uma pergunta que você ainda não sabe responder.'}
    };
    var performance = {
        overall:{total:4,correct:1,accuracy:25,subjects_with_data:1},
        subjects:[{subject:'História do Brasil',accuracy:25,correct:1,total:4},{subject:'Português',accuracy:62,correct:5,total:8},{subject:'História Mundial',accuracy:48,correct:6,total:12}],
        weakSubjects:[{subject:'História do Brasil',accuracy:25,correct:1,total:4}],
        weakTopics:[{subject:'Direito Internacional',topic:'Direito dos tratados p1',accuracy:0,correct:0,total:4},{subject:'Inglês',topic:'The start',accuracy:14,correct:1,total:7},{subject:'História do Brasil',topic:'M1A1 - PERÍODO COLONIAL',accuracy:25,correct:1,total:4},{subject:'Política Internacional',topic:'Mercosul p1',accuracy:33,correct:1,total:3}]
    };
    performance.overall = {total:35,correct:13,accuracy:37,subjects_with_data:5};
    performance.subjects.push({subject:'Direito Internacional',accuracy:0,correct:0,total:4}, {subject:'Inglês',accuracy:14,correct:1,total:7});
    // Na prévia, as respostas da visita ficam só na memória e entram na conta como entrariam no banco.
    function previewPerformance() {
        var data = JSON.parse(JSON.stringify(performance));
        function add(row, ok) { row.total += 1; if (ok) row.correct += 1; row.accuracy = Math.round(row.correct / row.total * 100); }
        (window.__records || []).forEach(function(rec) {
            if (rec.action !== 'record' || !rec.subject) return;
            var subject = data.subjects.filter(function(s) { return s.subject === rec.subject; })[0];
            if (!subject) { subject = {subject:rec.subject,accuracy:0,correct:0,total:0}; data.subjects.push(subject); data.overall.subjects_with_data += 1; }
            add(subject, rec.correct); add(data.overall, rec.correct);
            data.weakTopics.forEach(function(t) { if (t.subject === rec.subject && t.topic === rec.topic) add(t, rec.correct); });
        });
        data.weakTopics = data.weakTopics.filter(function(t) { return t.accuracy < 70; }).sort(function(a, b) { return a.accuracy - b.accuracy; });
        return data;
    }
    function delayed(data) { return Promise.resolve(JSON.parse(JSON.stringify(data))); }
    API.getToken = function() { return 'preview-token'; };
    API.setToken = function() {};
    API.clearToken = function() {};
    API.login = function() { return delayed({ token:'preview-token', user:previewUser }); };
    API.getMe = function() { return delayed({ user:previewUser }); };
    API.getSubjects = function() { return delayed(subjects); };
    API.getLessons = function(subjectId) { return delayed(lessonsBySubject[subjectId] || []); };
    API.deleteLesson = function(id) {
        Object.keys(lessonsBySubject).forEach(function(subjectId) {
            lessonsBySubject[subjectId] = lessonsBySubject[subjectId].filter(function(lesson) { return lesson.id !== id; });
        });
        return delayed({ success: true });
    };
    function previewMove(id, direction, position) {
        Object.keys(lessonsBySubject).forEach(function(subjectId) {
            var lessons = lessonsBySubject[subjectId];
            var index = lessons.findIndex(function(l) { return l.id === id; });
            if (index < 0) return;
            var target = position == null ? index + direction : position - 1;
            if (target < 0 || target >= lessons.length) return;
            lessons.splice(target, 0, lessons.splice(index, 1)[0]);
            lessons.forEach(function(l, i) { l.order_index = i + 1; });
        });
        return delayed({success:true});
    }
    API.reorderLesson = function(id, direction) { return previewMove(id, direction); };
    API.moveLesson = function(id, position) { return previewMove(id, null, position); };
    API.getProgress = function(lessonId) {
        if (!lessonId) return delayed(progress);
        return delayed(progress.filter(function(p) { return p.lesson_id === lessonId; }));
    };
    API.getPlansHistory = function() { return delayed([todayPlan]); };
    API.generateMacroPlan = function() { return delayed(macroPlan); };
    // Amostra fixa: o que o botão traz do banco para a aula Teoria da firma p2.
    API.generateQuestions = function(data) {
        if (!data || Number(data.lessonId) !== 280) return delayed({ questoes: [] });
        return fetch('/data/preview-questoes.json').then(function(r) { return r.json(); }).then(function(all) {
            var seen = (data.excludeQuestions || []).map(function(q) { return q.id; });
            return { questoes: all.filter(function(q) { return seen.indexOf(q.id) < 0; }).slice(0, 4) };
        });
    };
    API.createSimulado = function() { return delayed({ simuladoId:1, questoes: [] }); };
    API.submitSimulado = function() { return delayed({ score:0,total:1,questoes_with_gabarito:[],subject_stats:{} }); };
    API.saveSimulado = function() { return delayed({ simulado: null }); };
    API.cancelSimulado = function() { return delayed({ ok: true }); };
    API.getActiveSimulado = function() { return delayed({ simulado: null }); };
    API.getOngoingSimulados = function() { return delayed({ simulados: [] }); };
    // Exemplo fixo de correção, só no modo preview, para revisar o visual sem chamar a IA.
    var PREVIEW_SAMPLE_GRADE_EN = {"language":"EN","kind":"versao","total":30,"ne":6,"cgpl":12,"cgplMax":15,"errors":[{"trecho":"The Brazil","correcao":"Brazil","tipo":"gramatica","explicacao":"Em inglês, nome de país não leva artigo (exceto the US, the UK).","exemplo":"Brazil is a founding member of the UN.","original":"O Brasil","tema":"articles","estudo":{"topic":"articles","label":"artigos a/an e the","book":"English Grammar in Use (Murphy)","ref":"unidades 72 a 78","link":"https://learnenglish.britishcouncil.org/free-resources/grammar/a1-a2-grammar/articles-the-or-no-article"}},{"trecho":"always has defended","correcao":"has always defended","tipo":"gramatica","explicacao":"Advérbios como always ficam entre o auxiliar e o verbo principal.","exemplo":"She has always worked hard.","original":"sempre defendeu","tema":"word_order","estudo":{"topic":"word_order","label":"ordem das palavras","book":"English Grammar in Use (Murphy)","ref":"unidades 109 a 112","link":null}},{"trecho":"the multilateralism","correcao":"multilateralism","tipo":"gramatica","explicacao":"Substantivo abstrato em sentido geral vai sem the.","exemplo":"Diplomacy requires patience.","original":"o multilateralismo","tema":"articles","estudo":{"topic":"articles","label":"artigos a/an e the","book":"English Grammar in Use (Murphy)","ref":"unidades 72 a 78","link":"https://learnenglish.britishcouncil.org/free-resources/grammar/a1-a2-grammar/articles-the-or-no-article"}},{"trecho":"pacific solution of controversies","correcao":"peaceful settlement of disputes","tipo":"vocabulario","explicacao":"O termo consagrado em inglês é peaceful settlement of disputes; pacific soa arcaico e controversies não é o termo técnico.","exemplo":"The treaty calls for the peaceful settlement of disputes.","original":"solução pacífica das controvérsias","tema":"","estudo":null},{"trecho":"principle that","correcao":"a principle that","tipo":"gramatica","explicacao":"Aposto com substantivo contável singular pede artigo.","exemplo":"Equality, a principle that guides the law, matters.","original":"princípio que","tema":"articles","estudo":{"topic":"articles","label":"artigos a/an e the","book":"English Grammar in Use (Murphy)","ref":"unidades 72 a 78","link":"https://learnenglish.britishcouncil.org/free-resources/grammar/a1-a2-grammar/articles-the-or-no-article"}},{"trecho":"is present","correcao":"has been enshrined","tipo":"gramatica","explicacao":"Com since, usa-se o present perfect; enshrined é o verbo usual para princípios na Constituição.","exemplo":"The right has been enshrined in law since 1988.","original":"está presente","tema":"present_perfect","estudo":{"topic":"present_perfect","label":"present perfect","book":"English Grammar in Use (Murphy)","ref":"unidades 7 a 14","link":"https://learnenglish.britishcouncil.org/free-resources/grammar/b1-b2/present-perfect"}}],"segments":[{"t":"The Brazil","certo":"Brazil","tipo":"gramatica"},{"t":" "},{"t":"always has defended","certo":"has always defended","tipo":"gramatica"},{"t":" "},{"t":"the multilateralism","certo":"multilateralism","tipo":"gramatica"},{"t":" and the "},{"t":"pacific solution of controversies","certo":"peaceful settlement of disputes","tipo":"vocabulario"},{"t":", "},{"t":"principle that","certo":"a principle that","tipo":"gramatica"},{"t":" "},{"t":"is present","certo":"has been enshrined","tipo":"gramatica"},{"t":" in the Constitution since 1988."}],"corrected":"Brazil has always defended multilateralism and the peaceful settlement of disputes, a principle that has been enshrined in the Constitution since 1988.","revisar":["artigos com nomes de país e substantivos abstratos","present perfect com since"],"modelo":"Brazil has always defended multilateralism and the peaceful settlement of disputes, a principle that has been enshrined in the Constitution since 1988.","fto":13,"ftoMax":15,"ftoNote":"O sentido foi mantido; perdeu precisão no termo técnico solução pacífica das controvérsias.","omissoes":[],"omissionPenalty":0,"score":25};
    var PREVIEW_SAMPLE_GRADE = {"language":"ES","kind":"versao","total":50,"ne":9,"cgpl":20.5,"cgplMax":25,"errors":[{"trecho":"pesquisa","correcao":"investigación","tipo":"falso cognato","explicacao":"Em espanhol, \"pesquisa\" é a investigação da polícia; a pesquisa acadêmica é \"investigación\".","exemplo":"Este estudio es fruto de una larga investigación.","original":"","tema":"","estudo":null},{"trecho":"atentase para el","correcao":"se presta atención al","tipo":"gramatica","explicacao":"Em espanhol, atentar-se a é \"prestar atención a\"; \"atentar\" quer dizer cometer um atentado. E a + el vira al.","exemplo":"Conviene prestar atención al contexto.","original":"","tema":"preposiciones","estudo":{"topic":"preposiciones","label":"preposições e regência","book":"Gramática básica del estudiante de español","ref":"capítulos 38 e 39, p. 202 a 213","link":null}},{"trecho":"personages","correcao":"personajes","tipo":"ortografia","explicacao":"grafia com j.","exemplo":"Los personajes de Guimarães Rosa miran el mundo.","original":"","tema":"ortografia","estudo":{"topic":"ortografia","label":"ortografia","book":"Gramática básica del estudiante de español","ref":"capítulo 43, p. 252","link":null}},{"trecho":"el que","correcao":"lo que","tipo":"gramatica","explicacao":"o relativo neutro é \"lo que\".","exemplo":"Lo que importa es la constancia.","original":"","tema":"lo_neutro","estudo":{"topic":"lo_neutro","label":"lo neutro e lo que","book":"Gramática básica del estudiante de español","ref":"capítulos 5E (p. 36) e 15C (p. 78)","link":null}},{"trecho":"para el autor en crear","correcao":"que tiene para el autor crear","tipo":"portunhol","explicacao":"\"importância em criar\" é construção portuguesa.","exemplo":"Es importante leer todos los días.","original":"","tema":"preposiciones","estudo":{"topic":"preposiciones","label":"preposições e regência","book":"Gramática básica del estudiante de español","ref":"capítulos 38 e 39, p. 202 a 213","link":null}},{"trecho":"personages","correcao":"personajes","tipo":"ortografia","explicacao":"grafia com j.","exemplo":"Los personajes de Guimarães Rosa miran el mundo.","original":"","tema":"ortografia","estudo":{"topic":"ortografia","label":"ortografia","book":"Gramática básica del estudiante de español","ref":"capítulo 43, p. 252","link":null}},{"trecho":"grande necessidad","correcao":"gran necesidad","tipo":"gramatica","explicacao":"apócope de \"grande\" antes de substantivo singular; \"necesidad\" com um s.","exemplo":"Tiene una gran necesidad de aprender.","original":"","tema":"apocope","estudo":{"topic":"apocope","label":"apócope (gran, buen, primer)","book":"Gramática básica del estudiante de español","ref":"capítulo 4F, p. 28, e capítulo 10, p. 61","link":null}},{"trecho":"descobertas","correcao":"descubrimientos","tipo":"portunhol","explicacao":"\"descoberta\" não existe em espanhol.","exemplo":"Los descubrimientos científicos cambiaron el mundo.","original":"","tema":"","estudo":null},{"trecho":"de lo sentido de la vision","correcao":"del sentido de la vista","tipo":"gramatica","explicacao":"Em espanhol, de + el vira del, e o sentido da visão é \"la vista\" (\"visión\" leva acento).","exemplo":"El sentido de la vista es fundamental para el pintor.","original":"","tema":"articulos","estudo":{"topic":"articulos","label":"artigos e contrações (al, del)","book":"Gramática básica del estudiante de español","ref":"capítulo 5, p. 30","link":null}}],"segments":[{"t":"En esta "},{"t":"pesquisa","certo":"investigación","tipo":"falso cognato"},{"t":", "},{"t":"atentase para el","certo":"se presta atención al","tipo":"gramatica"},{"t":" uso constante, en algunas obras rosianas, de los verbos \"ver\" y \"mirar\", así como de la referencia a los ojos de los "},{"t":"personages","certo":"personajes","tipo":"ortografia"},{"t":" - "},{"t":"el que","certo":"lo que","tipo":"gramatica"},{"t":" nos parece desvelar la importancia "},{"t":"para el autor en crear","certo":"que tiene para el autor crear","tipo":"portunhol"},{"t":" "},{"t":"personages","certo":"personajes","tipo":"ortografia"},{"t":" que tienen "},{"t":"grande necessidad","certo":"gran necesidad","tipo":"gramatica"},{"t":" de captar el mundo y hacer "},{"t":"descobertas","certo":"descubrimientos","tipo":"portunhol"},{"t":", a partir, especialmente, "},{"t":"de lo sentido de la vision","certo":"del sentido de la vista","tipo":"gramatica"},{"t":"."}],"corrected":"En esta investigación, se presta atención al uso constante, en algunas obras rosianas, de los verbos \"ver\" y \"mirar\", así como de la referencia a los ojos de los personajes - lo que nos parece desvelar la importancia que tiene para el autor crear personajes que tienen gran necesidad de captar el mundo y hacer descubrimientos, a partir, especialmente, del sentido de la vista.","revisar":["apócope (gran, buen, primer)","relativo neutro \"lo que\""],"modelo":"","fto":20,"ftoMax":25,"ftoNote":"O sentido do original foi mantido; perdeu nuance em \"atenta-se para\", vertido por um verbo que não existe.","omissoes":[],"omissionPenalty":0,"score":40.5};
    API.request = function(method, url, body) {
        if (url.indexOf('/api/plans?kind=macro') === 0) return delayed({ created_at:'2026-06-06T12:00:00Z', data_prova:'2027-08-06', plan_json:macroPlan });
        if (url.indexOf('/api/plans?kind=daily') === 0 && method === 'GET') return delayed([todayPlan]);
        if (url.indexOf('/api/plans?kind=daily') === 0 && method === 'POST') return delayed(todayPlan.plan_json);
        if (url.indexOf('/api/activity?resource=performance&action=macro') === 0) return delayed({ data_prova:'2026-06-07', plan_json:macroPlan });
        if (url.indexOf('/api/activity?resource=performance&action=net-time') === 0) return delayed(previewNetTime());
        if (url.indexOf('/api/activity?resource=performance&action=study') === 0) return delayed([{subject:'História do Brasil',duration_minutes:70,started_at:'2026-06-16T12:00:00Z'},{subject:'Português',duration_minutes:45,started_at:'2026-06-15T12:00:00Z'}]);
        if (url.indexOf('/api/activity?resource=performance') === 0) return delayed(previewPerformance());
        if (url.indexOf('/api/questions?pratica=1') === 0) {
            var pq = new URLSearchParams(url.split('?')[1]).get('subject');
            if (pq === 'Inglês') return fetch('/preview/ingles.json').then(function(r) { return r.json(); }).then(function(f) {
                return { questions: [].concat.apply([], f.treino.slice(0, 2)).map(function(q) { return Object.assign({ nivel_busca: 0 }, q); }) };
            });
            return fetch('/preview/praticar.json').then(function(r) { return r.json(); }).then(function(all) { return { questions: all[pq] || [] }; });
        }
        if (url.indexOf('/api/baron-chat') === 0 && body && body.action === 'exercise' && body.language === 'EN') return delayed({ language:'EN', kind:'versao', size:'', level:1, origem:'aula', fonte:'Exemplo do modo preview', titulo:'Política externa', instrucao:'Translate the text into English.', texto:'O Brasil sempre defendeu o multilateralismo e a solução pacífica das controvérsias, princípio que está presente na Constituição desde 1988.' });
        if (url.indexOf('/api/baron-chat') === 0 && body && body.action === 'exercise') return delayed({ language:'ES', kind:'versao', size:'', level:1, origem:'prova', fonte:'Guia de Estudo 2024 - Saruê Malabarista (exemplo do modo preview)', titulo:'Prova do CACD 2024', instrucao:'Verta o texto para o espanhol.', texto:'Nesta pesquisa atenta-se para o uso constante, em algumas obras rosianas, dos verbos “ver” e “olhar”, bem como da referência aos olhos dos personagens — o que nos parece revelar a importância para o autor em criar personagens que têm grande necessidade de captar o mundo e fazer descobertas, a partir, especialmente, do sentido da visão.' });
        if (url.indexOf('/api/baron-chat') === 0 && body && body.action === 'correct') return delayed({ correction:'', grade: body.language === 'EN' ? PREVIEW_SAMPLE_GRADE_EN : PREVIEW_SAMPLE_GRADE, glossarySaved: true, attemptId: 99 });
        // ?videotest=280&ttl=40: toca a aula 280 de verdade com um link que vence em 40 s (só na prévia da Vercel).
        if (url.indexOf('/api/baron-chat?videoUrl=') === 0) {
            var vq = new URLSearchParams(window.location.search);
            if (!vq.get('videotest')) return delayed({ url: null });
            return fetch('/api/baron-chat?videoUrl=' + encodeURIComponent(vq.get('videotest')) + '&ttl=' + encodeURIComponent(vq.get('ttl') || '40'), { headers: { 'x-video-test': '1' } }).then(function(r) { return r.json(); })
                .then(function(j) { window.__videoUrlCalls = (window.__videoUrlCalls || 0) + 1; return j; });
        }
        if (url.indexOf('/api/activity?resource=progress') === 0 && method === 'POST') {
            window.__saves = window.__saves || [];
            window.__saves.push({ at: Date.now(), sec: body && body.current_time_seconds, fail: !!window.__failSaves });
            return window.__failSaves ? Promise.reject(new Error('sem internet (teste)')) : delayed({ ok: true });
        }
        if (url.indexOf('/api/baron-chat?materials=1') === 0) return fetch('/preview/materiais.json').then(function(r) { return r.json(); });
        if (url.indexOf('/api/activity?resource=readings') === 0) return previewReadings(method, body, url);
        // Na prévia, as questões vêm de uma cópia sem padrão de resposta nem resposta modelo
        if (url.indexOf('/api/baron-chat?essays=') === 0) { var ecode = decodeURIComponent(url.split('essays=')[1]); return fetch('/preview/discursivas-' + ecode.toLowerCase() + '.json').then(function(r) { return r.json(); }).then(function(all) { return { subject: ESSAY_SUBJECTS[ecode], corrigidas: {}, questions: all.map(function(q) { return { id: q.id, ano: q.ano, numero: q.numero, linhas: q.linhas, linhasOriginal: q.linhasOriginal, valor: q.valor, tipo: q.tipo, tema: q.tema, quesitos: q.quesitos.length }; }) }; }); }
        if (url.indexOf('/api/baron-chat?essay=') === 0) { var eid = decodeURIComponent(url.split('essay=')[1]); return fetch('/preview/discursivas-' + eid.split('-')[0].toLowerCase() + '.json').then(function(r) { return r.json(); }).then(function(all) { return all.find(function(x) { return x.id === eid; }); }); }
        // Na prévia da Vercel, a leitura da folha e a correção chamam a IA de verdade, sem gravar nada.
        if (url.indexOf('/api/baron-chat') === 0 && body && (body.action === 'essay_ocr' || body.action === 'essay_correct')) return fetch('/api/baron-chat', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-essay-test': '1' }, body: JSON.stringify(body) }).then(function(r) { return r.json().then(function(j) { if (!r.ok) throw new Error(j.error || 'Erro na prévia'); return j; }); });
        if (url.indexOf('/api/baron-chat?lessonSummary=') === 0) return delayed({ summary: 'Ciclo do Ouro (séc. XVIII): descoberta das minas em Minas Gerais, Goiás e Mato Grosso; deslocamento do eixo econômico para o Centro-Sul; transferência da capital para o Rio de Janeiro em 1763.\n\nReformas Pombalinas: centralização administrativa, expulsão dos jesuítas (1759), criação das companhias de comércio e reorganização do fisco (derrama, quinto).\n\nPontos de prova: relação entre mineração e urbanização; Inconfidência Mineira como reação à cobrança fiscal.' });
        if (url.indexOf('/api/baron-chat?notebooks=1') === 0) return delayed({ notebooks: [
            { id: 'previewBookEs01', name: '717255262-Gramatica-Basica-Del-Espanol-A1-B2-1-276 (1)', folder: 'Espanhol', modifiedTime: '2025-10-01T13:39:34Z', subject_id: 90, subject_name: 'Espanhol' },
            { id: 'previewNoteEs01', name: 'Caderno Espanhol', folder: 'ESP / ESP', modifiedTime: '2025-03-31T23:50:51Z', subject_id: 90, subject_name: 'Espanhol' },
            { id: 'previewNoteEs02', name: 'Caderno Espanhol', folder: 'Espanhol', modifiedTime: '2025-03-31T23:06:28Z', subject_id: 90, subject_name: 'Espanhol' },
            { id: 'previewBookEn01', name: 'English Grammar In Use', folder: 'Inglês', modifiedTime: '2025-03-31T23:19:08Z', subject_id: 91, subject_name: 'Inglês' },
            { id: 'previewNoteEn01', name: 'Caderno de Inglês', folder: 'Inglês', modifiedTime: '2025-03-31T23:06:18Z', subject_id: 91, subject_name: 'Inglês' },
            { id: 'previewNoteFr01', name: 'Caderno Francês', folder: 'FR', modifiedTime: '2025-03-31T23:48:54Z', subject_id: 92, subject_name: 'Francês' }
        ] });
        if (url.indexOf('/api/baron-chat?attempts=1') === 0) {
            if (url.indexOf('language=ES') < 0) return delayed({ attempts: [] });
            var hist = [[30, 'Prova do CACD 2024', 31], [27, 'Prova do CACD 2022', 34.5], [20, 'Ser y estar en textos diplomáticos', 36], [12, 'Prova do CACD 2024', 38.5, 1], [5, 'Prova do CACD 2021', 41]];
            return delayed({ attempts: hist.map(function(h, i) { return { id: i + 1, language: 'ES', kind: 'versao', size: '', title: h[1], origem: 'prova', score: h[2], total: 50, redo_of: h[3] || null, created_at: new Date(Date.now() - h[0] * 86400000).toISOString() }; }).reverse()
                .concat([{ id: 9, language: 'ES', kind: 'resumo', size: '', title: 'Prova do CACD 2023', origem: 'prova', score: 33, total: 50, redo_of: null, created_at: new Date(Date.now() - 8 * 86400000).toISOString() }]) });
        }
        if (url.indexOf('/api/baron-chat?attempt=') === 0) return delayed({ attempt: { id: Number(url.split('attempt=')[1]) || 1, language: 'ES', kind: 'versao', size: '', title: 'Prova do CACD 2024', origem: 'prova', fonte: 'Guia de Estudo 2024 (exemplo do modo preview)', instruction: 'Verta o texto para o espanhol.', source_text: 'Nesta pesquisa atenta-se para o uso constante, em algumas obras rosianas, dos verbos "ver" e "olhar", bem como da referência aos olhos dos personagens.', reference: '', answer: PREVIEW_SAMPLE_GRADE.segments ? PREVIEW_SAMPLE_GRADE.segments.map(function(x) { return x.t; }).join('') : '', grade: PREVIEW_SAMPLE_GRADE, score: PREVIEW_SAMPLE_GRADE.score, total: 50, redo_of: null, created_at: new Date(Date.now() - 30 * 86400000).toISOString() } });
        if (url.indexOf('/api/baron-chat?glossary=1') === 0 && url.indexOf('language=EN') > 0) return delayed({ entries: PREVIEW_SAMPLE_GRADE_EN.errors.map(function(e, i) { return { id: 100 + i, language: 'EN', original: e.original, wrong: e.trecho, correct: e.correcao, note: e.explicacao, example: e.exemplo, error_type: e.tipo, source: 'Versão: Política externa', times: 1, first_seen: new Date().toISOString(), last_seen: new Date().toISOString(), study: e.estudo }; }) });
        if (url.indexOf('/api/baron-chat?glossary=1') === 0) return delayed({ entries: url.indexOf('language=FR') > 0 ? [] : PREVIEW_SAMPLE_GRADE.errors.map(function(e, i) {
            return { id: i + 1, language: 'ES', original: e.original || ['Nesta pesquisa', 'atenta-se para o', 'personagens', 'o que', 'a importância para o autor em criar', 'personagens', 'grande necessidade', 'descobertas', 'do sentido da visão'][i] || '', wrong: e.trecho, correct: e.correcao, note: e.explicacao, example: e.exemplo, error_type: e.tipo, study: e.estudo, source: 'Versão: Prova do CACD 2024', times: e.trecho === 'personages' ? 2 : 1, last_seen: '2026-12-22T14:00:00Z' };
        }).filter(function(e, i, a) { return a.findIndex(function(x) { return x.wrong === e.wrong; }) === i; }) });
        if (url.indexOf('/api/baron-chat') === 0) return delayed({ reply:'Modo preview ativo. Navegue livremente para revisar o visual.' });
        return delayed({});
    };
    function rewriteLocalAssets() {
        document.querySelectorAll('img[src^="/"]').forEach(function(img) {
            img.setAttribute('src', img.getAttribute('src').replace(/^\//, ''));
        });
    }
    var observer = new MutationObserver(function() {
        rewriteLocalAssets();
    });
    observer.observe(document.documentElement, { childList:true, subtree:true });
    rewriteLocalAssets();
}
if (isVisualPreview()) enableVisualPreview();

/* ============================================================
   STATE
   ============================================================ */
var state = { view: 'login', user: null, selectedSubjectId: null, selectedLessonId: null, resetToken: null, subjectTrack: loadSubjectTrack(), langCode: loadLangCode() };

/* ============================================================
   UTILITIES
   ============================================================ */
function escapeHtml(t) { var d = document.createElement('div'); d.textContent = t || ''; return d.innerHTML; }

// Renders enunciado separating context text (before |) from item text (after |)
function renderEnunciado(question) {
    var enunciado = typeof question === 'object' ? question.enunciado : question;
    if (!enunciado) return '';
    if (typeof question === 'object' && (question.texto_apoio || question.comando)) {
        var longText = question.texto_apoio ? '<blockquote style="margin:0 0 10px 0;padding:10px 14px;background:var(--surface-hover);border-left:3px solid var(--primary);border-radius:0 var(--radius-sm) var(--radius-sm) 0;font-size:.85rem;line-height:1.6;color:var(--text-secondary);font-style:italic">' + escapeHtml(question.texto_apoio) + '</blockquote>' : '';
        var command = question.comando ? '<p style="font-size:.85rem;line-height:1.6;margin:0 0 8px;color:var(--text-secondary)">' + escapeHtml(question.comando) + '</p>' : '';
        return longText + command + '<p style="font-size:.9rem;line-height:1.6;margin:0">' + escapeHtml(enunciado) + '</p>';
    }
    var parts = enunciado.split(' | ');
    if (parts.length === 1) return '<p style="font-size:.9rem;line-height:1.6;margin:0">' + escapeHtml(enunciado) + '</p>';
    var context = parts.slice(0, parts.length - 1).join(' | ');
    var item = parts[parts.length - 1];
    return '<blockquote style="margin:0 0 10px 0;padding:10px 14px;background:var(--surface-hover);border-left:3px solid var(--primary);border-radius:0 var(--radius-sm) var(--radius-sm) 0;font-size:.85rem;line-height:1.6;color:var(--text-secondary);font-style:italic">' + escapeHtml(context) + '</blockquote>' +
           '<p style="font-size:.9rem;line-height:1.6;margin:0">' + escapeHtml(item) + '</p>';
}
function formatTime(s) { return String(Math.floor(s/60)).padStart(2,'0') + ':' + String(s%60).padStart(2,'0'); }
// Safe single-quoted JS string literal for use inside HTML onclick="..." attributes
function _js(s) { return "'" + String(s == null ? '' : s).replace(/\\/g,'\\\\').replace(/'/g,"\\'") + "'"; }
function _jsNull(s) { return (s == null) ? 'null' : _js(s); }
function subjectIcon(name) {
    var map = {
        'Português':'fa-book-open','História do Brasil':'fa-landmark','História Mundial':'fa-globe',
        'Inglês':'fa-flag','Francês':'fa-language','Espanhol':'fa-church','Economia':'fa-chart-line',
        'Direito Interno':'fa-scale-balanced','Direito Internacional':'fa-earth-americas',
        'Geografia':'fa-compass','Política Internacional':'fa-building-columns'
    };
    return map[name] || 'fa-book';
}
/* ============================================================
   TRILHAS: NÚCLEO DURO x LÍNGUAS
   ============================================================ */
var LANGUAGE_SUBJECTS = ['ingles', 'frances', 'espanhol'];
function normalizeSubjectName(name) {
    return String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}
function isLanguageSubject(name) {
    return LANGUAGE_SUBJECTS.indexOf(normalizeSubjectName(name)) !== -1;
}
function loadSubjectTrack() {
    try { return localStorage.getItem('eduflow.subjectTrack') === 'languages' ? 'languages' : 'core'; } catch (e) { return 'core'; }
}
function setSubjectTrack(track) {
    state.subjectTrack = track === 'languages' ? 'languages' : 'core';
    try { localStorage.setItem('eduflow.subjectTrack', state.subjectTrack); } catch (e) {}
}
function applyTrackTheme(isLanguages) {
    document.body.classList.toggle('track-languages', !!isLanguages);
    // Numa matéria de língua, o botão aceso no menu é Línguas.
    if (NAV_PARENT[state.view] === 'student-dashboard') setTimeout(function() {
        document.querySelectorAll('.navbar-links button[data-nav]').forEach(function(b) {
            var v = b.getAttribute('data-nav');
            b.classList.toggle('active', isLanguages ? v === 'student-languages' : v === 'student-dashboard');
        });
    }, 0);
}
// As línguas têm página própria (botão Línguas, ao lado de Matérias).
function switchSubjectTrack(track) {
    if (track === 'languages') { navigate('student-languages'); return; }
    setSubjectTrack('core');
    if (state.view === 'student-dashboard') { render(); } else { navigate('student-dashboard'); }
}
function openSubjectsTrack(track, langCode) {
    if (track === 'languages') {
        if (langCode) setLangCode(langCode);
        navigate('student-languages');
        return;
    }
    setSubjectTrack('core');
    navigate('student-dashboard');
}
function loadLangCode() {
    try { var c = localStorage.getItem('eduflow.langCode'); return ['ES', 'EN', 'FR'].indexOf(c) >= 0 ? c : null; } catch (e) { return null; }
}
function setLangCode(code) {
    if (['ES', 'EN', 'FR'].indexOf(code) < 0) return;
    state.langCode = code;
    try { localStorage.setItem('eduflow.langCode', code); } catch (e) {}
}
function renderTrackToggle() {
    var langs = state.subjectTrack === 'languages';
    return '<div class="track-toggle" role="tablist" aria-label="Escolher trilha de estudo">' +
        '<button type="button" role="tab" aria-selected="' + (!langs) + '" class="' + (!langs ? 'active' : '') + '" onclick="switchSubjectTrack(\'core\')"><i class="fas fa-landmark"></i> Matérias</button>' +
        '<button type="button" role="tab" aria-selected="' + langs + '" class="track-lang' + (langs ? ' active' : '') + '" onclick="switchSubjectTrack(\'languages\')"><i class="fas fa-language"></i> Línguas</button>' +
    '</div>';
}
function ritmoLabel(plan, suffix) {
    if (plan && plan.modoGrade) return 'grade do mentor: aulas no horário de cada matéria';
    if (plan && plan.trilhaLinguas) return '1 aula do núcleo duro por dia + línguas 5 dias por semana';
    return (plan && plan.aulasPorDia || 0) + (suffix || ' por dia');
}
function zenTitle(icon, title, subtitle) {
    return '<div class="zen-page-title"><div class="zen-title-icon"><i class="fas ' + icon + '"></i></div><div><h1>' + escapeHtml(title) + '</h1>' +
        (subtitle ? '<p>' + escapeHtml(subtitle) + '</p>' : '') + '</div></div>';
}
function zenHero(title, text, img) {
    return '<div class="zen-hero">' +
        (img ? '<img class="zen-hero-avatar" src="' + img + '" alt="Barão" onerror="this.src=\'/baron-avatar.png\'">' : '') +
        '<div><h1>' + escapeHtml(title) + '</h1><p>' + escapeHtml(text) + '</p></div>' +
    '</div>';
}

/* CACD topics per subject for classification */
var CACD_TOPICS = {
    'Português': ['Interpretação de texto','Linguística textual','Gramática e sintaxe','Semântica e léxico','Literatura brasileira','Redação e estilo','Coerência e coesão'],
    'Inglês': ['Reading comprehension','Vocabulary in context','Grammar and usage','Text interpretation','Diplomacy texts','International relations texts'],
    'História do Brasil': ['Brasil Colônia','Independência e Império','República Velha','Era Vargas','Democracia 1945-64','Regime Militar','Redemocratização','Política Externa Brasileira','Economia brasileira'],
    'História Mundial': ['Idade Moderna','Século XIX e Imperialismo','Primeira Guerra Mundial','Entreguerras','Segunda Guerra Mundial','Guerra Fria','Ordem pós-bipolar','América Latina','Ásia e África'],
    'Política Internacional': ['Teoria das Relações Internacionais','Organismos internacionais','MERCOSUL e integração regional','Política externa comparada','Conflitos contemporâneos','Direitos humanos internacionais','Segurança internacional'],
    'Economia': ['Microeconomia','Macroeconomia','Comércio internacional','Economia brasileira contemporânea','Finanças internacionais','Desenvolvimento econômico','Teoria econômica'],
    'Direito Interno': ['Direito Constitucional','Direito Administrativo','Direito Civil','Direito do Trabalho','Processo Civil','Organização do Estado'],
    'Direito Internacional': ['Direito Internacional Público','Tratados internacionais','Organizações internacionais','Imunidade diplomática','Direito do mar','Direito humanitário'],
    'Geografia': ['Geopolítica','Geografia econômica','Questão ambiental','Urbanização','Brasil: espaço e território','Globalização e território']
};

function buildTopicBadge(questionId, subject, topic) {
    if (topic) {
        return '<span class="topic-badge definido" title="Tópico: ' + escapeHtml(topic) + '"><i class="fas fa-tag" style="font-size:.65rem"></i>' + escapeHtml(topic) + '</span>';
    }
    if (!questionId) return '';
    return '<span class="topic-badge indefinido" onclick="abrirModalTopico(' + _js(questionId) + ',' + _js(subject) + ')" title="Clique para classificar o tópico desta questão"><i class="fas fa-question-circle" style="font-size:.65rem"></i> indefinido</span>';
}

function abrirModalTopico(questionId, subject) {
    var topics = CACD_TOPICS[subject] || [];
    var topicsHtml = topics.map(function(t) {
        return '<div class="topic-option" onclick="salvarTopico(' + _js(questionId) + ',' + _js(t) + ',this)">' +
            '<i class="fas fa-tag" style="color:var(--primary);font-size:.8rem"></i>' + escapeHtml(t) + '</div>';
    }).join('');
    var overlay = document.createElement('div');
    overlay.className = 'topic-modal-overlay';
    overlay.id = 'topic-modal-overlay';
    overlay.innerHTML = '<div class="topic-modal">' +
        '<h3><i class="fas fa-tag" style="color:var(--primary);margin-right:8px"></i>Classificar tópico</h3>' +
        '<p style="font-size:.85rem;color:var(--text-muted);margin-bottom:16px">Matéria: <strong>' + escapeHtml(subject) + '</strong>. Selecione o tópico:</p>' +
        '<div style="max-height:300px;overflow-y:auto">' + topicsHtml + '</div>' +
        '<button class="btn btn-secondary" style="margin-top:16px;width:100%" onclick="fecharModalTopico()">Cancelar</button>' +
    '</div>';
    overlay.addEventListener('click', function(e) { if (e.target === overlay) fecharModalTopico(); });
    document.body.appendChild(overlay);
}

function fecharModalTopico() {
    var el = document.getElementById('topic-modal-overlay');
    if (el) el.remove();
}

function salvarTopico(questionId, topic, optEl) {
    API.request('POST', '/api/questions', { action: 'update-topic', id: questionId, topic: topic }).then(function() {
        // Update all badges for this question
        document.querySelectorAll('[data-qid="' + questionId + '"]').forEach(function(badge) {
            badge.className = 'topic-badge definido';
            badge.title = 'Tópico: ' + topic;
            badge.innerHTML = '<i class="fas fa-tag" style="font-size:.65rem"></i>' + escapeHtml(topic);
            badge.removeAttribute('onclick');
        });
        fecharModalTopico();
        showToast('Tópico salvo: ' + topic, 'success');
    }).catch(function(err) { showToast('Erro ao salvar tópico: ' + err.message, 'error'); });
}

var _baronPoseTimer = null;
var BARON_POSES = {
    neutral:  '/baron-neutral-sm.png',
    pointing: '/baron-pointing-sm.png',
    reading:  '/baron-reading-sm.png',
    thumbsup: '/baron-thumbsup-sm.png',
    thinking: '/baron-thinking-sm.png',
    winking:  '/baron-winking-sm.png',
    waving:   '/baron-waving-sm.png',
    celebrating: '/baron-celebrating-sm.png',
    listening: '/baron-listening-sm.png'
};
var BARON_TIPS = [
    // Síntese editorial dos Guias dos Aprovados de 2013 a 2025.
    // Rotina e planejamento (2014–17, 2019, 2022–25)
    'Prefira constância a jornadas extremas: horas líquidas e sustentáveis rendem mais.',
    'Planeje a rotina com o tempo que você realmente tem; não há carga horária universal.',
    'Monte o cronograma a partir do edital e ajuste-o quando a realidade mudar.',
    'Divida metas grandes em tarefas pequenas que possam ser concluídas hoje.',
    'Registre suas horas líquidas para conhecer seu ritmo, não para competir com outros.',
    'Alterne matérias no ciclo para avançar mesmo quando um dia sair do planejado.',
    'Reserve margem no cronograma para atrasos, imprevistos e revisões.',
    'Trabalho e estudo podem coexistir: adapte o plano à sua energia e disponibilidade.',
    'Avalie o progresso por ciclos completos, não por um único dia ruim.',

    // Revisão e materiais (2023 e 2025)
    'Revise de forma ativa: tente recordar o conteúdo antes de abrir as anotações.',
    'Faça revisões periódicas e espaçadas para não depender de releituras de última hora.',
    'Transforme erros recorrentes em flashcards, perguntas ou notas curtas de revisão.',
    'Consolide material próprio, mas só produza anotações que você conseguirá revisar.',
    'Antes de adicionar outra fonte, verifique se ela cobre uma lacuna real.',
    'Priorize técnicas de revisão que obriguem você a recuperar e explicar o conteúdo.',
    'Ao terminar um bloco, anote a pergunta que você ainda não sabe responder.',
    'Revisar também é selecionar: descarte detalhes que não ajudam a responder à prova.',

    // Questões, simulados e diagnóstico (2013–25)
    'Use provas anteriores para entender a cobrança, medir o tempo e encontrar lacunas.',
    'Ao corrigir uma questão, descubra por que acertou ou errou antes de seguir adiante.',
    'Mantenha um registro simples dos erros e procure padrões entre eles.',
    'Refaça questões erradas depois de algum tempo para confirmar que houve aprendizado.',
    'Simule as condições reais da prova: tempo, pausas, materiais e limite de linhas.',
    'Não use o simulado apenas para obter uma nota; use-o para decidir o próximo estudo.',
    'Compare respostas com notas diferentes para enxergar estrutura, escolhas e falhas.',
    'Respostas aprovadas também contêm erros: busque consistência, não perfeição.',
    'Questões antigas revelam padrões; questões novas verificam se você sabe transferi-los.',

    // Discursivas e técnica de prova (2013–25)
    'Não espere dominar todo o edital para começar a praticar questões discursivas.',
    'Treine cada exercício no espaço exigido: conteúdo e concisão precisam andar juntos.',
    'Faça um roteiro breve antes de escrever para proteger a estrutura da resposta.',
    'Pratique redação, resumo, tradução e versão como habilidades diferentes.',
    'Leia o comando duas vezes e confira se cada parte foi respondida.',
    'Reserve minutos finais para revisar gramática, legibilidade e itens esquecidos.',
    'Treine com caneta e papel quando esse for o formato da prova.',
    'Estude os critérios da banca e use-os para revisar seus próprios textos.',
    'Depois do TPS, mantenha a preparação discursiva: o intervalo pode ser curto.',
    'Conheça as regras de recurso antes da prova e guarde argumentos objetivos.',

    // Estratégia, bem-estar e perspectiva (2015–25)
    'Não existe método único: preserve o que funciona e troque o que não produz resultado.',
    'Adapte materiais e técnicas à fase da prova e ao seu estágio de preparação.',
    'Descanso faz parte do plano; exaustão constante reduz a qualidade do estudo.',
    'Inclua atividade física e sono no planejamento de uma rotina sustentável.',
    'Se a preparação afetar sua saúde mental, reduza a carga e procure apoio.',
    'Não compare bastidores próprios com resultados alheios; trajetórias variam muito.',
    'Uma reprovação pode virar diagnóstico: identifique lacunas antes de recomeçar.',
    'Conheça seus pontos fracos sem abandonar a manutenção das matérias fortes.',
    'A aprovação não exige perfeição; exige estratégia, técnica e constância.'
];
function baronFloatPose(pose, duration) {
    var img = document.getElementById('baron-float-img');
    if (!img) return;
    if (_baronPoseTimer) clearTimeout(_baronPoseTimer);
    img.style.transition = 'opacity .25s';
    img.style.opacity = '0';
    setTimeout(function() {
        img.src = BARON_POSES[pose] || BARON_POSES.neutral;
        img.style.opacity = '1';
    }, 250);
    _baronPoseTimer = setTimeout(function() {
        img.style.opacity = '0';
        setTimeout(function() { img.src = BARON_POSES.winking; img.style.opacity = '1'; }, 250);
    }, duration || 3000);
}
function baronShowSpeech(msg) {
    var el = document.getElementById('baron-speech');
    if (!el) return;
    el.textContent = msg;
    el.style.display = 'block';
    setTimeout(function() { el.style.display = 'none'; }, 5000);
}
function baronRandomTip() {
    baronFloatPose('pointing', 6000);
    baronShowSpeech(BARON_TIPS[Math.floor(Math.random() * BARON_TIPS.length)]);
}
// Show random tip every 5 minutes while studying
setInterval(function() {
    var fl = document.getElementById('baron-float');
    if (fl && fl.style.display !== 'none') baronRandomTip();
}, 300000);

/* ============================================================
   BARÃO CHAT
   ============================================================ */
var _baronChatOpen = false;
var _baronMessages = [];

function toggleBaronChat() {
    // O Barão agora mora na página Seu Guia; o balão vira um atalho para ela.
    if (state.user && state.user.role !== 'admin') {
        _baronChatOpen = false;
        var modalEl = document.getElementById('baron-chat-modal');
        if (modalEl) modalEl.style.display = 'none';
        if (state.view !== 'student-guia') navigate('student-guia');
        return;
    }
    _baronChatOpen = !_baronChatOpen;
    var modal = document.getElementById('baron-chat-modal');
    if (!modal) return;
    modal.style.display = _baronChatOpen ? 'flex' : 'none';
    if (_baronChatOpen) {
        loadBaronHistory();
        document.getElementById('baron-chat-input').focus();
    }
}

function loadBaronHistory() {
    // Messages are already stored in _baronMessages; re-render if container is empty
    var msgs = document.getElementById('baron-chat-messages');
    if (!msgs) return;
    if (msgs.children.length === 0 && _baronMessages.length === 0) {
        // Show welcome message on first open
        appendBaronMessage('assistant', 'Olá! Sou o Barão, seu coach para o CACD. Como posso ajudar você hoje?');
    }
}

function appendBaronMessage(role, text) {
    _baronMessages.push({role: role, text: text});
    var msgs = document.getElementById('baron-chat-messages');
    if (!msgs) return;
    var isUser = role === 'user';
    var div = document.createElement('div');
    div.style.cssText = 'display:flex;gap:8px;align-items:flex-end;' + (isUser ? 'flex-direction:row-reverse' : '');
    div.innerHTML = (isUser ? '' : '<img src="/baron-neutral-sm.png" style="width:28px;height:28px;border-radius:50%;flex-shrink:0" onerror="this.style.display=\'none\'">') +
        '<div style="max-width:80%;padding:8px 12px;border-radius:' + (isUser ? '12px 12px 4px 12px' : '12px 12px 12px 4px') + ';background:' + (isUser ? 'var(--primary)' : 'var(--primary-light)') + ';color:' + (isUser ? '#fff' : 'var(--text)') + ';font-size:.83rem;line-height:1.5">' + (isUser ? escapeHtml(text) : formatBaronText(text)) + '</div>';
    msgs.appendChild(div);
    msgs.scrollTop = msgs.scrollHeight;
}

function sendBaronMessage() {
    var input = document.getElementById('baron-chat-input');
    var text = (input ? input.value : '').trim();
    if (!text) return;
    input.value = '';
    appendBaronMessage('user', text);
    // Show typing indicator
    var msgs = document.getElementById('baron-chat-messages');
    var typing = document.createElement('div');
    typing.id = 'baron-typing';
    typing.style.cssText = 'display:flex;gap:8px;align-items:center;font-size:.8rem;color:var(--text-muted)';
    typing.innerHTML = '<img src="/baron-reading-sm.png" style="width:24px;height:24px;border-radius:50%" onerror="this.style.display=\'none\'"><span>Barão está digitando…</span>';
    if (msgs) msgs.appendChild(typing);
    baronFloatPose('reading', 8000);
    API.request('POST', '/api/baron-chat', { message: text }).then(function(data) {
        var t = document.getElementById('baron-typing');
        if (t) t.remove();
        appendBaronMessage('assistant', data.reply || '');
        baronFloatPose('pointing', 3000);
    }).catch(function() {
        var t = document.getElementById('baron-typing');
        if (t) t.remove();
        appendBaronMessage('assistant', 'Desculpe, tive um problema. Tente novamente.');
    });
}

// Send on Enter key
document.addEventListener('keydown', function(e) {
    if (e.key === 'Enter' && _baronChatOpen) {
        var input = document.getElementById('baron-chat-input');
        if (document.activeElement === input) sendBaronMessage();
    }
});

/* ============================================================
   STUDY TIMER
   ============================================================ */
var STUDY_TIMER_STORAGE_KEY = 'eduflow.studyTimer';
var DEFAULT_STUDY_TIMER_MINUTES = 25;
var _studyTimerInterval = null;
var _studyTimerState = loadStudyTimerState();
var _studyTimerAudioContext = null;
var _studyTimerLastCompleted = null;

function loadStudyTimerState() {
    try {
        var raw = localStorage.getItem(STUDY_TIMER_STORAGE_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch (e) {
        return null;
    }
}

function saveStudyTimerState() {
    if (_studyTimerState) localStorage.setItem(STUDY_TIMER_STORAGE_KEY, JSON.stringify(_studyTimerState));
    else localStorage.removeItem(STUDY_TIMER_STORAGE_KEY);
}

function formatTimerSeconds(totalSeconds) {
    totalSeconds = Math.max(0, Math.ceil(totalSeconds || 0));
    var h = Math.floor(totalSeconds / 3600);
    var m = Math.floor((totalSeconds % 3600) / 60);
    var s = totalSeconds % 60;
    if (h > 0) return String(h).padStart(2,'0') + ':' + String(m).padStart(2,'0') + ':' + String(s).padStart(2,'0');
    return String(m).padStart(2,'0') + ':' + String(s).padStart(2,'0');
}

function getStudyTimerRemainingSeconds() {
    if (!_studyTimerState) return DEFAULT_STUDY_TIMER_MINUTES * 60;
    if (_studyTimerState.status === 'paused') return Math.max(0, Math.ceil((_studyTimerState.remainingMs || 0) / 1000));
    return Math.max(0, Math.ceil((_studyTimerState.endAt - Date.now()) / 1000));
}

function getStudyTimerProgressPercent() {
    if (!_studyTimerState || !_studyTimerState.durationMinutes) return 0;
    var total = _studyTimerState.durationMinutes * 60;
    var remaining = getStudyTimerRemainingSeconds();
    return Math.max(0, Math.min(100, ((total - remaining) / total) * 100));
}

function selectStudyTimerDuration(minutes, el) {
    var input = document.getElementById('timer-duration');
    if (input) input.value = minutes;
    var buttons = document.querySelectorAll('.timer-duration-preset');
    buttons.forEach(function(btn) { btn.classList.remove('active'); });
    if (el) el.classList.add('active');
}

function syncStudyTimerDurationPreset() {
    var input = document.getElementById('timer-duration');
    var value = input ? String(parseInt(input.value, 10) || '') : '';
    var buttons = document.querySelectorAll('.timer-duration-preset');
    buttons.forEach(function(btn) {
        btn.classList.toggle('active', btn.getAttribute('data-minutes') === value);
    });
}

function startAnotherStudyTimer(minutes) {
    if (_studyTimerLastCompleted && _studyTimerLastCompleted.subject) {
        var subject = document.getElementById('timer-subject');
        if (subject) subject.value = _studyTimerLastCompleted.subject;
    }
    _studyTimerLastCompleted = null;
    selectStudyTimerDuration(minutes || DEFAULT_STUDY_TIMER_MINUTES);
    updateStudyTimerUI();
}

function openStudyTimer() {
    updateStudyTimerUI();
    document.getElementById('study-timer-modal').style.display = 'block';
    document.getElementById('study-timer-overlay').style.display = 'block';
}

function closeStudyTimer() {
    document.getElementById('study-timer-modal').style.display = 'none';
    document.getElementById('study-timer-overlay').style.display = 'none';
}

function startStudyTimer() {
    if (_studyTimerState && _studyTimerState.status === 'paused') {
        resumeStudyTimer();
        return;
    }
    var subject = document.getElementById('timer-subject').value;
    var durationInput = document.getElementById('timer-duration');
    var durationMin = Math.max(1, Math.min(240, parseInt(durationInput.value, 10) || DEFAULT_STUDY_TIMER_MINUTES));
    if (!subject) { showToast('Selecione uma matéria', 'error'); return; }
    durationInput.value = durationMin;
    var now = Date.now();
    _studyTimerState = {
        subject: subject,
        durationMinutes: durationMin,
        startedAt: new Date(now).toISOString(),
        endAt: now + durationMin * 60000,
        status: 'running'
    };
    saveStudyTimerState();
    prepareStudyTimerAudio();
    ensureStudyTimerInterval();
    updateStudyTimerUI();
    baronFloatPose('reading', durationMin * 60000);
}

function pauseStudyTimer() {
    if (!_studyTimerState) return;
    if (_studyTimerState.status === 'paused') {
        resumeStudyTimer();
        return;
    }
    _studyTimerState.remainingMs = Math.max(0, _studyTimerState.endAt - Date.now());
    _studyTimerState.status = 'paused';
    saveStudyTimerState();
    updateStudyTimerUI();
}

function resumeStudyTimer() {
    if (!_studyTimerState) return;
    var remainingMs = Math.max(1000, _studyTimerState.remainingMs || DEFAULT_STUDY_TIMER_MINUTES * 60000);
    _studyTimerState.endAt = Date.now() + remainingMs;
    _studyTimerState.remainingMs = null;
    _studyTimerState.status = 'running';
    saveStudyTimerState();
    prepareStudyTimerAudio();
    ensureStudyTimerInterval();
    updateStudyTimerUI();
    baronFloatPose('reading', remainingMs);
}

function cancelStudyTimer() {
    if (!_studyTimerState) return;
    _studyTimerState = null;
    saveStudyTimerState();
    updateStudyTimerUI();
    showToast('Timer cancelado.', 'info');
}

function stopStudyTimer() {
    finishStudyTimer(false);
}

function finishStudyTimer(completed) {
    if (!_studyTimerState) return;
    var finishedState = _studyTimerState;
    // Tempo líquido: só conta o que o relógio de fato correu (pausas ficam de fora).
    var plannedSec = finishedState.durationMinutes * 60;
    var ranSec = completed ? plannedSec : Math.max(0, plannedSec - getStudyTimerRemainingSeconds());
    var ranMin = Math.round(ranSec / 60);
    _studyTimerState = null;
    _studyTimerLastCompleted = completed ? finishedState : null;
    saveStudyTimerState();
    updateStudyTimerUI();
    if (completed) playStudyTimerAlert();

    if (ranSec < 30) {
        showToast('Menos de 30 segundos: não registrei.', 'info');
        return;
    }
    API.request('POST', '/api/activity?resource=performance', {
        subject: finishedState.subject,
        seconds: ranSec,
        durationMinutes: Math.max(1, ranMin),
        source: 'timer',
        startedAt: finishedState.startedAt,
        endedAt: new Date().toISOString()
    }).catch(function(){});

    var msg = completed
        ? 'Timer concluído: ' + finishedState.durationMinutes + ' min de ' + finishedState.subject + '!'
        : 'Sessão de ' + (ranMin || 1) + ' min de ' + finishedState.subject + ' registrada!';
    updateStudyTimerUI();
    showToast(msg, 'success');
    baronFloatPose('thumbsup', 4000);
    baronShowSpeech(completed ? 'Tempo concluído. Faça uma pausa breve e volte com foco.' : 'Ótima sessão registrada.');
}

function ensureStudyTimerInterval() {
    if (_studyTimerInterval) return;
    _studyTimerInterval = setInterval(tickStudyTimer, 1000);
}

function tickStudyTimer() {
    if (!_studyTimerState) {
        clearInterval(_studyTimerInterval);
        _studyTimerInterval = null;
        updateStudyTimerUI();
        return;
    }
    if (_studyTimerState.status === 'running' && getStudyTimerRemainingSeconds() <= 0) {
        finishStudyTimer(true);
        return;
    }
    updateStudyTimerUI();
}

function updateStudyTimerUI() {
    var remaining = getStudyTimerRemainingSeconds();
    var isActive = !!_studyTimerState;
    var isPaused = isActive && _studyTimerState.status === 'paused';
    var navbarTimer = document.getElementById('navbar-study-timer');
    if (navbarTimer) {
        navbarTimer.innerHTML = isActive
            ? '<button class="study-timer-pill active ' + (isPaused ? 'paused' : '') + '" onclick="openStudyTimer()"><span><i class="fas ' + (isPaused ? 'fa-pause' : 'fa-hourglass-half') + '"></i> ' + escapeHtml(isPaused ? 'Pausado' : (_studyTimerState.subject || 'Foco')) + ' · ' + formatTimerSeconds(remaining) + '</span><em style="width:' + getStudyTimerProgressPercent().toFixed(1) + '%"></em></button>'
            : '<button class="btn btn-accent btn-sm" onclick="openStudyTimer()" style="display:flex;align-items:center;gap:8px"><i class="fas fa-hourglass-start"></i> Estudar Agora</button>';
    }
    var modal = document.getElementById('study-timer-modal');
    if (!modal) return;
    var hasCompletion = !!_studyTimerLastCompleted && !isActive;
    document.getElementById('timer-subject-select').style.display = isActive || hasCompletion ? 'none' : 'block';
    document.getElementById('timer-active-panel').style.display = isActive ? 'block' : 'none';
    document.getElementById('timer-complete-panel').style.display = hasCompletion ? 'block' : 'none';
    document.getElementById('timer-start-btn').style.display = (hasCompletion || (isActive && !isPaused)) ? 'none' : 'inline-flex';
    document.getElementById('timer-pause-btn').style.display = isActive ? 'inline-flex' : 'none';
    document.getElementById('timer-cancel-btn').style.display = isActive ? 'inline-flex' : 'none';
    var stopBtn = document.getElementById('timer-stop-btn');
    if (stopBtn) stopBtn.style.display = isActive ? 'inline-flex' : 'none';
    document.getElementById('timer-start-btn').innerHTML = isPaused ? '<i class="fas fa-play"></i> Retomar' : '<i class="fas fa-play"></i> Começar';
    document.getElementById('timer-pause-btn').innerHTML = isPaused ? '<i class="fas fa-play"></i> Retomar' : '<i class="fas fa-pause"></i> Pausar';
    document.getElementById('timer-display').textContent = formatTimerSeconds(remaining);
    document.getElementById('timer-active-subject').textContent = isActive ? (_studyTimerState.subject || 'Sessão em andamento') : 'Sessão em andamento';
    document.getElementById('timer-progress-fill').style.width = getStudyTimerProgressPercent().toFixed(1) + '%';
    if (_studyTimerLastCompleted) {
        document.getElementById('timer-complete-message').textContent = _studyTimerLastCompleted.durationMinutes + ' min de ' + _studyTimerLastCompleted.subject + ' registrados. Faça uma pausa breve ou comece outro bloco.';
    }
    document.getElementById('timer-baron-img').src = isActive ? '/baron-reading-sm.png' : '/baron-thumbsup-sm.png';
}

function prepareStudyTimerAudio() {
    try {
        var AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!_studyTimerAudioContext && AudioContext) _studyTimerAudioContext = new AudioContext();
        if (_studyTimerAudioContext && _studyTimerAudioContext.state === 'suspended') _studyTimerAudioContext.resume();
    } catch (e) {}
}

function playStudyTimerAlert() {
    try {
        prepareStudyTimerAudio();
        var ctx = _studyTimerAudioContext;
        if (!ctx) return;
        var gain = ctx.createGain();
        gain.gain.value = 0.04;
        gain.connect(ctx.destination);
        [0, 0.18].forEach(function(offset) {
            var osc = ctx.createOscillator();
            osc.type = 'sine';
            osc.frequency.value = 880;
            osc.connect(gain);
            osc.start(ctx.currentTime + offset);
            osc.stop(ctx.currentTime + offset + 0.12);
        });
    } catch (e) {}
}

ensureStudyTimerInterval();
/* Visual theme: keep the new rice-paper interface light in every OS mode. */
document.documentElement.classList.remove('dark');

/* Toast */
function showToast(msg, type) {
    type = type || 'success';
    var icons = { success:'fa-check-circle', error:'fa-exclamation-circle', info:'fa-info-circle' };
    var t = document.createElement('div');
    t.className = 'toast toast-' + type;
    t.innerHTML = '<i class="fas ' + (icons[type]||icons.info) + '"></i> ' + escapeHtml(msg);
    document.getElementById('toast-container').appendChild(t);
    setTimeout(function() { t.classList.add('show'); }, 10);
    setTimeout(function() { t.classList.remove('show'); setTimeout(function() { t.remove(); }, 300); }, 2500);
}

/* Confirm Modal */
function showConfirmModal(title, msg, confirmText, cls, onConfirm) {
    var o = document.createElement('div'); o.className = 'modal-overlay';
    o.innerHTML = '<div class="modal"><h3>'+escapeHtml(title)+'</h3><p>'+escapeHtml(msg)+'</p><div class="modal-actions"><button class="btn btn-secondary cancel-btn">Cancelar</button><button class="btn '+(cls||'btn-danger')+' confirm-btn">'+escapeHtml(confirmText)+'</button></div></div>';
    o.querySelector('.cancel-btn').addEventListener('click', function() { o.remove(); });
    o.querySelector('.confirm-btn').addEventListener('click', function() { onConfirm(); o.remove(); });
    o.addEventListener('click', function(e) { if (e.target === o) o.remove(); });
    document.body.appendChild(o);
}

/* Form Modal */
function showFormModal(title, fields, submitText, onSubmit) {
    var o = document.createElement('div'); o.className = 'modal-overlay';
    var fh = fields.map(function(f) {
        var ih = '';
        if (f.type === 'textarea') ih = '<textarea id="modal-'+f.name+'" placeholder="'+escapeHtml(f.placeholder||'')+'">'+escapeHtml(f.value||'')+'</textarea>';
        else if (f.type === 'select') { ih = '<select id="modal-'+f.name+'">' + f.options.map(function(op) { return '<option value="'+escapeHtml(op.value)+'"'+(op.value===f.value?' selected':'')+'>'+escapeHtml(op.label)+'</option>'; }).join('') + '</select>'; }
        else ih = '<input type="'+(f.type||'text')+'" id="modal-'+f.name+'" value="'+escapeHtml(f.value||'')+'" placeholder="'+escapeHtml(f.placeholder||'')+'"'+(f.required?' required':'')+'>';
        return '<div class="form-group"><label>'+escapeHtml(f.label)+'</label>'+ih+'</div>';
    }).join('');
    o.innerHTML = '<div class="modal"><h3>'+escapeHtml(title)+'</h3><form id="modal-form">'+fh+'<div class="modal-actions"><button type="button" class="btn btn-secondary cancel-btn">Cancelar</button><button type="submit" class="btn btn-primary">'+escapeHtml(submitText)+'</button></div></form></div>';
    o.querySelector('.cancel-btn').addEventListener('click', function() { o.remove(); });
    o.querySelector('#modal-form').addEventListener('submit', function(e) {
        e.preventDefault();
        var v = {}; fields.forEach(function(f) { v[f.name] = document.getElementById('modal-'+f.name).value; });
        onSubmit(v); o.remove();
    });
    o.addEventListener('click', function(e) { if (e.target === o) o.remove(); });
    document.body.appendChild(o);
}

/* ============================================================
   NAVIGATION
   ============================================================ */
var _navHistory = [];
// O botão voltar do navegador (e o gesto de voltar no celular) anda pelas
// telas do portal: cada navegação vira uma entrada no histórico do navegador.
var _histIdx = 0;
function _histEntry(idx) {
    return { eduflow: 1, idx: idx, view: state.view, subjectId: state.selectedSubjectId, lessonId: state.selectedLessonId };
}
function navigate(view, params) {
    var prevView = state.view;
    _navHistory.push({ view: state.view, subjectId: state.selectedSubjectId, lessonId: state.selectedLessonId });
    if (_navHistory.length > 30) _navHistory.shift();
    var hist = window.history && window.history.pushState;
    if (hist && prevView && prevView !== 'login' && prevView !== 'reset-password' && !(history.state && history.state.eduflow)) {
        try { history.replaceState(_histEntry(_histIdx), ''); } catch (e) {}
    }
    state.view = view;
    if (params) {
        if (params.subjectId !== undefined) state.selectedSubjectId = params.subjectId;
        if (params.lessonId !== undefined) state.selectedLessonId = params.lessonId;
    }
    if (hist && view !== 'login') {
        try {
            if (!prevView || prevView === 'login' || prevView === 'reset-password') {
                _navHistory = [];
                history.replaceState(_histEntry(_histIdx), '');
            } else {
                _histIdx += 1;
                history.pushState(_histEntry(_histIdx), '');
            }
        } catch (e) {}
    }
    render();
    window.scrollTo(0, 0);
}
function goBack() {
    if (_navHistory.length === 0) return;
    if (window.history && history.state && history.state.eduflow && history.state.idx > 0) { history.back(); return; }
    var prev = _navHistory.pop();
    state.view = prev.view;
    state.selectedSubjectId = prev.subjectId;
    state.selectedLessonId = prev.lessonId;
    render();
    window.scrollTo(0, 0);
}
window.addEventListener('popstate', function(e) {
    var s = e.state;
    if (!s || !s.eduflow || !state.user) return;
    if (s.idx < _histIdx) _navHistory.pop();
    else _navHistory.push({ view: state.view, subjectId: state.selectedSubjectId, lessonId: state.selectedLessonId });
    _histIdx = s.idx;
    state.view = s.view;
    state.selectedSubjectId = s.subjectId;
    state.selectedLessonId = s.lessonId;
    render();
    window.scrollTo(0, 0);
});

/* ============================================================
   NAVBAR
   ============================================================ */
var NAV_PARENT = { 'student-subject': 'student-dashboard', 'student-lesson': 'student-dashboard', 'student-essay': 'student-dashboard', 'student-reader': 'student-readings', 'student-treino-tema': 'student-dashboard' };
function renderNavbar(links) {
    var initial = state.user ? state.user.name.charAt(0).toUpperCase() : '?';
    var home = state.user && state.user.role === 'admin' ? 'admin-dashboard' : 'student-guia';
    // Matéria, aula e dissertativa ficam dentro de Matérias (ou de Línguas, ver applyTrackTheme); o texto aberto, dentro de Leituras.
    var activeView = NAV_PARENT[state.view] || state.view;
    var lh = links.map(function(l) { return '<button data-nav="'+l.view+'" class="'+(activeView===l.view?'active':'')+'" onclick="navigate(\''+l.view+'\')"><i class="fas '+l.icon+'"></i> <span>'+escapeHtml(l.label)+'</span></button>'; }).join('');
    var timerBtn = (state.user && state.user.role !== 'admin') ? '<span id="navbar-study-timer"></span>' : '';
    setTimeout(updateStudyTimerUI, 0);
    var backBtn = _navHistory.length > 0 ? '<button onclick="goBack()" title="Voltar" style="background:none;border:none;color:var(--text-muted);cursor:pointer;width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;transition:all var(--transition);flex-shrink:0" onmouseover="this.style.background=\'var(--surface-hover)\';this.style.color=\'var(--primary)\'" onmouseout="this.style.background=\'none\';this.style.color=\'var(--text-muted)\'"><i class="fas fa-arrow-left"></i></button>' : '';
    return '<nav class="navbar"><div class="navbar-inner"><div style="display:flex;align-items:center;gap:6px;flex-shrink:0"><div class="navbar-brand" onclick="navigate(\''+home+'\')"><div class="logo" style="background:transparent;padding:0;width:32px;height:32px"><img src="/baron-avatar.png" style="width:32px;height:32px;border-radius:50%;object-fit:cover" onerror="this.style.display=\'none\'"></div><span>Barão</span></div>'+backBtn+'</div><div class="navbar-links">'+lh+'</div><div class="navbar-user">'+timerBtn+'<div class="avatar">'+escapeHtml(initial)+'</div><span>'+escapeHtml(state.user?state.user.name:'')+'</span><button class="logout-btn" onclick="handleLogout()" title="Sair"><i class="fas fa-sign-out-alt"></i></button></div></div></nav>';
}
function adminNav() { return [{ view:'admin-dashboard',icon:'fa-th-large',label:'Matérias' },{ view:'admin-users',icon:'fa-users-cog',label:'Usuários' },{ view:'admin-schema',icon:'fa-database',label:'Schema' }]; }
function studentNav() { return [{view:'student-guia',icon:'fa-user-tie',label:'Seu Guia'},{view:'student-dashboard',icon:'fa-table-cells-large',label:'Matérias'},{view:'student-languages',icon:'fa-language',label:'Línguas'},{view:'student-edital',icon:'fa-list-check',label:'Edital'},{view:'student-readings',icon:'fa-book-open',label:'Leituras'},{view:'student-materials',icon:'fa-folder-open',label:'Materiais'},{view:'student-macro-planner',icon:'fa-map',label:'Plano Mestre'},{view:'student-simulado',icon:'fa-pen-to-square',label:'Simulado'},{view:'student-performance',icon:'fa-chart-line',label:'Desempenho'}]; }

/* ============================================================
   VIEW: RESET PASSWORD
   ============================================================ */
function renderResetPassword() {
    return '<div class="login-screen"><div class="login-card"><div class="login-logo" style="background:transparent;padding:0"><img src="/baron-avatar.png" style="width:72px;height:72px;border-radius:50%;object-fit:cover" onerror="this.style.display=\'none\'"></div><h1>Barão</h1><p class="subtitle">Recuperação de Senha</p><div class="login-error" id="reset-error"><i class="fas fa-exclamation-circle"></i><span id="reset-error-msg"></span></div><form id="reset-form"><div class="form-group" style="text-align:left"><label>Seu Usuário</label><input type="text" id="reset-username" placeholder="Digite seu usuário" autocomplete="username" required></div><div class="form-group" style="text-align:left"><label>Nova Senha</label><div class="password-wrapper"><input type="password" id="reset-password" placeholder="Mínimo de 4 caracteres" autocomplete="new-password" required><button type="button" class="password-toggle" id="pw-reset-toggle" tabindex="-1"><i class="fas fa-eye"></i></button></div></div><button type="submit" class="btn btn-primary" id="reset-btn" style="width:100%;justify-content:center;padding:14px"><i class="fas fa-key"></i> Redefinir Senha</button><div style="margin-top:16px;text-align:center"><a href="#" onclick="navigate(\'login\');return false;" style="font-size:.9rem;color:var(--text-muted)">Voltar ao Login</a></div></form></div></div>';
}
function bindResetPassword() {
    var pwT = document.getElementById('pw-reset-toggle');
    if (pwT) pwT.addEventListener('click', function() { var i=document.getElementById('reset-password'),ic=this.querySelector('i'); if(i.type==='password'){i.type='text';ic.className='fas fa-eye-slash';}else{i.type='password';ic.className='fas fa-eye';} });
    var form = document.getElementById('reset-form');
    if (form) form.addEventListener('submit', function(e) {
        e.preventDefault();
        var u=document.getElementById('reset-username').value.trim(), p=document.getElementById('reset-password').value;
        if (!u||!p) { showResetError('Preencha todos os campos.'); return; }
        var btn=document.getElementById('reset-btn'); btn.disabled=true; btn.innerHTML='<i class="fas fa-spinner fa-spin"></i> Atualizando...';
        API.resetPassword(state.resetToken, u, p).then(function() {
            showToast('Senha redefinida com sucesso!', 'success');
            // Remove the reset parameter from the URL cleanly
            if(window.history && window.history.replaceState) {
                var cleanUrl = window.location.protocol + "//" + window.location.host + window.location.pathname;
                window.history.replaceState({path:cleanUrl}, '', cleanUrl);
            }
            state.resetToken = null;
            navigate('login');
        }).catch(function(err) {
            showResetError(err.message); btn.disabled=false; btn.innerHTML='<i class="fas fa-key"></i> Redefinir Senha';
        });
    });
}
function showResetError(msg) { var e=document.getElementById('reset-error'),m=document.getElementById('reset-error-msg'); if(e&&m){m.textContent=msg;e.classList.add('show');setTimeout(function(){e.classList.remove('show');},4000);} }

/* ============================================================
   VIEW: LOGIN
   ============================================================ */
function renderLogin() {
    return '<div class="login-screen"><div class="login-card"><div class="login-logo" style="background:transparent;padding:0"><img src="/baron-avatar.png" style="width:72px;height:72px;border-radius:50%;object-fit:cover" onerror="this.style.display=\'none\'"></div><h1>Barão</h1><p class="subtitle">Seu Coach para o CACD</p><div class="login-error" id="login-error"><i class="fas fa-exclamation-circle"></i><span id="login-error-msg"></span></div><form id="login-form"><div class="form-group" style="text-align:left"><label>Usuário</label><input type="text" id="login-username" placeholder="Digite seu usuário" autocomplete="username" required></div><div class="form-group" style="text-align:left"><label>Senha</label><div class="password-wrapper"><input type="password" id="login-password" placeholder="Digite sua senha" autocomplete="current-password" required><button type="button" class="password-toggle" id="pw-toggle" tabindex="-1"><i class="fas fa-eye"></i></button></div></div><button type="submit" class="btn btn-primary" id="login-btn" style="width:100%;justify-content:center;padding:14px"><i class="fas fa-sign-in-alt"></i> Entrar</button><div style="margin-top: 16px; font-size: 0.9rem;"><a href="mailto:rafaelordanini@gmail.com?subject=Recupera%C3%A7%C3%A3o%20de%20Senha%20-%20EduFlow" style="color: var(--text-muted); text-decoration: underline;">Esqueceu a senha?</a></div></form></div></div>';
}
function bindLogin() {
    var pwT = document.getElementById('pw-toggle');
    if (pwT) pwT.addEventListener('click', function() { var i=document.getElementById('login-password'),ic=this.querySelector('i'); if(i.type==='password'){i.type='text';ic.className='fas fa-eye-slash';}else{i.type='password';ic.className='fas fa-eye';} });
    var form = document.getElementById('login-form');
    if (form) form.addEventListener('submit', function(e) {
        e.preventDefault();
        var u=document.getElementById('login-username').value.trim(), p=document.getElementById('login-password').value;
        if (!u||!p) { showLoginError('Preencha todos os campos.'); return; }
        var btn=document.getElementById('login-btn'); btn.disabled=true; btn.innerHTML='<i class="fas fa-spinner fa-spin"></i> Entrando...';
        API.login(u, p).then(function(data) {
            API.setToken(data.token);
            state.user = data.user;
            navigate(data.user.role==='admin'?'admin-dashboard':'student-guia');
            showToast('Bem-vindo, '+data.user.name+'!','info');
        }).catch(function(err) {
            showLoginError(err.message); btn.disabled=false; btn.innerHTML='<i class="fas fa-sign-in-alt"></i> Entrar';
        });
    });
}
function showLoginError(msg) { var e=document.getElementById('login-error'),m=document.getElementById('login-error-msg'); if(e&&m){m.textContent=msg;e.classList.add('show');setTimeout(function(){e.classList.remove('show');},4000);} }

/* ============================================================
   VIEW: ADMIN DASHBOARD
   ============================================================ */
function renderAdminDashboard() {
    var app = document.getElementById('app');
    app.innerHTML = renderNavbar(adminNav()) + '<div class="container"><div class="page-content"><div class="page-header"><h1>Matérias</h1><button class="btn btn-primary" onclick="handleAddSubject()"><i class="fas fa-plus"></i> Nova Matéria</button></div><div class="loading-spinner" id="subjects-area"><i class="fas fa-spinner"></i> Carregando...</div></div></div>';
    API.getSubjects().then(function(subjects) {
        var area = document.getElementById('subjects-area');
        if (!area) return;
        area.className = '';
        if (subjects.length === 0) { area.innerHTML = '<div class="empty-state"><i class="fas fa-book-open"></i><h3>Nenhuma matéria cadastrada</h3><p>Crie sua primeira matéria para começar.</p></div>'; return; }
        // Fetch lesson counts
        var promises = subjects.map(function(s) { return API.getLessons(s.id).then(function(l) { s._lessonCount = l.length; }); });
        Promise.all(promises).then(function() {
            var cards = subjects.map(function(s) {
                var lc = s._lessonCount || 0;
                return '<div class="card"><div class="card-header"><div><h3>'+escapeHtml(s.name)+'</h3></div><div class="card-actions"><button onclick="handleEditSubject('+s.id+',\''+escapeHtml(s.name).replace(/'/g,"\\'")+'\',\''+escapeHtml(s.description||'').replace(/'/g,"\\'")+'\')"><i class="fas fa-pen"></i></button><button class="danger" onclick="handleDeleteSubject('+s.id+',\''+escapeHtml(s.name).replace(/'/g,"\\'")+'\')" title="Excluir"><i class="fas fa-trash"></i></button></div></div><p>'+escapeHtml(s.description)+'</p><div class="card-meta"><span><i class="fas fa-play-circle"></i> '+lc+' aula'+(lc!==1?'s':'')+'</span></div><div style="margin-top:14px"><button class="btn btn-sm btn-secondary" onclick="navigate(\'admin-subject\',{subjectId:'+s.id+'})"><i class="fas fa-list"></i> Gerenciar Aulas</button></div></div>';
            }).join('');
            area.innerHTML = '<div class="grid">' + cards + '</div>';
        });
    }).catch(function(err) { showToast(err.message, 'error'); });
}

/* ============================================================
   VIEW: ADMIN SUBJECT
   ============================================================ */
function renderAdminSubject() {
    var sid = state.selectedSubjectId;
    var app = document.getElementById('app');
    app.innerHTML = renderNavbar(adminNav()) + '<div class="container"><div class="page-content"><div class="loading-spinner"><i class="fas fa-spinner"></i> Carregando...</div></div></div>';
    Promise.all([API.getSubjects(), API.getLessons(sid)]).then(function(results) {
        var subjects = results[0], lessons = results[1];
        var subject = subjects.find(function(s) { return s.id === sid; });
        if (!subject) { navigate('admin-dashboard'); return; }
        var lessonsHtml = lessons.length > 0 ? '<div class="lesson-list">' + lessons.map(function(l) {
            var us = l.embed_url ? '<span style="color:var(--success);font-size:.75rem"><i class="fas fa-check"></i> embed</span>' : '<span style="color:var(--text-muted);font-size:.75rem">sem link</span>';
            return '<div class="lesson-item"><div class="order-num">'+l.order_index+'</div><div class="lesson-info"><div class="lesson-title">'+escapeHtml(l.title)+'</div><div class="lesson-meta">'+l.duration_minutes+' min &middot; '+us+'</div></div><div class="lesson-actions">'+renderLessonOrderButtons(l, lessons.indexOf(l), lessons.length)+'<button onclick="handleEditLessonApi('+l.id+')"><i class="fas fa-pen"></i></button><button class="danger" onclick="handleDeleteLessonApi('+l.id+',\''+escapeHtml(l.title).replace(/'/g,"\\'")+'\')"><i class="fas fa-trash"></i></button></div></div>';
        }).join('') + '</div>' : '<div class="empty-state" style="padding:40px"><i class="fas fa-video"></i><h3>Nenhuma aula cadastrada</h3></div>';

        app.innerHTML = renderNavbar(adminNav()) + '<div class="container"><div class="page-content">' +
            '<div class="breadcrumb"><a onclick="navigate(\'admin-dashboard\')">Matérias</a><span class="sep"><i class="fas fa-chevron-right"></i></span><span>'+escapeHtml(subject.name)+'</span></div>' +
            '<div class="page-header"><h1>'+escapeHtml(subject.name)+'</h1></div>' +
            '<div class="form-card"><h3><i class="fas fa-plus-circle" style="color:var(--primary);margin-right:6px"></i>Adicionar Aula</h3><form id="add-lesson-form"><div class="form-group"><label>Título da Aula</label><input type="text" id="new-lesson-title" placeholder="Ex: Introdução ao tema" required></div><div class="form-row"><div class="form-group"><label>Link do Google Drive</label><input type="url" id="new-lesson-url" placeholder="https://drive.google.com/file/d/.../view"><div id="url-status" class="url-status"></div></div><div class="form-group" style="max-width:140px"><label>Duração (min)</label><input type="number" id="new-lesson-duration" min="1" value="15" required></div></div><button type="submit" class="btn btn-primary" id="add-lesson-btn"><i class="fas fa-plus"></i> Adicionar Aula</button></form></div>' +
            '<h2 style="font-size:1.2rem;margin-bottom:16px"><i class="fas fa-list-ol" style="color:var(--accent);margin-right:8px;font-size:1rem"></i>Aulas ('+lessons.length+')</h2>' + lessonsHtml +
        '</div></div>';
        bindAdminSubject();
    }).catch(function(err) { showToast(err.message, 'error'); });
}

function bindAdminSubject() {
    var ui = document.getElementById('new-lesson-url');
    if (ui) ui.addEventListener('input', function() {
        var s=document.getElementById('url-status'),u=this.value.trim();
        if(!u){s.innerHTML='';return;}
        var m=u.match(/\/file\/d\/([a-zA-Z0-9_-]+)/)||u.match(/[?&]id=([a-zA-Z0-9_-]+)/);
        if(m){s.innerHTML='<i class="fas fa-check-circle"></i> URL válida';s.className='url-status valid';}
        else{s.innerHTML='<i class="fas fa-times-circle"></i> URL não reconhecida';s.className='url-status invalid';}
    });
    var f = document.getElementById('add-lesson-form');
    if (f) f.addEventListener('submit', function(e) {
        e.preventDefault();
        var t=document.getElementById('new-lesson-title').value.trim(), u=document.getElementById('new-lesson-url').value.trim(), d=parseInt(document.getElementById('new-lesson-duration').value,10)||15;
        if(!t){showToast('Preencha o título','error');return;}
        var btn=document.getElementById('add-lesson-btn'); btn.disabled=true;
        API.createLesson({ subject_id:state.selectedSubjectId, title:t, drive_url:u, duration_minutes:d }).then(function() {
            showToast('Aula adicionada!'); render();
        }).catch(function(err) { showToast(err.message,'error'); btn.disabled=false; });
    });
}

/* ============================================================
   VIEW: ADMIN USERS
   ============================================================ */
function renderAdminUsers() {
    var app = document.getElementById('app');
    app.innerHTML = renderNavbar(adminNav()) + '<div class="container"><div class="page-content"><div class="page-header"><h1>Gerenciar Usuários</h1><button class="btn btn-primary" onclick="handleAddUser()"><i class="fas fa-user-plus"></i> Novo Usuário</button></div><div class="loading-spinner" id="users-area"><i class="fas fa-spinner"></i> Carregando...</div></div></div>';
    API.getUsers().then(function(users) {
        var area = document.getElementById('users-area');
        if (!area) return;
        area.className = '';
        var ac = users.filter(function(u){return u.role==='admin';}).length;
        var sc = users.filter(function(u){return u.role==='student';}).length;
        var rows = users.map(function(u) {
            var self = state.user && state.user.id === u.id;
            return '<tr><td><strong>'+escapeHtml(u.name)+'</strong>'+(self?' <span style="font-size:.75rem;color:var(--primary)">(você)</span>':'')+'</td><td class="mono">'+escapeHtml(u.username)+'</td><td><span class="role-badge '+u.role+'">'+(u.role==='admin'?'Admin':'Aluno')+'</span></td><td class="actions-cell"><button onclick="handleEditUserApi('+u.id+')"><i class="fas fa-pen"></i></button>'+(self?'':'<button class="danger" onclick="handleDeleteUserApi('+u.id+',\''+escapeHtml(u.name).replace(/'/g,"\\'")+'\')"><i class="fas fa-trash"></i></button>')+'</td></tr>';
        }).join('');
        area.innerHTML = '<div style="display:flex;gap:16px;margin-bottom:24px;flex-wrap:wrap"><div class="card" style="flex:1;min-width:140px;padding:18px;cursor:default"><div class="card-meta" style="margin-bottom:4px"><i class="fas fa-users" style="color:var(--primary)"></i> Total</div><div style="font-size:1.5rem;font-weight:700;font-family:Fraunces,serif">'+users.length+'</div></div><div class="card" style="flex:1;min-width:140px;padding:18px;cursor:default"><div class="card-meta" style="margin-bottom:4px"><i class="fas fa-user-shield" style="color:var(--accent)"></i> Admins</div><div style="font-size:1.5rem;font-weight:700;font-family:Fraunces,serif">'+ac+'</div></div><div class="card" style="flex:1;min-width:140px;padding:18px;cursor:default"><div class="card-meta" style="margin-bottom:4px"><i class="fas fa-user-graduate" style="color:var(--primary)"></i> Alunos</div><div style="font-size:1.5rem;font-weight:700;font-family:Fraunces,serif">'+sc+'</div></div></div><div class="form-card" style="padding:0;overflow:auto"><table class="user-table"><thead><tr><th>Nome</th><th>Usuário</th><th>Perfil</th><th>Ações</th></tr></thead><tbody>'+rows+'</tbody></table></div>';
    }).catch(function(err) { showToast(err.message, 'error'); });
}

/* ============================================================
   VIEW: ADMIN SCHEMA (static — same as before)
   ============================================================ */
function renderAdminSchema() {
    var app = document.getElementById('app');
    app.innerHTML = renderNavbar(adminNav()) + '<div class="container"><div class="page-content"><div class="page-header"><h1><i class="fas fa-database" style="color:var(--accent);font-size:1.4rem;margin-right:8px"></i>Schema do Banco</h1></div><p style="color:var(--text-secondary);margin-bottom:24px">As tabelas abaixo estão no Supabase (PostgreSQL). Veja o arquivo <code style="background:var(--code-bg);padding:2px 6px;border-radius:4px;font-size:.85rem">sql/schema.sql</code> no projeto.</p><div style="background:var(--code-bg);border:1px solid var(--border);border-radius:var(--radius-md);padding:20px;font-family:monospace;font-size:.84rem;line-height:1.7;overflow-x:auto;white-space:pre;color:var(--text)">-- users (id, username, password_hash, name, role, created_at)\n-- subjects (id, name, description, created_at, updated_at)\n-- lessons (id, subject_id → subjects, title, drive_url, embed_url, duration_minutes, order_index, created_at)\n-- progress (id, user_id → users, lesson_id → lessons, current_time_seconds, completed, last_accessed)\n--   UNIQUE(user_id, lesson_id)</div></div></div>';
}

/* ============================================================
   VIEW: STUDENT PLANNER
   ============================================================ */
function renderStudentPlanner() {
    var app = document.getElementById('app');
    var nav = renderNavbar(studentNav());
    app.innerHTML = nav + '<div class="container"><div class="page-content">' +
        zenTitle('fa-calendar-check', 'Plano de Hoje', 'Seu caminho diário rumo à aprovação. Foco, constância e estratégia.') +
        '<div id="master-week-panel" style="margin-bottom:20px"><div class="loading-spinner" style="font-size:.85rem"><i class="fas fa-spinner fa-spin"></i> Verificando Plano Mestre…</div></div>' +
        '<div class="planner-form" id="planner-form">' +
          '<div class="planner-controls">' +
            '<div><div style="font-family:Cormorant Garamond,serif;font-size:1.35rem;font-weight:700;color:var(--text-strong);margin-bottom:14px">Quantas horas você tem disponíveis hoje?</div>' +
              '<div class="hours-selector">' +
                '<button class="hours-btn" onclick="selectHours(this,1)">1h</button><button class="hours-btn" onclick="selectHours(this,2)">2h</button><button class="hours-btn" onclick="selectHours(this,3)">3h</button><button class="hours-btn" onclick="selectHours(this,4)">4h</button><button class="hours-btn" onclick="selectHours(this,5)">5h</button><button class="hours-btn" onclick="selectHours(this,6)">6h</button><button class="hours-btn" onclick="selectHours(this,8)">8h</button>' +
              '</div><input type="hidden" id="planner-hours" value="3"></div>' +
            '<div><label style="font-size:.9rem;color:var(--text-strong);font-weight:600">Observações <span style="color:var(--text-muted);font-weight:500">(opcional)</span></label>' +
              '<textarea id="planner-obs" placeholder="Ex.: Preciso revisar gramática, reler resumos, etc." style="margin-top:8px;min-height:78px"></textarea></div>' +
          '</div>' +
          '<button class="btn btn-primary" style="margin-top:20px;width:100%;justify-content:center;padding:14px" onclick="gerarPlano()"><i class="fas fa-magic"></i> Gerar Plano com IA</button>' +
        '</div>' +
        '<div id="plan-output" class="plan-output" style="display:none"></div>' +
        '<div class="history-section" id="history-section" style="display:none">' +
          '<h2><i class="fas fa-history"></i> Histórico de Planos</h2>' +
          '<div id="history-list"><div class="loading-spinner"><i class="fas fa-spinner"></i> Carregando histórico...</div></div>' +
        '</div>' +
        '</div></div>';
    // pre-select 3h
    var btns = document.querySelectorAll('.hours-btn');
    btns.forEach(function(b) { if (b.textContent === '3h') b.classList.add('active'); });
    // Load Plano Mestre current week + plan history in parallel
    Promise.all([
        API.request('GET', '/api/plans?kind=macro').catch(function(){ return null; }),
        API.getPlansHistory().catch(function(){ return []; })
    ]).then(function(results) {
        renderMasterWeekPanel(results[0]);
        renderPlansHistory(results[1]);
    });
}


function getSequentialMacroStudyDate(planJson, requestedDate) {
    var target = requestedDate || diaDeEstudoHoje();
    var pending = [];
    (planJson && planJson.semanas || []).forEach(function(week) {
        (week.materias || []).forEach(function(item) {
            if (item && item.tipo === 'estudo' && !item.done && item.data) pending.push(item);
        });
    });
    pending.sort(function(a, b) { return String(a.data).localeCompare(String(b.data)) || Number(a.dia || 0) - Number(b.dia || 0); });
    return pending.length && pending[0].data <= target ? pending[0].data : target;
}

function atualizarDatasMacroPlan() {
    var btn = document.getElementById('macro-reschedule-btn');
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Atualizando datas…'; }
    API.request('PUT', '/api/plans?kind=macro', { action: 'reschedule_from_pending' }).then(function(resp) {
        showToast('Datas do Plano Mestre atualizadas a partir de hoje.', 'success');
        var out = document.querySelector('#macro-main-area .macro-output') || document.getElementById('macro-output');
        if (resp && resp.plan_json && out) renderMacroPlan(resp.plan_json, out);
        renderStudentMacroPlan();
    }).catch(function(err) {
        showToast(err.message || 'Erro ao atualizar datas do Plano Mestre', 'error');
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-calendar-day"></i> Atualizar datas atrasadas'; }
    });
}

function avancarPlanoParaProximoDia() {
    var btn = document.getElementById('advance-study-day-btn');
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Avançando…'; }
    API.request('PUT', '/api/plans?kind=macro', { action: 'advance_day' }).then(function() {
        showToast('Próximo dia antecipado. O Plano de Hoje e o Plano Mestre foram atualizados.', 'success');
        renderStudentPlanner();
    }).catch(function(err) {
        showToast(err.message || 'Erro ao avançar o plano', 'error');
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-forward-step"></i> Passar para o próximo dia'; }
    });
}

// Decks do Rafael no Noji (app de flashcards). O Noji não tem conexão para outros sites,
// então o portal só abre o app ou o site.
var NOJI_URL = 'https://noji.io/decks';

// Datas sempre como DD/MM/AAAA (pedido do Rafael). Aceita "AAAA-MM-DD", ISO com hora ou Date.
function fmtData(value) {
    if (!value) return '';
    var m = typeof value === 'string' && value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return m[3] + '/' + m[2] + '/' + m[1];
    var d = value instanceof Date ? value : new Date(value);
    if (isNaN(d.getTime())) return String(value);
    var parts = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' }).formatToParts(d);
    function get(t) { return (parts.find(function(x) { return x.type === t; }) || {}).value || ''; }
    return get('day') + '/' + get('month') + '/' + get('year');
}

function renderMasterWeekPanel(macro, opts) {
    var calm = !!(opts && opts.calm);
    var panel = document.getElementById('master-week-panel');
    if (!panel) return;
    if (!macro || !macro.plan_json) {
        panel.innerHTML = '<div style="background:var(--surface-hover);border:1px solid var(--border);border-radius:var(--radius-md);padding:14px 16px;font-size:.85rem;color:var(--text-muted)">' +
            '<i class="fas fa-road" style="margin-right:6px"></i> Você ainda não tem um Plano Mestre. ' +
            '<a onclick="navigate(\'student-macro-planner\')" style="cursor:pointer;color:var(--primary);font-weight:600">Criar agora →</a>' +
        '</div>';
        return;
    }
    var today = diaDeEstudoHoje();
    var studyDate = getSequentialMacroStudyDate(macro.plan_json, today);
    var isSequentialCatchUp = studyDate !== today;
    var semanas = macro.plan_json.semanas || [];
    var currentWeek = semanas.find(function(s) { return s.dataInicio && s.dataFim && studyDate >= s.dataInicio && studyDate <= s.dataFim; });
    if (!currentWeek) {
        // Find the next upcoming week
        currentWeek = semanas.find(function(s) { return s.dataInicio && today < s.dataInicio; });
    }
    if (!currentWeek) { panel.innerHTML = ''; return; }

    var materias = currentWeek.materias || [];
    var todayLessons = materias.filter(function(m) { return m.data === studyDate; });
    var isTodayInWeek = currentWeek.dataInicio && currentWeek.dataFim && studyDate >= currentWeek.dataInicio && studyDate <= currentWeek.dataFim;
    var showingToday = macro.plan_json.macro_plan_version >= 3 && isTodayInWeek;
    var isRestToday = (currentWeek.datasDescanso || []).indexOf(studyDate) !== -1;
    if (showingToday) materias = todayLessons;
    // Hoje fora do plano (ex.: o plano começa amanhã): mostra só o próximo dia
    // de estudo, e não a semana inteira, que parecia tarefa para hoje.
    var nextStudyDate = null;
    if (!isTodayInWeek) {
        var upcoming = semanas.reduce(function(acc, w) { return acc.concat(w.materias || []); }, [])
            .filter(function(m) { return m.data && m.data >= today; })
            .sort(function(a, b) { return a.data < b.data ? -1 : (a.data > b.data ? 1 : 0); });
        if (upcoming.length) {
            nextStudyDate = upcoming[0].data;
            materias = upcoming.filter(function(m) { return m.data === nextStudyDate; });
        }
    }
    var noTasksToday = showingToday && !isRestToday && materias.length === 0;
    var pendingStudy = materias.filter(function(m) { return m.tipo === 'estudo' && !m.done; });
    var pendingReview = materias.filter(function(m) { return m.tipo === 'revisao' && !m.done; });
    var doneCount = materias.filter(function(m) { return m.done; }).length;
    var hasFutureItems = semanas.some(function(week) {
        return (week.materias || []).some(function(item) { return item.data && item.data > today; });
    });

    var carriedIds = (macro.plan_json.rolloverDate === today && macro.plan_json.rolloverPendentes) || [];
    var itemsHtml = materias.map(function(m) {
        var isRev = m.tipo === 'revisao';
        var isRead = m.tipo === 'leitura' || m.tipo === 'revisao_diaria';
        var isNoji = m.tipo === 'revisao_diaria';
        var carried = !calm && carriedIds.indexOf(m.id) >= 0 && m.data === today;
        var isDone = !!m.done;
        var checkClass = isDone ? (isRev ? 'checked-rev' : 'checked') : '';
        var checkIcon = isDone ? '<i class="fas fa-check"></i>' : '';
        var mId = m.id || '';
        var scheduled = m.data ? '<div style="font-size:.78rem;color:var(--primary);margin-top:4px"><i class="fas fa-calendar-day" style="margin-right:5px"></i>Dia ' + (m.dia || '') + ' · ' + fmtData(m.data) + '</div>' : '';
        var actBtns = isRead ? (isNoji ? '<a class="macro-link-btn lesson" style="font-size:.72rem;padding:3px 8px" href="' + NOJI_URL + '" target="_blank" rel="noopener"><i class="fas fa-layer-group"></i> Abrir o Noji</a>' : '') : '<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap">' +
            '<button class="macro-link-btn lesson" style="font-size:.72rem;padding:3px 8px" onclick="abrirAulasPlano(' + _jsNull(m.subject_id) + ',' + _jsNull(m.lesson_id) + ')">' +
                '<i class="fas fa-play-circle"></i> Ver aulas</button>' +
            (['ES', 'FR'].indexOf(practiceLangCode(m.nome)) >= 0 ? '' :
            '<button class="macro-link-btn exercise" style="font-size:.72rem;padding:3px 8px" onclick="abrirRevisaoPlano(' + _js(m.nome || '') + ',' + _js(m.topico || '') + ',' + _jsNull(m.lesson_id) + ',' + _js(m.lesson_title || '') + ')">' +
                '<i class="fas fa-question-circle"></i> ' + (isRev ? 'Fazer exercícios' : 'Praticar questões') + '</button>') +
        '</div>';
        return '<div id="mitem-' + escapeHtml(mId) + '" class="card planner-task tipo-' + (isRev ? 'revisao' : 'estudo') + (isDone ? ' done-item' : '') + '">' +
            '<div class="macro-check ' + checkClass + '" onclick="toggleMacraItem(' + _js(mId) + ',' + !isDone + ')" title="Marcar como ' + (isDone ? 'pendente' : 'concluído') + '">' + checkIcon + '</div>' +
            '<div style="min-width:0">' +
              '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:4px"><span class="macro-badge ' + (isRev ? 'revisao' : 'estudo') + '">' + (isRev ? 'Revisão' : (isNoji ? 'Flashcards' : (isRead ? 'Leitura' : 'Estudo'))) + '</span><h3 style="font-size:1.35rem;margin:0' + (isDone ? ';text-decoration:line-through;color:var(--text-muted)' : '') + '">' + escapeHtml(m.nome) + '</h3></div>' +
              '<div style="font-size:.92rem;color:var(--text-secondary)">' + escapeHtml(isRead ? (((m.atividades || [])[0] || {}).descricao || m.topico || '') : (m.topico || '')) + '</div>' +
              (carried ? '<div style="font-size:.78rem;color:var(--warning,#d97706);margin-top:4px"><i class="fas fa-rotate-right" style="margin-right:5px"></i>Ficou do dia anterior</div>' : '') +
              (m.horario || m.parte ? '<div style="font-size:.78rem;color:var(--text-secondary);margin-top:4px"><i class="fas fa-clock" style="margin-right:5px"></i>' +
                  escapeHtml([m.horario === 'trabalho' ? 'No horário do trabalho' : (m.horario === 'noite' ? 'À noite' : (m.horario ? 'De manhã' : '')),
                    m.duration_minutes ? m.duration_minutes + ' min' : '',
                    m.parte ? 'parte ' + m.parte + ' de ' + m.partes : ''].filter(Boolean).join(' · ')) + '</div>' : '') + scheduled +
            '</div>' +
            '<div class="planner-actions">' + actBtns + '</div>' +
            '<button class="btn btn-secondary btn-sm planner-expand" style="width:40px;height:40px;padding:0;justify-content:center" title="Ver detalhes da aula" aria-expanded="false" onclick="togglePlannerDetail(this,' + _js(mId) + ',' + _jsNull(isRead ? null : m.lesson_id) + ')"><i class="fas fa-chevron-down"></i></button>' +
            '<div class="planner-detail" hidden>' + plannerDetailHtml(m) + '</div>' +
        '</div>';
    }).join('');

    var pct = materias.length > 0 ? Math.round(doneCount / materias.length * 100) : 0;
    var provaDateValue = macro.plan_json.modoPlanejamento === 'data_prova' ? macro.plan_json.dataProva : null;
    var provaDate = provaDateValue ? new Date(provaDateValue + 'T12:00:00') : null;
    var daysLeft = provaDate ? Math.max(0, Math.ceil((provaDate - new Date()) / 86400000)) : null;

    panel.innerHTML =
        '<div class="card" style="margin-bottom:20px;padding:26px 28px">' +
          '<div style="display:grid;grid-template-columns:1fr auto;align-items:center;gap:22px">' +
            '<div style="display:flex;align-items:center;gap:18px">' +
              '<div class="subject-icon"><i class="fas fa-calendar-plus"></i></div><div>' +
              '<h2 style="font-size:1.55rem;margin:0">Plano Mestre — ' + (isRestToday ? 'Descanso de Hoje' : (showingToday ? (isSequentialCatchUp && !calm ? 'Próxima etapa pendente' : 'Tarefas de Hoje') : (nextStudyDate ? 'Próximo dia de estudo' : 'Semana ' + (currentWeek.semana || '')))) + '</h2>' +
              '<div style="font-size:.9rem;color:var(--text-secondary);margin-top:4px">' +
                (nextStudyDate ? 'Nada para hoje. Seu plano segue em ' + fmtData(nextStudyDate) + '.' : (currentWeek.dataInicio ? fmtData(currentWeek.dataInicio) + ' a ' + fmtData(currentWeek.dataFim) : '')) +
                (isSequentialCatchUp && !calm ? ' · retomando ' + fmtData(studyDate) : '') +
                (daysLeft !== null && !calm ? ' · ' + daysLeft + ' dias para a prova' : '') +
              '</div>' +
            '</div></div>' +
            (calm ? '' : '<div style="display:flex;align-items:center;gap:18px;flex-wrap:wrap"><div><div style="font-size:1.35rem;font-weight:800;color:var(--primary)">' + doneCount + '/' + materias.length + '</div><div style="font-size:.82rem;color:var(--text-secondary)">concluídos</div></div><div style="width:220px;max-width:40vw"><div class="card-progress-bar"><div class="fill" style="width:' + pct + '%"></div></div><div style="font-size:.78rem;color:var(--text-muted);margin-top:4px;text-align:right">' + pct + '%</div></div><a onclick="navigate(\'student-macro-planner\')" style="cursor:pointer;color:var(--primary);font-weight:700">Ver plano completo <i class="fas fa-arrow-right"></i></a></div>') +
          '</div>' +
        '</div>' +
          '<div style="display:flex;flex-direction:column;gap:10px">' +
            itemsHtml +
            (isRestToday ? '<div style="padding:16px 0;font-size:.9rem;color:var(--primary);font-weight:600"><i class="fas fa-mug-hot"></i> Dia reservado para descanso. Não há aulas nem revisões agendadas.</div>' : (noTasksToday ? '<div style="padding:16px 0;font-size:.9rem;color:var(--text-secondary);font-weight:600"><i class="fas fa-calendar-check"></i> Nenhuma tarefa agendada para hoje.</div>' : (pendingStudy.length === 0 && pendingReview.length === 0 ? '<div style="padding:12px 0;font-size:.85rem;color:var(--success);font-weight:600"><i class="fas fa-check-circle"></i> Tarefas concluídas! Excelente trabalho.</div>' : ''))) +
          '</div>' +
          '<div style="padding:18px 10px;font-size:.9rem;color:var(--text-secondary)">' +
            '<i class="fas fa-magic" style="color:var(--accent);margin-right:5px"></i>' +
            (isSequentialCatchUp && !calm ? 'Há estudo pendente em data anterior; o Plano de Hoje seguirá esta etapa antes de avançar.' : (isRestToday ? 'O Plano Mestre reservou hoje para descanso.' : (noTasksToday ? 'O Plano Mestre não possui tarefas para esta data.' : (nextStudyDate ? 'Estes itens são de ' + fmtData(nextStudyDate) + ', não de hoje.' : 'O plano de hoje será gerado levando em conta os itens pendentes desta data.')))) +
          '</div>' +
          (showingToday && !macro.plan_json.modoGrade && pendingStudy.length === 0 && pendingReview.length === 0 && hasFutureItems
            ? '<div style="display:flex;justify-content:flex-end;padding:0 10px 8px"><button id="advance-study-day-btn" class="btn btn-primary" onclick="avancarPlanoParaProximoDia()"><i class="fas fa-forward-step"></i> Passar para o próximo dia</button></div>'
            : '');
}

function renderPlansHistory(plans) {
        var section = document.getElementById('history-section');
        var list = document.getElementById('history-list');
        if (!section || !list) return;
        if (!plans || plans.length === 0) { section.style.display = 'none'; return; }
        section.style.display = 'block';
        // Check if today's plan already exists and show it
        var today = diaDeEstudoHoje();
        var todayPlan = plans.find(function(p) { return p.plan_date === today; });
        if (todayPlan) {
            var out = document.getElementById('plan-output');
            if (out && out.style.display === 'none') {
                out.style.display = 'block';
                renderPlano(todayPlan.plan_json);
            }
        }
        list.innerHTML = plans.map(function(p, idx) {
            var dateStr = p.plan_date ? new Date(p.plan_date + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) : '';
            var blocos = (p.plan_json && p.plan_json.blocos) ? p.plan_json.blocos.length + ' blocos' : '';
            return '<div class="history-card" onclick="toggleHistoryCard(this,' + idx + ')">' +
                '<div class="history-card-header">' +
                  '<div><div class="history-card-date"><i class="fas fa-calendar-check" style="color:var(--primary);margin-right:6px"></i>' + escapeHtml(dateStr) + '</div>' +
                  '<div class="history-card-meta">' + escapeHtml(p.hours_available + 'h disponíveis') + (p.focus_subjects ? ' · ' + escapeHtml(p.focus_subjects) : '') + (blocos ? ' · ' + blocos : '') + '</div></div>' +
                  '<i class="fas fa-chevron-down" style="color:var(--text-muted);transition:transform .2s ease"></i>' +
                '</div>' +
                '<div class="history-card-body" id="hcb-' + idx + '">' +
                  renderPlanoInline(p.plan_json) +
                '</div>' +
            '</div>';
        }).join('');
}

function loadPlansHistory() {
    API.getPlansHistory().then(renderPlansHistory).catch(function() { /* silently ignore */ });
}

function toggleHistoryCard(card, idx) {
    var body = document.getElementById('hcb-' + idx);
    var icon = card.querySelector('.fa-chevron-down,.fa-chevron-up');
    if (!body) return;
    var isOpen = body.classList.contains('open');
    body.classList.toggle('open', !isOpen);
    if (icon) { icon.className = isOpen ? 'fas fa-chevron-down' : 'fas fa-chevron-up'; icon.style.transform = isOpen ? '' : 'rotate(180deg)'; }
}

function renderPlanoInline(plan) {
    if (!plan) return '<p style="color:var(--text-muted);font-size:.88rem">Plano sem dados.</p>';
    var recTag = { 'Alta': 'tag-alta', 'Média': 'tag-media', 'Baixa': 'tag-baixa' };
    var blocosHtml = (plan.blocos || []).map(function(b) {
        var tags = '';
        if (b.recorrencia) tags += '<span class="tag ' + (recTag[b.recorrencia] || '') + '">' + b.recorrencia + '</span>';
        if (b.materia) tags += '<span class="tag tag-mat">' + escapeHtml(b.materia) + '</span>';
        return '<div class="plan-block">' +
            '<div class="plan-block-time"><i class="fas fa-clock"></i> ' + escapeHtml(b.horario || '') + '</div>' +
            '<div class="plan-block-body"><div style="font-weight:600;font-size:.9rem">' + escapeHtml(b.titulo || '') + '</div>' +
            (b.descricao ? '<div style="font-size:.82rem;color:var(--text-secondary);margin-top:4px">' + escapeHtml(b.descricao) + '</div>' : '') +
            (tags ? '<div class="plan-block-tags" style="margin-top:6px">' + tags + '</div>' : '') +
            '</div></div>';
    }).join('');
    return '<div class="plan-blocks" style="margin-bottom:0">' + blocosHtml + '</div>' +
        (plan.dicaDoDia ? '<div class="plan-dica" style="margin-top:10px"><i class="fas fa-lightbulb"></i> ' + escapeHtml(plan.dicaDoDia) + '</div>' : '');
}

function selectHours(btn, h) {
    document.querySelectorAll('.hours-btn').forEach(function(b) { b.classList.remove('active'); });
    btn.classList.add('active');
    document.getElementById('planner-hours').value = h;
}

function gerarPlano() {
    var hours = parseFloat(document.getElementById('planner-hours').value) || 3;
    var obs = (document.getElementById('planner-obs').value || '').trim();
    var out = document.getElementById('plan-output');
    out.style.display = 'block';
    out.innerHTML = '<div class="plan-loading"><img src="/baron-reading-sm.png" style="width:56px;height:56px;border-radius:50%;animation:pulse 1.5s ease-in-out infinite" onerror="this.style.display=\'none\'"><p>O Barão está elaborando seu plano personalizado…</p></div>';
    baronFloatPose('reading', 8000);
    API.request('POST', '/api/plans?kind=daily', { horasDisponiveis: hours, observacoes: obs }).then(function(plan) {
        renderPlano(plan);
        loadPlansHistory();
        if (plan._masterWeek) renderMasterWeekPanel({ plan_json: { semanas: [plan._masterWeek] } });
    }).catch(function(err) {
        out.innerHTML = '<div style="color:var(--danger);padding:20px;text-align:center"><i class="fas fa-exclamation-triangle"></i> ' + escapeHtml(err.message) + '</div>';
    });
}


function formatPlanPause(pause) {
    if (pause == null) return '';
    if (typeof pause === 'string' || typeof pause === 'number') return String(pause);
    if (typeof pause !== 'object') return String(pause);

    var parts = [];
    if (pause.horario) parts.push(pause.horario);
    if (pause.tipo) parts.push(pause.tipo);
    if (pause.duracaoMin) parts.push(pause.duracaoMin + 'min');
    if (pause.descricao) parts.push(pause.descricao);
    return parts.length ? parts.join(' — ') : '';
}

function renderPlano(plan) {
    var out = document.getElementById('plan-output');
    var recTag = { 'Alta': 'tag-alta', 'Média': 'tag-media', 'Baixa': 'tag-baixa' };
    var blocosHtml = (plan.blocos || []).map(function(b) {
        var tags = '';
        if (b.recorrencia) tags += '<span class="tag ' + (recTag[b.recorrencia] || '') + '">' + b.recorrencia + '</span>';
        if (b.materia) tags += '<span class="tag tag-mat">' + escapeHtml(b.materia) + '</span>';
        if (b.tipo) tags += '<span class="tag tag-tipo">' + escapeHtml(b.tipo) + '</span>';
        return '<div class="plan-block">' +
            '<div class="plan-block-time"><i class="fas fa-clock"></i> ' + escapeHtml(b.horario || '') + ' <span style="font-size:.8rem;color:var(--text-muted)">(' + (b.duracaoMin || '') + 'min)</span></div>' +
            '<div class="plan-block-body">' +
              '<div style="font-weight:600;font-size:1rem;margin-bottom:4px">' + escapeHtml(b.titulo || '') + '</div>' +
              (b.descricao ? '<div style="font-size:.88rem;color:var(--text-secondary);margin-bottom:8px">' + escapeHtml(b.descricao) + '</div>' : '') +
              (tags ? '<div class="plan-block-tags">' + tags + '</div>' : '') +
            '</div>' +
        '</div>';
    }).join('');
    var pausas = (plan.pausas || []).map(formatPlanPause).filter(Boolean);
    var pausasHtml = pausas.length ? '<div style="font-size:.85rem;color:var(--text-muted);margin-top:8px"><i class="fas fa-coffee"></i> Pausas: ' + pausas.map(escapeHtml).join(' · ') + '</div>' : '';
    out.innerHTML =
        '<div class="baron-header">' +
          '<div class="baron-avatar"><img src="/baron-pointing-sm.png" alt="Barão" onerror="this.src=\'/baron-avatar.png\'"></div>' +
          '<div>' +
            '<div style="font-weight:700;font-size:1.05rem">Barão</div>' +
            '<div style="font-size:.88rem;color:var(--text-secondary)">' + escapeHtml(plan.saudacao || '') + '</div>' +
          '</div>' +
        '</div>' +
        (plan.resumoDia ? '<div style="background:var(--primary-light);border-left:4px solid var(--primary);padding:14px 16px;border-radius:0 var(--radius-md) var(--radius-md) 0;margin-bottom:20px;font-size:.93rem;line-height:1.6">' + escapeHtml(plan.resumoDia) + '</div>' : '') +
        '<div class="plan-blocks">' + blocosHtml + '</div>' +
        pausasHtml +
        (plan.dicaDoDia ? '<div class="plan-dica"><i class="fas fa-lightbulb"></i> <strong>Dica do dia:</strong> ' + escapeHtml(plan.dicaDoDia) + '</div>' : '') +
        '<div style="text-align:center;margin-top:20px;font-size:.82rem;color:var(--text-muted)"><i class="fas fa-clock"></i> Total: ' + (plan.totalHorasEstudo || '') + 'h de estudo</div>';
}

/* ============================================================
   VIEW: STUDENT DASHBOARD
   ============================================================ */
function renderStudentDashboard() {
    var app = document.getElementById('app');
    var langs = false;
    applyTrackTheme(false);
    var nav = renderNavbar(studentNav());
    app.innerHTML = nav + '<div class="container"><div class="page-content">' +
        '<div class="subjects-intro">' +
          '<div><h1 style="font-size:3.25rem;margin-bottom:8px">' + (langs ? 'Minhas Línguas' : 'Minhas Matérias') + '</h1><p class="page-subtitle">' + (langs ? 'Inglês, Francês e Espanhol em uma trilha própria, no seu ritmo.' : 'O núcleo duro do CACD: acompanhe seu progresso e foque no que realmente importa.') + '</p><div class="decor-line"></div></div>' +
          '<div class="zen-hero" style="min-height:150px;margin-bottom:0;padding:22px 28px;justify-content:flex-end"><div style="text-align:right"><p style="max-width:420px">' + (langs ? 'Um pouco de língua todo dia rende mais do que uma maratona na véspera.' : 'Disciplina serena, estudo profundo e constância para chegar à prova com clareza.') + '</p></div></div>' +
        '</div>' +
        '<div class="loading-spinner" id="student-area"><i class="fas fa-spinner"></i> Carregando...</div></div></div>';
    Promise.all([API.getSubjects(), API.getProgress()]).then(function(results) {
        var subjects = results[0], progressList = results[1];
        var area = document.getElementById('student-area');
        if (!area) return;
        area.className = '';
        subjects = subjects.filter(function(s) { return isLanguageSubject(s.name) === langs; });
        if (subjects.length === 0) { area.innerHTML = '<div class="empty-state"><i class="fas fa-book-open"></i><h3>' + (langs ? 'Nenhuma língua disponível' : 'Nenhuma matéria disponível') + '</h3></div>'; return; }
        // Build progress map and fetch lesson counts
        var pMap = {};
        progressList.forEach(function(p) { pMap[p.lesson_id] = p; });
        var promises = subjects.map(function(s) { return API.getLessons(s.id).then(function(ls) { s._lessons = ls; }); });
        Promise.all(promises).then(function() {
            var cards = subjects.map(function(s) {
                var ls = s._lessons || [], comp = 0;
                ls.forEach(function(l) { if (pMap[l.id] && pMap[l.id].completed) comp++; });
                var pct = ls.length > 0 ? Math.round(comp/ls.length*100) : 0;
                return '<div class="card subject-card" onclick="navigate(\'student-subject\',{subjectId:'+s.id+'})" style="cursor:pointer">' +
                    '<div class="subject-card-top">' +
                      '<div class="subject-icon"><i class="fas ' + subjectIcon(s.name) + '"></i></div>' +
                      '<div style="min-width:0;flex:1"><h3>'+escapeHtml(s.name)+'</h3>' +
                        '<div class="card-meta"><span><i class="fas fa-play-circle"></i> '+ls.length+' aulas</span><span><i class="fas fa-check-circle"></i> '+comp+'/'+ls.length+' concluídas</span></div></div>' +
                      '<span class="card-tag student subject-percent">'+pct+'%</span>' +
                    '</div>' +
                    (s.description ? '<p style="margin:0;color:var(--text-secondary)">'+escapeHtml(s.description)+'</p>' : '') +
                    '<div class="card-progress-bar"><div class="fill" style="width:'+pct+'%"></div></div>' +
                '</div>';
            }).join('');
            area.innerHTML = '<div class="grid">' + cards + '</div>';
        });
    }).catch(function(err) { showToast(err.message, 'error'); });
}

/* ============================================================
   VIEW: STUDENT SUBJECT
   ============================================================ */
function renderStudentSubject(preserveScroll) {
    var sid = state.selectedSubjectId;
    var app = document.getElementById('app');
    var nav = renderNavbar(studentNav());
    app.innerHTML = nav + '<div class="container"><div class="page-content"><div class="loading-spinner"><i class="fas fa-spinner"></i> Carregando...</div></div></div>';
    Promise.all([API.getSubjects(), API.getLessons(sid), API.getProgress()]).then(function(res) {
        var subjects=res[0], lessons=res[1], progressList=res[2];
        var subject = subjects.find(function(s){return s.id===sid;});
        if (!subject) { navigate('student-dashboard'); return; }
        var pMap = {};
        progressList.forEach(function(p) { pMap[p.lesson_id] = p; });
        var lh = lessons.length > 0 ? '<div class="lesson-list">' + lessons.map(function(l, index) {
            var p = pMap[l.id];
            var sc = p&&p.completed?'complete':(p&&p.current_time_seconds>0?'in-progress':'pending');
            var si = p&&p.completed?'fa-check-circle':(p&&p.current_time_seconds>0?'fa-clock':'fa-circle');
            var sl = p&&p.completed?'Concluída':(p&&p.current_time_seconds>0?formatTime(p.current_time_seconds):'Não iniciada');
            return '<div class="lesson-item clickable" data-aula="'+l.id+'" onclick="navigate(\'student-lesson\',{lessonId:'+l.id+'})" style="cursor:pointer"><div class="order-num">'+l.order_index+'</div><div class="lesson-info"><div class="lesson-title">'+escapeHtml(l.title)+'</div><div class="lesson-meta">'+(l.duration_minutes>0?l.duration_minutes+' min &middot; ':'')+sl+'</div></div><div class="status-icon '+sc+'"><i class="fas '+si+'"></i></div><div class="lesson-actions">'+renderLessonOrderButtons(l,index,lessons.length)+'<button type="button" class="danger" title="Excluir aula permanentemente" aria-label="Excluir aula '+escapeHtml(l.title)+' permanentemente" onclick="event.stopPropagation();handleDeleteLessonApi('+l.id+',\''+escapeHtml(l.title).replace(/'/g,"\\'")+'\')"><i class="fas fa-trash"></i></button></div></div>';
        }).join('') + '</div>' : '<div class="empty-state" style="padding:40px"><i class="fas fa-video"></i><h3>Nenhuma aula disponível</h3></div>';
        var subjLang = isLanguageSubject(subject.name);
        applyTrackTheme(subjLang);
        app.innerHTML = nav + '<div class="container"><div class="page-content"><div class="breadcrumb"><a onclick="openSubjectsTrack(\''+(subjLang?'languages':'core')+'\',\''+(practiceLangCode(subject.name)||'')+'\')">'+(subjLang?'Línguas':'Matérias')+'</a><span class="sep"><i class="fas fa-chevron-right"></i></span><span>'+escapeHtml(subject.name)+'</span></div><div class="page-header"><h1>'+escapeHtml(subject.name)+'</h1><p class="page-subtitle">Use as setas para mudar a ordem ou escolha a posição de uma aula.</p></div>'+essayButtonHtml(subject)+lh+'</div></div>';
        if (typeof edMountAulas === 'function') edMountAulas();
        if (typeof preserveScroll === 'number') window.scrollTo(0, preserveScroll);
    }).catch(function(err) { showToast(err.message,'error'); });
}

/* ============================================================
   TREINAMENTO DE DISSERTATIVA (2ª fase), por matéria
   O treino é à mão: o aluno imprime a folha de resposta, escreve,
   fotografa ou digitaliza, o Barão lê a letra linha a linha e corrige
   pelos quesitos da banca.
   ============================================================ */
var ESSAY_SUBJECTS = { HB: 'História do Brasil', GEO: 'Geografia', PI: 'Política Internacional', ECO: 'Economia', DIR: 'Direito', PT: 'Português' };
// O que o Barão sugere citar em cada matéria, depois da correção
var ESSAY_REFS_LABEL = { PT: 'Repertório que caberia', HB: 'Historiografia que caberia', GEO: 'Autores e conceitos que caberiam', PI: 'Autores e documentos que caberiam', ECO: 'Autores e modelos que caberiam', DIR: 'Normas, casos e doutrina que caberiam' };
function essayCodeOf(name) {
    var n = String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    if (/historia do brasil/.test(n)) return 'HB';
    if (n === 'portugues') return 'PT';
    if (n === 'geografia') return 'GEO';
    if (/politica internacional/.test(n)) return 'PI';
    if (n === 'economia') return 'ECO';
    // Direito Interno e Direito Internacional fazem a mesma prova de Direito
    if (/^direito( intern[oa]| internacional)?$/.test(n)) return 'DIR';
    return null;
}
var _essay = { code: null, subjectId: null, list: [], corrigidas: {}, q: null, result: null, pages: [], ocr: null };
function essayButtonHtml(subject) {
    var code = essayCodeOf(subject.name);
    if (!code) return '';
    return '<button type="button" class="essay-cta" onclick="openEssayTraining(' + subject.id + ')">' +
        '<i class="fas fa-feather-pointed"></i><span><strong>Treinamento de dissertativa</strong>' +
        '<small>' + (code === 'PT' ? 'Redações e resumos da 2ª fase das provas do Cespe, escritos à mão e corrigidos como a banca' : 'Questões da 2ª fase das provas do Cespe, escritas à mão e corrigidas pelos quesitos da banca') + '</small></span>' +
        '<i class="fas fa-chevron-right"></i></button>';
}
// Nome de cada item: questão N, ou redação e resumo em Português
function essayLabel(q) { return q.tipo === 'redacao' ? 'redação' : q.tipo === 'resumo' ? 'resumo' : 'questão ' + q.numero; }
function essayLabelCap(q) { var t = essayLabel(q); return t.charAt(0).toUpperCase() + t.slice(1); }
function openEssayTraining(subjectId) { navigate('student-essay', { subjectId: subjectId }); }
function essayDraftKey(id) { return 'eduflow.essay.' + id; }
function essayDoneKey(id) { return 'eduflow.essay.done.' + id; }
function essayFmt(n) { return String(Math.round(n * 100) / 100).replace('.', ','); }
// Feita: marcada à mão neste aparelho, ou já corrigida (vale em qualquer aparelho).
// Desmarcar à mão vale mesmo para uma questão já corrigida.
function essayIsDone(id) {
    var v = null; try { v = localStorage.getItem(essayDoneKey(id)); } catch (e) {}
    if (v === '1') return true;
    if (v === '0') return false;
    return !!(_essay.corrigidas && _essay.corrigidas[id]);
}
function toggleEssayDone(id, el) {
    try { localStorage.setItem(essayDoneKey(id), el.checked ? '1' : '0'); } catch (e) {}
    var item = el.closest('.essay-row'); if (item) item.classList.toggle('done', el.checked);
    updateEssayProgress();
}
function updateEssayProgress() {
    var el = document.getElementById('essay-progress');
    if (!el) return;
    var done = _essay.list.filter(function(q) { return essayIsDone(q.id); }).length;
    el.innerHTML = '<strong>' + done + ' de ' + _essay.list.length + '</strong> ' + (_essay.code === 'PT' ? 'textos feitos' : 'questões feitas') +
        '<span class="essay-progress-bar"><span style="width:' + (_essay.list.length ? Math.round(done / _essay.list.length * 100) : 0) + '%"></span></span>';
}

function renderStudentEssay() {
    var sid = state.selectedSubjectId;
    var app = document.getElementById('app');
    var nav = renderNavbar(studentNav());
    app.innerHTML = nav + '<div class="container"><div class="page-content"><div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i> Carregando…</div></div></div>';
    API.getSubjects().then(function(subjects) {
        var subject = subjects.find(function(s) { return s.id === sid; });
        var code = subject && essayCodeOf(subject.name);
        if (!code) { navigate('student-dashboard'); return; }
        _essay.code = code; _essay.subjectId = sid; _essay.q = null; _essay.result = null; _essay.pages = []; _essay.ocr = null;
        return API.request('GET', '/api/baron-chat?essays=' + code).then(function(r) {
            _essay.list = r.questions || [];
            _essay.corrigidas = r.corrigidas || {};
            var byYear = {};
            _essay.list.forEach(function(q) { (byYear[q.ano] = byYear[q.ano] || []).push(q); });
            var years = Object.keys(byYear).sort().reverse();
            var listHtml = years.map(function(y) {
                return '<div class="essay-year"><h3>CACD ' + y + '</h3>' + byYear[y].map(function(q) {
                    var done = essayIsDone(q.id);
                    var vezes = _essay.corrigidas[q.id];
                    return '<div class="essay-row' + (done ? ' done' : '') + '">' +
                        '<label class="essay-check" title="Marcar como feita"><input type="checkbox"' + (done ? ' checked' : '') + ' onchange="toggleEssayDone(\'' + q.id + '\', this)" aria-label="' + essayLabelCap(q) + ' de ' + y + (q.tipo === 'resumo' ? ' feito' : ' feita') + '"><span></span></label>' +
                        '<button type="button" class="essay-item" onclick="openEssayQuestion(\'' + q.id + '\')">' +
                        '<span class="essay-item-num">' + essayLabelCap(q) + '</span>' +
                        '<span class="essay-item-tema">' + escapeHtml(q.tema || '') + '</span>' +
                        '<span class="essay-item-meta">' + (q.linhasMin ? q.linhasMin + ' a ' : 'até ') + q.linhas + ' linhas · ' + q.valor + ' pontos' + (vezes ? ' · corrigida ' + (vezes > 1 ? vezes + ' vezes' : '1 vez') : '') + '</span></button></div>';
                }).join('') + '</div>';
            }).join('');
            app.innerHTML = nav + '<div class="container"><div class="page-content essay-page">' +
                '<div class="breadcrumb"><a onclick="openSubjectsTrack(\'core\',\'\')">Matérias</a><span class="sep"><i class="fas fa-chevron-right"></i></span><a onclick="navigate(\'student-subject\',{subjectId:' + sid + '})">' + escapeHtml(subject.name) + '</a><span class="sep"><i class="fas fa-chevron-right"></i></span><span>Treinamento de dissertativa</span></div>' +
                '<div class="page-header"><h1>Treinamento de dissertativa</h1><p class="page-subtitle">' + (code === 'DIR' ? 'Direito interno e internacional, que caem juntos na prova de Direito' : escapeHtml(subject.name)) + (code === 'PT' ? ': as redações das provas do Cespe (2013 a 2018, 2024 e 2025) e os resumos de 2024 e 2025.' : ': as questões das provas do Cespe (2013 a 2018, 2024 e 2025).') + ' Você imprime a folha, escreve à mão e envia; o Barão lê sua letra e corrige como a banca.</p></div>' +
                (code === 'PT' ? '<div class="card essay-rule"><i class="fas fa-scale-balanced"></i><div><strong>Como a banca corrige</strong><p>Pelo edital de 2026, a redação vale 70 pontos e tem de 65 a 70 linhas; o resumo vale 30 pontos e tem até 30 linhas. A nota soma o conteúdo e a correção da língua, que perde meio ponto por erro, e na redação cada linha abaixo de 65 tira 1 ponto. As redações de 2013 a 2018 valiam 60 pontos e tinham de 600 a 650 palavras; aqui elas seguem o formato de 2026.</p></div></div>' : '') +
                (code === 'PT' ? '' : '<div class="card essay-rule"><i class="fas fa-scale-balanced"></i><div><strong>Como a banca corrige</strong><p>Pelo edital de 2026, a nota é só de domínio do conteúdo: a soma dos quesitos, até 30 pontos (60 linhas) ou 20 pontos (40 linhas). O que passar do limite de linhas não conta. As questões de 2013 a 2018 tinham 90 ou 60 linhas; aqui elas seguem o limite de 2026, para você treinar no tamanho da sua prova.</p></div></div>') +
                '<div class="essay-progress" id="essay-progress"></div>' +
                '<div class="essay-list">' + listHtml + '</div></div></div>';
            updateEssayProgress();
        });
    }).catch(function(err) { showToast(err.message, 'error'); });
}

function openEssayQuestion(id) {
    var page = document.querySelector('.essay-page');
    if (page) page.innerHTML = '<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i> Abrindo a questão…</div>';
    API.request('GET', '/api/baron-chat?essay=' + encodeURIComponent(id)).then(function(q) {
        _essay.q = q; _essay.result = null; _essay.pages = []; _essay.ocr = null;
        renderEssayQuestion();
        window.scrollTo(0, 0);
    }).catch(function(err) { showToast(err.message, 'error'); renderStudentEssay(); });
}

function renderEssayQuestion() {
    var q = _essay.q, page = document.querySelector('.essay-page');
    if (!q || !page) return;
    var draft = ''; try { draft = localStorage.getItem(essayDraftKey(q.id)) || ''; } catch (e) {}
    var quesitos = q.quesitos.map(function(x) { return '<li><span>' + escapeHtml(x.texto) + '</span><b>' + essayFmt(x.max) + '</b></li>'; }).join('');
    if (q.cgpl) quesitos += '<li><span>Correção gramatical e propriedade da linguagem (CGPL): perde 0,5 por erro</span><b>' + essayFmt(q.cgpl) + '</b></li>';
    var fonteQ = q.quesitosFonte === 'edital' ? '<p class="essay-note">Os quesitos de conteúdo seguem o que o edital e os padrões de resposta da banca avaliam; a divisão dos pontos entre eles é uma aproximação.</p>' : q.quesitosFonte === 'comando' ? '<p class="essay-note">A banca deste ano não publicou os quesitos. Estes foram montados a partir do comando da questão, para organizar a correção.</p>' : '';
    var linhasNota = q.linhasOriginal && q.linhasOriginal !== q.linhas ? ' (na prova de ' + q.ano + ', eram ' + q.linhasOriginal + ')' : '';
    page.innerHTML =
        '<div class="breadcrumb"><a onclick="navigate(\'student-subject\',{subjectId:' + _essay.subjectId + '})">' + escapeHtml(ESSAY_SUBJECTS[_essay.code]) + '</a><span class="sep"><i class="fas fa-chevron-right"></i></span><a onclick="renderStudentEssay()">Treinamento de dissertativa</a><span class="sep"><i class="fas fa-chevron-right"></i></span><span>CACD ' + q.ano + ', ' + essayLabel(q) + '</span></div>' +
        '<div class="page-header"><h1>CACD ' + q.ano + ', ' + essayLabel(q) + '</h1><p class="page-subtitle">' + escapeHtml(q.tema || '') + ' · ' + (q.linhasMin ? q.linhasMin + ' a ' : 'até ') + q.linhas + ' linhas' + linhasNota + ' · ' + q.valor + ' pontos</p></div>' +
        '<div class="card essay-statement">' + escapeHtml(q.enunciado).replace(/\n/g, '<br>') + '</div>' +
        '<details class="essay-quesitos"><summary>' + (q.cgpl ? 'Como a nota é dada' : 'Quesitos e valores (' + q.quesitos.length + ')') + '</summary>' + fonteQ + '<ol>' + quesitos + '</ol></details>' +
        '<div class="card essay-step"><div class="essay-step-n">1</div><div class="essay-step-body"><strong>Imprima a folha de resposta e escreva à mão</strong>' +
            '<p>A folha segue o modelo do Cebraspe: ' + q.linhas + ' linhas numeradas, em ' + Math.ceil(q.linhas / 30) + (q.linhas > 30 ? ' páginas' : ' página') + '. Não escreva seu nome nem faça marcas fora das linhas, como na prova.</p>' +
            '<button type="button" class="btn btn-secondary" onclick="printEssaySheet()"><i class="fas fa-print"></i> Imprimir folha de resposta</button></div></div>' +
        '<div class="card essay-step"><div class="essay-step-n">2</div><div class="essay-step-body"><strong>Envie a folha escrita</strong>' +
            '<p>Um PDF digitalizado ou fotos de cada página, de frente e com boa luz. Pode mandar até 6 páginas.</p>' +
            '<label class="btn btn-secondary essay-upload"><i class="fas fa-file-arrow-up"></i> Escolher PDF ou fotos<input type="file" id="essay-file" accept="application/pdf,image/*" multiple onchange="onEssayFiles(this)"></label>' +
            '<div class="essay-thumbs" id="essay-thumbs"></div>' +
            '<div class="essay-actions"><button type="button" class="btn btn-primary" id="essay-ocr" onclick="readEssaySheet()" disabled><i class="fas fa-glasses"></i> Ler minha letra</button></div></div></div>' +
        '<div class="card essay-step" id="essay-review"' + (draft || window.EDUFLOW_PREVIEW ? '' : ' hidden') + '><div class="essay-step-n">3</div><div class="essay-step-body"><strong>Confira o que eu li</strong>' +
            '<p>Cada linha aqui é uma linha da sua folha, e <b>§</b> marca o começo de parágrafo. Corrija só o que eu li errado, sem melhorar o texto, porque a correção vale para o que está no papel.</p>' +
            '<p class="essay-note" id="essay-ocr-note" hidden></p>' +
            '<textarea id="essay-answer" rows="20" spellcheck="false">' + escapeHtml(draft) + '</textarea>' +
            '<div class="essay-counter" id="essay-counter"></div>' +
            '<div class="essay-actions"><button type="button" class="btn btn-primary" id="essay-submit" onclick="submitEssay()"><i class="fas fa-check-double"></i> Corrigir como a banca</button></div></div></div>' +
        '<div id="essay-result"></div>';
    var ta = document.getElementById('essay-answer');
    ta.addEventListener('input', function() { updateEssayCounter(); try { localStorage.setItem(essayDraftKey(q.id), ta.value); } catch (e) {} });
    updateEssayCounter();
    if (_essay.result) renderEssayResult();
}

// Folha de resposta para imprimir: 30 linhas numeradas por página, como as do Cebraspe.
function printEssaySheet() {
    var q = _essay.q; if (!q) return;
    printAnswerSheet({ linhas: q.linhas, info: 'Prova escrita discursiva · ' + escapeHtml(ESSAY_SUBJECTS[_essay.code]) + ' · ' + essayLabelCap(q) + ' (CACD ' + q.ano + ') · ' + q.valor + ' pontos',
        title: 'CACD ' + q.ano + ', ' + essayLabel(q), footer: 'treino de dissertativa' });
}
function printAnswerSheet(o) {
    var perPage = 30, pages = Math.ceil(o.linhas / perPage), html = '';
    for (var p = 0; p < pages; p++) {
        var rows = '';
        for (var i = p * perPage + 1; i <= Math.min(o.linhas, (p + 1) * perPage); i++) rows += '<tr><td class="n">' + i + '</td><td class="l"></td></tr>';
        html += '<section class="pg"><header><div class="t">CONCURSO DE ADMISSÃO À CARREIRA DE DIPLOMATA</div><div class="s">' + o.info + '</div>' +
            '<div class="w">Texto definitivo. Escreva só dentro das linhas numeradas. Não assine nem faça marcas que identifiquem você: a prova seria anulada. O que passar da linha ' + o.linhas + ' não é considerado.</div></header>' +
            '<table>' + rows + '</table><footer>Folha ' + (p + 1) + ' de ' + pages + ' · Barão · ' + o.footer + '</footer></section>';
    }
    var doc = '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Folha de resposta · ' + o.title + '</title><style>' +
        '@page{size:A4;margin:12mm 12mm 10mm 12mm}*{box-sizing:border-box}body{margin:0;font-family:Arial,Helvetica,sans-serif;color:#111}' +
        '.pg{page-break-after:always;height:274mm;display:flex;flex-direction:column}.pg:last-child{page-break-after:auto}' +
        'header{border:1.5px solid #111;padding:2.5mm 3mm;margin-bottom:3mm}.t{font-weight:bold;font-size:11pt;letter-spacing:.3px}.s{font-size:9.5pt;margin-top:1mm}.w{font-size:8pt;margin-top:1.5mm;color:#333}' +
        'table{border-collapse:collapse;width:100%;flex:1}td{border-bottom:.6px solid #777;height:7.6mm}td.n{width:9mm;text-align:right;padding-right:2mm;font-size:8pt;color:#444;border-right:1.2px solid #111;border-bottom-color:#bbb}' +
        'td.l{padding-left:2mm}footer{font-size:7.5pt;color:#555;text-align:right;margin-top:2mm}' +
        '</style></head><body>' + html + '<script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script></body></html>';
    var w = window.open('', '_blank');
    if (!w) { showToast('O navegador bloqueou a janela da folha. Permita janelas deste site e tente de novo.', 'error'); return; }
    w.document.open(); w.document.write(doc); w.document.close();
}

/* ============================================================
   VIEW: MATERIAIS — provas, guias, folhas de resposta e o material do mentor.
   A lista vem de data/materiais.json (pelo servidor, só para quem está logado);
   os arquivos abrem no Google Drive do aluno. Para acrescentar um material,
   basta pôr uma linha nesse arquivo.
   ============================================================ */
function materialOpenKey(id) { return 'eduflow.materials.open.' + id; }
function materialIsOpen(id, dflt) { try { var v = localStorage.getItem(materialOpenKey(id)); return v === null ? dflt : v === '1'; } catch (e) { return dflt; } }
function rememberMaterialOpen(el, id) { try { localStorage.setItem(materialOpenKey(id), el.open ? '1' : '0'); } catch (e) {} }
function materialSize(n) { if (!n) return ''; return n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
function materialItemHtml(it) {
    if (it.print) {
        return '<button type="button" class="mat-item" onclick="printMaterialSheet(\'' + it.print + '\')"><i class="fas fa-print"></i><span>' + escapeHtml(it.label) + '</span><em>Imprimir</em></button>';
    }
    var icon = it.kind === 'xlsx' ? 'fa-file-excel' : 'fa-file-pdf';
    var href = 'https://drive.google.com/file/d/' + encodeURIComponent(it.drive) + '/view';
    return '<a class="mat-item" href="' + href + '" target="_blank" rel="noopener"><i class="fas ' + icon + '"></i><span>' + escapeHtml(it.label) + '</span><em>' + materialSize(it.size) + '</em></a>';
}
function renderStudentMaterials() {
    var app = document.getElementById('app');
    app.innerHTML = renderNavbar(studentNav()) + '<div class="container"><div class="page-content"><div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i> Carregando…</div></div></div>';
    API.request('GET', '/api/baron-chat?materials=1').then(function(data) {
        var sections = (data.sections || []).map(function(sec, si) {
            var groups = (sec.groups || []).map(function(g) {
                var head = '<div class="mat-group-title">' + escapeHtml(g.title) + (g.note ? ' <span>' + escapeHtml(g.note) + '</span>' : '') + '</div>';
                return '<div class="mat-group">' + head + '<div class="mat-items">' + (g.items || []).map(materialItemHtml).join('') + '</div></div>';
            }).join('');
            var open = materialIsOpen(sec.id, false);
            return '<details class="card mat-section"' + (open ? ' open' : '') + ' ontoggle="rememberMaterialOpen(this,\'' + sec.id + '\')">' +
                '<summary><i class="fas ' + (sec.icon || 'fa-folder') + '"></i> ' + escapeHtml(sec.title) + (sec.private ? ' <span class="mat-lock"><i class="fas fa-lock"></i> só você</span>' : '') + '<i class="fas fa-chevron-down mat-chev"></i></summary>' +
                (sec.intro ? '<p class="mat-intro">' + escapeHtml(sec.intro) + '</p>' : '') + groups + '</details>';
        }).join('');
        app.innerHTML = renderNavbar(studentNav()) + '<div class="container"><div class="page-content">' +
            '<div class="subjects-intro"><div><h1 style="font-size:3.25rem;margin-bottom:8px">Materiais</h1>' +
            '<p class="page-subtitle">Provas, gabaritos, guias e folhas de resposta num lugar só. Os arquivos abrem no seu Google Drive.</p><div class="decor-line"></div></div>' +
            '<div><button class="btn btn-primary" onclick="openTreinoTema()"><i class="fas fa-layer-group"></i> Treinar as provas do TPS por tema</button></div></div>' +
            sections + '</div></div>';
    }).catch(function(err) {
        app.querySelector('.page-content').innerHTML = '<div class="card">Não consegui carregar os materiais agora. ' + escapeHtml((err && err.message) || '') + '</div>';
    });
}
function printMaterialSheet(kind) {
    if (kind === 'essay60') return printAnswerSheet({ linhas: 60, info: 'Prova escrita discursiva · questão de 30 pontos · até 60 linhas', title: 'discursiva de 60 linhas', footer: 'materiais' });
    if (kind === 'essay40') return printAnswerSheet({ linhas: 40, info: 'Prova escrita discursiva · questão de 20 pontos · até 40 linhas', title: 'discursiva de 40 linhas', footer: 'materiais' });
    if (kind === 'tps1') return printTpsSheet(1, 120, 'manhã');
    if (kind === 'tps2') return printTpsSheet(121, 240, 'tarde');
}
// Folha de respostas do TPS no formato do Cebraspe (2024 e 2025): itens de certo ou errado, 120 por caderno.
function printTpsSheet(first, last, turno) {
    var cols = 4, perCol = Math.ceil((last - first + 1) / cols), colsHtml = '';
    for (var c = 0; c < cols; c++) {
        var rows = '';
        for (var i = first + c * perCol; i <= Math.min(last, first + (c + 1) * perCol - 1); i++) {
            rows += '<tr><td class="n">' + i + '</td><td><span class="b">C</span></td><td><span class="b">E</span></td></tr>';
        }
        colsHtml += '<table>' + rows + '</table>';
    }
    var doc = '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Folha de respostas · TPS · caderno da ' + turno + '</title><style>' +
        '@page{size:A4;margin:10mm}*{box-sizing:border-box}body{margin:0;font-family:Arial,Helvetica,sans-serif;color:#111}' +
        'header{border:1.5px solid #111;padding:2.5mm 3mm;margin-bottom:3mm}.t{font-weight:bold;font-size:11pt}.s{font-size:9.5pt;margin-top:1mm}.w{font-size:8pt;margin-top:1.5mm;color:#333}' +
        '.cols{display:flex;gap:4mm}table{border-collapse:collapse;flex:1}td{height:7.4mm;text-align:center;border-bottom:.5px solid #ccc}td.n{font-size:8pt;width:11mm;text-align:right;padding-right:2mm;color:#333;border-right:1px solid #111}' +
        '.b{display:inline-block;width:7mm;height:4.6mm;line-height:4.4mm;border:1px solid #111;border-radius:2.3mm;font-size:7pt;color:#666}' +
        'footer{font-size:7.5pt;color:#555;text-align:right;margin-top:2mm}' +
        '</style></head><body><header><div class="t">CONCURSO DE ADMISSÃO À CARREIRA DE DIPLOMATA</div>' +
        '<div class="s">Teste de pré-seleção (TPS) · folha de respostas · caderno da ' + turno + ' · itens ' + first + ' a ' + last + '</div>' +
        '<div class="w">Para cada item, pinte por inteiro o campo C (certo) ou o campo E (errado). Deixe em branco o item que você não quiser responder. Não faça outras marcas na folha.</div></header>' +
        '<div class="cols">' + colsHtml + '</div><footer>Modelo do Cebraspe (2024 e 2025) · Barão · materiais</footer>' +
        '<script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script></body></html>';
    var w = window.open('', '_blank');
    if (!w) { showToast('O navegador bloqueou a janela da folha. Permita janelas deste site e tente de novo.', 'error'); return; }
    w.document.open(); w.document.write(doc); w.document.close();
}

/* ============================================================
   VIEW: LEITURAS — textos da semana em espanhol, inglês e francês.
   Os textos ficam na tabela leituras (escolhidos toda semana pelos temas do
   Plano Mestre); aqui só se lê e se marca como lido. Limite de textos por ler:
   5 em espanhol, 5 em inglês e 1 em francês.
   ============================================================ */
var READING_LANGS = [['es', 'Espanhol'], ['en', 'Inglês'], ['fr', 'Francês']];
var _readings = null;
var _previewReadings = null;
function previewReadings(method, body, url) {
    var load = _previewReadings ? Promise.resolve(_previewReadings) : fetch('/preview/leituras.json').then(function(r) { return r.json(); }).then(function(d) { _previewReadings = d; return d; });
    return load.then(function(d) {
        // Leitor na prévia: um texto de exemplo, destaques só na memória.
        var lib = d.biblioteca || [];
        if (url && url.indexOf('action=library') > 0) return { textos: lib.map(function(t) { var c = Object.assign({}, t); delete c.content_html; return c; }) };
        if (url && url.indexOf('action=text') > 0) {
            var tid = decodeURIComponent(url.split('id=')[1] || '');
            var tx = lib.find(function(t) { return t.id === tid; }) || lib[0];
            return { texto: JSON.parse(JSON.stringify(tx)), destaques: (d.destaques || []).filter(function(h) { return h.text_id === tx.id; }), leitura: null };
        }
        if (method === 'POST' && body && (body.action === 'open' || body.action === 'import' || body.action === 'paste')) return { texto_id: lib[0] && lib[0].id };
        if (method === 'POST' && body && body.action === 'highlight') {
            var h = { id: '00000000-0000-4000-8000-' + String(Date.now()).slice(-12).padStart(12, '0'), text_id: body.text_id, selected_text: body.selected_text, note: body.note || '', color: body.color, char_start: body.char_start, char_end: body.char_end };
            (d.destaques = d.destaques || []).push(h); return JSON.parse(JSON.stringify(h));
        }
        if (method === 'POST' && body && body.action === 'highlight_update') { var hu = (d.destaques || []).find(function(x) { return x.id === body.id; }); if (hu && body.note !== undefined) hu.note = body.note; return JSON.parse(JSON.stringify(hu || {})); }
        if (method === 'POST' && body && body.action === 'highlight_delete') { d.destaques = (d.destaques || []).filter(function(x) { return x.id !== body.id; }); return { ok: true }; }
        if (method === 'POST' && body && (body.action === 'progress' || body.action === 'read')) return { ok: true };
        if (method === 'POST') {
            var it = d.leituras.find(function(x) { return x.id === body.id; });
            if (it) { it.lido = !!body.lido; it.lido_em = it.lido ? new Date().toISOString() : null; }
            return JSON.parse(JSON.stringify(it));
        }
        return JSON.parse(JSON.stringify(d));
    });
}
function readingDate(iso) {
    if (!iso) return '';
    var p = String(iso).slice(0, 10).split('-');
    return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : '';
}
function readingItemHtml(it) {
    var meta = [escapeHtml(it.fonte)];
    if (it.autor) meta.push(escapeHtml(it.autor));
    if (it.publicado_em) meta.push(readingDate(it.publicado_em));
    var badges = (it.tema ? '<span class="rd-tag">' + escapeHtml(it.tema) + '</span>' : '') +
        (it.paywall ? '<span class="rd-tag rd-pay" title="O site mostra só o começo do texto sem assinatura"><i class="fas fa-lock"></i> paywall</span>' : '');
    return '<div class="rd-item' + (it.lido ? ' rd-done' : '') + '">' +
        '<label class="rd-check" title="Marcar como lido"><input type="checkbox"' + (it.lido ? ' checked' : '') + ' onchange="toggleWeeklyReading(' + it.id + ', this)"><span>Lido</span></label>' +
        '<div class="rd-body"><a class="rd-title" href="' + escapeHtml(it.link) + '" target="_blank" rel="noopener">' + escapeHtml(it.titulo) + ' <i class="fas fa-arrow-up-right-from-square"></i></a>' +
        '<div class="rd-meta">' + meta.join(' · ') + '</div>' +
        (it.motivo ? '<div class="rd-why">' + escapeHtml(it.motivo) + '</div>' : '') +
        (badges ? '<div class="rd-tags">' + badges + '</div>' : '') + '</div>' +
        (it.paywall ? '' : '<button type="button" class="btn btn-secondary btn-sm rd-ler" onclick="openWeeklyReading(' + it.id + ', this)"><i class="fas fa-book-open"></i> Ler aqui</button>') + '</div>';
}
function readingsSectionHtml(code, name) {
    var all = (_readings.leituras || []).filter(function(l) { return l.idioma === code; });
    var open = all.filter(function(l) { return !l.lido; });
    var limit = (_readings.limites || {})[code] || 0;
    var list = open.length ? open.map(readingItemHtml).join('') : '<p class="rd-empty">Nada por ler agora. Os próximos textos chegam na reposição da semana.</p>';
    return '<section class="card rd-section"><div class="rd-head"><h2>' + name + '</h2><span class="rd-count">' + open.length + ' de ' + limit + ' por ler</span></div>' + list + '</section>';
}
function drawStudentReadings() {
    var box = document.getElementById('readings-box');
    if (!box || !_readings) return;
    box.innerHTML = READING_LANGS.map(function(l) { return readingsSectionHtml(l[0], l[1]); }).join('') + librarySectionHtml();
}
function renderStudentReadings() {
    var app = document.getElementById('app');
    applyTrackTheme(true);
    app.innerHTML = renderNavbar(studentNav()) + '<div class="container"><div class="page-content">' +
        '<div class="subjects-intro"><div><h1 style="font-size:3.25rem;margin-bottom:8px">Leituras</h1>' +
        '<p class="page-subtitle">Textos ligados aos temas da semana no Plano Mestre, para ler aqui mesmo, com destaques e notas. Toda semana a lista é completada até 5 textos em espanhol, 5 em inglês e 1 em francês.</p><div class="decor-line"></div></div></div>' +
        '<div id="readings-box"><div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i> Carregando…</div></div></div></div>';
    API.request('GET', '/api/activity?resource=readings').then(function(data) {
        _readings = data;
        drawStudentReadings();
    }).catch(function(err) {
        var box = document.getElementById('readings-box');
        if (box) box.innerHTML = '<div class="card">Não consegui carregar as leituras agora. ' + escapeHtml((err && err.message) || '') + '</div>';
    });
}
function toggleWeeklyReading(id, input) {
    var lido = !!input.checked;
    input.disabled = true;
    API.request('POST', '/api/activity?resource=readings', { id: id, lido: lido }).then(function(row) {
        var it = (_readings.leituras || []).find(function(x) { return x.id === id; });
        if (it && row) { it.lido = row.lido; it.lido_em = row.lido_em; }
        drawStudentReadings();
        if (lido) showToast('Leitura marcada como lida.', 'success');
    }).catch(function(err) {
        input.checked = !lido; input.disabled = false;
        showToast((err && err.message) || 'Não consegui salvar agora.', 'error');
    });
}

// Páginas enviadas: o PDF vira imagens aqui no navegador (pdf.js), e fotos são reduzidas,
// para caber no envio e a leitura sair rápida.
function onEssayFiles(input) {
    var files = Array.prototype.slice.call(input.files || []);
    var thumbs = document.getElementById('essay-thumbs'), btn = document.getElementById('essay-ocr');
    if (!files.length) return;
    _essay.pages = [];
    thumbs.innerHTML = '<span class="essay-muted"><i class="fas fa-spinner fa-spin"></i> Preparando as páginas…</span>';
    btn.disabled = true;
    var chain = Promise.resolve();
    files.forEach(function(f) {
        chain = chain.then(function() { return /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name) ? essayPdfPages(f) : essayImagePage(f).then(function(u) { return [u]; }); })
            .then(function(urls) { _essay.pages = _essay.pages.concat(urls); });
    });
    chain.then(function() {
        if (_essay.pages.length > 6) { showToast('Usei só as 6 primeiras páginas.', 'info'); _essay.pages = _essay.pages.slice(0, 6); }
        thumbs.innerHTML = _essay.pages.map(function(u, i) { return '<figure><img src="' + u + '" alt="Página ' + (i + 1) + '"><figcaption>Página ' + (i + 1) + '</figcaption></figure>'; }).join('');
        btn.disabled = !_essay.pages.length;
    }).catch(function(err) { thumbs.innerHTML = ''; showToast('Não consegui abrir o arquivo: ' + (err.message || err), 'error'); });
}
function essayCanvasToJpeg(canvas) {
    var max = 1600, w = canvas.width, h = canvas.height, k = Math.min(1, max / Math.max(w, h));
    if (k < 1) { var c2 = document.createElement('canvas'); c2.width = Math.round(w * k); c2.height = Math.round(h * k); c2.getContext('2d').drawImage(canvas, 0, 0, c2.width, c2.height); canvas = c2; }
    return canvas.toDataURL('image/jpeg', 0.72);
}
function essayImagePage(file) {
    return new Promise(function(resolve, reject) {
        var url = URL.createObjectURL(file), img = new Image();
        img.onload = function() { var c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0); URL.revokeObjectURL(url); resolve(essayCanvasToJpeg(c)); };
        img.onerror = function() { URL.revokeObjectURL(url); reject(new Error('formato de imagem que o navegador não abre (tente JPG ou PNG)')); };
        img.src = url;
    });
}
function essayPdfPages(file) {
    return Promise.all([loadPdfJs(), file.arrayBuffer()]).then(function(r) {
        return r[0].getDocument({ data: r[1] }).promise.then(function(pdf) {
            var urls = [], n = Math.min(pdf.numPages, 6), chain = Promise.resolve();
            for (var i = 1; i <= n; i++) (function(i) {
                chain = chain.then(function() { return pdf.getPage(i); }).then(function(pg) {
                    var vp = pg.getViewport({ scale: 1 }), scale = 1600 / Math.max(vp.width, vp.height);
                    var v = pg.getViewport({ scale: scale }), c = document.createElement('canvas');
                    c.width = Math.round(v.width); c.height = Math.round(v.height);
                    var ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
                    return pg.render({ canvasContext: ctx, viewport: v }).promise.then(function() { urls.push(essayCanvasToJpeg(c)); });
                });
            })(i);
            return chain.then(function() { return urls; });
        });
    });
}
function readEssaySheet() {
    var btn = document.getElementById('essay-ocr');
    if (!_essay.pages.length || !_essay.q) return;
    btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Lendo sua letra… leva uns 30 segundos';
    API.request('POST', '/api/baron-chat', { action: 'essay_ocr', id: _essay.q.id, images: _essay.pages }).then(function(r) {
        _essay.ocr = r;
        var box = document.getElementById('essay-review'), ta = document.getElementById('essay-answer'), note = document.getElementById('essay-ocr-note');
        box.hidden = false;
        ta.value = (r.linhas || []).join('\n');
        try { localStorage.setItem(essayDraftKey(_essay.q.id), ta.value); } catch (e) {}
        var illeg = (ta.value.match(/\[ilegível\]/g) || []).length;
        var msg = [r.observacao, illeg ? 'Não consegui ler ' + illeg + (illeg > 1 ? ' trechos, marcados' : ' trecho, marcado') + ' como [ilegível].' : ''].filter(Boolean).join(' ');
        note.hidden = !msg; note.textContent = msg;
        updateEssayCounter();
        box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }).catch(function(err) { showToast(err.message || 'Não consegui ler a folha agora. Tente de novo.', 'error'); })
      .then(function() { btn.disabled = false; btn.innerHTML = '<i class="fas fa-glasses"></i> Ler de novo'; });
}

function essayLines() {
    var ta = document.getElementById('essay-answer');
    return ta ? ta.value.split('\n').map(function(l) { return l.replace(/\s+$/, ''); }).filter(function(l) { return l.trim(); }) : [];
}
function updateEssayCounter() {
    var el = document.getElementById('essay-counter');
    if (!el || !_essay.q) return;
    var n = essayLines().length, max = _essay.q.linhas, min = _essay.q.linhasMin, over = n > max, under = min && n > 0 && n < min;
    el.className = 'essay-counter' + (over || under ? ' over' : '');
    el.textContent = n + ' de ' + max + ' linhas' + (over ? '. A banca não lê o que passa da linha ' + max + ', e a correção também não vai ler.' : under ? '. Abaixo de ' + min + ' linhas, cada linha que falta tira 1 ponto.' : '');
}

function submitEssay() {
    var btn = document.getElementById('essay-submit');
    if (!_essay.q) return;
    var linhas = essayLines();
    if ((linhas.join(' ').match(/\S+/g) || []).length < 40) { showToast('Envie e confira sua folha antes de pedir a correção.', 'error'); return; }
    btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Corrigindo… leva cerca de 1 minuto';
    API.request('POST', '/api/baron-chat', { action: 'essay_correct', id: _essay.q.id, linhas: linhas }).then(function(r) {
        _essay.result = r;
        _essay.corrigidas[_essay.q.id] = (_essay.corrigidas[_essay.q.id] || 0) + 1;
        try { localStorage.setItem(essayDoneKey(_essay.q.id), '1'); } catch (e) {}
        renderEssayResult();
        var res = document.getElementById('essay-result'); if (res) res.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }).catch(function(err) { showToast(err.message || 'Não consegui corrigir agora. Tente de novo.', 'error'); })
      .then(function() { btn.disabled = false; btn.innerHTML = '<i class="fas fa-rotate"></i> Corrigir de novo'; });
}

function renderEssayResult() {
    var r = _essay.result, el = document.getElementById('essay-result');
    if (!r || !el) return;
    var g = r.grade;
    var pct = g.valor ? g.total / g.valor : 0;
    var tone = pct >= 0.8 ? 'good' : pct >= 0.5 ? 'mid' : 'low';
    var rows = g.quesitos.map(function(x) {
        var full = x.nota >= x.max;
        return '<div class="essay-q ' + (full ? 'full' : x.nota > 0 ? 'part' : 'zero') + '"><div class="essay-q-head"><span>' + x.numero + '. ' + escapeHtml(x.texto) + '</span><b>' + essayFmt(x.nota) + ' / ' + essayFmt(x.max) + '</b></div>' + (x.comentario ? '<p>' + escapeHtml(x.comentario) + '</p>' : '') + '</div>';
    }).join('');
    var list = function(title, icon, arr) { return arr && arr.length ? '<div class="essay-block"><h4><i class="fas ' + icon + '"></i> ' + title + '</h4><ul>' + arr.map(function(t) { return '<li>' + escapeHtml(t) + '</li>'; }).join('') + '</ul></div>' : ''; };
    var erros = g.errosFactuais && g.errosFactuais.length ? '<div class="essay-block"><h4><i class="fas fa-triangle-exclamation"></i> Erros factuais</h4><ul>' + g.errosFactuais.map(function(e) { return '<li><s>' + escapeHtml(e.trecho) + '</s> → <strong>' + escapeHtml(e.correcao) + '</strong></li>'; }).join('') + '</ul></div>' : '';
    var lg = g.lingua;
    var linguaHtml = lg ? '<div class="essay-qs"><div class="essay-q ' + (lg.ne === 0 ? 'full' : 'part') + '"><div class="essay-q-head"><span>Correção gramatical e propriedade da linguagem (' + lg.ne + (lg.ne === 1 ? ' erro' : ' erros') + ' × 0,5)</span><b>' + essayFmt(lg.cgpl) + ' / ' + essayFmt(lg.cgplMax) + '</b></div></div>' +
        (lg.ptl ? '<div class="essay-q zero"><div class="essay-q-head"><span>Linhas abaixo do mínimo de ' + lg.linhasMin + '</span><b>−' + essayFmt(lg.ptl) + '</b></div></div>' : '') + '</div>' +
        (lg.erros && lg.erros.length ? '<div class="essay-block"><h4><i class="fas fa-spell-check"></i> Erros de língua</h4><ul>' + lg.erros.map(function(e) { return '<li><s>' + escapeHtml(e.trecho) + '</s> → <strong>' + escapeHtml(e.correcao) + '</strong>' + (e.regra ? ' <span class="essay-muted">(' + escapeHtml(e.regra) + ')</span>' : '') + '</li>'; }).join('') + '</ul></div>' : '') : '';
    var linhasTxt = (g.linhasContadas ? 'Sua folha tem ' + g.linhasEstimadas + ' linhas' : 'Sua resposta tem cerca de ' + g.linhasEstimadas + ' linhas') + ' de ' + g.linhasMax + ' possíveis.';
    var limite = g.passouLimite ? '<p class="essay-warn">' + linhasTxt + ' O que passou da linha ' + g.linhasMax + ' ficou fora da correção, como na prova.</p>' : '<p class="essay-muted">' + linhasTxt + '</p>';
    var padrao = r.padrao ? '<details class="essay-ref"><summary><i class="fas fa-book"></i> Padrão de resposta da banca</summary><div>' + escapeHtml(r.padrao).replace(/\n/g, '<br>') + '</div></details>' : '';
    var melhor = r.melhor && r.melhor.texto ? '<details class="essay-ref"><summary><i class="fas fa-medal"></i> ' + (_essay.code === 'PT' ? 'Texto' : 'Resposta') + ' com ' + (r.melhor.nota != null ? essayFmt(r.melhor.nota) + (r.melhor.nota_de && r.melhor.nota_de !== g.valor ? ' de ' + r.melhor.nota_de : '') + ' pontos' : 'nota máxima') + ' no guia: ' + escapeHtml(r.melhor.nome || 'Anônimo') + '</summary><div>' + escapeHtml(r.melhor.texto).replace(/\n/g, '<br><br>') + '</div><p class="essay-src">Fonte: Guia de Estudo ' + escapeHtml(r.fonte || '') + '</p></details>' : '';
    el.innerHTML = '<div class="card essay-result">' +
        '<div class="essay-score ' + tone + '"><span class="essay-score-n">' + essayFmt(g.total) + '</span><span class="essay-score-of">de ' + essayFmt(g.valor) + ' pontos</span></div>' +
        (g.comentario ? '<p class="essay-summary">' + escapeHtml(g.comentario) + '</p>' : '') + limite +
        (lg ? '<p class="essay-muted">Conteúdo: ' + essayFmt(lg.conteudo) + ' de ' + essayFmt(lg.conteudoMax) + ' pontos.</p>' : '') +
        (lg && lg.zerado ? '<p class="essay-warn">' + (lg.fuga ? 'O texto fugiu ao tema' : 'O conteúdo ficou zerado') + ', e por isso a nota inteira é zero, sem os pontos de língua, como no edital.</p>' : '') +
        (lg && lg.ne > (lg.erros || []).length ? '<p class="essay-muted">Foram ' + lg.ne + ' erros de língua; a lista mostra os ' + lg.erros.length + ' primeiros.</p>' : '') +
        '<div class="essay-qs">' + rows + '</div>' + linguaHtml + erros +
        list('O que funcionou', 'fa-thumbs-up', g.pontosFortes) + list('Para a próxima', 'fa-arrow-trend-up', g.melhorar) + list(ESSAY_REFS_LABEL[_essay.code] || 'Referências que caberiam', 'fa-book-open', g.historiografia) +
        '</div>' + padrao + melhor;
}

/* ============================================================
   VIEW: STUDENT LESSON
   ============================================================ */
function renderStudentLesson() {
    var lid = state.selectedLessonId;
    var app = document.getElementById('app');
    var nav = renderNavbar(studentNav());
    app.innerHTML = nav + '<div class="container"><div class="page-content"><div class="loading-spinner"><i class="fas fa-spinner"></i> Carregando...</div></div></div>';

    Promise.all([API.getSubjects(), API.getProgress(lid)]).then(function(res) {
        var subjects=res[0], progressArr=res[1];
        var prog = progressArr.length > 0 ? progressArr[0] : { current_time_seconds:0, completed:false, last_accessed:null };
        // We need the lesson + all lessons for nav
        // First find which subject this lesson belongs to
        return findLessonAndRender(subjects, lid, prog, nav);
    }).catch(function(err) { showToast(err.message,'error'); });
}

/* Readings per subject */
var LESSON_READINGS = {
    'História do Brasil': {
        fundamental: ['Fausto — História do Brasil caps. 1–11', 'Linhares — História Geral do Brasil caps. 1–10', 'Schwarcz & Starling — Brasil: uma Biografia caps. 1–4', 'Ricupero — A Diplomacia na Construção do Brasil Partes I–V'],
        complementar: ['Doratioto — Maldita Guerra', 'Cervo — História da Política Exterior do Brasil caps. 3,10,13–14', 'Gerson Moura — Autonomia na Dependência', 'Angela Alonso — Flores, Votos e Balas']
    },
    'História Mundial': {
        fundamental: ['Hobsbawm — A Era das Revoluções', 'Hobsbawm — A Era do Capital', 'Hobsbawm — A Era dos Impérios', 'Hobsbawm — A Era dos Extremos'],
        complementar: ['Saraiva — História das Relações Internacionais caps. 1–8', 'Burns — História da Civilização Ocidental v.1–2', 'Gaddis — The Cold War: A New History', 'Kissinger — O Mundo Restaurado']
    },
    'Português': {
        fundamental: ['Cunha & Cintra — Nova Gramática do Português Contemporâneo', 'Bechara — Moderna Gramática Portuguesa'],
        complementar: ['Bosi — História Concisa da Literatura Brasileira', 'Jakobson — Linguística e Comunicação']
    },
    'Geografia': {
        fundamental: ['Magnoli — Geografia: a Ciência do Espaço caps. principais', 'Atlas Geográfico Escolar (IBGE)'],
        complementar: ['Relatórios do IPCC (AR5 e AR6)', 'Sachs — A Era do Desenvolvimento Sustentável']
    },
    'Política Internacional': {
        fundamental: ['Saraiva — História das Relações Internacionais caps. 1–8', 'Herz & Hoffmann — Organizações Internacionais'],
        complementar: ['Cervo — História da Política Exterior do Brasil caps. principais', 'Keohane & Nye — Power and Interdependence']
    },
    'Economia': {
        fundamental: ['Mankiw — Introdução à Economia', 'Vasconcellos — Economia: Micro e Macro'],
        complementar: ['Gremaud — Economia Brasileira Contemporânea', 'Krugman & Obstfeld — Economia Internacional']
    },
    'Direito Interno': {
        fundamental: ['Constituição Federal de 1988 (texto integral)', 'Di Pietro — Direito Administrativo'],
        complementar: ['Carvalho Filho — Manual de Direito Administrativo', 'Lenza — Direito Constitucional Esquematizado']
    },
    'Direito Internacional': {
        fundamental: ['Rezek — Direito Internacional Público', 'Convenção de Viena sobre Direito dos Tratados (1969)'],
        complementar: ['Mazzuoli — Curso de Direito Internacional Público', 'Shaw — International Law']
    },
    'Inglês': {
        fundamental: ['Oxford Advanced Learner\'s Grammar', 'The Economist — artigos recentes (seleção)'],
        complementar: ['Financial Times — artigos recentes', 'Swan — Practical English Usage']
    },
    'Espanhol': {
        fundamental: ['Gramática española em uso (nível avançado)', 'El País — artigos recentes'],
        complementar: ['RAE — Nueva gramática de la lengua española (resumo)', 'Larousse — Gramática de uso del español']
    },
    'Francês': {
        fundamental: ['Bescherelle — La Conjugaison pour tous', 'Grammaire progressive du français (nível avançado)'],
        complementar: ['Le Monde — artigos recentes', 'Grevisse — Le Bon Usage (excertos)']
    }
};

function getReadingKey(userId, lessonId, idx) { return 'reading_' + userId + '_' + lessonId + '_' + idx; }

function renderReadingsSection(subjectName, lessonId) {
    var readings = LESSON_READINGS[subjectName];
    if (!readings) return '';
    // Support both old flat array and new {fundamental, complementar} structure
    var fundamental = Array.isArray(readings) ? readings : (readings.fundamental || []);
    var complementar = Array.isArray(readings) ? [] : (readings.complementar || []);
    var all = fundamental.concat(complementar);
    if (all.length === 0) return '';
    var userId = state.user ? state.user.id : 'anon';
    var done = 0;
    all.forEach(function(r, i) {
        try { if (_store.getItem(getReadingKey(userId, lessonId, i)) === '1') done++; } catch(e) {}
    });
    function buildItems(list, offset) {
        return list.map(function(r, i) {
            var idx = offset + i;
            var checked = false;
            try { checked = _store.getItem(getReadingKey(userId, lessonId, idx)) === '1'; } catch(e) {}
            return '<div class="reading-item' + (checked ? ' done' : '') + '" id="ri-' + idx + '">' +
                '<input type="checkbox" id="rc-' + idx + '" ' + (checked ? 'checked' : '') + ' onchange="toggleReading(' + lessonId + ',' + idx + ',this.checked)">' +
                '<label for="rc-' + idx + '">' + escapeHtml(r) + '</label>' +
            '</div>';
        }).join('');
    }
    var funHtml = fundamental.length > 0
        ? '<div style="margin-bottom:12px"><div style="font-size:.8rem;font-weight:700;color:var(--primary);text-transform:uppercase;letter-spacing:.05em;margin-bottom:6px"><i class="fas fa-star" style="margin-right:4px"></i>Leituras Fundamentais</div>' + buildItems(fundamental, 0) + '</div>'
        : '';
    var compHtml = complementar.length > 0
        ? '<div><div style="font-size:.8rem;font-weight:700;color:var(--text-secondary);text-transform:uppercase;letter-spacing:.05em;margin-bottom:6px"><i class="fas fa-plus-circle" style="margin-right:4px"></i>Leituras Complementares</div>' + buildItems(complementar, fundamental.length) + '</div>'
        : '';
    return '<div class="readings-section">' +
        '<h3><i class="fas fa-book-open"></i> Leituras Recomendadas — ' + escapeHtml(subjectName) + '</h3>' +
        '<div class="reading-progress" id="reading-progress-' + lessonId + '">' + done + '/' + all.length + ' leituras feitas</div>' +
        funHtml + compHtml +
    '</div>';
}

function toggleReading(lessonId, idx, checked) {
    var userId = state.user ? state.user.id : 'anon';
    try { _store.setItem(getReadingKey(userId, lessonId, idx), checked ? '1' : '0'); } catch(e) {}
    var item = document.getElementById('ri-' + idx);
    if (item) item.classList.toggle('done', checked);
    // Update counter
    var subjectName = null;
    Object.keys(LESSON_READINGS).forEach(function(k) {
        // find the currently rendered subject by checking rendered items
    });
    var total = 0, done = 0;
    var allItems = document.querySelectorAll('.reading-item');
    allItems.forEach(function(el, i) {
        total++;
        var cb = el.querySelector('input[type="checkbox"]');
        if (cb && cb.checked) done++;
    });
    var prog = document.getElementById('reading-progress-' + lessonId);
    if (prog) prog.textContent = done + '/' + total + ' leituras feitas';
}

function renderQuestionsSection(lessonId, subjectName, lessonTitle) {
    var langCode = practiceLangCode(subjectName);
    if (langCode === 'ES' || langCode === 'FR') return renderLessonPracticeSection(lessonId, langCode, lessonTitle);
    if (langCode === 'EN') return renderQuestionsSectionCE(lessonId, subjectName, lessonTitle) + renderLessonPracticeSection(lessonId, langCode, lessonTitle);
    return renderQuestionsSectionCE(lessonId, subjectName, lessonTitle);
}

function renderQuestionsSectionCE(lessonId, subjectName, lessonTitle) {
    _lessonQuestoesMeta = { lessonId: lessonId, subjectName: subjectName, lessonTitle: lessonTitle, currentCount: 0, loading: false };
    _questoesAtivas = [];
    return '<div class="questions-section">' +
        '<h3><i class="fas fa-question-circle"></i> Questões CACD</h3>' +
        '<p style="font-size:.88rem;color:var(--text-muted);margin-bottom:16px">' + (practiceLangCode(subjectName) === 'EN'
            ? 'Um texto em inglês e quatro assertivas de Certo ou Errado sobre ele, como na prova.'
            : 'Seleção inteligente de quatro assertivas no estilo TPS do CACD para este tópico.') + '</p>' +
        '<button class="btn btn-accent" id="gen-questions-btn" onclick="gerarQuestoes(' + lessonId + ',\'' + escapeHtml(subjectName).replace(/'/g,"\\'") + '\',\'' + escapeHtml(lessonTitle).replace(/'/g,"\\'") + '\')">' +
          '<i class="fas fa-brain"></i> Gerar Questões' +
        '</button>' +
        '<div id="questions-output" style="margin-top:16px"></div>' +
    '</div>';
}

var _lessonQuestoesMeta = { lessonId: null, subjectName: null, lessonTitle: null, currentCount: 0 };
var _currentSubject = '';
var _currentLesson = '';

function gerarQuestoes(lessonId, subjectName, lessonTitle) {
    if (_lessonQuestoesMeta.lessonId === lessonId && _lessonQuestoesMeta.currentCount > 0) {
        return gerarMaisQuestoes(lessonId, subjectName, lessonTitle);
    }
    if (_lessonQuestoesMeta.loading) return;
    _currentSubject = subjectName || '';
    _currentLesson = lessonTitle || '';
    var btn = document.getElementById('gen-questions-btn');
    var out = document.getElementById('questions-output');
    if (btn) { btn.disabled = true; btn.innerHTML = '<img src="/baron-reading-sm.png" style="width:20px;height:20px;border-radius:50%;vertical-align:middle;margin-right:6px" onerror="this.style.display=\'none\'"> Gerando questões…'; }
    baronFloatPose('reading', 10000);
    out.innerHTML = '';
    _lessonQuestoesMeta = { lessonId: lessonId, subjectName: subjectName, lessonTitle: lessonTitle, currentCount: 0, loading: true };
    var requestMeta = _lessonQuestoesMeta;
    _questoesAtivas = [];
    return API.generateQuestions({ lessonId: lessonId, subjectName: subjectName, lessonTitle: lessonTitle, count: 4 }).then(function(data) {
        if (_lessonQuestoesMeta !== requestMeta || document.getElementById('questions-output') !== out) return;
        requestMeta.loading = false;
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-plus"></i> Gerar mais questões'; }
        var questoes = data.questoes || [];
        _lessonQuestoesMeta.currentCount = questoes.length;
        renderQuestoes(questoes, out);
        appendMaisQuestoesBtn(out, lessonId, subjectName, lessonTitle);
    }).catch(function(err) {
        if (_lessonQuestoesMeta !== requestMeta || document.getElementById('questions-output') !== out) return;
        requestMeta.loading = false;
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-brain"></i> Tentar Novamente'; }
        out.innerHTML = '<div style="color:var(--danger);font-size:.88rem"><i class="fas fa-exclamation-triangle"></i> ' + escapeHtml(err.message) + '</div>';
    });
}

function appendMaisQuestoesBtn(container, lessonId, subjectName, lessonTitle) {
    var existing = container.querySelector('.mais-questoes-btn');
    if (existing) existing.remove();
    var btn = document.createElement('button');
    btn.className = 'btn btn-secondary mais-questoes-btn';
    btn.style.marginTop = '12px';
    btn.innerHTML = '<i class="fas fa-plus"></i> Gerar mais questões';
    btn.onclick = function() { gerarMaisQuestoes(lessonId, subjectName, lessonTitle); };
    container.appendChild(btn);
}

function gerarMaisQuestoes(lessonId, subjectName, lessonTitle) {
    var out = document.getElementById('questions-output');
    var meta = _lessonQuestoesMeta;
    if (!out || meta.lessonId !== lessonId || meta.loading) return;
    var maisBtn = out.querySelector('.mais-questoes-btn');
    var topBtn = document.getElementById('gen-questions-btn');
    meta.loading = true;
    [maisBtn, topBtn].forEach(function(btn) {
        if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Gerando…'; }
    });
    return API.generateQuestions({
        lessonId: lessonId, subjectName: subjectName, lessonTitle: lessonTitle, count: 4,
        excludeQuestions: _questoesAtivas.map(function(q) { return { id: q.id || q.question_id, enunciado: q.enunciado }; })
    }).then(function(data) {
        if (_lessonQuestoesMeta !== meta || document.getElementById('questions-output') !== out) return;
        var newQuestoes = data.questoes || [];
        if (newQuestoes.length !== 4) throw new Error('Não foi possível obter quatro novas questões. Tente novamente.');
        var startIdx = _questoesAtivas.length;
        var scoreEl = out.querySelector('.questoes-score');
        var html = enList(newQuestoes, startIdx, renderQuestaoCard, { topic: _currentLesson, onDone: updateQuestoesScore });
        if (scoreEl) scoreEl.insertAdjacentHTML('beforebegin', html);
        else out.insertAdjacentHTML('beforeend', html);
        _questoesAtivas = _questoesAtivas.concat(newQuestoes);
        meta.currentCount = _questoesAtivas.length;
        updateQuestoesScore();
        appendMaisQuestoesBtn(out, lessonId, subjectName, lessonTitle);
    }).catch(function(err) {
        if (_lessonQuestoesMeta === meta && document.getElementById('questions-output') === out) {
            showToast('Erro ao gerar mais questões: ' + err.message, 'error');
        }
    }).finally(function() {
        meta.loading = false;
        if (_lessonQuestoesMeta !== meta || document.getElementById('questions-output') !== out) return;
        [out.querySelector('.mais-questoes-btn'), topBtn].forEach(function(btn) {
            if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-plus"></i> Gerar mais questões'; }
        });
    });
}

var _questoesAtivas = [];

// Depois do comentário vão as fontes da questão atualizada ou a nota de "vale como história" (ttReviewHtml, em treino-tema.js).
function renderQuestaoCard(q, qi) {
    var opcoesHtml = ['a','b','c','d','e'].map(function(op) {
        var text = q.opcoes && q.opcoes[op] ? q.opcoes[op] : '';
        if (!text) return '';
        return '<label class="questao-opcao" for="q' + qi + op + '">' +
            '<input type="radio" name="q' + qi + '" id="q' + qi + op + '" value="' + op + '">' +
            '<span class="opcao-letra">' + op + ')</span>' +
            '<span class="opcao-texto">' + escapeHtml(text) + '</span>' +
            '</label>';
    }).join('');
    var procedencia = q.exam === 'ATUALIZADA' ? q.fonte : q.exam === 'INÉDITA'
        ? '[Inédita - Fixação]'
        : '[TPS ' + (q.year || '—') + ' - Oficial]';
    // Os dois últimos níveis do tema bastam na tela; avisa quando a busca subiu para a área acima.
    var tema = q.tema ? q.tema.split(' › ').slice(-2).map(function(t) { return t.length > 70 ? t.slice(0, 68).replace(/[\s,;:]+\S*$/, '') + '…' : t; }).join(' › ') : '';
    var temaHtml = tema ? '<div class="questao-tema"><i class="fas fa-sitemap"></i> ' + escapeHtml(tema) +
        (q.nivel_busca > 0 ? ' <span>· da área acima do tema da aula</span>' : '') + '</div>' : '';
    var fonte = '<div style="font-size:.78rem;color:var(--text-muted);margin-bottom:10px"><i class="fas fa-graduation-cap"></i> ' + escapeHtml(procedencia) + '</div>' + temaHtml;
    return '<div class="questao-card" id="qcard-' + qi + '" data-qid="' + escapeHtml(String(q.id||'')) + '">' +
        (tema ? '' : buildTopicBadge(q.id, q.subject, q.topic)) +
        '<div class="questao-enunciado"><strong>Questão ' + (qi+1) + '.</strong></div>' + renderEnunciado(q) +
        fonte + opcoesHtml +
        '<button class="btn btn-sm btn-secondary" style="margin-top:12px" onclick="conferirResposta(' + qi + ')">' +
          '<i class="fas fa-check"></i> Conferir Resposta' +
        '</button>' +
        '<div class="questao-gabarito" id="qgab-' + qi + '"></div>' +
        '<div class="questao-explicacao" id="qexp-' + qi + '">' + escapeHtml(q.explicacao || '') + (typeof ttReviewHtml === 'function' ? ttReviewHtml(q) : '') + '</div>' +
    '</div>';
}

function renderQuestoes(questoes, container) {
    _questoesAtivas = questoes || [];
    if (_questoesAtivas.length === 0) { container.innerHTML = '<p style="color:var(--text-muted);font-size:.88rem">Nenhuma questão disponível.</p>'; return; }
    var html = enList(questoes, 0, renderQuestaoCard, { topic: _currentLesson, onDone: updateQuestoesScore });
    html += '<div class="questoes-score" id="questoes-score"></div>';
    container.innerHTML = html;
}

function conferirResposta(qi) {
    var q = _questoesAtivas[qi];
    if (!q) return;
    var radios = document.querySelectorAll('input[name="q' + qi + '"]');
    var selected = null;
    radios.forEach(function(r) { if (r.checked) selected = r.value; });
    var gabEl = document.getElementById('qgab-' + qi);
    var expEl = document.getElementById('qexp-' + qi);
    if (!selected) { showToast('Selecione uma opção antes de conferir', 'error'); return; }
    var gabarito = (q.gabarito || '').toLowerCase().trim();
    var correct = selected === gabarito;
    // Fire-and-forget attempt recording
    API.request('POST', '/api/questions', {
        action: 'record',
        subject: q.subject || _currentSubject,
        topic: q.topic || _currentLesson,
        question_id: q.question_id || null,
        correct: correct
    }).catch(function() {});
    if (gabEl) {
        gabEl.className = 'questao-gabarito show ' + (correct ? 'correct' : 'wrong');
        var baronImg = correct ? '/baron-celebrating-sm.png' : '/baron-thinking-sm.png';
        var baronMsg = correct
            ? ['Excelente! Domínio de diplomata!','Perfeito! O Barão aprova!','Correto! Conhecimento sólido!','Muito bem! Assim se passa no CACD!'][Math.floor(Math.random()*4)]
            : ['Estude este ponto com atenção.','O Barão sugere rever este tema.','Não desanime — revise e avance!','Este tópico cai muito no CACD.'][Math.floor(Math.random()*4)];
        gabEl.innerHTML = '<div style="display:flex;align-items:center;gap:10px">' +
            '<img src="' + baronImg + '" style="width:36px;height:36px;border-radius:50%;flex-shrink:0" onerror="this.style.display=\'none\'">' +
            '<div>' + (correct
                ? '<strong><i class="fas fa-check-circle"></i> Correto!</strong> Alternativa <strong>' + gabarito.toUpperCase() + '</strong>. ' + baronMsg
                : '<strong><i class="fas fa-times-circle"></i> Incorreto.</strong> A correta é <strong>' + gabarito.toUpperCase() + '</strong>. ' + baronMsg) +
            '</div></div>';
        // Animate float button
        baronFloatPose(correct ? 'thumbsup' : 'thinking', 2500);
    }
    if (expEl) { expEl.textContent = q.explicacao || ''; expEl.classList.add('show'); }
    updateQuestoesScore();
}

function updateQuestoesScore() {
    var scoreEl = document.getElementById('questoes-score');
    if (!scoreEl) return;
    // .en-item: assertivas dos conjuntos de inglês.
    var total = document.querySelectorAll('.questao-card, #questions-output .en-item').length;
    var answered = document.querySelectorAll('.questao-gabarito.show, #questions-output .en-item.done').length;
    var correct = document.querySelectorAll('.questao-gabarito.show.correct, #questions-output .en-item.right').length;
    if (answered !== total || total === 0) {
        scoreEl.classList.remove('show');
        scoreEl.innerHTML = '';
        return;
    }
    if (answered === total && total > 0) {
        scoreEl.classList.add('show');
        var pct = Math.round(correct/total*100);
        var medal = pct >= 80 ? '🏆' : pct >= 60 ? '🎖️' : '📚';
        scoreEl.innerHTML = medal + ' Resultado: <strong>' + correct + '/' + total + '</strong> acertos (' + pct + '%)' +
            (pct >= 80 ? ' — O Barão está orgulhoso!' : pct >= 60 ? ' — Bom progresso, continue!' : ' — Revise este tema antes da prova.');
        baronFloatPose(pct >= 80 ? 'thumbsup' : pct >= 60 ? 'winking' : 'thinking', 4000);
    }
}

/* Player próprio da aula: toca o vídeo do Drive pelo site e guarda sozinho onde parou.
   Se o vídeo não abrir, volta para o player do Drive (como antes). */
var _lessonVideoTeardown = null;
// skipSave: o minuto acabou de ser ajustado à mão; o player não grava o minuto antigo por cima.
function stopLessonVideo(skipSave) {
    if (_lessonVideoTeardown) { try { _lessonVideoTeardown(!!skipSave); } catch (e) {} _lessonVideoTeardown = null; }
}

function saveLessonPositionKeepalive(lid, seconds) {
    try {
        return fetch('/api/activity?resource=progress', {
            method: 'POST', keepalive: true,
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + API.getToken() },
            body: JSON.stringify({ lesson_id: lid, current_time_seconds: seconds })
        }).then(function(r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r; });
    } catch (e) { return Promise.reject(e); }
}

// Onde você parou também fica guardado neste aparelho, com a hora. Se a internet cair e o
// envio ao servidor falhar, a aula volta deste ponto e o servidor é atualizado depois.
// Separado por usuário, para quem usa o mesmo navegador não levar o minuto de outra pessoa.
function lessonPosKey(lid) {
    var u = typeof state !== 'undefined' && state.user && state.user.id != null ? state.user.id : 'anon';
    return 'eduflow.lessonPos.' + u + '.' + lid;
}
function lessonPosLocal(lid) {
    try { var v = JSON.parse(localStorage.getItem(lessonPosKey(lid)) || 'null'); return v && typeof v.sec === 'number' && typeof v.at === 'number' ? v : null; } catch (e) { return null; }
}
function lessonPosStore(lid, sec, synced) {
    try { localStorage.setItem(lessonPosKey(lid), JSON.stringify({ sec: sec, at: Date.now(), synced: !!synced })); } catch (e) {}
}
function lessonPosMarkSynced(lid, sec) {
    var v = lessonPosLocal(lid);
    if (v && v.sec === sec && !v.synced) { v.synced = true; try { localStorage.setItem(lessonPosKey(lid), JSON.stringify(v)); } catch (e) {} }
}
// Escolhe entre o servidor e o aparelho: vale o mais recente.
function lessonResumePoint(lid, prog) {
    var server = prog.current_time_seconds || 0;
    var serverAt = prog.last_accessed ? Date.parse(prog.last_accessed) || 0 : 0;
    var local = lessonPosLocal(lid);
    if (local && !local.synced && local.at > serverAt) return { sec: local.sec, fromDevice: local.sec !== server };
    return { sec: server, fromDevice: false };
}

function setupLessonVideo(lesson, prog, lid, subjectName) {
    stopLessonVideo();
    var box = document.getElementById('lesson-video-box');
    if (!box) return;
    var point = lessonResumePoint(lid, prog);
    var resumeAt = (!prog.completed && point.sec > 5) ? point.sec : 0;
    var lastSaved = prog.current_time_seconds || 0;
    var video = null, gaveUp = false, metaTimer = null, stallTimer = null, retries = 0, alive = true, stopNetTime = null;
    // Último minuto em que o vídeo esteve de fato, mesmo enquanto ele recarrega sem internet.
    var lastKnown = resumeAt;
    // Um envio por vez, para um envio antigo e lento não chegar depois de um novo e apagar o minuto.
    var sending = false, pendingSec = null;
    function push(sec, viaKeepalive) {
        if (sending && !viaKeepalive) { pendingSec = sec; return; }
        sending = true;
        var req = viaKeepalive ? saveLessonPositionKeepalive(lid, sec) : API.saveProgress({ lesson_id: lid, current_time_seconds: sec });
        req.then(function() { lessonPosMarkSynced(lid, sec); }, function() { lastSaved = -1; })
           .then(function() {
               sending = false;
               if (pendingSec !== null) { var n = pendingSec; pendingSec = null; push(n, false); }
           });
    }
    // Se o aparelho tinha um minuto mais novo que o servidor, manda para o servidor agora.
    if (point.fromDevice && resumeAt) push(resumeAt, false);
    function onOnline() { var v = lessonPosLocal(lid); if (v && !v.synced) push(v.sec, false); }
    // Só grava a posição depois que o vídeo está no ponto certo; antes disso o tempo do vídeo é 0
    // e gravar apagaria onde você parou.
    var positioned = false;

    function fallback(reason) {
        if (gaveUp || !alive) return;
        box.setAttribute('data-fallback', typeof reason === 'string' ? reason : (reason && reason.type) || (reason && reason.message) || 'erro');
        gaveUp = true;
        clearTimeout(metaTimer); clearTimeout(stallTimer); clearInterval(watchTimer);
        if (video) { try { video.pause(); video.removeAttribute('src'); video.load(); } catch (e) {} }
        box.innerHTML = '<iframe src="' + escapeHtml(lesson.embed_url) + '" allow="autoplay; encrypted-media" allowfullscreen></iframe>';
        var note = document.getElementById('lesson-autosave-note');
        if (note) note.textContent = 'Não consegui tocar a aula pelo site agora, então abri o player do Drive. Nele, o minuto não é guardado sozinho: use o ajuste à mão abaixo.' + (isVisualPreview() ? ' [' + box.getAttribute('data-fallback') + ']' : '');
        var details = document.querySelector('.manual-progress');
        if (details) details.open = true;
        var rb = document.getElementById('lesson-resume');
        if (rb && resumeAt) { rb.style.display = ''; rb.innerHTML = '<i class="fas fa-play-circle"></i><span>Você parou em <strong>' + formatTime(resumeAt) + '</strong>. Avance o vídeo até esse ponto.</span>'; }
    }

    function showTime(sec) {
        var el = document.getElementById('lesson-progress-time');
        if (el) el.textContent = formatTime(sec) + (video && video.duration ? ' / ' + formatTime(Math.floor(video.duration)) : '');
    }

    function save(viaKeepalive) {
        if (!video || gaveUp) return;
        // Enquanto o vídeo recarrega, o tempo dele não vale: usa o último minuto conhecido.
        var sec = positioned && video.currentTime >= 0 ? Math.floor(video.currentTime) : lastKnown;
        if (!(sec >= 0)) return;
        lessonPosStore(lid, sec, false);
        if (Math.abs(sec - lastSaved) < 5 && !viaKeepalive) return;
        lastSaved = sec;
        showTime(sec);
        push(sec, viaKeepalive);
    }

    // Aula vista até o fim: marca como concluída sozinha, uma vez por visita à página,
    // para que um desmarcar à mão valha. O check do edital vem junto (edital.js).
    var concluiu = false;
    function concluirSozinha() {
        var toggle = document.getElementById('complete-toggle');
        if (concluiu || !alive || !toggle || toggle.checked) return;
        concluiu = true;
        toggle.checked = true;
        toggle.setAttribute('data-sozinha', '1');
        toggle.dispatchEvent(new Event('change'));
    }

    function recover() {
        // Vídeo parado esperando dados: recomeça a busca do mesmo ponto.
        if (!video || gaveUp) return;
        // Depois de 3 tentativas, grava onde estava e abre o player do Drive.
        if (retries >= 3) { save(true); return fallback('falhou-3x'); }
        retries++;
        var t = positioned ? video.currentTime : lastKnown, wasPlaying = !video.paused;
        if (positioned) lastKnown = Math.floor(t);
        if (positioned) save(true);
        positioned = false;
        var oldSrc = video.currentSrc || video.src;
        // Pede um endereço novo ao servidor, como acontece ao sair e entrar na aula:
        // assim nada que tenha vencido no caminho (link, sessão, conexão) segura o vídeo.
        fetchVideoUrl().then(function(r) { return r && r.url ? r.url : oldSrc; }, function() { return oldSrc; }).then(function(src) {
            if (!alive || gaveUp || !video) return;
            video.src = src;
            video.addEventListener('loadedmetadata', function once() {
                video.removeEventListener('loadedmetadata', once);
                try { video.currentTime = t; } catch (e) {}
                positioned = true;
                if (wasPlaying) video.play().catch(function() {});
            });
        });
    }

    function onHidden() { if (document.visibilityState === 'hidden') save(true); }
    function onPageHide() { save(true); }

    _lessonVideoTeardown = function(skipSave) {
        alive = false;
        clearTimeout(metaTimer); clearTimeout(stallTimer); clearInterval(watchTimer);
        document.removeEventListener('visibilitychange', onHidden);
        window.removeEventListener('pagehide', onPageHide);
        window.removeEventListener('online', onOnline);
        if (video && !gaveUp) { if (!skipSave) save(true); try { video.pause(); } catch (e) {} }
        if (stopNetTime) { stopNetTime(); stopNetTime = null; }
    };
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('online', onOnline);

    function fetchVideoUrl() { return API.request('GET', '/api/baron-chat?videoUrl=' + encodeURIComponent(lid)); }
    // Vigia: se o vídeo deveria estar tocando mas o minuto não anda há 15 segundos, recarrega
    // do mesmo ponto, mesmo que o navegador não avise que travou.
    var watchLast = -1, watchSince = Date.now(), watchTimer = setInterval(function() {
        if (!video || gaveUp || !alive) return;
        if (video.paused || video.ended || !positioned) { watchLast = -1; watchSince = Date.now(); return; }
        if (video.currentTime !== watchLast) { watchLast = video.currentTime; watchSince = Date.now(); return; }
        if (Date.now() - watchSince > 15000) { watchSince = Date.now(); recover(); }
    }, 3000);

    // Na prévia, uma linha de teste mostra quantos links foram pedidos e o que foi guardado.
    if (isVisualPreview() && new URLSearchParams(window.location.search).get('videotest')) {
        var dbg = setInterval(function() {
            if (!alive) return clearInterval(dbg);
            var el = document.getElementById('lesson-autosave-note'); if (!el) return;
            var loc = lessonPosLocal(lid), sv = window.__saves || [];
            el.setAttribute('data-test', 'links ' + (window.__videoUrlCalls || 0) + ' · aparelho ' + (loc ? formatTime(loc.sec) + (loc.synced ? ' enviado' : ' pendente') : '-') +
                ' · envios ' + sv.filter(function(x) { return !x.fail; }).length + ' ok, ' + sv.filter(function(x) { return x.fail; }).length + ' falharam' + (sv.length ? ' · último ' + formatTime(sv[sv.length - 1].sec || 0) : '') +
                ' · vídeo ' + (video ? formatTime(Math.floor(video.currentTime)) : '-'));
            var t = document.getElementById('lesson-test-line');
            if (!t) { t = document.createElement('p'); t.id = 'lesson-test-line'; t.style.cssText = 'font-size:.8rem;color:#a33;margin:0 0 8px'; el.parentNode.insertBefore(t, el.nextSibling); }
            t.textContent = '[teste] ' + el.getAttribute('data-test');
        }, 1000);
    }

    fetchVideoUrl().then(function(r) {
        if (!alive || !r || !r.url) return fallback('sem-url');
        video = document.createElement('video');
        video.controls = true;
        video.preload = 'metadata';
        video.setAttribute('playsinline', '');
        video.className = 'lesson-video';
        video.src = r.url;
        box.innerHTML = '';
        box.appendChild(video);
        // Tempo líquido: soma o tempo em que a aula de fato toca (tempo-liquido.js).
        if (typeof tlTrackLessonVideo === 'function') stopNetTime = tlTrackLessonVideo(video, subjectName, lid);
        metaTimer = setTimeout(function() { fallback('tempo'); }, 20000);
        var first = true;
        video.addEventListener('loadedmetadata', function() {
            clearTimeout(metaTimer);
            if (!first) return;
            first = false;
            showTime(resumeAt || 0);
            if (!(resumeAt && resumeAt < video.duration - 10)) positioned = true;
            if (resumeAt && resumeAt < video.duration - 10) {
                video.addEventListener('seeked', function onSeek() {
                    if (Math.abs(video.currentTime - resumeAt) < 5) { positioned = true; video.removeEventListener('seeked', onSeek); }
                });
                try { video.currentTime = resumeAt; } catch (e) { positioned = true; }
                var rb = document.getElementById('lesson-resume');
                if (rb) {
                    rb.style.display = '';
                    rb.innerHTML = '<i class="fas fa-play-circle"></i><span>Retomando de <strong>' + formatTime(resumeAt) + '</strong>.</span> <button class="btn btn-secondary btn-sm" id="lesson-restart">Começar do início</button>';
                    document.getElementById('lesson-restart').onclick = function() { positioned = true; video.currentTime = 0; lastKnown = 0; rb.style.display = 'none'; save(false); };
                }
            }
        });
        video.addEventListener('error', function() {
            if (first) return fallback('video-erro-' + (video.error ? video.error.code : '?'));
            recover();
        });
        video.addEventListener('waiting', function() {
            clearTimeout(stallTimer);
            stallTimer = setTimeout(recover, 12000);
        });
        ['playing', 'canplay', 'pause', 'seeked'].forEach(function(ev) {
            video.addEventListener(ev, function() { clearTimeout(stallTimer); if (ev === 'playing') retries = 0; });
        });
        video.addEventListener('pause', function() { save(false); });
        var lastTick = 0;
        var lastLocal = 0;
        video.addEventListener('timeupdate', function() {
            if (!positioned) return;
            lastKnown = Math.floor(video.currentTime);
            var now = Date.now();
            // A cada 5 segundos no aparelho, a cada 20 no servidor.
            if (now - lastLocal > 5000) { lastLocal = now; lessonPosStore(lid, lastKnown, false); }
            if (now - lastTick > 20000) {
                lastTick = now;
                save(false);
                if (!video.paused && video.duration > 0 && video.currentTime / video.duration >= 0.97) concluirSozinha();
            }
        });
        video.addEventListener('ended', function() { save(false); concluirSozinha(); });
    }).catch(fallback);
}

function findLessonAndRender(subjects, lid, prog, nav) {
    // Try each subject until we find the lesson
    var allPromises = subjects.map(function(s) { return API.getLessons(s.id).then(function(ls) { return { subject:s, lessons:ls }; }); });
    return Promise.all(allPromises).then(function(results) {
        var lesson = null, subject = null, allLessons = [];
        for (var i = 0; i < results.length; i++) {
            var found = results[i].lessons.find(function(l) { return l.id === lid; });
            if (found) { lesson = found; subject = results[i].subject; allLessons = results[i].lessons; break; }
        }
        if (!lesson) { navigate('student-dashboard'); return; }

        var ts = lesson.duration_minutes * 60;
        var pp = ts > 0 ? Math.min(100, Math.round(prog.current_time_seconds/ts*100)) : 0;
        if (prog.completed) pp = 100;
        var sm = Math.floor(prog.current_time_seconds/60), ss = prog.current_time_seconds%60;
        var vh = lesson.embed_url ? '<div class="video-wrapper" id="lesson-video-box"><div class="video-loading"><i class="fas fa-spinner fa-spin"></i> Carregando a aula…</div></div>' : '<div class="video-placeholder"><i class="fas fa-film"></i><p>Nenhum vídeo configurado para esta aula</p></div>';
        var rb = '<div class="resume-banner" id="lesson-resume" style="display:none"></div>';
        var ci = allLessons.findIndex(function(l){return l.id===lid;});
        var prev = ci>0 ? allLessons[ci-1] : null;
        var next = ci<allLessons.length-1 ? allLessons[ci+1] : null;
        var lnav = '<div class="lesson-nav">'+(prev?'<button class="btn btn-secondary" onclick="navigate(\'student-lesson\',{lessonId:'+prev.id+'})"><i class="fas fa-chevron-left"></i> '+escapeHtml(prev.title)+'</button>':'<div></div>')+(next?'<button class="btn btn-primary" onclick="navigate(\'student-lesson\',{lessonId:'+next.id+'})">'+escapeHtml(next.title)+' <i class="fas fa-chevron-right"></i></button>':'<div></div>')+'</div>';

        var readingsHtml = renderReadingsSection(subject.name, lid);
        var questionsHtml = renderQuestionsSection(lid, subject.name, lesson.title);

        var app = document.getElementById('app');
        applyTrackTheme(isLanguageSubject(subject.name));
        app.innerHTML = nav + '<div class="container"><div class="page-content">' +
            '<div class="breadcrumb"><a onclick="openSubjectsTrack(\''+(isLanguageSubject(subject.name)?'languages':'core')+'\',\''+(practiceLangCode(subject.name)||'')+'\')">'+(isLanguageSubject(subject.name)?'Línguas':'Matérias')+'</a><span class="sep"><i class="fas fa-chevron-right"></i></span><a onclick="navigate(\'student-subject\',{subjectId:'+subject.id+'})">'+escapeHtml(subject.name)+'</a><span class="sep"><i class="fas fa-chevron-right"></i></span><span>'+escapeHtml(lesson.title)+'</span></div>' +
            '<h1 style="font-size:1.5rem;margin-bottom:20px">'+escapeHtml(lesson.title)+'</h1>' + rb + vh +
            readingsHtml +
            '<div class="progress-card"><h3><i class="fas fa-bookmark"></i> Seu progresso</h3><p id="lesson-autosave-note" style="font-size:.88rem;color:var(--text-muted);margin-bottom:12px">O site guarda sozinho onde você parou quando você pausa, troca de página ou fecha a aula.</p><details class="manual-progress"><summary>Ajustar o minuto à mão</summary><div class="time-input-group"><div><label>Minutos</label><input type="number" id="progress-min" min="0" max="999" value="'+sm+'"></div><span class="time-sep">:</span><div><label>Segundos</label><input type="number" id="progress-sec" min="0" max="59" value="'+ss+'"></div><button class="btn btn-primary btn-sm" id="save-progress-btn" style="align-self:flex-end"><i class="fas fa-save"></i> Salvar</button></div></details><div class="progress-bar-full"><div class="fill" style="width:'+pp+'%"></div></div><div class="progress-info"><span id="lesson-progress-time">'+formatTime(prog.current_time_seconds)+(ts>0?' / '+formatTime(ts):'')+'</span><span>'+pp+'% concluído</span></div><div class="complete-toggle"><label class="toggle-switch"><input type="checkbox" id="complete-toggle" '+(prog.completed?'checked':'')+'><span class="toggle-slider"></span></label><span>Marcar como concluída</span></div>'+(prog.last_accessed?'<div style="margin-top:12px;font-size:.78rem;color:var(--text-muted)"><i class="fas fa-clock"></i> Último acesso: '+new Date(prog.last_accessed).toLocaleString('pt-BR')+'</div>':'')+'</div>' +
            '<div id="lesson-edital"></div>' +
            questionsHtml +
            lnav + '</div></div>';

        if (lesson.embed_url) setupLessonVideo(lesson, prog, lid, subject.name);
        if (typeof edMountLesson === 'function') edMountLesson(lid);
        // Bind progress events
        document.getElementById('save-progress-btn').addEventListener('click', function() {
            var mins=parseInt(document.getElementById('progress-min').value,10)||0;
            var secs=parseInt(document.getElementById('progress-sec').value,10)||0;
            if(secs>59)secs=59;if(mins<0)mins=0;if(secs<0)secs=0;
            var total = mins*60+secs;
            this.disabled=true; this.innerHTML='<i class="fas fa-spinner fa-spin"></i>';
            API.saveProgress({ lesson_id:lid, current_time_seconds:total }).then(function() {
                // Fecha o player sem gravar o minuto antigo e guarda o novo também no aparelho.
                stopLessonVideo(true);
                lessonPosStore(lid, total, true);
                showToast('Progresso salvo: '+formatTime(total)); render();
            }).catch(function(err) { showToast(err.message,'error'); });
        });
        document.getElementById('complete-toggle').addEventListener('change', function() {
            var checked = this.checked;
            // Marcada sozinha no fim do vídeo: não redesenha a tela, para não cortar a aula.
            var sozinha = this.getAttribute('data-sozinha') === '1';
            this.removeAttribute('data-sozinha');
            var subjectNameForPlan = subject.name;
            API.saveProgress({ lesson_id:lid, completed:checked }).then(function() {
                showToast(checked?'Aula marcada como concluída!':'Aula desmarcada');
                if (checked) {
                    // Find and check matching study item in active Plano Mestre week
                    API.request('GET', '/api/plans?kind=macro').then(function(macro) {
                        if (!macro || !macro.plan_json) return;
                        var today = diaDeEstudoHoje();
                        var sem = (macro.plan_json.semanas || []).find(function(s) {
                            return (s.materias || []).some(function(m) { return m.tipo === 'estudo' && !m.done && String(m.lesson_id) === String(lid); });
                        });
                        if (!sem) return;
                        var item = (sem.materias || []).find(function(m) { return m.tipo === 'estudo' && !m.done && String(m.lesson_id) === String(lid); });
                        if (item && item.id) {
                            API.request('PUT', '/api/plans?kind=macro', { itemId: item.id, done: true }).catch(function() {});
                            showToast('Plano Mestre atualizado: ' + subjectNameForPlan + ' marcado como concluído!', 'success');
                        }
                    }).catch(function() {});
                }
                if (!sozinha) render();
                else if (typeof edMountLesson === 'function') edMountLesson(lid);
            }).catch(function(err) { showToast(err.message,'error'); });
        });
    });
}

/* ============================================================
   VIEW: STUDENT SIMULADO
   ============================================================ */
var _simuladoAtivo = null; // { id, questoes, respostas, timer, timerInterval }
var _simuladoTimer = 0;
var _simuladoTimerInterval = null;
var _simuladoSaveTimeout = null;
var _simuladoLoadingActive = false;
var _simuladoCheckedActive = false;
var _simuladosEmAndamento = null;

var CACD_SUBJECTS = ['Português','História do Brasil','História Mundial','Política Internacional','Economia','Direito Interno','Direito Internacional','Geografia','Inglês','Inglês','Inglês'];
var CACD_SUBJECTS_LIST = ['Português','História do Brasil','História Mundial','Política Internacional','Economia','Direito Interno','Direito Internacional','Geografia','Inglês'];

function renderStudentSimulado() {
    var app = document.getElementById('app');
    var nav = renderNavbar(studentNav());

    if (_simuladoAtivo) {
        var pausedSimulado = _simuladoAtivo;
        var pausedElapsed = _simuladoTimer;
        if (_simuladoSaveTimeout) { clearTimeout(_simuladoSaveTimeout); _simuladoSaveTimeout = null; }
        if (_simuladoTimerInterval) { clearInterval(_simuladoTimerInterval); _simuladoTimerInterval = null; }
        _simuladoAtivo = null;
        _simuladosEmAndamento = null;
        API.saveSimulado(pausedSimulado.id, pausedSimulado.respostas || {}, pausedElapsed).then(function() {
            _simuladosEmAndamento = null;
            renderStudentSimulado();
        }).catch(function(err) {
            showToast('Não foi possível salvar o simulado em andamento: ' + err.message, 'error');
        });
    }

    var ongoingHtml = '<div class="simulado-card" id="simulados-andamento"><h2 style="margin-bottom:4px;font-size:1.25rem"><span class="subject-icon" style="width:38px;height:38px;margin-right:10px;display:inline-flex"><i class="fas fa-clock-rotate-left"></i></span>Simulados em andamento</h2>';
    if (_simuladosEmAndamento === null) {
        ongoingHtml += '<p style="font-size:.9rem;color:var(--text-secondary);margin-top:10px"><i class="fas fa-spinner fa-spin"></i> Carregando simulados salvos...</p>';
    } else if (!_simuladosEmAndamento.length) {
        ongoingHtml += '<p style="font-size:.9rem;color:var(--text-secondary);margin-top:10px">Você ainda não tem simulados pausados ou em andamento.</p>';
    } else {
        ongoingHtml += _simuladosEmAndamento.map(function(sim) {
            var answered = (sim.questoes || []).filter(function(q) { return q.user_answer; }).length;
            var total = sim.total || (sim.questoes || []).length;
            var started = sim.started_at ? fmtData(sim.started_at) : 'data desconhecida';
            var tipo = sim.tipo === 'cacd' ? 'CACD' : 'Personalizado';
            return '<div class="simulado-ongoing-row">' +
                '<div><strong>' + escapeHtml(tipo) + '</strong><small>' + answered + '/' + total + ' respondidas • iniciado em ' + escapeHtml(started) + ' • tempo: ' + formatTime(sim.elapsed_seconds || 0) + '</small></div>' +
                '<button class="btn btn-primary" onclick="retomarSimulado(' + sim.id + ')"><i class="fas fa-play"></i> Continuar</button>' +
            '</div>';
        }).join('');
    }
    ongoingHtml += '</div>';

    var ongoingHtml = '<div class="simulado-card" id="simulados-andamento"><h2 style="margin-bottom:4px;font-size:1.25rem"><span class="subject-icon" style="width:38px;height:38px;margin-right:10px;display:inline-flex"><i class="fas fa-clock-rotate-left"></i></span>Simulados em andamento</h2>';
    if (_simuladosEmAndamento === null) {
        ongoingHtml += '<p style="font-size:.9rem;color:var(--text-secondary);margin-top:10px"><i class="fas fa-spinner fa-spin"></i> Carregando simulados salvos...</p>';
    } else if (!_simuladosEmAndamento.length) {
        ongoingHtml += '<p style="font-size:.9rem;color:var(--text-secondary);margin-top:10px">Você ainda não tem simulados pausados ou em andamento.</p>';
    } else {
        ongoingHtml += _simuladosEmAndamento.map(function(sim) {
            var answered = (sim.questoes || []).filter(function(q) { return q.user_answer; }).length;
            var total = sim.total || (sim.questoes || []).length;
            var started = sim.started_at ? fmtData(sim.started_at) : 'data desconhecida';
            var tipo = sim.tipo === 'cacd' ? 'CACD' : 'Personalizado';
            return '<div class="simulado-ongoing-row">' +
                '<div><strong>' + escapeHtml(tipo) + '</strong><small>' + answered + '/' + total + ' respondidas • iniciado em ' + escapeHtml(started) + ' • tempo: ' + formatTime(sim.elapsed_seconds || 0) + '</small></div>' +
                '<button class="btn btn-primary" onclick="retomarSimulado(' + sim.id + ')"><i class="fas fa-play"></i> Continuar</button>' +
            '</div>';
        }).join('');
    }
    ongoingHtml += '</div>';

    var ongoingHtml = '<div class="simulado-card" id="simulados-andamento"><h2 style="margin-bottom:4px;font-size:1.25rem"><span class="subject-icon" style="width:38px;height:38px;margin-right:10px;display:inline-flex"><i class="fas fa-clock-rotate-left"></i></span>Simulados em andamento</h2>';
    if (_simuladosEmAndamento === null) {
        ongoingHtml += '<p style="font-size:.9rem;color:var(--text-secondary);margin-top:10px"><i class="fas fa-spinner fa-spin"></i> Carregando simulados salvos...</p>';
    } else if (!_simuladosEmAndamento.length) {
        ongoingHtml += '<p style="font-size:.9rem;color:var(--text-secondary);margin-top:10px">Você ainda não tem simulados pausados ou em andamento.</p>';
    } else {
        ongoingHtml += _simuladosEmAndamento.map(function(sim) {
            var answered = (sim.questoes || []).filter(function(q) { return q.user_answer; }).length;
            var total = sim.total || (sim.questoes || []).length;
            var started = sim.started_at ? fmtData(sim.started_at) : 'data desconhecida';
            var tipo = sim.tipo === 'cacd' ? 'CACD' : 'Personalizado';
            return '<div class="simulado-ongoing-row">' +
                '<div><strong>' + escapeHtml(tipo) + '</strong><small>' + answered + '/' + total + ' respondidas • iniciado em ' + escapeHtml(started) + ' • tempo: ' + formatTime(sim.elapsed_seconds || 0) + '</small></div>' +
                '<button class="btn btn-primary" onclick="retomarSimulado(' + sim.id + ')"><i class="fas fa-play"></i> Continuar</button>' +
            '</div>';
        }).join('');
    }
    ongoingHtml += '</div>';

    var subjectCheckboxes = CACD_SUBJECTS_LIST.map(function(s, i) {
        // Inglês anda de quatro em quatro: um texto e quatro assertivas por vez.
        var step = s === 'Inglês' ? 4 : 1, first = s === 'Inglês' ? 4 : 5;
        return '<div class="custom-subject-row">' +
            '<input type="checkbox" id="sim-sub-' + i + '" value="' + escapeHtml(s) + '" style="width:18px;height:18px;accent-color:var(--primary)">' +
            '<label for="sim-sub-' + i + '" style="font-size:.95rem;font-weight:500">' + escapeHtml(s) + (step > 1 ? ' <small style="font-weight:400;color:var(--text-muted)">1 texto a cada 4 assertivas</small>' : '') + '</label>' +
            '<div class="qty-control"><button type="button" onclick="var i=document.getElementById(\'sim-sub-count-' + i + '\');i.value=Math.max(' + step + ',(parseInt(i.value)||' + first + ')-' + step + ')">−</button><input type="number" id="sim-sub-count-' + i + '" min="' + step + '" max="20" step="' + step + '" value="' + first + '"' + (step > 1 ? ' onchange="this.value=Math.min(20,Math.max(4,Math.ceil((parseInt(this.value)||4)/4)*4))"' : '') + '><button type="button" onclick="var i=document.getElementById(\'sim-sub-count-' + i + '\');i.value=Math.min(20,(parseInt(i.value)||' + first + ')+' + step + ')">+</button></div>' +
            '</div>';
    }).join('');

    var fonteOptions = function(prefix) {
        return ['<label class="simulado-choice"><input type="radio" name="fonte-'+prefix+'" value="real" style="accent-color:var(--primary)"><span class="choice-icon"><i class="fas fa-file-circle-check"></i></span><span><strong>Questões de provas anteriores</strong><small style="display:block;color:var(--text-secondary);margin-top:3px">Baseado em questões cobradas em provas oficiais do CACD.</small></span><span class="zen-pill"><i class="fas fa-landmark"></i> Histórico oficial</span></label>',
                '<label class="simulado-choice"><input type="radio" name="fonte-'+prefix+'" value="ai" style="accent-color:var(--primary)"><span class="choice-icon"><i class="fas fa-star"></i></span><span><strong>Questões geradas pela IA</strong><small style="display:block;color:var(--text-secondary);margin-top:3px">Questões inéditas criadas com base no estilo da banca.</small></span><span class="zen-pill"><i class="fas fa-magic"></i> Inédito</span></label>',
                '<label class="simulado-choice"><input type="radio" name="fonte-'+prefix+'" value="mixed" checked style="accent-color:var(--primary)"><span class="choice-icon"><i class="fas fa-shuffle"></i></span><span><strong>Provas anteriores primeiro</strong><small style="display:block;color:var(--text-secondary);margin-top:3px">Usa itens já cobrados pela banca. A IA só completa a matéria que não tiver itens de prova.</small></span><span class="zen-pill"><i class="fas fa-star"></i> Recomendado</span></label>'].join('');
    };

    app.innerHTML = nav + '<div class="container"><div class="page-content">' +
        zenTitle('fa-pen-to-square', 'Simulado', 'Teste seus conhecimentos com simulados no estilo CACD.') +
        '<div class="simulado-card tt-entry"><div><h2 style="margin-bottom:4px;font-size:1.25rem"><span class="subject-icon" style="width:38px;height:38px;margin-right:10px;display:inline-flex"><i class="fas fa-layer-group"></i></span>Treino por tema</h2>' +
            '<p style="font-size:.92rem;color:var(--text-secondary);margin:0">As questões das provas do TPS separadas por matéria e tema, com o gabarito oficial e o que mais cai.</p></div>' +
            '<button class="btn btn-primary" onclick="openTreinoTema()"><i class="fas fa-layer-group"></i> Abrir</button></div>' +
        ongoingHtml +
        '<div class="simulado-card">' +
            '<h2 style="margin-bottom:4px;font-size:1.45rem"><span class="subject-icon" style="width:44px;height:44px;margin-right:12px;display:inline-flex"><i class="fas fa-landmark"></i></span>Simulado CACD</h2>' +
            '<p style="font-size:.92rem;color:var(--text-secondary);margin-bottom:18px">67 itens distribuídos pelas 9 matérias do CACD. Inglês vem como na prova: um texto e quatro assertivas.</p>' +
            '<div style="border:1px solid var(--border-warm);border-radius:18px;overflow:hidden;background:rgba(255,255,255,.58)">' + fonteOptions('cacd') + '</div>' +
            '<button class="btn btn-primary" style="margin-top:18px;width:100%;justify-content:center;padding:14px" id="btn-iniciar-cacd"><i class="fas fa-play"></i> Iniciar Simulado CACD</button>' +
        '</div>' +
        '<div class="simulado-card">' +
            '<h2 style="margin-bottom:4px;font-size:1.45rem"><span class="subject-icon" style="width:44px;height:44px;margin-right:12px;display:inline-flex"><i class="fas fa-sliders"></i></span>Simulado Personalizado</h2>' +
            '<p style="font-size:.92rem;color:var(--text-secondary);margin-bottom:16px">Escolha as matérias e quantidade de questões.</p>' +
            '<div style="margin-bottom:18px;border:1px solid var(--border-warm);border-radius:18px;padding:12px 20px;background:rgba(255,255,255,.58)"><label style="font-size:.9rem;font-weight:700;color:var(--text-strong);display:block;margin-bottom:6px">Matérias e quantidade de questões</label>' + subjectCheckboxes + '</div>' +
            '<div style="border:1px solid var(--border-warm);border-radius:18px;overflow:hidden;background:rgba(255,255,255,.58)">' + fonteOptions('custom') + '</div>' +
            '<button class="btn btn-primary" style="margin-top:18px;width:100%;justify-content:center;padding:14px" id="btn-criar-custom"><i class="fas fa-play"></i> Criar Simulado</button>' +
        '</div>' +
    '</div></div>';

    document.getElementById('btn-iniciar-cacd').addEventListener('click', function() {
        var fonte = document.querySelector('input[name="fonte-cacd"]:checked');
        criarSimulado('cacd', { fonte: fonte ? fonte.value : 'mixed' });
    });

    document.getElementById('btn-criar-custom').addEventListener('click', function() {
        var subjects = [];
        CACD_SUBJECTS_LIST.forEach(function(s, i) {
            var cb = document.getElementById('sim-sub-' + i);
            if (cb && cb.checked) {
                var cnt = parseInt(document.getElementById('sim-sub-count-' + i).value) || 5;
                subjects.push({ subject: s, count: cnt });
            }
        });
        if (subjects.length === 0) { showToast('Selecione ao menos uma matéria', 'error'); return; }
        var fonte = document.querySelector('input[name="fonte-custom"]:checked');
        criarSimulado('custom', { subjects: subjects, fonte: fonte ? fonte.value : 'mixed' });
    });

    if (_simuladosEmAndamento === null && !_simuladoLoadingActive) {
        _simuladoLoadingActive = true;
        API.getOngoingSimulados().then(function(data) {
            _simuladoLoadingActive = false;
            _simuladosEmAndamento = data && data.simulados ? data.simulados : [];
            if (!_simuladoAtivo) renderStudentSimulado();
        }).catch(function() {
            _simuladoLoadingActive = false;
            _simuladosEmAndamento = [];
            showToast('Não foi possível carregar simulados em andamento.', 'info');
            if (!_simuladoAtivo) renderStudentSimulado();
        });
    }
}

function retomarSimulado(simuladoId) {
    var lista = _simuladosEmAndamento || [];
    var sim = lista.find(function(item) { return String(item.id) === String(simuladoId); });
    if (!sim) { showToast('Simulado em andamento não encontrado.', 'error'); return; }
    var respostas = {};
    (sim.questoes || []).forEach(function(q, i) { if (q.user_answer) respostas[i] = q.user_answer; });
    _simuladoAtivo = { id: sim.id, tipo: sim.tipo, started_at: sim.started_at, questoes: sim.questoes || [], respostas: respostas, elapsedSeconds: sim.elapsed_seconds || 0 };
    renderSimuladoAtivo(_simuladoAtivo.id, _simuladoAtivo.questoes);
}

function criarSimulado(tipo, config) {
    var btn = document.getElementById(tipo === 'cacd' ? 'btn-iniciar-cacd' : 'btn-criar-custom');
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Preparando simulado…'; }

    API.createSimulado({ tipo: tipo, config: config }).then(function(data) {
        _simuladosEmAndamento = null;
        _simuladoCheckedActive = true;
        _simuladoAtivo = { id: data.simuladoId, tipo: data.tipo || tipo, started_at: data.started_at || new Date().toISOString(), questoes: data.questoes, respostas: {}, elapsedSeconds: 0 };
        renderSimuladoAtivo(data.simuladoId, data.questoes);
    }).catch(function(err) {
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-play"></i> ' + (tipo === 'cacd' ? 'Iniciar Simulado CACD' : 'Criar Simulado'); }
        showToast('Erro ao criar simulado: ' + err.message, 'error');
    });
}

function renderSimuladoAtivo(simuladoId, questoes) {
    var app = document.getElementById('app');
    var nav = renderNavbar(studentNav());

    // Start or resume timer
    if (_simuladoTimerInterval) clearInterval(_simuladoTimerInterval);
    _simuladoTimer = _simuladoAtivo && _simuladoAtivo.elapsedSeconds ? _simuladoAtivo.elapsedSeconds : 0;
    _simuladoTimerInterval = setInterval(function() {
        _simuladoTimer++;
        var el = document.getElementById('simulado-timer');
        if (el) el.textContent = formatTime(_simuladoTimer);
        if (_simuladoAtivo) _simuladoAtivo.elapsedSeconds = _simuladoTimer;
    }, 1000);

    var questoesHtml = enGroups(questoes).map(function(group) {
        if (group.set) return enExamHtml(group, _simuladoAtivo && _simuladoAtivo.respostas);
        var q = group.q, qi = group.index;
        var opcoesHtml = ['a','b','c','d','e'].map(function(op) {
            var text = q.opcoes && q.opcoes[op] ? q.opcoes[op] : '';
            if (!text) return '';
            return '<label class="questao-opcao" for="sq' + qi + op + '">' +
                '<input type="radio" name="sq' + qi + '" id="sq' + qi + op + '" value="' + op + '"' + ((_simuladoAtivo && _simuladoAtivo.respostas && _simuladoAtivo.respostas[qi] === op) || q.user_answer === op ? ' checked' : '') + ' onchange="registrarResposta(' + qi + ',this.value)">' +
                '<span class="opcao-letra">' + op + ')</span>' +
                '<span class="opcao-texto">' + escapeHtml(text) + '</span>' +
                '</label>';
        }).join('');
        return '<div class="questao-card" id="sqcard-' + qi + '" data-qid="' + escapeHtml(String(q.id||'')) + '" style="border-left:3px solid var(--border)">' +
            buildTopicBadge(q.id, q.subject, q.topic) +
            '<div class="questao-enunciado"><strong>Questão ' + (qi+1) + '.</strong></div>' + renderEnunciado(q) +
            opcoesHtml +
        '</div>';
    }).join('');

    app.innerHTML = nav + '<div class="container"><div class="page-content">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;flex-wrap:wrap;gap:10px">' +
            '<div>' +
                '<h1 style="margin:0;font-size:1.3rem">Simulado em Andamento</h1>' +
                '<div class="simulado-progress" id="simulado-answered">' + (_simuladoAtivo ? Object.keys(_simuladoAtivo.respostas || {}).length : 0) + '/' + questoes.length + ' respondidas</div>' +
            '</div>' +
            '<div style="text-align:right">' +
                '<div class="simulado-timer" id="simulado-timer">' + formatTime(_simuladoTimer) + '</div>' +
            '</div>' +
        '</div>' +
        questoesHtml +
        '<div style="margin-top:24px;padding-top:24px;border-top:1px solid var(--border);text-align:center">' +
            '<button class="btn" id="btn-pausar-simulado" onclick="pausarSimulado(' + simuladoId + ')" style="margin-right:10px">' +
                '<i class="fas fa-pause"></i> Pausar' +
            '</button>' +
            '<button class="btn btn-danger" id="btn-cancelar-simulado" onclick="cancelarSimulado(' + simuladoId + ')" style="margin-right:10px">' +
                '<i class="fas fa-trash"></i> Cancelar' +
            '</button>' +
            '<button class="btn btn-primary" id="btn-finalizar-simulado" onclick="finalizarSimulado(' + simuladoId + ',' + questoes.length + ')">' +
                '<i class="fas fa-flag-checkered"></i> Finalizar Simulado' +
            '</button>' +
            '<p style="font-size:.8rem;color:var(--text-muted);margin-top:8px">Questões não respondidas serão contadas como erradas.</p>' +
        '</div>' +
    '</div></div>';
}

function registrarResposta(qi, value) {
    if (_simuladoAtivo) {
        _simuladoAtivo.respostas[qi] = value;
        var answered = Object.keys(_simuladoAtivo.respostas).length;
        var total = _simuladoAtivo.questoes ? _simuladoAtivo.questoes.length : 0;
        var el = document.getElementById('simulado-answered');
        if (el) el.textContent = answered + '/' + total + ' respondidas';
        // Highlight answered card
        var card = document.getElementById('sqcard-' + qi);
        if (card) card.style.borderLeftColor = 'var(--primary)';
        agendarSalvarSimulado();
    }
}

function agendarSalvarSimulado() {
    if (!_simuladoAtivo || !API.saveSimulado) return;
    if (_simuladoSaveTimeout) clearTimeout(_simuladoSaveTimeout);
    _simuladoSaveTimeout = setTimeout(function() {
        salvarSimuladoAtual(false);
    }, 700);
}

function salvarSimuladoAtual(showSuccess) {
    if (!_simuladoAtivo || !API.saveSimulado) return Promise.resolve();
    return API.saveSimulado(_simuladoAtivo.id, _simuladoAtivo.respostas || {}, _simuladoTimer).then(function(data) {
        if (data && data.simulado) {
            _simuladoAtivo.elapsedSeconds = data.simulado.elapsed_seconds || _simuladoTimer;
        }
        if (showSuccess) showToast('Simulado pausado. Você poderá continuar depois.', 'success');
    }).catch(function(err) {
        showToast('Não foi possível salvar o simulado: ' + err.message, 'error');
        throw err;
    });
}

function pausarSimulado(simuladoId) {
    if (!_simuladoAtivo) { navigate('student-simulado'); return; }
    var btn = document.getElementById('btn-pausar-simulado');
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Salvando...'; }
    if (_simuladoSaveTimeout) { clearTimeout(_simuladoSaveTimeout); _simuladoSaveTimeout = null; }
    if (_simuladoTimerInterval) { clearInterval(_simuladoTimerInterval); _simuladoTimerInterval = null; }

    var pausedSimulado = _simuladoAtivo;
    var pausedElapsed = _simuladoTimer;
    var respostas = pausedSimulado.respostas || {};
    var questoesPausadas = (pausedSimulado.questoes || []).map(function(q, idx) {
        return Object.assign({}, q, { user_answer: respostas[idx] || q.user_answer || null });
    });

    _simuladoAtivo = null;
    _simuladosEmAndamento = [{
        id: pausedSimulado.id,
        tipo: pausedSimulado.tipo || 'custom',
        total: questoesPausadas.length,
        started_at: pausedSimulado.started_at || new Date().toISOString(),
        elapsed_seconds: pausedElapsed,
        questoes: questoesPausadas
    }];
    showToast('Simulado pausado. Você poderá continuar depois.', 'success');
    state.view = 'student-simulado';
    renderStudentSimulado();
    window.scrollTo(0, 0);

    API.saveSimulado(pausedSimulado.id, respostas, pausedElapsed).then(function(data) {
        if (data && data.simulado) _simuladosEmAndamento = [data.simulado];
    }).catch(function(err) {
        _simuladosEmAndamento = null;
        showToast('Não foi possível salvar o simulado: ' + err.message, 'error');
        if (state.view === 'student-simulado') renderStudentSimulado();
    });
}

function cancelarSimulado(simuladoId) {
    showConfirmModal(
        'Cancelar Simulado',
        'Tem certeza que deseja cancelar este simulado? Todas as respostas salvas serão perdidas.',
        'Cancelar simulado',
        'btn-danger',
        function() { _doCancelarSimulado(simuladoId); }
    );
}

function _doCancelarSimulado(simuladoId) {
    var btn = document.getElementById('btn-cancelar-simulado');
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Cancelando...'; }
    if (_simuladoSaveTimeout) { clearTimeout(_simuladoSaveTimeout); _simuladoSaveTimeout = null; }
    if (_simuladoTimerInterval) { clearInterval(_simuladoTimerInterval); _simuladoTimerInterval = null; }
    API.cancelSimulado(simuladoId).then(function() {
        _simuladoAtivo = null;
        _simuladosEmAndamento = null;
        showToast('Simulado cancelado.', 'success');
        navigate('student-simulado');
    }).catch(function(err) {
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-trash"></i> Cancelar'; }
        showToast('Erro ao cancelar: ' + err.message, 'error');
        if (_simuladoAtivo) renderSimuladoAtivo(simuladoId, _simuladoAtivo.questoes || []);
    });
}

function finalizarSimulado(simuladoId, total) {
    var btn = document.getElementById('btn-finalizar-simulado');
    var answered = _simuladoAtivo ? Object.keys(_simuladoAtivo.respostas).length : 0;
    if (answered < total) {
        // Confirm even with unanswered
        showConfirmModal(
            'Finalizar Simulado',
            answered + ' de ' + total + ' questões respondidas. Questões em branco serão erradas. Deseja finalizar?',
            'Finalizar',
            'btn-primary',
            function() { _doFinalizarSimulado(simuladoId, btn); }
        );
    } else {
        _doFinalizarSimulado(simuladoId, btn);
    }
}

function _doFinalizarSimulado(simuladoId, btn) {
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Calculando resultado…'; }
    if (_simuladoTimerInterval) { clearInterval(_simuladoTimerInterval); _simuladoTimerInterval = null; }

    var respostas = _simuladoAtivo ? _simuladoAtivo.respostas : {};
    if (_simuladoSaveTimeout) { clearTimeout(_simuladoSaveTimeout); _simuladoSaveTimeout = null; }
    API.submitSimulado(simuladoId, respostas).then(function(data) {
        _simuladoAtivo = null;
        _simuladosEmAndamento = null;
        renderSimuladoResult(data);
    }).catch(function(err) {
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-flag-checkered"></i> Finalizar Simulado'; }
        showToast('Erro ao finalizar: ' + err.message, 'error');
    });
}

function renderSimuladoResult(data) {
    var app = document.getElementById('app');
    var nav = renderNavbar(studentNav());
    var score = data.score || 0;
    var total = data.total || 1;
    var pct = Math.round(score / total * 100);
    var questoes = data.questoes_with_gabarito || [];
    var subjectStats = data.subject_stats || {};

    var subjectRows = Object.keys(subjectStats).map(function(s) {
        var st = subjectStats[s];
        var spct = Math.round(st.correct / st.total * 100);
        var color = spct >= 70 ? 'var(--primary)' : spct >= 50 ? 'var(--accent)' : 'var(--jade-soft)';
        return '<div class="simulado-subject-row">' +
            '<span>' + escapeHtml(s) + '</span>' +
            '<span style="font-weight:700;color:' + color + '">' + st.correct + '/' + st.total + ' (' + spct + '%)</span>' +
        '</div>';
    }).join('');

    var questoesReviewHtml = enGroups(questoes).map(function(group) {
        if (group.set) return enResultHtml(group);
        var q = group.q, qi = group.index;
        var correct = q.is_correct;
        var userAns = q.user_answer || '—';
        var gab = (q.gabarito || '').toUpperCase();
        var borderColor = correct ? 'var(--success)' : (q.user_answer ? 'var(--danger)' : 'var(--border)');
        var opcoesHtml = ['a','b','c','d','e'].map(function(op) {
            var text = q.opcoes && q.opcoes[op] ? q.opcoes[op] : '';
            if (!text) return '';
            var isGab = op === (q.gabarito||'').toLowerCase();
            var isUser = op === (q.user_answer||'').toLowerCase();
            var bg = isGab ? 'background:rgba(var(--success-rgb,40,167,69),0.12);border-color:var(--success)' : (isUser && !correct ? 'background:rgba(var(--danger-rgb,220,53,69),0.12);border-color:var(--danger)' : '');
            return '<div class="questao-opcao" style="' + bg + ';border-radius:var(--radius-sm);border:1px solid var(--border);margin-bottom:4px">' +
                '<span class="opcao-letra">' + op + ')</span>' +
                '<span class="opcao-texto">' + escapeHtml(text) + '</span>' +
                (isGab ? '<span style="margin-left:auto;font-size:.75rem;color:var(--success);font-weight:700">✓ Correto</span>' : '') +
                (isUser && !correct ? '<span style="margin-left:auto;font-size:.75rem;color:var(--danger);font-weight:700">✗ Sua resp.</span>' : '') +
            '</div>';
        }).join('');
        var expHtml = q.explicacao ? '<div style="margin-top:10px;padding:10px 12px;background:var(--primary-light);border-radius:var(--radius-sm);font-size:.83rem;color:var(--text)">' + escapeHtml(q.explicacao) + '</div>' : '';
        var qid = q.id || q.question_id || '';
        return '<div class="questao-card" data-qid="' + escapeHtml(String(qid)) + '" style="border-left:3px solid ' + borderColor + '">' +
            buildTopicBadge(qid, q.subject, q.topic) +
            '<div style="font-size:.75rem;font-weight:700;color:var(--text-muted);margin-bottom:4px">' + escapeHtml(q.subject || '') + ' • ' + (correct ? '<span style="color:var(--success)">Correta</span>' : q.user_answer ? '<span style="color:var(--danger)">Errada</span>' : '<span style="color:var(--text-muted)">Não respondida</span>') + '</div>' +
            '<div class="questao-enunciado"><strong>Questão ' + (qi+1) + '.</strong></div>' + renderEnunciado(q) +
            opcoesHtml + expHtml +
        '</div>';
    }).join('');

    app.innerHTML = nav + '<div class="container"><div class="page-content">' +
        '<div class="simulado-result">' +
            '<div style="font-size:1rem;color:var(--text-muted);margin-bottom:8px">Resultado do Simulado</div>' +
            '<div class="simulado-score">' + score + '/' + total + '</div>' +
            '<div style="font-size:1.4rem;font-weight:700;margin:8px 0;color:' + (pct>=70?'var(--primary)':pct>=50?'var(--accent)':'var(--jade-soft)') + '">' + pct + '%</div>' +
            '<div style="font-size:.9rem;color:var(--text-muted);margin-bottom:24px">acertos</div>' +
            '<button class="btn btn-primary" onclick="_simuladoAtivo=null;navigate(\'student-simulado\')"><i class="fas fa-redo"></i> Novo Simulado</button>' +
        '</div>' +
        '<h3 style="margin-bottom:12px">Resultado por Matéria</h3>' +
        '<div style="margin-bottom:28px">' + subjectRows + '</div>' +
        '<h3 style="margin-bottom:12px">Revisão das Questões</h3>' +
        questoesReviewHtml +
    '</div></div>';
}

/* ============================================================
   VIEW: STUDENT MACRO PLAN
   ============================================================ */
function renderStudentMacroPlan() {
    var app = document.getElementById('app');
    var nav = renderNavbar(studentNav());
    app.innerHTML = nav + '<div class="container"><div class="page-content">' +
        zenTitle('fa-map', 'Plano Mestre CACD', 'Organize suas aulas e revisões por ritmo diário ou data-alvo.') +
        '<div class="loading-spinner" id="macro-main-area"><i class="fas fa-spinner fa-spin"></i> Carregando...</div>' +
        '</div></div>';

    API.request('GET', '/api/plans?kind=macro').then(function(macro) {
        var area = document.getElementById('macro-main-area');
        if (!area) return;

        var currentPlan = macro && macro.plan_json ? macro.plan_json : null;
        var todayIso = dataHojeMacroPlan();
        var suggestedExam = new Date(); suggestedExam.setMonth(suggestedExam.getMonth() + 4);
        var defaultMode = currentPlan && currentPlan.modoPlanejamento === 'data_prova' ? 'data_prova' : 'aulas_por_dia';
        var savedExamDate = currentPlan && currentPlan.dataProva;
        var defaultDate = savedExamDate && savedExamDate >= todayIso ? savedExamDate : suggestedExam.toISOString().split('T')[0];
        var existingDate = macro && macro.created_at ? fmtData(macro.created_at) : null;

        var formHtml = '<div class="macro-form" id="macro-gen-form">' +
            '<h2><i class="fas fa-cog" style="color:var(--accent);margin-right:8px"></i>' + (existingDate ? 'Substituir Plano Mestre' : 'Configurar Plano Mestre') + '</h2>' +
            (existingDate ? '<fieldset style="border:0;padding:0;margin:0 0 20px"><legend style="font-weight:600;margin-bottom:12px">Como deseja recriar o plano?</legend>' +
              '<div class="macro-mode-options">' +
                '<label class="macro-mode-option"><input type="radio" name="macro-recriar" value="continuar" onchange="atualizarRecriacaoMacroPlan()"><span><strong>1. Continuar a partir de hoje</strong><small>Mantém as marcações de aulas vistas. Agenda apenas as aulas ainda não vistas e inclui as vistas em novos ciclos de revisão, sem repetir os vídeos.</small></span></label>' +
                '<label class="macro-mode-option"><input type="radio" name="macro-recriar" value="do_zero" onchange="atualizarRecriacaoMacroPlan()"><span><strong>2. Recomeçar do zero</strong><small>Zera as marcações de aulas vistas e as posições salvas dos vídeos. Reinicia o plano e as revisões desde a primeira aula do primeiro módulo de cada matéria.</small></span></label>' +
              '</div><p id="macro-recreation-note" role="status" style="font-size:.88rem;color:var(--text-secondary);margin-top:10px">Escolha uma opção e confira o ritmo abaixo. As alterações serão aplicadas ao gerar o novo plano.</p></fieldset>' : '') +
            '<div class="macro-mode-options">' +
              '<label class="macro-mode-option' + (defaultMode === 'aulas_por_dia' ? ' active' : '') + '">' +
                '<input type="radio" name="macro-modo" value="aulas_por_dia"' + (defaultMode === 'aulas_por_dia' ? ' checked' : '') + ' onchange="atualizarModoMacroPlan()">' +
                '<span class="macro-mode-icon"><i class="fas fa-gauge-high"></i></span>' +
                '<span><strong>Aulas por dia</strong><small>Você define o ritmo e os dias de descanso. O plano calcula quantos dias serão necessários.</small></span>' +
              '</label>' +
              '<label class="macro-mode-option' + (defaultMode === 'data_prova' ? ' active' : '') + '">' +
                '<input type="radio" name="macro-modo" value="data_prova"' + (defaultMode === 'data_prova' ? ' checked' : '') + ' onchange="atualizarModoMacroPlan()">' +
                '<span class="macro-mode-icon"><i class="fas fa-calendar-check"></i></span>' +
                '<span><strong>Data da prova</strong><small>Você informa somente a data. O plano calcula e distribui a quantidade necessária de aulas por dia.</small></span>' +
              '</label>' +
            '</div>' +
            '<div id="macro-mode-aulas" style="display:' + (defaultMode === 'aulas_por_dia' ? 'block' : 'none') + '">' +
              '<div class="form-row">' +
                '<div class="form-group"><label>Aulas por Dia</label><input type="number" id="macro-aulas-dia" min="1" max="20" value="' + (currentPlan && currentPlan.aulasPorDia ? currentPlan.aulasPorDia : 2) + '"' + (defaultMode === 'aulas_por_dia' ? '' : ' disabled') + '><small style="display:block;color:var(--text-muted);margin-top:5px">O plano calcula a duração das aulas a assistir conforme a opção escolhida.</small></div>' +
                '<div class="form-group"><label>Dias de Descanso por Semana</label><input type="number" id="macro-dias-descanso" min="0" max="6" value="' + (currentPlan && currentPlan.diasDescansoPorSemana != null ? currentPlan.diasDescansoPorSemana : 1) + '"' + (defaultMode === 'aulas_por_dia' ? '' : ' disabled') + '><small style="display:block;color:var(--text-muted);margin-top:5px">De 0 a 6 dias sem aulas ou revisões, intercalados automaticamente.</small></div>' +
              '</div>' +
            '</div>' +
            '<div id="macro-mode-prova" style="display:' + (defaultMode === 'data_prova' ? 'block' : 'none') + '">' +
              '<div class="form-group"><label>Data da Prova</label><input type="date" id="macro-data-prova" min="' + todayIso + '" value="' + defaultDate + '"' + (defaultMode === 'data_prova' ? '' : ' disabled') + '><small style="display:block;color:var(--text-muted);margin-top:5px">As aulas serão equilibradas entre hoje e a prova; o teto diário será calculado automaticamente.</small></div>' +
            '</div>' +
            '<button class="btn btn-primary" style="width:100%;justify-content:center;padding:14px" onclick="gerarMacroPlan(this)">' +
              '<i class="fas fa-calendar-check"></i> ' + (existingDate ? 'Gerar Novo Plano Mestre' : 'Gerar Plano Mestre') +
            '</button>' +
          '</div>' +
          '<div id="macro-output" class="macro-output" style="display:none"></div>';

        if (macro && macro.plan_json) {
            var isExamDateMode = currentPlan.modoPlanejamento === 'data_prova';
            var planExamLabel = isExamDateMode && currentPlan.dataProva ? fmtData(currentPlan.dataProva) : null;
            var planModeLead = isExamDateMode ? 'Prova em ' + planExamLabel : 'Ritmo definido pelo aluno';
            var planModeDetails = isExamDateMode
                ? (currentPlan.totalAulas || 0) + ' aulas · até ' + (currentPlan.aulasPorDia || 0) + ' por dia (calculado) · conteúdo concluído até ' + planExamLabel
                : (currentPlan.totalAulas || 0) + ' aulas · ' + ritmoLabel(currentPlan) + ' · ' + (currentPlan.diasDescansoPorSemana || 0) + ' descanso(s)/semana · aulas até ' + (currentPlan.dataFimAulas ? fmtData(currentPlan.dataFimAulas) : '—');
            if (currentPlan.modoGrade) {
                planModeLead = 'Pela grade do mentor';
                planModeDetails = (currentPlan.totalAulas || 0) + ' aulas · cada matéria no seu horário da grade · revisão no Noji todo dia · aulas até ' + (currentPlan.dataFimAulas ? fmtData(currentPlan.dataFimAulas) : '—');
            } else if (currentPlan.totalAulasVistas) planModeDetails += ' · ' + currentPlan.totalAulasVistas + ' aulas vistas somente nas revisões';
            area.className = '';
            area.innerHTML = '<div class="zen-hero" style="min-height:134px;margin-bottom:22px">' +
                '<img class="zen-hero-avatar" src="/baron-thinking-sm.png" alt="Barão" onerror="this.src=\'/baron-avatar.png\'">' +
                '<div><h2 style="font-size:1.55rem;margin-bottom:6px">Seu Plano Mestre está ativo</h2>' +
                '<p>Criado em ' + existingDate + ' · ' + planModeLead + '</p>' +
                '<p style="font-size:.86rem;margin-top:8px"><i class="fas fa-circle-info" style="color:var(--accent);margin-right:6px"></i>' + planModeDetails + '</p></div>' +
                '<div style="margin-left:auto;align-self:center;display:flex;gap:10px;flex-wrap:wrap;justify-content:flex-end">' +
                  (currentPlan.modoGrade ? '' : '<button id="macro-reschedule-btn" class="btn btn-primary btn-sm" onclick="atualizarDatasMacroPlan()"><i class="fas fa-calendar-day"></i> Atualizar datas atrasadas</button>') +
                  '<button class="btn btn-secondary btn-sm" onclick="toggleRecriarPlano(' + (currentPlan.modoGrade ? 'true' : 'false') + ')">' +
                    '<i class="fas fa-sync"></i> Recriar plano' +
                  '</button>' +
                '</div></div>' +
                '<div id="macro-gen-form-wrap" style="display:none">' + formHtml + '</div>';
            var tempDiv = document.createElement('div');
            tempDiv.className = 'macro-output';
            tempDiv.style.display = 'block';
            area.appendChild(tempDiv);
            renderMacroPlan(macro.plan_json, tempDiv);
        } else {
            area.className = '';
            area.innerHTML = formHtml;
        }
    }).catch(function() {
        var area = document.getElementById('macro-main-area');
        if (area) { area.className = ''; area.innerHTML = '<p style="color:var(--danger)">Erro ao carregar plano.</p>'; }
    });
}

// O dia de estudo vira às 4h (São Paulo): de madrugada ainda vale o dia anterior.
function diaDeEstudoHoje() {
    return new Intl.DateTimeFormat('en-CA', { timeZone:'America/Sao_Paulo', year:'numeric', month:'2-digit', day:'2-digit' })
        .format(new Date(Date.now() - 4 * 3600000));
}

function dataHojeMacroPlan() {
    return diaDeEstudoHoje();
}

function atualizarRecriacaoMacroPlan() {
    var selected = document.querySelector('input[name="macro-recriar"]:checked');
    if (!selected) return;
    document.querySelectorAll('input[name="macro-recriar"]').forEach(function(radio) {
        radio.closest('.macro-mode-option').classList.toggle('active', radio.checked);
    });
    var note = document.getElementById('macro-recreation-note');
    if (note) note.textContent = selected.value === 'do_zero'
        ? 'Ao gerar, suas marcações de aulas vistas e posições dos vídeos serão zeradas. O novo plano começará hoje, com todas as aulas e revisões pendentes.'
        : 'O novo plano começará hoje. As aulas vistas serão mantidas e incluídas somente nas revisões; as demais seguirão a sequência de cada matéria.';
}

function atualizarModoMacroPlan() {
    var selected = document.querySelector('input[name="macro-modo"]:checked');
    if (!selected) return;
    var isLessonsMode = selected.value === 'aulas_por_dia';
    var lessonsBlock = document.getElementById('macro-mode-aulas');
    var examBlock = document.getElementById('macro-mode-prova');
    var lessonsInput = document.getElementById('macro-aulas-dia');
    var restInput = document.getElementById('macro-dias-descanso');
    var examInput = document.getElementById('macro-data-prova');

    if (lessonsBlock) lessonsBlock.style.display = isLessonsMode ? 'block' : 'none';
    if (examBlock) examBlock.style.display = isLessonsMode ? 'none' : 'block';
    if (lessonsInput) lessonsInput.disabled = !isLessonsMode;
    if (restInput) restInput.disabled = !isLessonsMode;
    if (examInput) examInput.disabled = isLessonsMode;
    document.querySelectorAll('.macro-mode-option').forEach(function(option) {
        var radio = option.querySelector('input[type="radio"]');
        option.classList.toggle('active', Boolean(radio && radio.checked));
    });
}

function gerarMacroPlan(button) {
    var selectedMode = document.querySelector('input[name="macro-modo"]:checked');
    var mode = selectedMode ? selectedMode.value : null;
    var payload = { modoPlanejamento: mode };
    var recreationOptions = document.querySelectorAll('input[name="macro-recriar"]');
    var recreation = document.querySelector('input[name="macro-recriar"]:checked');
    if (recreationOptions.length && !recreation) { showToast('Escolha continuar a partir de hoje ou recomeçar do zero', 'error'); return; }
    payload.modoRecriacao = recreation ? recreation.value : 'continuar';

    if (mode === 'aulas_por_dia') {
        var aulasPorDia = parseInt(document.getElementById('macro-aulas-dia').value, 10);
        var diasDescansoPorSemana = parseInt(document.getElementById('macro-dias-descanso').value, 10);
        if (!Number.isFinite(aulasPorDia) || aulasPorDia < 1 || aulasPorDia > 20) { showToast('Informe entre 1 e 20 aulas por dia', 'error'); return; }
        if (!Number.isFinite(diasDescansoPorSemana) || diasDescansoPorSemana < 0 || diasDescansoPorSemana > 6) { showToast('Informe entre 0 e 6 dias de descanso por semana', 'error'); return; }
        payload.aulasPorDia = aulasPorDia;
        payload.diasDescansoPorSemana = diasDescansoPorSemana;
    } else if (mode === 'data_prova') {
        var dataProva = document.getElementById('macro-data-prova').value;
        var hoje = dataHojeMacroPlan();
        if (!dataProva) { showToast('Informe a data da prova', 'error'); return; }
        if (dataProva < hoje) { showToast('A data da prova não pode estar no passado', 'error'); return; }
        payload.dataProva = dataProva;
    } else {
        showToast('Escolha como deseja criar o Plano Mestre', 'error');
        return;
    }
    var out = document.getElementById('macro-output');
    if (button && button.disabled) return;
    if (button) button.disabled = true;
    out.style.display = 'block';
    out.innerHTML = '<div class="plan-loading"><img src="/baron-reading-sm.png" style="width:56px;height:56px;border-radius:50%;animation:pulse 1.5s ease-in-out infinite" onerror="this.style.display=\'none\'"><p>Organizando as aulas, os descansos e as revisões espaçadas…</p></div>';
    baronFloatPose('reading', 15000);
    API.generateMacroPlan(payload).then(function(plano) {
        showToast(payload.modoRecriacao === 'do_zero' ? 'Plano recriado do zero. Marcações de aulas vistas zeradas.' : 'Plano criado a partir de hoje, preservando as aulas vistas.', 'success');
        renderStudentMacroPlan();
    }).catch(function(err) {
        out.innerHTML = '<div style="color:var(--danger);padding:20px;text-align:center"><i class="fas fa-exclamation-triangle"></i> ' + escapeHtml(err.message) + '</div>';
        if (button) button.disabled = false;
    });
}

function buildMateriaHtml(m) {
    var isRevisao = m.tipo === 'revisao';
    var isDone = !!m.done;
    var checkClass = isDone ? (isRevisao ? 'checked-rev' : 'checked') : '';
    var checkIcon = isDone ? '<i class="fas fa-check"></i>' : '';
    var itemId = m.id || '';
    var scheduledHtml = m.data
        ? '<div style="font-size:.8rem;color:var(--primary);margin-top:5px"><i class="fas fa-calendar-day" style="margin-right:5px"></i>Dia ' + (m.dia || '') + ' · ' + fmtData(m.data) + '</div>'
        : '';

    var isLeitura = m.tipo === 'leitura' || m.tipo === 'revisao_diaria';
    var badge = '<span class="macro-badge ' + (isRevisao ? 'revisao' : 'estudo') + '">' +
        (isRevisao ? '<i class="fas fa-rotate-left" style="margin-right:3px"></i>Revisão espaçada' : (isLeitura ? (m.tipo === 'revisao_diaria' ? '<i class="fas fa-layer-group" style="margin-right:3px"></i>Flashcards' : '<i class="fas fa-book" style="margin-right:3px"></i>Leitura') : '<i class="fas fa-book-open" style="margin-right:3px"></i>Estudo')) + '</span>';

    var atvsHtml = '';
    if (!isRevisao) {
        atvsHtml = (m.atividades || []).map(function(a) {
            return '<div class="macro-atividade"><i class="fas fa-chevron-right"></i><span><strong>' + escapeHtml(a.tipo || '') + '</strong> — ' + escapeHtml(a.descricao || '') + (a.horas ? ' (' + a.horas + 'h)' : '') + '</span></div>';
        }).join('');
    }

    var linksHtml = '<div class="macro-links"' + (isLeitura ? ' style="display:none"' : '') + '>';
    linksHtml += '<button class="macro-link-btn lesson" onclick="abrirAulasPlano(' + _jsNull(m.subject_id) + ',' + _jsNull(m.lesson_id) + ')" title="' + escapeHtml(m.lesson_title || 'Aula não vinculada') + '">' +
        '<i class="fas fa-play-circle"></i> Ver aulas</button>';
    linksHtml += '<button class="macro-link-btn exercise" onclick="abrirRevisaoPlano(' + _js(m.nome || '') + ',' + _js(m.topico || '') + ',' + _jsNull(m.lesson_id) + ',' + _js(m.lesson_title || '') + ')">' +
        (isRevisao ? '<i class="fas fa-pen-to-square"></i> Fazer exercícios' : '<i class="fas fa-question-circle"></i> Praticar questões') + '</button>';
    linksHtml += '</div>';
    if (m.tipo === 'revisao_diaria') linksHtml += '<div class="macro-links"><a class="macro-link-btn lesson" href="' + NOJI_URL + '" target="_blank" rel="noopener"><i class="fas fa-layer-group"></i> Abrir o Noji</a></div>';

    return '<div class="macro-materia tipo-' + (isRevisao ? 'revisao' : 'estudo') + (isDone ? ' done-item' : '') + '" id="mitem-' + escapeHtml(itemId) + '">' +
        '<div class="macro-materia-header">' +
          '<div class="macro-check ' + checkClass + '" onclick="toggleMacraItem(' + _js(itemId) + ',' + !isDone + ')" title="Marcar como ' + (isDone ? 'não feito' : 'concluído') + '">' + checkIcon + '</div>' +
          '<div class="macro-materia-body">' +
            '<div class="macro-materia-name">' + escapeHtml(m.nome || '') + badge + '</div>' +
            (m.topico ? '<div class="macro-materia-topico">' + escapeHtml(m.topico) + '</div>' : '') +
            scheduledHtml +
            atvsHtml +
            (m.leituras ? '<div class="macro-leituras"><i class="fas fa-bookmark" style="margin-right:4px"></i>' + escapeHtml(m.leituras) + '</div>' : '') +
            linksHtml +
          '</div>' +
        '</div>' +
    '</div>';
}

// Detalhes de um item do Hoje: atividades, horário e, ao abrir, o resumo da aula.
function plannerDetailHtml(m) {
    var atvs = (m.atividades || []).map(function(a) {
        return '<li>' + escapeHtml(a.descricao || a.tipo || '') + (a.horas ? ' <span style="color:var(--text-muted)">(' + String(a.horas).replace('.', ',') + ' h)</span>' : '') + '</li>';
    }).join('');
    var info = [m.lesson_title && m.lesson_title !== m.topico ? 'Aula: ' + m.lesson_title : '',
        m.duration_minutes ? 'Duração: ' + m.duration_minutes + ' min' + (m.duracao_estimada ? ' (estimada)' : '') : '',
        m.parte ? 'Parte ' + m.parte + ' de ' + m.partes : ''].filter(Boolean);
    return (atvs ? '<div class="planner-detail-title">O que fazer</div><ul class="planner-detail-list">' + atvs + '</ul>' : '') +
        (info.length ? '<div class="planner-detail-info">' + escapeHtml(info.join(' · ')) + '</div>' : '') +
        (m.lesson_id && m.tipo !== 'leitura' && m.tipo !== 'revisao_diaria' ? '<div class="planner-detail-title">Resumo da aula</div><div class="planner-detail-summary" data-lesson="' + escapeHtml(String(m.lesson_id)) + '"></div>' : '');
}

var _lessonSummaryCache = {};
function togglePlannerDetail(btn, itemId, lessonId) {
    var card = btn.closest('.planner-task');
    var box = card && card.querySelector('.planner-detail');
    if (!box) return;
    var open = box.hidden;
    box.hidden = !open;
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    btn.innerHTML = '<i class="fas fa-chevron-' + (open ? 'up' : 'down') + '"></i>';
    if (!open || !lessonId) return;
    var target = box.querySelector('.planner-detail-summary');
    if (!target || target.dataset.loaded) return;
    target.dataset.loaded = '1';
    var show = function(text) {
        if (!text) {
            target.innerHTML = '<span style="color:var(--text-muted)">Não encontrei o resumo desta aula no Drive.</span>';
            return;
        }
        var paras = String(text).split(/\n{2,}/).slice(0, 12).map(function(p) { return '<p>' + escapeHtml(p).replace(/\n/g, '<br>') + '</p>'; }).join('');
        target.innerHTML = '<div class="planner-summary-text">' + paras + '</div>';
    };
    if (_lessonSummaryCache[lessonId] != null) return show(_lessonSummaryCache[lessonId]);
    target.innerHTML = '<span style="color:var(--text-muted)"><i class="fas fa-spinner fa-spin"></i> Buscando o resumo…</span>';
    API.request('GET', '/api/baron-chat?lessonSummary=' + encodeURIComponent(lessonId))
        .then(function(r) { var t = (r && r.summary) || ''; if (t) _lessonSummaryCache[lessonId] = t; else target.dataset.loaded = ''; show(t); })
        .catch(function() { target.dataset.loaded = ''; target.innerHTML = '<span style="color:var(--text-muted)">Não consegui buscar o resumo agora. Tente de novo.</span>'; });
}

function renderMacroPlan(plano, container) {
    var out = container || document.getElementById('macro-output');
    if (!out) return;
    var semanasHtml = (plano.semanas || []).map(function(s, i) {
        var materias = s.materias || [];
        var total = materias.length;
        var done = materias.filter(function(m){ return m.done; }).length;
        var progressStr = done + '/' + total + ' itens concluídos';
        var materiasHtml = materias.map(buildMateriaHtml).join('');
        var descansosHtml = (s.datasDescanso || []).length
            ? '<div style="margin:0 0 12px;padding:10px 14px;border-radius:var(--radius-md);background:var(--surface-hover);color:var(--text-secondary);font-size:.84rem"><i class="fas fa-mug-hot" style="color:var(--primary);margin-right:6px"></i>Descanso: ' + (s.datasDescanso || []).map(function(data) { return fmtData(data); }).join(', ') + '</div>'
            : '';
        var dateStr = s.dataInicio && s.dataFim
            ? ' <span style="font-size:.8rem;font-weight:400;color:var(--text-secondary)">' + fmtData(s.dataInicio) + ' – ' + fmtData(s.dataFim) + '</span>'
            : '';
        // Auto-open current week (check if today falls in this week)
        var isCurrentWeek = false;
        if (s.dataInicio && s.dataFim) {
            var now = diaDeEstudoHoje();
            isCurrentWeek = now >= s.dataInicio && now <= s.dataFim;
        }
        return '<div class="macro-semana">' +
            '<div class="macro-semana-header" onclick="toggleMacraSemana(this,' + i + ')">' +
              '<span><i class="fas fa-calendar-week" style="color:var(--primary);margin-right:8px"></i>Semana ' + (s.semana || (i+1)) + dateStr +
              '<span class="sem-progress">' + escapeHtml(progressStr) + '</span></span>' +
              '<i class="fas fa-chevron-down" style="color:var(--text-muted);transition:transform .2s"></i>' +
            '</div>' +
            '<div class="macro-semana-body' + (isCurrentWeek ? ' open' : '') + '" id="msb-' + i + '">' + descansosHtml + materiasHtml + '</div>' +
        '</div>';
    }).join('');

    var totalItems = 0, doneItems = 0;
    (plano.semanas || []).forEach(function(s) {
        (s.materias || []).forEach(function(m) { totalItems++; if (m.done) doneItems++; });
    });
    var pct = totalItems > 0 ? Math.round(doneItems / totalItems * 100) : 0;
    var isExamMode = plano.modoPlanejamento === 'data_prova';
    var examLabel = isExamMode && plano.dataProva ? fmtData(plano.dataProva) : '—';
    var isGrid = !!plano.modoGrade;
    var fourthMetric = isExamMode
        ? '<div class="macro-metric"><span style="color:var(--text-secondary);font-size:.86rem"><i class="fas fa-calendar-check" style="color:var(--primary);margin-right:6px"></i>Data-alvo</span><strong>' + examLabel + '</strong></div>'
        : '<div class="macro-metric"><span style="color:var(--text-secondary);font-size:.86rem"><i class="fas fa-mug-hot" style="color:var(--primary);margin-right:6px"></i>Descanso</span><strong>' + (plano.diasDescansoPorSemana || 0) + ' por semana</strong></div>';

    out.innerHTML =
        '<div class="card macro-summary-card">' +
          '<div class="macro-art"><i class="fas fa-stamp"></i></div>' +
          '<div class="macro-summary-body">' +
            '<h2 style="font-size:1.7rem;margin-bottom:8px">Plano Mestre CACD</h2>' +
            '<p style="color:var(--text);max-width:760px">' + escapeHtml(plano.resumo || '') + '</p>' +
            '<div class="macro-metrics">' +
              (isGrid
                ? '<div class="macro-metric"><span style="color:var(--text-secondary);font-size:.86rem"><i class="fas fa-flag-checkered" style="color:var(--primary);margin-right:6px"></i>Aulas até</span><strong>' + (plano.dataFimAulas ? fmtData(plano.dataFimAulas) : '—') + '</strong></div>'
                : '<div class="macro-metric"><span style="color:var(--text-secondary);font-size:.86rem"><i class="fas fa-stopwatch" style="color:var(--primary);margin-right:6px"></i>Aulas concluídas em</span><strong>' + (plano.totalDiasAulas || 0) + ' dias corridos</strong></div>') +
              '<div class="macro-metric"><span style="color:var(--text-secondary);font-size:.86rem"><i class="fas fa-film" style="color:var(--primary);margin-right:6px"></i>Aulas a assistir</span><strong>' + (plano.totalAulas != null ? plano.totalAulas : totalItems) + ' aulas</strong></div>' +
              '<div class="macro-metric"><span style="color:var(--text-secondary);font-size:.86rem"><i class="fas fa-gauge-high" style="color:var(--primary);margin-right:6px"></i>Ritmo</span><strong>' + (isExamMode ? 'até ' + (plano.aulasPorDia || 0) + ' por dia (calculado)' : ritmoLabel(plano)) + '</strong></div>' +
              (isGrid
                ? '<div class="macro-metric"><span style="color:var(--text-secondary);font-size:.86rem"><i class="fas fa-layer-group" style="color:var(--primary);margin-right:6px"></i>Revisão</span><strong>Noji, todo dia</strong></div>'
                : fourthMetric +
                  '<div class="macro-metric"><span style="color:var(--text-secondary);font-size:.86rem"><i class="fas fa-rotate-left" style="color:var(--primary);margin-right:6px"></i>Revisões</span><strong>' + (plano.totalRevisoes || 0) + ' em D+1, D+7 e D+30</strong></div>') +
              (isGrid ? '' :
              '<div class="macro-metric"><span style="color:var(--text-secondary);font-size:.86rem"><i class="fas fa-chart-line" style="color:var(--primary);margin-right:6px"></i>Progresso geral</span><strong>' + pct + '%</strong><div class="card-progress-bar" style="margin-top:6px"><div class="fill" style="width:' + pct + '%"></div></div></div>' +
              '<div class="macro-metric"><span style="color:var(--text-secondary);font-size:.86rem"><i class="fas fa-clipboard-check" style="color:var(--primary);margin-right:6px"></i>Itens concluídos</span><strong>' + doneItems + ' de ' + totalItems + '</strong></div>') +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div style="display:flex;gap:12px;flex-wrap:wrap;margin:18px 0 16px">' +
          (isGrid
            ? '<span class="macro-badge estudo" style="padding:12px 22px"><i class="fas fa-play-circle"></i> Aulas <small style="font-weight:500;color:var(--text-secondary);margin-left:6px">Na ordem de cada matéria, no horário da grade</small></span>' +
              '<span class="macro-badge revisao" style="padding:12px 22px"><i class="fas fa-layer-group"></i> Noji <small style="font-weight:500;color:var(--text-secondary);margin-left:6px">Revisão todo dia</small></span>'
            : '' +
          '<span class="macro-badge estudo" style="padding:12px 22px"><i class="fas fa-play-circle"></i> Aulas <small style="font-weight:500;color:var(--text-secondary);margin-left:6px">' + (plano.totalAulasVistas ? 'Somente aulas ainda não vistas, em ordem pedagógica' : '100% do catálogo em ordem pedagógica') + '</small></span>' +
          '<span class="macro-badge revisao" style="padding:12px 22px"><i class="fas fa-rotate-left"></i> Revisões espaçadas <small style="font-weight:500;color:var(--text-secondary);margin-left:6px">' + (plano.totalAulasVistas ? 'D+1, D+7 e D+30; novos ciclos também para as aulas vistas' : 'D+1, D+7 e D+30 após cada aula') + '</small></span>') +
        '</div>' +
        semanasHtml;
}

// Recriar troca o plano pela grade por um plano antigo: pede confirmação antes de abrir o formulário.
function toggleRecriarPlano(modoGrade) {
    var wrap = document.getElementById('macro-gen-form-wrap');
    if (!wrap) return;
    if (wrap.style.display === 'none' && modoGrade &&
        !confirm('Seu plano segue a grade do mentor. Recriar troca essa grade por um plano novo, por aulas por dia. Quer mesmo abrir o formulário?')) return;
    wrap.style.display = wrap.style.display === 'none' ? 'block' : 'none';
}

function toggleMacraSemana(header, idx) {
    var body = document.getElementById('msb-' + idx);
    var icon = header.querySelector('i.fa-chevron-down,i.fa-chevron-up');
    if (!body) return;
    var open = body.classList.contains('open');
    body.classList.toggle('open', !open);
    if (icon) icon.style.transform = open ? '' : 'rotate(180deg)';
}

function toggleMacraItem(itemId, done) {
    if (!itemId) return;
    var el = document.getElementById('mitem-' + itemId);
    if (!el) return;
    var checkEl = el.querySelector('.macro-check');
    var isRevisao = el.classList.contains('tipo-revisao');
    if (done) {
        checkEl.className = 'macro-check ' + (isRevisao ? 'checked-rev' : 'checked');
        checkEl.innerHTML = '<i class="fas fa-check"></i>';
        el.classList.add('done-item');
    } else {
        checkEl.className = 'macro-check';
        checkEl.innerHTML = '';
        el.classList.remove('done-item');
    }
    // Update the onclick to reflect new state using safe single-quoted JS strings
    checkEl.setAttribute('onclick', 'toggleMacraItem(' + _js(itemId) + ',' + !done + ')');
    // Update all progress bars that reference this panel (both master-week-panel and macro-output)
    ['master-week-panel', 'macro-output'].forEach(function(panelId) {
        var panel = document.getElementById(panelId);
        if (!panel) return;
        var items = panel.querySelectorAll('.macro-materia');
        var total = items.length, doneCount = 0;
        items.forEach(function(item) { if (item.classList.contains('done-item')) doneCount++; });
        var pct = total > 0 ? Math.round(doneCount / total * 100) : 0;
        var bar = panel.querySelector('.fill[style*="width"]');
        if (bar) bar.style.width = pct + '%';
    });
    // Aula feita: o Barão oferece na hora as questões dessa aula
    var oldNudge = el.querySelector('.after-lesson-nudge');
    if (oldNudge) oldNudge.remove();
    var practiceBtn = el.querySelector('.macro-link-btn.exercise');
    if (done && !isRevisao && practiceBtn) {
        var nudge = document.createElement('div');
        nudge.className = 'after-lesson-nudge';
        nudge.style.cssText = 'grid-column:1/-1;margin-top:10px;padding:10px 12px;border-radius:var(--radius-md);background:var(--surface-hover);font-size:.88rem;display:flex;gap:10px;align-items:center;flex-wrap:wrap';
        nudge.innerHTML = '<span><i class="fas fa-user-tie" style="color:var(--primary);margin-right:6px"></i>Aula feita. Fixe agora com 4 questões dela; o que errar vai para a revisão da semana.</span>';
        var go = document.createElement('button');
        go.className = 'btn btn-sm btn-primary';
        go.innerHTML = '<i class="fas fa-question-circle"></i> Fazer as questões';
        go.setAttribute('onclick', practiceBtn.getAttribute('onclick'));
        nudge.appendChild(go);
        el.appendChild(nudge);
    }
    // Save to server (fire and forget)
    API.request('PUT', '/api/plans?kind=macro', { itemId: itemId, done: done }).catch(function() {});
}

function abrirAulasPlano(subjectId, lessonId) {
    if (subjectId && lessonId) {
        navigate('student-lesson', { subjectId: parseInt(subjectId, 10), lessonId: parseInt(lessonId, 10) });
        return;
    }
    showToast('Este item ainda não possui uma aula cadastrada', 'warning');
    if (subjectId) navigate('student-subject', { subjectId: subjectId });
}

// Questões abertas na janela Praticar: matéria e tema com que cada resposta entra no Desempenho.
var _pratica = { questoes: {}, respondeu: false };

function fecharPratica() {
    var overlay = document.getElementById('pratica-topico-overlay');
    if (overlay) overlay.remove();
    // Aberta a partir do Desempenho, a tela de trás mostra os números de antes das respostas.
    if (!_pratica.respondeu || !document.getElementById('perf-area')) return;
    var y = window.scrollY;
    renderStudentPerformance().then(function() { window.scrollTo(0, y); });
}

function praticaTopico(subject, topic) {
    var existing = document.getElementById('pratica-topico-overlay');
    if (existing) existing.remove();
    _pratica = { questoes: {}, respondeu: false };
    var overlay = document.createElement('div');
    overlay.id = 'pratica-topico-overlay';
    overlay.className = 'review-modal-overlay';
    var title = topic || subject;
    overlay.innerHTML =
        '<div class="review-modal">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:20px">' +
            '<h2 style="font-size:1.1rem"><i class="fas fa-dumbbell" style="color:var(--accent);margin-right:8px"></i>Praticar: ' + escapeHtml(title) + '</h2>' +
            '<button onclick="fecharPratica()" style="background:none;border:none;font-size:1.3rem;cursor:pointer;color:var(--text-muted)">✕</button>' +
          '</div>' +
          '<div id="pratica-topico-body"><i class="fas fa-spinner fa-spin"></i> Carregando questões…</div>' +
        '</div>';
    overlay.addEventListener('click', function(e) { if (e.target === overlay) fecharPratica(); });
    document.body.appendChild(overlay);

    // Strip lesson code prefixes like "M1A1 - ", "Q3 - ", etc. and extract keywords
    function topicoKeyword(t) {
        if (!t) return null;
        // Remove "MXaX - " or "QX - " style prefixes
        var clean = t.replace(/^[A-Z]\d+[A-Z]?\d*\s*[-–]\s*/i, '').trim();
        // Take the most meaningful word (longest word > 4 chars)
        return clean || t;
    }
    var keyword = topicoKeyword(topic);

    function fetchQuestoes(searchTopic, fallbackSubject) {
        // Inglês: dois textos com quatro assertivas cada, do tema ou, sem ele, da matéria.
        if (practiceLangCode(fallbackSubject) === 'EN') {
            var base = '/api/questions?conjuntos=1&limit=8&source=exam&subject=' + encodeURIComponent('Inglês');
            return API.request('GET', base + (searchTopic ? '&topic=' + encodeURIComponent(searchTopic) : '')).then(function(data) {
                if (!searchTopic || (data && data.questions && data.questions.length)) return data;
                return API.request('GET', base);
            }).then(function(data) { return (data && data.questions) || []; });
        }
        var url = '/api/questions?limit=10&source=exam';
        if (searchTopic) url += '&topic=' + encodeURIComponent(searchTopic);
        else url += '&subject=' + encodeURIComponent(fallbackSubject);
        return API.request('GET', url).then(function(data) {
            var qs = (data && data.questions) ? data.questions : [];
            // If no results with full keyword, try just the subject
            if (!qs.length && searchTopic && fallbackSubject) {
                return API.request('GET', '/api/questions?limit=10&source=exam&subject=' + encodeURIComponent(fallbackSubject))
                    .then(function(d) { return (d && d.questions) ? d.questions : []; });
            }
            return qs;
        });
    }

    // Primeiro, o tema da aula que deu nome ao foco; a busca pelo texto fica para os outros casos.
    function fetchDoTema() {
        if (!topic) return Promise.resolve([]);
        return API.request('GET', '/api/questions?pratica=1&subject=' + encodeURIComponent(subject) + '&topic=' + encodeURIComponent(topic)).then(function(data) {
            return ((data && data.questions) || []).map(function(q) {
                // Questão do próprio tema conta para o foco praticado, para a porcentagem dele andar.
                return q.nivel_busca === 0 && q.subject === subject ? Object.assign({}, q, { topic: topic }) : q;
            });
        }).catch(function() { return []; });
    }

    fetchDoTema().then(function(qs) { return qs.length ? qs : fetchQuestoes(keyword, subject); }).then(function(qs) {
        var body = document.getElementById('pratica-topico-body');
        if (!body) return;
        if (!qs.length) {
            body.innerHTML = '<p style="color:var(--text-muted)">Nenhuma questão encontrada para este tópico ainda.</p>';
            return;
        }
        body.innerHTML = '<div id="pratica-topico-qs">' + enList(qs, 0, function(q) {
            _pratica.questoes[q.id] = { subject: q.subject || subject, topic: q.topic || topic || null, explicacao: q.explicacao, revisao: typeof ttReviewHtml === 'function' ? ttReviewHtml(q) : '' };
            var opts = q.opcoes || {};
            var optsHtml = Object.keys(opts).sort().map(function(k) {
                return '<label style="display:flex;align-items:flex-start;gap:10px;padding:8px 10px;border:1px solid var(--border);border-radius:8px;cursor:pointer;margin-bottom:6px;font-size:.88rem" onclick="praticaResponder(\'' + q.id + '\',\'' + k + '\',\'' + (q.gabarito||'') + '\')" id="pratica-opt-' + q.id + '-' + k + '">' +
                    '<span style="font-weight:700;color:var(--primary);min-width:16px">' + k + ')</span>' +
                    '<span>' + escapeHtml(opts[k]) + '</span>' +
                '</label>';
            }).join('');
            return '<div style="margin-bottom:20px;padding-bottom:20px;border-bottom:1px solid var(--border)">' +
                '<div style="font-size:.75rem;font-weight:700;color:var(--text-muted);margin-bottom:6px">' + escapeHtml(q.subject || '') + (q.tema || q.topic ? ' · ' + escapeHtml(q.tema ? q.tema.split(' › ').pop() : q.topic) : '') + (q.source === 'atual' && q.fonte ? ' · ' + escapeHtml(q.fonte.replace(/[\[\]]/g, '')) : '') + '</div>' +
                renderEnunciado(q) +
                optsHtml +
                '<div id="pratica-exp-' + q.id + '" style="display:none;margin-top:8px;padding:8px 12px;background:var(--primary-light);border-radius:8px;font-size:.82rem"></div>' +
            '</div>';
        }, { topic: topic, onDone: function() { _pratica.respondeu = true; } }) + '</div>';
    }).catch(function(err) {
        var body = document.getElementById('pratica-topico-body');
        if (body) body.innerHTML = '<p style="color:var(--danger)">Erro: ' + escapeHtml(err.message) + '</p>';
    });
}


function normalizeAnswer(value) {
    var normalized = (value == null ? '' : String(value)).trim().toLowerCase();
    if (normalized === 'c' || normalized === 'certo') return 'a';
    if (normalized === 'e' || normalized === 'errado') return 'b';
    return normalized;
}

function answerLabel(value) {
    var normalized = normalizeAnswer(value);
    if (normalized === 'a') return 'Certo / alternativa A';
    if (normalized === 'b') return 'Errado / alternativa B';
    return 'alternativa ' + normalized.toUpperCase();
}

function praticaResponder(questionId, chosen, gabarito) {
    var q = _pratica.questoes[questionId];
    if (!q || q.respondida) return;
    q.respondida = true;
    chosen = normalizeAnswer(chosen);
    gabarito = normalizeAnswer(gabarito);
    var correct = chosen === gabarito;
    // Highlight options
    ['a','b','c','d','e'].forEach(function(k) {
        var el = document.getElementById('pratica-opt-' + questionId + '-' + k);
        if (!el) return;
        el.style.pointerEvents = 'none';
        if (k === gabarito) el.style.background = 'rgba(40,167,69,.15)', el.style.borderColor = 'var(--success)';
        else if (k === chosen && !correct) el.style.background = 'rgba(220,53,69,.1)', el.style.borderColor = 'var(--danger)';
    });
    var expEl = document.getElementById('pratica-exp-' + questionId);
    if (expEl) {
        expEl.style.display = 'block';
        expEl.innerHTML = correct
            ? '<span style="color:var(--success);font-weight:700">✓ Correto!</span>'
            : '<span style="color:var(--danger);font-weight:700">✗ Errado.</span> Resposta correta: <strong>' + answerLabel(gabarito) + '</strong>';
        if (q.explicacao) expEl.innerHTML += '<div style="margin-top:6px;line-height:1.6;white-space:pre-line">' + escapeHtml(q.explicacao) + '</div>';
        if (q.revisao) expEl.innerHTML += q.revisao;
    }
    _pratica.respondeu = true;
    API.request('POST', '/api/questions', { action: 'record', subject: q.subject, topic: q.topic, question_id: Number(questionId), correct: correct }).catch(function() {
        if (expEl) expEl.insertAdjacentHTML('beforeend', '<div style="margin-top:6px;color:var(--danger)">Não consegui salvar esta resposta no seu Desempenho.</div>');
    });
}

function renderReviewQuestionCard(q, qi, subjectName, preciseTopic) {
    var qId = 'rev-q-' + qi;
    return '<div style="margin-bottom:20px;padding:16px;background:var(--surface-hover);border-radius:var(--radius-md);border:1px solid var(--border)">' +
        '<div style="font-size:.82rem;color:var(--accent);font-weight:600;margin-bottom:8px">QUESTÃO ' + (qi + 1) + ' · ' + escapeHtml(q.subject || '') + '</div>' +
        renderEnunciado(q) +
        '<div class="review-options">' + Object.keys(q.opcoes || {}).sort().map(function(key) {
            return '<button type="button" class="btn btn-secondary btn-sm review-answer-btn" id="' + qId + '-' + escapeHtml(key) + '" data-qid="' + escapeHtml(qId) + '" data-question-id="' + escapeHtml(q.id || q.question_id || '') + '" data-gabarito="' + escapeHtml(q.gabarito || '') + '" data-subject="' + escapeHtml(subjectName || '') + '" data-topic="' + escapeHtml(preciseTopic || '') + '" data-answer="' + escapeHtml(key) + '">' + escapeHtml((q.opcoes || {})[key]) + '</button>';
        }).join('') + '</div>' +
        '<div id="' + qId + '-result" style="margin-top:10px;font-size:.85rem;display:none"></div>' +
        (q.explicacao ? '<div id="' + qId + '-exp" style="display:none;margin-top:8px;padding:10px;background:var(--primary-light);border-radius:var(--radius-sm);font-size:.83rem">' + escapeHtml(q.explicacao) + '</div>' : '') +
    '</div>';
}

function abrirRevisaoPlano(subjectName, scheduledTopic, lessonId, lessonTitle) {
    if (!subjectName) return;
    // A review belongs to a lesson, not merely to a subject. Asking the
    // lesson-aware endpoint prevents an unrelated topic from being used as a
    // subject-wide fallback and lets the AI fill any genuine content gap.
    var preciseTopic = lessonTitle || String(scheduledTopic || '')
        .replace(/^Revis[aã]o espa[cç]ada\s*\(D\+\d+\)\s*:\s*/i, '')
        .replace(/^[A-Z]\d+[A-Z]?\d*\s*[-–_]\s*/i, '')
        .replace(/_/g, ' ')
        .trim();
    var overlay = document.createElement('div');
    overlay.className = 'review-modal-overlay';
    overlay.id = 'review-modal-overlay';
    overlay.innerHTML = '<div class="review-modal">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:20px">' +
          '<h2 style="font-size:1.15rem"><i class="fas fa-pen-to-square" style="color:var(--accent);margin-right:8px"></i>Revisão: ' + escapeHtml(preciseTopic || subjectName) + '</h2>' +
          '<button onclick="document.getElementById(\'review-modal-overlay\').remove()" style="background:none;border:none;font-size:1.3rem;cursor:pointer;color:var(--text-muted)">✕</button>' +
        '</div>' +
        '<div id="review-modal-body"><i class="fas fa-spinner fa-spin"></i> Carregando questões de revisão…</div>' +
    '</div>';
    document.body.appendChild(overlay);

    var body = overlay.querySelector('#review-modal-body');
    var questions = [];
    var loading = false;
    var moreBtn = null;

    function appendMoreButton() {
        if (moreBtn) moreBtn.remove();
        moreBtn = document.createElement('button');
        moreBtn.type = 'button';
        moreBtn.className = 'btn btn-secondary review-more-questions-btn';
        moreBtn.innerHTML = '<i class="fas fa-plus"></i> Gerar mais questões';
        moreBtn.onclick = function() { return loadQuestions(true); };
        body.appendChild(moreBtn);
    }

    function loadQuestions(more) {
        if (loading || !overlay.isConnected) return;
        loading = true;
        if (moreBtn) { moreBtn.disabled = true; moreBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Gerando…'; }
        var bankUrl = '/api/questions?subject=' + encodeURIComponent(subjectName) + '&topic=' + encodeURIComponent(preciseTopic) + '&source=exam&limit=4' +
            (practiceLangCode(subjectName) === 'EN' ? '&conjuntos=1' : '');
        var request;
        if (lessonId && preciseTopic) {
            request = API.generateQuestions({
                lessonId: lessonId, subjectName: subjectName, lessonTitle: preciseTopic, count: 4,
                excludeQuestions: questions.map(function(q) { return { id: q.id || q.question_id, enunciado: q.enunciado }; })
            });
            // Preserve the initial bank fallback without replacing a later batch
            // with questions already displayed when generation fails.
            if (!more) request = request.catch(function() { return API.request('GET', bankUrl); });
        } else if (preciseTopic) {
            request = API.request('GET', bankUrl + '&offset=' + questions.length);
        } else {
            request = Promise.resolve({ questions: [] });
        }
        return request.then(function(data) {
            if (!overlay.isConnected) return;
            var qs = (data && (data.questoes || data.questions)) || [];
            if (more && qs.length !== 4) throw new Error('Não foi possível obter quatro novas questões deste tópico. Tente novamente.');
            if (!more) {
                body.innerHTML = '<div id="review-question-count" style="font-size:.82rem;color:var(--text-muted);margin-bottom:16px"></div>';
            }
            var html = enList(qs, questions.length, function(q, qi) { return renderReviewQuestionCard(q, qi, subjectName, preciseTopic); }, { topic: preciseTopic });
            if (moreBtn) moreBtn.remove();
            body.insertAdjacentHTML('beforeend', html);
            questions = questions.concat(qs);
            var count = body.querySelector('#review-question-count');
            if (count) count.textContent = questions.length + ' questões de revisão • Responda e confira o gabarito';
            if (!questions.length) {
                body.insertAdjacentHTML('beforeend', '<p style="color:var(--text-muted)">Ainda não há questões para este tópico.</p>');
            }
            appendMoreButton();
            body.onclick = function(e) {
                var btn = e.target.closest('.review-answer-btn');
                if (!btn || !body.contains(btn)) return;
                conferirRevisao(btn.dataset.qid, btn.dataset.questionId, btn.dataset.gabarito, btn.dataset.subject, btn.dataset.answer, btn.dataset.topic);
            };
        }).catch(function(err) {
            if (!overlay.isConnected) return;
            if (more) {
                showToast('Erro ao gerar mais questões: ' + err.message, 'error');
                return;
            }
        if (body) body.innerHTML = '<div style="text-align:center;padding:20px;color:var(--danger)">' +
            '<p>Não foi possível carregar as questões agora.</p>' +
            '<p style="font-size:.82rem;margin-top:8px;color:var(--text-muted)">' + escapeHtml(err && err.message ? err.message : 'Tente novamente em instantes.') + '</p>' +
            '<button type="button" class="btn btn-secondary btn-sm" style="margin-top:14px" onclick="document.getElementById(\'review-modal-overlay\').remove();abrirRevisaoPlano(' + _js(subjectName) + ',' + _js(scheduledTopic || '') + ',' + _jsNull(lessonId) + ',' + _js(lessonTitle || '') + ')"><i class="fas fa-rotate-right"></i> Tentar novamente</button>' +
        '</div>';
        }).finally(function() {
            loading = false;
            if (moreBtn && overlay.isConnected) {
                moreBtn.disabled = false;
                moreBtn.innerHTML = '<i class="fas fa-plus"></i> Gerar mais questões';
            }
        });
    }
    return loadQuestions(false);
}

function conferirRevisao(qId, questionId, gabarito, subjectName, answer, topic) {
    gabarito = normalizeAnswer(gabarito);
    answer = normalizeAnswer(answer);
    var correct = answer === gabarito;
    var resultEl = document.getElementById(qId + '-result');
    var expEl = document.getElementById(qId + '-exp');
    document.querySelectorAll('[id^="' + qId + '-"]').forEach(function(btn) { btn.disabled = true; });
    if (resultEl) {
        resultEl.style.display = 'block';
        resultEl.innerHTML = correct
            ? '<span style="color:var(--success);font-weight:700"><i class="fas fa-check-circle"></i> Correto! ' + answerLabel(gabarito) + '</span>'
            : '<span style="color:var(--danger);font-weight:700"><i class="fas fa-times-circle"></i> Incorreto. A resposta é ' + answerLabel(gabarito) + '</span>';
    }
    if (expEl) expEl.style.display = 'block';
    API.request('POST', '/api/questions', { action: 'record', subject: subjectName, topic: topic || null, question_id: questionId || null, correct: correct }).catch(function(){});
}

/* ============================================================
   VIEW: STUDENT PERFORMANCE
   ============================================================ */
function renderStudentPerformance() {
    var app = document.getElementById('app');
    var nav = renderNavbar(studentNav());
    app.innerHTML = nav + '<div class="container"><div class="page-content">' +
        zenHero('Barão — Seu Coach Diplomático', 'Acompanhe seu desempenho por matéria e foque nas áreas que precisam de mais atenção para evoluir com estratégia e constância.', '/baron-pointing-sm.png') +
        '<div class="loading-spinner" id="perf-area"><i class="fas fa-spinner"></i> Carregando desempenho...</div>' +
        '</div></div>';

    return Promise.all([
        API.request('GET', '/api/activity?resource=performance'),
        API.request('GET', '/api/activity?resource=performance&action=macro'),
        API.request('GET', '/api/activity?resource=performance&action=study'),
        API.getSubjects().catch(function() { return []; })
    ]).then(function(results) {
        var data = results[0];
        var totalSubjects = Math.max((results[3] || []).length, (data && data.overall && data.overall.subjects_with_data) || 0) || 11;
        var macro = results[1];
        var sessions = results[2] || [];
        var area = document.getElementById('perf-area');
        if (!area) return;

        var overall = data.overall || { total: 0, correct: 0, accuracy: 0 };
        var subjects = data.subjects || [];
        var weakSubjects = data.weakSubjects || [];
        var weakTopics = data.weakTopics || [];

        // Overall stats card
        var perfColor = overall.accuracy >= 70 ? 'var(--primary)' : overall.accuracy >= 50 ? 'var(--accent)' : 'var(--jade-soft)';
        var overallHtml = '<h2 class="section-title"><i class="fas fa-chart-pie"></i>Estatísticas Gerais</h2><div class="zen-stats-grid">' +
            '<div class="card stat-card"><div class="stat-card-inner"><div class="stat-icon"><i class="fas fa-clipboard-check"></i></div><div><div class="stat-value">' + overall.total + '</div><div class="stat-label">Questões Respondidas</div></div></div><div class="perf-bar"><div class="perf-bar-fill" style="width:' + (overall.total ? 100 : 0) + '%"></div></div><div style="font-size:.82rem;color:var(--text-muted)">' + overall.correct + ' acertos de ' + overall.total + ' questões</div></div>' +
            '<div class="card stat-card"><div class="stat-card-inner"><div class="stat-icon"><i class="fas fa-bullseye"></i></div><div><div class="stat-value" style="color:' + perfColor + '">' + overall.accuracy + '%</div><div class="stat-label">Aproveitamento Geral</div></div></div><div class="perf-bar"><div class="perf-bar-fill" style="width:' + overall.accuracy + '%;background:' + perfColor + '"></div></div><div style="font-size:.82rem;color:var(--text-muted)">' + overall.correct + ' acertos de ' + overall.total + ' questões</div></div>' +
            '<div class="card stat-card"><div class="stat-card-inner"><div class="stat-icon"><i class="fas fa-book-open"></i></div><div><div class="stat-value">' + overall.subjects_with_data + '</div><div class="stat-label">Matérias Praticadas</div></div></div><div class="perf-bar"><div class="perf-bar-fill" style="width:' + Math.min(100, (overall.subjects_with_data || 0) / totalSubjects * 100) + '%"></div></div><div style="font-size:.82rem;color:var(--text-muted)">' + (overall.subjects_with_data || 0) + ' de ' + totalSubjects + ' matérias praticadas</div></div>' +
        '</div>';

        // Baron recommendation
        var baronPose = overall.accuracy >= 70 ? 'baron-thumbsup-sm.png' : 'baron-thinking-sm.png';
        var recMsg = '';
        if (overall.total === 0) {
            recMsg = '<h3>Comece a praticar!</h3><p>Você ainda não respondeu nenhuma questão. Acesse uma aula e pratique questões para ver seu desempenho aqui.</p>';
        } else if (weakTopics.length > 0) {
            var rt = weakTopics[0];
            recMsg = '<h3>Foco recomendado: ' + escapeHtml(rt.topic) + '</h3><p>Seu aproveitamento em <strong>' + escapeHtml(rt.topic) + '</strong> (' + escapeHtml(rt.subject) + ') está em ' + rt.accuracy + '%. O Barão recomenda intensificar a prática neste tópico.</p>';
        } else if (weakSubjects.length > 0) {
            recMsg = '<h3>Foco recomendado: ' + escapeHtml(weakSubjects[0].subject) + '</h3><p>Seu aproveitamento em ' + escapeHtml(weakSubjects[0].subject) + ' está em ' + weakSubjects[0].accuracy + '%. O Barão recomenda intensificar a prática nesta matéria antes da prova.</p>';
        } else {
            recMsg = '<h3>Excelente desempenho!</h3><p>Todas as suas matérias estão com aproveitamento acima de 60%. Continue praticando para manter o ritmo!</p>';
        }
        var baronRecommendHtml = '<div class="baron-recommend" style="margin-top:22px">' +
            '<img src="/' + baronPose + '" style="width:88px;height:88px;border-radius:50%;flex-shrink:0;border:4px solid rgba(255,255,255,.85);box-shadow:var(--shadow-sm)" onerror="this.style.display=\'none\'">' +
            '<div class="baron-rec-msg">' + recMsg + '</div>' +
        '</div>';

        // Per-subject table
        var subjectsHtml = '<div class="perf-card">' +
            '<h3 style="margin-bottom:16px"><i class="fas fa-book-open" style="color:var(--primary);margin-right:8px"></i>Desempenho por Matéria</h3>';
        if (subjects.length === 0) {
            subjectsHtml += '<p style="color:var(--text-muted);font-size:.9rem">Nenhuma questão respondida ainda. Pratique questões nas aulas para ver seu desempenho aqui.</p>';
        } else {
            subjectsHtml += subjects.sort(function(a,b){return a.accuracy - b.accuracy;}).map(function(s) {
                var color = s.accuracy >= 70 ? 'var(--primary)' : s.accuracy >= 50 ? 'var(--accent)' : 'var(--jade-soft)';
                return '<div class="subject-perf-row">' +
                    '<div class="subject-perf-name">' + escapeHtml(s.subject) + '</div>' +
                    '<div class="subject-perf-bar-wrap">' +
                      '<div class="perf-bar"><div class="perf-bar-fill" style="width:' + s.accuracy + '%;background:' + color + '"></div></div>' +
                    '</div>' +
                    '<div class="subject-perf-stats">' + s.accuracy + '% &nbsp;·&nbsp; ' + s.correct + '/' + s.total + '</div>' +
                '</div>';
            }).join('');
        }
        subjectsHtml += '</div>';

        // Plano Mestre progress
        var macroHtml = '<div class="perf-card">' +
            '<h3 style="margin-bottom:12px"><i class="fas fa-road" style="color:var(--accent);margin-right:8px"></i>Plano Mestre</h3>';
        if (macro && macro.plan_json) {
            var performanceExamDate = macro.plan_json.modoPlanejamento === 'data_prova' ? macro.plan_json.dataProva : null;
            var provaDate = performanceExamDate ? new Date(performanceExamDate + 'T12:00:00') : null;
            var planStatusText;
            if (provaDate) {
                var daysLeft = Math.max(0, Math.ceil((provaDate - new Date()) / (1000 * 60 * 60 * 24)));
                planStatusText = 'Data da prova: <strong>' + fmtData(provaDate) + '</strong> — <strong style="color:' + (daysLeft > 30 ? 'var(--primary)' : 'var(--accent)') + '">' + daysLeft + ' dias restantes</strong>';
            } else {
                planStatusText = 'Ritmo: <strong>' + ritmoLabel(macro.plan_json, ' aula(s) por dia') + '</strong> · <strong>' + (macro.plan_json.diasDescansoPorSemana || 0) + ' descanso(s) por semana</strong>';
            }
            macroHtml += '<div style="font-size:.92rem;margin-bottom:12px">' + planStatusText + '</div>' +
                '<button class="btn btn-secondary btn-sm" onclick="navigate(\'student-macro-planner\')"><i class="fas fa-road"></i> Ver Plano Mestre</button>';
        } else {
            macroHtml += '<p style="color:var(--text-muted);font-size:.9rem;margin-bottom:12px">Você ainda não criou seu Plano Mestre de estudos.</p>' +
                '<button class="btn btn-primary btn-sm" onclick="navigate(\'student-macro-planner\')"><i class="fas fa-magic"></i> Crie seu Plano Mestre</button>';
        }
        macroHtml += '</div>';

        // Weak spots with practice buttons (by topic)
        var weakHtml = '';
        var weakList = weakTopics.length > 0 ? weakTopics : weakSubjects.slice(0, 10).map(function(s) { return { subject: s.subject, topic: null, accuracy: s.accuracy, correct: s.correct, total: s.total }; });
        if (weakList.length > 0) {
            weakHtml = '<div class="perf-card">' +
                '<h3 style="margin-bottom:12px"><i class="fas fa-compass" style="color:var(--accent);margin-right:8px"></i>Focos de Aperfeiçoamento — Top ' + weakList.length + '</h3>';
            weakHtml += weakList.map(function(t) {
                var label = t.topic || t.subject;
                var sub = t.topic ? t.subject : '';
                var onclickArg = t.topic ? ('praticaTopico(' + _js(t.subject) + ',' + _js(t.topic) + ')') : ('praticaTopico(' + _js(t.subject) + ',null)');
                return '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid var(--border)">' +
                    '<div>' +
                      '<div style="font-weight:600;font-size:.92rem">' + escapeHtml(label) + '</div>' +
                      (sub ? '<div style="font-size:.75rem;color:var(--text-muted);margin-bottom:2px">' + escapeHtml(sub) + '</div>' : '') +
                      '<div style="font-size:.8rem;color:var(--accent)">' + t.accuracy + '% aproveitamento (' + t.correct + '/' + t.total + ')</div>' +
                    '</div>' +
                    '<button class="btn btn-sm btn-accent" onclick="' + onclickArg + '">' +
                      '<i class="fas fa-dumbbell"></i> Praticar agora' +
                    '</button>' +
                '</div>';
            }).join('');
            weakHtml += '</div>';
        }

        // Study sessions card: cronômetro + tempo líquido da semana (tempo-liquido.js)
        var studyHtml = '<div class="perf-card zen-study-bar"><div><h3 style="font-size:1.35rem;margin-bottom:4px"><i class="fas fa-torii-gate" style="color:var(--accent);margin-right:8px"></i>Sessão de Estudo</h3><p style="font-size:.86rem;color:var(--text-secondary);margin:0">Mantenha o foco e avance com disciplina.</p></div>' +
            '<div class="study-clock">' + escapeHtml(_studyTimerState ? formatTimerSeconds(getStudyTimerRemainingSeconds()) : '00:00:00') + '</div><button class="btn btn-primary" onclick="openStudyTimer()" style="justify-content:center"><i class="fas fa-play"></i> Iniciar sessão</button><button class="btn btn-secondary" onclick="openStudyTimer()" title="Configurar sessão"><i class="fas fa-gear"></i></button></div>' +
            (typeof tlPerfCardHtml === 'function' ? tlPerfCardHtml() : '');
        void sessions;

        area.className = '';
        area.innerHTML = overallHtml + '<div class="zen-two-col" style="margin-top:22px">' + baronRecommendHtml + macroHtml + '</div>' + studyHtml + subjectsHtml + weakHtml;
        if (typeof tlMountPerfCard === 'function') tlMountPerfCard();
    }).catch(function(err) {
        var area = document.getElementById('perf-area');
        if (area) area.innerHTML = '<div style="color:var(--danger);padding:20px;text-align:center"><i class="fas fa-exclamation-triangle"></i> ' + escapeHtml(err.message) + '</div>';
    });
}

/* ============================================================
   EVENT HANDLERS
   ============================================================ */
function handleLogout() { API.clearToken(); state.user=null; state.view='login'; render(); }
function handleAddSubject() {
    showFormModal('Nova Matéria',[{name:'name',label:'Nome',placeholder:'Ex: Matemática',required:true},{name:'description',label:'Descrição',type:'textarea',placeholder:'Descreva...'}],'Criar',function(v) {
        if(!v.name.trim()){showToast('Nome obrigatório','error');return;}
        API.createSubject({name:v.name.trim(),description:v.description.trim()}).then(function(){showToast('Matéria criada!');render();}).catch(function(e){showToast(e.message,'error');});
    });
}
function handleEditSubject(id, name, desc) {
    showFormModal('Editar Matéria',[{name:'name',label:'Nome',value:name,required:true},{name:'description',label:'Descrição',type:'textarea',value:desc}],'Salvar',function(v) {
        API.updateSubject(id,{name:v.name.trim(),description:v.description.trim()}).then(function(){showToast('Atualizada!');render();}).catch(function(e){showToast(e.message,'error');});
    });
}
function handleDeleteSubject(id, name) {
    showConfirmModal('Excluir Matéria','Excluir "'+name+'"? Todas as aulas serão removidas.','Excluir','btn-danger',function() {
        API.deleteSubject(id).then(function(){showToast('Excluída');render();}).catch(function(e){showToast(e.message,'error');});
    });
}
var lessonOrderSaving = false;
function renderLessonOrderButtons(lesson, index, count) {
    return '<button type="button" title="Subir aula" aria-label="Subir aula"'+(index===0?' disabled':'')+' onclick="event.stopPropagation();handleReorderLesson('+lesson.id+',-1)"><i class="fas fa-chevron-up"></i></button>' +
        '<button type="button" title="Descer aula" aria-label="Descer aula"'+(index===count-1?' disabled':'')+' onclick="event.stopPropagation();handleReorderLesson('+lesson.id+',1)"><i class="fas fa-chevron-down"></i></button>' +
        '<button type="button" title="Mover para posição" aria-label="Mover para posição" onclick="event.stopPropagation();handleMoveLesson('+lesson.id+')"><i class="fas fa-sort-numeric-down"></i></button>';
}
function saveLessonOrder(request) {
    if (lessonOrderSaving) return;
    lessonOrderSaving = true;
    var scroll = window.scrollY;
    document.querySelectorAll('.lesson-actions button').forEach(function(b) { b.disabled = true; });
    request().then(function() {
        showToast('Ordem das aulas atualizada');
    }).catch(function(e) {
        showToast(e.message,'error');
    }).finally(function() {
        lessonOrderSaving = false;
        if (state.view === 'student-subject') renderStudentSubject(scroll);
        else render();
    });
}
function handleReorderLesson(id, dir) {
    saveLessonOrder(function() { return API.reorderLesson(id, dir); });
}
function handleMoveLesson(id) {
    API.getLessons(state.selectedSubjectId).then(function(lessons) {
        var index = lessons.findIndex(function(l) { return l.id === id; });
        if (index < 0) return;
        showFormModal('Mover aula', [{name:'position',label:'Nova posição',type:'select',value:String(index+1),options:lessons.map(function(l,i) {
            return {value:String(i+1),label:(i+1)+' — '+l.title};
        })}], 'Mover', function(values) {
            saveLessonOrder(function() { return API.moveLesson(id, Number(values.position)); });
        });
    }).catch(function(e) { showToast(e.message,'error'); });
}
function handleEditLessonApi(id) {
    API.getLessons(state.selectedSubjectId).then(function(lessons) {
        var l = lessons.find(function(x){return x.id===id;});
        if(!l) return;
        showFormModal('Editar Aula',[{name:'title',label:'Título',value:l.title,required:true},{name:'drive_url',label:'Link Google Drive',type:'url',value:l.drive_url},{name:'duration_minutes',label:'Duração (min)',type:'number',value:String(l.duration_minutes)}],'Salvar',function(v) {
            API.updateLesson(id,{title:v.title.trim(),drive_url:v.drive_url.trim(),duration_minutes:parseInt(v.duration_minutes,10)||0}).then(function(){showToast('Aula atualizada');render();}).catch(function(e){showToast(e.message,'error');});
        });
    });
}
function handleDeleteLessonApi(id, title) {
    showConfirmModal('Excluir Aula','Excluir "'+title+'" permanentemente da lista de aulas? Esta ação não pode ser desfeita.','Excluir permanentemente','btn-danger',function() {
        API.deleteLesson(id).then(function(){showToast('Aula excluída');render();}).catch(function(e){showToast(e.message,'error');});
    });
}
function handleAddUser() {
    showFormModal('Novo Usuário',[{name:'name',label:'Nome Completo',placeholder:'Ex: Ana Oliveira',required:true},{name:'username',label:'Usuário (login)',placeholder:'Ex: ana.oliveira',required:true},{name:'password',label:'Senha',placeholder:'Mín. 4 caracteres',required:true},{name:'role',label:'Perfil',type:'select',value:'student',options:[{value:'student',label:'Aluno'},{value:'admin',label:'Administrador'}]}],'Criar Usuário',function(v) {
        if(!v.name.trim()||!v.username.trim()){showToast('Preencha todos os campos','error');return;}
        if(v.password.length<4){showToast('Senha mín. 4 caracteres','error');return;}
        API.createUser({name:v.name.trim(),username:v.username.trim(),password:v.password,role:v.role}).then(function(){showToast('Usuário criado!');render();}).catch(function(e){showToast(e.message,'error');});
    });
}
function handleEditUserApi(id) {
    API.getUsers().then(function(users) {
        var u = users.find(function(x){return x.id===id;});
        if(!u) return;
        showFormModal('Editar Usuário',[{name:'name',label:'Nome',value:u.name,required:true},{name:'username',label:'Usuário',value:u.username,required:true},{name:'password',label:'Nova Senha (vazio = manter)',placeholder:'Deixe vazio para manter'},{name:'role',label:'Perfil',type:'select',value:u.role,options:[{value:'student',label:'Aluno'},{value:'admin',label:'Administrador'}]}],'Salvar',function(v) {
            var data = {name:v.name.trim(),username:v.username.trim(),role:v.role};
            if(v.password) data.password = v.password;
            API.updateUser(id,data).then(function(){showToast('Usuário atualizado');render();}).catch(function(e){showToast(e.message,'error');});
        });
    });
}
function handleDeleteUserApi(id, name) {
    showConfirmModal('Excluir Usuário','Excluir "'+name+'"?','Excluir','btn-danger',function() {
        API.deleteUser(id).then(function(){showToast('Excluído');render();}).catch(function(e){showToast(e.message,'error');});
    });
}

/* ============================================================
   TEXTO DO BARÃO: negrito, listas e parágrafos simples
   ============================================================ */
function formatBaronText(text) {
    var safe = escapeHtml(String(text || ''));
    safe = safe.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');
    var lines = safe.split(/\n/);
    var html = '', inList = false;
    lines.forEach(function(line) {
        var item = line.match(/^\s*(?:[-•]|\d+[.)])\s+(.*)$/);
        if (item) {
            if (!inList) { html += '<ul class="baron-list">'; inList = true; }
            html += '<li>' + item[1] + '</li>';
        } else {
            if (inList) { html += '</ul>'; inList = false; }
            html += line.trim() ? '<p>' + line + '</p>' : '';
        }
    });
    if (inList) html += '</ul>';
    return html;
}

/* ============================================================
   VIEW: SEU GUIA
   ============================================================ */
function guiaStatus(plan) {
    // Só o que há para hoje, sem números e sem comparar com metas: o aviso de
    // "em dia" ou "atrasado" deixava o estudo ansioso.
    if (!plan) return { tone: 'neutral', title: 'Vamos montar seu caminho', text: 'Crie um Plano Mestre para o Barão organizar seus dias.' };
    var today = diaDeEstudoHoje();
    var items = (plan.semanas || []).flatMap(function(w) { return w.materias || []; });
    var names = [];
    items.forEach(function(i) { if (i.data === today && i.nome && names.indexOf(i.nome) < 0) names.push(i.nome); });
    var isRest = (plan.semanas || []).some(function(w) { return (w.datasDescanso || []).indexOf(today) >= 0; });
    if (!names.length) return { tone: 'neutral', title: 'Hoje', text: isRest ? 'dia de descanso.' : 'nada marcado no plano.' };
    var list = names.length === 1 ? names[0] : names.slice(0, -1).join(', ') + ' e ' + names[names.length - 1];
    return { tone: 'neutral', title: 'Hoje', text: list + '.' };
}

// ── Treino de línguas (2ª fase do CACD) ─────────────────────────────
var PRACTICE_LANGS = {
    ES: { name: 'Espanhol', kinds: [['versao', 'Versão'], ['resumo', 'Resumo']] },
    EN: { name: 'Inglês', kinds: [['versao', 'Versão'], ['redacao', 'Redação']] },
    FR: { name: 'Francês', kinds: [['versao', 'Versão'], ['resumo', 'Resumo']] }
};
var _lp = { todayLang: null, chosenLang: null, boxes: {} };

function practiceLangCode(name) {
    var n = String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (n.indexOf('espanhol') === 0) return 'ES';
    if (n.indexOf('frances') === 0) return 'FR';
    if (n.indexOf('ingles') === 0) return 'EN';
    return null;
}

function practiceTodayLanguage(plan) {
    if (!plan || !Array.isArray(plan.semanas)) return null;
    var today = diaDeEstudoHoje();
    var found = null;
    plan.semanas.forEach(function(w) {
        (w.materias || []).forEach(function(i) {
            if (!found && i.data === today) found = practiceLangCode(i.nome);
        });
    });
    return found;
}

function renderGuiaLangPractice() {
    var box = document.getElementById('lang-practice');
    if (!box) return;
    var code = _lp.fixedLang || _lp.chosenLang || _lp.todayLang || 'ES';
    var lang = PRACTICE_LANGS[code];
    var chips = _lp.fixedLang ? '' : Object.keys(PRACTICE_LANGS).map(function(c) {
        return '<button type="button" class="lp-chip' + (c === code ? ' active' : '') + '" onclick="_lp.chosenLang=\'' + c + '\';renderGuiaLangPractice()">' +
            PRACTICE_LANGS[c].name + (c === _lp.todayLang ? ' · hoje' : '') + '</button>';
    }).join('');
    var buttons = lang.kinds.map(function(k) {
        var row = '<div class="lp-row"><span class="lp-kind">' + k[1] + '</span>';
        if (k[0] !== 'redacao') row += '<button type="button" class="btn btn-sm btn-primary" onclick="startPractice(\'guia\',{language:\'' + code + '\',kind:\'' + k[0] + '\',source:\'prova\'})"><i class="fas fa-landmark"></i> Parágrafo de prova anterior</button>';
        row += '<button type="button" class="btn btn-sm lp-secondary" onclick="startPractice(\'guia\',{language:\'' + code + '\',kind:\'' + k[0] + '\',source:\'aula\'})"><i class="fas fa-wand-magic-sparkles"></i> ' + (k[0] === 'redacao' ? 'Parágrafo de redação' : 'No ponto da sua última aula') + '</button>';
        row += '<button type="button" class="lp-link" onclick="startPractice(\'guia\',{language:\'' + code + '\',kind:\'' + k[0] + '\',source:\'' + (k[0] === 'redacao' ? 'aula' : 'prova') + '\',size:\'prova\'})">Simulado no tamanho da prova</button>';
        return row + '</div>';
    }).join('');
    box.innerHTML = (chips ? '<div class="lp-chips">' + chips + '</div>' : '') + buttons + '<div id="lp-box-guia" class="lp-box"></div>';
}

// No Seu Guia fica só um atalho: o treino, o caderno e o histórico moram em Línguas.
function renderGuiaLangShortcut() {
    var box = document.getElementById('guia-lang-shortcut');
    if (!box) return;
    var code = _lp.todayLang;
    box.innerHTML = '<div class="lp-row" style="justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">' +
        '<span>' + (code ? 'Hoje é dia de <strong>' + PRACTICE_LANGS[code].name + '</strong> no seu plano.' : 'Versão, resumo e redação, com correção na escala da banca.') + '</span>' +
        '<button type="button" class="btn btn-sm btn-primary" onclick="openSubjectsTrack(\'languages\'' + (code ? ',\'' + code + '\'' : '') + ')"><i class="fas fa-language"></i> Abrir ' + (code ? PRACTICE_LANGS[code].name : 'Línguas') + '</button></div>';
}

/* ============================================================
   VIEW: LÍNGUAS (Espanhol, Inglês e Francês, cada uma com tudo dela)
   ============================================================ */
function renderStudentLanguages() {
    var app = document.getElementById('app');
    applyTrackTheme(true);
    var code = state.langCode || _lp.todayLang || 'ES';
    if (!PRACTICE_LANGS[code]) code = 'ES';
    _lp.fixedLang = code;
    _lp.glossaryLang = code; _lp.historyLang = code;
    var chips = Object.keys(PRACTICE_LANGS).map(function(c) {
        return '<button type="button" class="lp-chip lang-tab' + (c === code ? ' active' : '') + '" onclick="setLangCode(\'' + c + '\');renderStudentLanguages()">' +
            PRACTICE_LANGS[c].name + (c === _lp.todayLang ? ' · hoje' : '') + '</button>';
    }).join('');
    var lang = PRACTICE_LANGS[code];
    var kinds = lang.kinds.map(function(k) { return k[1].toLowerCase(); }).join(' e ');
    app.innerHTML = renderNavbar(studentNav()) + '<div class="container"><div class="page-content">' +
        '<div class="subjects-intro"><div><h1 style="font-size:3.25rem;margin-bottom:8px">Línguas</h1>' +
          '<p class="page-subtitle">Espanhol, Inglês e Francês, cada uma com as aulas, o treino da 2ª fase, o caderno de correções e o histórico.</p><div class="decor-line"></div></div></div>' +
        '<div class="lp-chips lang-tabs">' + chips + '</div>' +
        '<div class="guia-grid lang-grid"><div class="guia-col">' +
          '<section class="guia-section"><h2><i class="fas fa-play-circle"></i> Aulas de ' + lang.name + '</h2>' +
            '<div id="lang-lessons" class="card guia-card"><div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i></div></div></section>' +
          '<section class="guia-section"><h2><i class="fas fa-pen-nib"></i> Treino da 2ª fase</h2>' +
            '<p class="guia-hint">Um parágrafo por dia, no formato da prova: ' + kinds + '. O Barão corrige na escala da banca.</p>' +
            '<div id="lang-practice" class="card guia-card"></div></section>' +
        '</div><div class="guia-col">' +
          '<section class="guia-section"><h2><i class="fas fa-book"></i> Caderno de correções</h2>' +
            '<p class="guia-hint">Seus erros dos treinos, com a forma certa, sem repetir, e o capítulo do manual para estudar.</p>' +
            '<div class="card guia-card"><div id="lp-glossary"></div></div></section>' +
          '<section class="guia-section"><h2><i class="fas fa-clock-rotate-left"></i> Histórico de treinos</h2>' +
            '<p class="guia-hint">Cada texto que você fez, com a correção e a nota, para rever ou refazer.</p>' +
            '<div class="card guia-card"><div id="lp-history"></div></div></section>' +
          '<section class="guia-section"><h2><i class="fas fa-pen-to-square"></i> Seu caderno de ' + lang.name + '</h2>' +
            '<p class="guia-hint">O seu caderno do GoodNotes desta língua, para ler aqui mesmo.</p>' +
            '<div id="guia-notebooks" class="card guia-card"><div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i> Procurando seus cadernos…</div></div></section>' +
        '</div></div>' +
    '</div></div>';
    renderGuiaLangPractice();
    _lp.glossaryOpen = true; _lp.historyOpen = true;
    renderGlossary();
    renderAttempts();
    renderGuiaNotebooks(code);
    renderLangLessons(code);
    if (!_lp.todayLang) {
        API.request('GET', '/api/plans?kind=macro').catch(function() { return null; }).then(function(macro) {
            var t = practiceTodayLanguage(macro && macro.plan_json);
            if (t && state.view === 'student-languages') {
                _lp.todayLang = t;
                document.querySelectorAll('.lang-tab').forEach(function(b) {
                    if (b.textContent.indexOf(PRACTICE_LANGS[t].name) === 0 && b.textContent.indexOf('hoje') < 0) b.textContent += ' · hoje';
                });
            }
        });
    }
}

function renderLangLessons(code) {
    var box = document.getElementById('lang-lessons');
    if (!box) return;
    API.getSubjects().then(function(subjects) {
        var subject = (subjects || []).find(function(s) { return practiceLangCode(s.name) === code; });
        if (!subject) { box.innerHTML = '<p class="lp-meta">Nenhuma aula de ' + PRACTICE_LANGS[code].name.toLowerCase() + ' cadastrada.</p>'; return null; }
        return Promise.all([API.getLessons(subject.id), API.getProgress()]).then(function(r) {
            box = document.getElementById('lang-lessons');
            if (!box) return;
            var lessons = r[0] || [], pMap = {};
            (r[1] || []).forEach(function(p) { pMap[p.lesson_id] = p; });
            var done = lessons.filter(function(l) { return pMap[l.id] && pMap[l.id].completed; }).length;
            var pct = lessons.length ? Math.round(done / lessons.length * 100) : 0;
            var next = lessons.find(function(l) { return !(pMap[l.id] && pMap[l.id].completed); });
            var item = function(l) {
                var p = pMap[l.id];
                var st = p && p.completed ? 'complete' : (p && p.current_time_seconds > 0 ? 'in-progress' : 'pending');
                var ic = p && p.completed ? 'fa-check-circle' : (p && p.current_time_seconds > 0 ? 'fa-clock' : 'fa-circle');
                return '<div class="lesson-item clickable" style="cursor:pointer" onclick="navigate(\'student-lesson\',{subjectId:' + subject.id + ',lessonId:' + l.id + '})">' +
                    '<div class="order-num">' + l.order_index + '</div><div class="lesson-info"><div class="lesson-title">' + escapeHtml(l.title) + '</div>' +
                    '<div class="lesson-meta">' + (l.duration_minutes > 0 ? l.duration_minutes + ' min' : '') + '</div></div><div class="status-icon ' + st + '"><i class="fas ' + ic + '"></i></div></div>';
            };
            box.innerHTML = '<div class="lp-meta" style="margin-bottom:6px">' + done + ' de ' + lessons.length + ' aulas concluídas</div>' +
                '<div class="card-progress-bar" style="margin-bottom:12px"><div class="fill" style="width:' + pct + '%"></div></div>' +
                (next ? '<div class="lp-title" style="margin-bottom:6px">Próxima aula</div><div class="lesson-list">' + item(next) + '</div>' : '<p class="lp-meta">Todas as aulas concluídas.</p>') +
                (lessons.length ? '<details style="margin-top:10px"><summary class="lp-meta" style="cursor:pointer">Ver todas as aulas (' + lessons.length + ')</summary><div class="lesson-list" style="margin-top:8px">' + lessons.map(item).join('') + '</div></details>' : '') +
                '<button type="button" class="lp-link" style="margin-top:8px" onclick="navigate(\'student-subject\',{subjectId:' + subject.id + '})">Organizar a ordem das aulas</button>';
        });
    }).catch(function(err) {
        if (box) box.innerHTML = '<p class="lp-meta">Não consegui carregar as aulas' + (err && err.message ? ' (' + escapeHtml(err.message) + ')' : '') + '.</p>';
    });
}

// ── Caderno de correções ────────────────────────────────────────────
function toggleGlossary() {
    _lp.glossaryOpen = !_lp.glossaryOpen;
    if (!_lp.glossaryLang) _lp.glossaryLang = _lp.fixedLang || _lp.chosenLang || _lp.todayLang || 'ES';
    if (_lp.glossaryOpen) renderGlossary();
    else { var b = document.getElementById('lp-glossary'); if (b) b.innerHTML = ''; }
}

// "Estude: livro, capítulo" e, quando houver, o link de exercícios.
function lpStudyHtml(st) {
    if (!st || !st.book) return '';
    var link = st.link && /^https:\/\/learnenglish\.britishcouncil\.org\//.test(st.link)
        ? ' · <a href="' + escapeHtml(st.link) + '" target="_blank" rel="noopener">Exercícios no British Council</a>' : '';
    return '<div class="lp-study"><i class="fas fa-book-open"></i> Estude: <strong>' + escapeHtml(st.book) + '</strong>, ' + escapeHtml(st.ref) + ' (' + escapeHtml(st.label) + ')' + link + '</div>';
}

function renderGlossary() {
    var box = document.getElementById('lp-glossary');
    if (!box) return;
    var code = _lp.fixedLang || _lp.glossaryLang || 'ES';
    var chips = _lp.fixedLang ? '' : Object.keys(PRACTICE_LANGS).concat(['ALL']).map(function(c) {
        return '<button type="button" class="lp-chip' + (c === code ? ' active' : '') + '" onclick="_lp.glossaryLang=\'' + c + '\';renderGlossary()">' + (c === 'ALL' ? 'Todas' : PRACTICE_LANGS[c].name) + '</button>';
    }).join('');
    box.innerHTML = '<div class="lp-exercise">' + (chips ? '<div class="lp-chips">' + chips + '</div>' : '') + '<div id="lp-glossary-list"><div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i></div></div></div>';
    API.request('GET', '/api/baron-chat?glossary=1' + (code === 'ALL' ? '' : '&language=' + code)).catch(function() { return { entries: [], unavailable: true }; }).then(function(data) {
        var list = document.getElementById('lp-glossary-list');
        if (!list) return;
        var entries = (data && data.entries) || [];
        if (!entries.length) {
            list.innerHTML = '<p class="lp-meta">' + (data && data.unavailable ? 'O caderno ainda não está disponível.' : 'Nenhum erro guardado ainda. Cada correção de versão, resumo ou redação entra aqui.') + '</p>';
            return;
        }
        list.innerHTML = '<p class="lp-meta">' + entries.length + ' ' + (entries.length === 1 ? 'entrada' : 'entradas') + ', as mais recentes primeiro.</p>' +
            '<table class="lp-glossary"><thead><tr><th>Português</th><th>Você escreveu</th><th>Forma certa</th></tr></thead><tbody>' +
            entries.map(function(e) {
                return '<tr><td>' + escapeHtml(e.original || '—') + '</td>' +
                    '<td><del class="lp-wrong">' + escapeHtml(e.wrong) + '</del></td>' +
                    '<td><strong class="lp-right">' + escapeHtml(e.correct) + '</strong>' +
                      (e.note ? '<div class="lp-meta">' + escapeHtml(e.note) + '</div>' : '') + (e.example ? '<div class="lp-example">Exemplo: <em>' + escapeHtml(e.example) + '</em></div>' : '') + lpStudyHtml(e.study) +
                      '<div class="lp-meta">' + (code === 'ALL' && PRACTICE_LANGS[e.language] ? PRACTICE_LANGS[e.language].name + ' · ' : '') +
                        escapeHtml(LP_TYPE_LABEL[e.error_type] || e.error_type || '') + ' · ' + fmtData(e.last_seen) +
                        (e.times > 1 ? ' · <strong>errou ' + e.times + ' vezes</strong>' : '') +
                        (e.source ? ' · ' + escapeHtml(e.source) : '') + '</div></td></tr>';
            }).join('') + '</tbody></table>';
    });
}

// ── Histórico de treinos ────────────────────────────────────────────
function toggleAttempts() {
    _lp.historyOpen = !_lp.historyOpen;
    if (!_lp.historyLang) _lp.historyLang = _lp.chosenLang || _lp.todayLang || 'ES';
    if (_lp.historyOpen) renderAttempts();
    else { var b = document.getElementById('lp-history'); if (b) b.innerHTML = ''; }
}

var LP_KIND_LABEL = { versao: 'Versão', resumo: 'Resumo', redacao: 'Redação' };

// Gráfico simples da nota ao longo do tempo, um por tipo de exercício.
function lpScoreChart(list) {
    var pts = list.slice().reverse();
    if (pts.length < 2) return '';
    var total = Number(pts[pts.length - 1].total) || 1;
    var w = 300, h = 80, pad = 14;
    // A escala vai da menor à maior nota, para a evolução aparecer mesmo quando é de poucos pontos.
    var vals = pts.map(function(a) { return Number(a.score) || 0; });
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    var span = Math.max(hi - lo, total * 0.1);
    lo = Math.max(0, lo - span * 0.25); hi = Math.min(total, hi + span * 0.25);
    if (hi <= lo) hi = lo + 1;
    var xy = pts.map(function(a, i) {
        var x = pad + (w - 2 * pad) * (i / (pts.length - 1));
        var y = h - pad - (h - 2 * pad) * ((Number(a.score) - lo) / (hi - lo));
        return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
    });
    var line = xy.map(function(p) { return p.join(','); }).join(' ');
    var dots = xy.map(function(p, i) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="3"><title>' + fmtData(pts[i].created_at) + ': ' + lpNum(pts[i].score) + ' de ' + lpNum(pts[i].total) + '</title></circle>'; }).join('');
    return '<svg class="lp-chart" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" role="img" aria-label="Nota ao longo do tempo">' +
        '<line x1="' + pad + '" y1="' + (h - 4) + '" x2="' + (w - pad) + '" y2="' + (h - 4) + '" class="lp-chart-base"/>' +
        '<polyline points="' + line + '" class="lp-chart-line"/>' + dots + '</svg>' +
        '<div class="lp-chart-legend"><span>' + fmtData(pts[0].created_at) + ': <strong>' + lpNum(pts[0].score) + '</strong></span><span>' + fmtData(pts[pts.length - 1].created_at) + ': <strong>' + lpNum(pts[pts.length - 1].score) + '</strong></span></div>';
}

function renderAttempts() {
    var box = document.getElementById('lp-history');
    if (!box) return;
    var code = _lp.fixedLang || _lp.historyLang || 'ES';
    var chips = _lp.fixedLang ? '' : Object.keys(PRACTICE_LANGS).map(function(c) {
        return '<button type="button" class="lp-chip' + (c === code ? ' active' : '') + '" onclick="_lp.historyLang=\'' + c + '\';renderAttempts()">' + PRACTICE_LANGS[c].name + '</button>';
    }).join('');
    box.innerHTML = '<div class="lp-exercise">' + (chips ? '<div class="lp-chips">' + chips + '</div>' : '') + '<div id="lp-history-list"><div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i></div></div></div>';
    API.request('GET', '/api/baron-chat?attempts=1&language=' + code).catch(function() { return { attempts: [], unavailable: true }; }).then(function(data) {
        var list = document.getElementById('lp-history-list');
        if (!list) return;
        var items = (data && data.attempts) || [];
        if (!items.length) {
            list.innerHTML = '<p class="lp-meta">' + (data && data.unavailable ? 'O histórico ainda não está disponível.' : 'Nenhum treino de ' + PRACTICE_LANGS[code].name.toLowerCase() + ' guardado ainda. Cada texto que você corrigir a partir de agora entra aqui.') + '</p>';
            return;
        }
        var html = '';
        Object.keys(LP_KIND_LABEL).forEach(function(k) {
            var ofKind = items.filter(function(a) { return a.kind === k; });
            if (!ofKind.length) return;
            var best = ofKind.reduce(function(m, a) { return Number(a.score) > Number(m.score) ? a : m; }, ofKind[0]);
            html += '<div class="lp-history-kind"><div class="lp-title">' + LP_KIND_LABEL[k] + '</div>' +
                '<div class="lp-meta">' + ofKind.length + ' ' + (ofKind.length === 1 ? 'treino' : 'treinos') + ' · última nota ' + lpNum(ofKind[0].score) + ' de ' + lpNum(ofKind[0].total) + ' · melhor ' + lpNum(best.score) + '</div>' +
                lpScoreChart(ofKind) +
                '<ul class="lp-history">' + ofKind.map(function(a) {
                    return '<li><div class="lp-history-row"><div style="min-width:0"><strong>' + escapeHtml(a.title || 'Treino') + '</strong>' +
                        '<div class="lp-meta">' + fmtData(a.created_at) + (a.size === 'prova' ? ' · tamanho da prova' : '') + (a.redo_of ? ' · refeito' : '') + '</div></div>' +
                        '<span class="lp-history-score">' + lpNum(a.score) + ' de ' + lpNum(a.total) + '</span></div>' +
                        '<div class="lp-history-actions"><button type="button" class="lp-chip" onclick="viewAttempt(' + a.id + ', this)"><i class="fas fa-eye"></i> Ver correção</button>' +
                        '<button type="button" class="lp-chip" onclick="redoAttempt(' + a.id + ')"><i class="fas fa-rotate-left"></i> Refazer</button></div>' +
                        '<div id="lp-attempt-' + a.id + '"></div></li>';
                }).join('') + '</ul></div>';
        });
        list.innerHTML = html;
    });
}

function loadAttempt(id) {
    _lp.attempts = _lp.attempts || {};
    if (_lp.attempts[id]) return Promise.resolve(_lp.attempts[id]);
    return API.request('GET', '/api/baron-chat?attempt=' + id).then(function(r) { _lp.attempts[id] = r.attempt; return r.attempt; });
}

function viewAttempt(id) {
    var slot = document.getElementById('lp-attempt-' + id);
    if (!slot) return;
    if (slot.innerHTML) { slot.innerHTML = ''; return; }
    slot.innerHTML = '<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i></div>';
    loadAttempt(id).then(function(a) {
        slot.innerHTML = '<div class="lp-correction">' +
            (a.instruction ? '<p class="lp-instruction">' + escapeHtml(a.instruction) + '</p>' : '') +
            (a.source_text ? '<details class="lp-model"><summary>Texto original</summary><div class="lp-source">' + formatBaronText(a.source_text) + '</div></details>' : '') +
            '<details class="lp-model"><summary>Sua resposta</summary><div class="lp-clean">' + lpText(a.answer || '') + '</div></details>' +
            (a.grade ? renderPracticeGrade(a.grade) : '') + '</div>';
    }).catch(function(err) {
        slot.innerHTML = '<p class="lp-meta">Não consegui abrir esse treino' + (err && err.message ? ' (' + escapeHtml(err.message) + ')' : '') + '.</p>';
    });
}

function redoAttempt(id) {
    loadAttempt(id).then(function(a) {
        _lp.chosenLang = a.language;
        if (_lp.fixedLang !== a.language) { setLangCode(a.language); renderStudentLanguages(); }
        renderGuiaLangPractice();
        renderPracticeExercise('guia', {
            language: a.language, kind: a.kind, size: a.size || '', titulo: a.title || 'Treino', instrucao: a.instruction || '',
            texto: a.source_text || '', referencia: a.reference || '', origem: a.origem || '', fonte: a.fonte || '',
            redoOf: a.id, prev: { score: a.score, total: a.total, date: a.created_at, answer: a.answer }
        });
    }).catch(function(err) { showToast('Não consegui abrir esse treino' + (err && err.message ? ': ' + err.message : ''), 'error'); });
}

// Indicações da professora de espanhol (doc "LEITURAS ESPANHOL" no Drive): teoria e exercícios gratuitos no Lingolia
var SPANISH_LESSON_LINKS = [
    [/presente/, 'tiempos/presente'],
    [/preposicion/, 'preposiciones'],
    [/perfecto compuesto/, 'tiempos/preterito-perfecto'],
    [/perfecto simple/, 'tiempos/preterito-indefinido'],
    [/pronominal/, 'pronombres-y-determinantes/pronombres-reflexivos'],
    [/demostrativ/, 'pronombres-y-determinantes/demostrativos'],
    [/posesiv/, 'pronombres-y-determinantes/posesivos'],
    [/complemento/, 'pronombres-y-determinantes/pronombres-personales'],
    [/perifrasis/, 'tiempos/estar-gerundio'],
    [/imperfecto/, 'tiempos/preterito-imperfecto'],
    [/contraste/, 'tiempos/preterito-indefinido'],
    [/futuro/, 'tiempos/futuro-simple'],
    [/condicional/, 'tiempos/condicional-simple'],
    [/subjuntivo/, 'tiempos-subjuntivo/presente'],
    [/articulo/, 'sustantivos-articulos/articulos']
];

function spanishLessonLinks(title) {
    var n = String(title || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    for (var i = 0; i < SPANISH_LESSON_LINKS.length; i++) {
        if (SPANISH_LESSON_LINKS[i][0].test(n)) {
            var base = 'https://espanol.lingolia.com/es/gramatica/' + SPANISH_LESSON_LINKS[i][1];
            return { teoria: base, exercicios: base + '/ejercicios' };
        }
    }
    return null;
}

function renderLessonPracticeSection(lessonId, code, lessonTitle) {
    var lang = PRACTICE_LANGS[code];
    var links = code === 'ES' ? spanishLessonLinks(lessonTitle) : null;
    var linksHtml = links ? '<p class="lp-meta" style="margin-top:12px">Da lista da professora: ' +
        '<a href="' + links.teoria + '" target="_blank" rel="noopener">teoria</a> e ' +
        '<a href="' + links.exercicios + '" target="_blank" rel="noopener">exercícios no Lingolia</a>. ' +
        'Os exercícios do seu livro de gramática sobre o mesmo ponto também combinam com esta aula.</p>' : '';
    var buttons = lang.kinds.filter(function(k) { return k[0] !== 'redacao'; }).map(function(k) {
        return '<button class="btn btn-accent" onclick="startPractice(\'lesson\',{lessonId:' + lessonId + ',language:\'' + code + '\',kind:\'' + k[0] + '\',source:\'aula\'})">' +
            '<i class="fas fa-pen-nib"></i> ' + k[1] + ' sobre esta aula</button>';
    }).join(' ');
    return '<div class="questions-section">' +
        '<h3><i class="fas fa-pen-nib"></i> Treino da 2ª fase</h3>' +
        '<p style="font-size:.88rem;color:var(--text-muted);margin-bottom:16px">Um parágrafo curto que usa bastante o ponto desta aula. O Barão corrige e explica cada erro.</p>' +
        buttons + linksHtml + '<div id="lp-box-lesson" class="lp-box" style="margin-top:16px"></div></div>';
}

function startPractice(where, params) {
    var box = document.getElementById('lp-box-' + where);
    if (!box) return;
    box.innerHTML = '<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i> ' +
        (params.source === 'prova' ? 'Buscando um trecho das provas anteriores…' : 'Preparando o exercício…') + '</div>';
    API.request('POST', '/api/baron-chat', Object.assign({ action: 'exercise' }, params)).then(function(ex) {
        renderPracticeExercise(where, ex);
    }).catch(function(err) {
        box.innerHTML = '<p class="lp-meta">Não consegui preparar o exercício agora' + (err && err.message ? ' (' + escapeHtml(err.message) + ')' : '') + '. Tente de novo.</p>';
    });
}

function renderPracticeExercise(where, ex) {
        var box = document.getElementById('lp-box-' + where);
        if (!box) return;
        _lp.boxes[where] = ex;
        var meta = [];
        if (ex.origem === 'prova' && ex.fonte) meta.push(escapeHtml(ex.fonte));
        if (ex.aula) meta.push('Aula: ' + escapeHtml(ex.aula));
        if (ex.foco) meta.push('Foco: ' + escapeHtml(ex.foco));
        if (ex.level) meta.push('Nível ' + ex.level + ' de 5');
        var prev = ex.prev ? '<div class="lp-redo-note"><i class="fas fa-rotate-left"></i> Você está refazendo este texto. Da outra vez, em ' + fmtData(ex.prev.date) + ', a nota foi ' + lpNum(ex.prev.score) + ' de ' + lpNum(ex.prev.total) + '. Sua resposta anterior fica guardada para comparar depois.</div>' : '';
        box.innerHTML = '<div class="lp-exercise">' + prev +
            '<div class="lp-title">' + escapeHtml(ex.titulo) + '</div>' +
            '<div class="lp-meta">' + meta.join(' · ') + '</div>' +
            (ex.semResumo ? '<div class="lp-meta">Não consegui ler o resumo desta aula, então usei só o título dela.</div>' : '') +
            '<p class="lp-instruction">' + escapeHtml(ex.instrucao) + '</p>' +
            '<div class="lp-source">' + formatBaronText(ex.texto) + '</div>' +
            '<textarea id="lp-answer-' + where + '" rows="' + (ex.size === 'prova' ? 16 : 6) + '" placeholder="Escreva aqui…"></textarea>' +
            '<div class="lp-actions"><button class="btn btn-primary btn-sm" id="lp-send-' + where + '" onclick="submitPractice(\'' + where + '\')"><i class="fas fa-check"></i> Corrigir</button></div>' +
            '<div id="lp-correction-' + where + '"></div></div>';
        if (ex.prev) box.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function submitPractice(where) {
    var ex = _lp.boxes[where];
    var input = document.getElementById('lp-answer-' + where);
    var out = document.getElementById('lp-correction-' + where);
    var btn = document.getElementById('lp-send-' + where);
    if (!ex || !input || !out) return;
    var answer = input.value.trim();
    if (!answer) { input.focus(); return; }
    if (btn) btn.disabled = true;
    out.innerHTML = '<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i> O Barão está corrigindo…</div>';
    API.request('POST', '/api/baron-chat', {
        action: 'correct', language: ex.language, kind: ex.kind, titulo: ex.titulo,
        instrucao: ex.instrucao, texto: ex.texto, resposta: answer, referencia: ex.referencia || '', size: ex.size || '',
        origem: ex.origem || '', fonte: ex.fonte || '', redoOf: ex.redoOf || ''
    }).then(function(r) {
        var compare = '';
        if (ex.prev && r.grade) {
            var diff = Math.round((Number(r.grade.score) - Number(ex.prev.score)) * 100) / 100;
            compare = '<div class="lp-redo-note"><strong>Antes: ' + lpNum(ex.prev.score) + ' de ' + lpNum(ex.prev.total) + ' (' + fmtData(ex.prev.date) + '). Agora: ' + lpNum(r.grade.score) + ' de ' + lpNum(r.grade.total) + '.</strong> ' +
                (diff > 0 ? 'Você subiu ' + lpNum(diff) + ' ponto' + (diff === 1 ? '' : 's') + '.' : diff < 0 ? 'Ficou ' + lpNum(-diff) + ' abaixo da outra vez.' : 'A mesma nota da outra vez.') +
                '<details class="lp-model"><summary>Ver sua resposta anterior</summary><div class="lp-clean">' + lpText(ex.prev.answer || '') + '</div></details></div>';
        }
        out.innerHTML = '<div class="lp-correction">' + compare + (r.grade ? renderPracticeGrade(r.grade) : formatBaronText(r.correction)) +
            (r.grade && r.grade.errors && r.grade.errors.length && r.glossarySaved !== false ? '<p class="lp-meta"><i class="fas fa-book"></i> Os erros foram guardados no seu caderno de correções.</p>' : '') + '</div>';
        if (_lp.glossaryOpen) renderGlossary();
        if (_lp.historyOpen) renderAttempts();
    }).catch(function(err) {
        out.innerHTML = '<p class="lp-meta">A correção falhou' + (err && err.message ? ' (' + escapeHtml(err.message) + ')' : '') + '. Seu texto continua aqui; tente de novo.</p>';
    }).then(function() { if (btn) btn.disabled = false; });
}

// Correção na escala da banca: notas por critério, o texto do aluno marcado
// (erro riscado em vermelho, forma certa em verde), versão corrigida e lista de erros.
var LP_TYPE_LABEL = { sentido: 'sentido', gramatica: 'gramática', ortografia: 'ortografia', acentuacao: 'acentuação', vocabulario: 'vocabulário', regencia: 'regência', portunhol: 'portunhol', 'falso cognato': 'falso cognato', registro: 'registro', pontuacao: 'pontuação' };
function lpNum(n) { return String(Math.round(Number(n || 0) * 100) / 100).replace('.', ','); }
function lpText(t) { return escapeHtml(t).replace(/\n/g, '<br>'); }
function renderPracticeGrade(g) {
    var rows = [];
    if (g.kind === 'versao') {
        rows.push(['Fidelidade ao original (FTO)', lpNum(g.fto) + ' de ' + g.ftoMax, g.ftoNote]);
        rows.push(['Correção e propriedade da linguagem (CGPL)', lpNum(g.cgpl) + ' de ' + g.cgplMax, g.cgplMax + ' − 0,5 × ' + g.ne + ' erro(s) de língua']);
        rows.push(['Omissões', g.omissionPenalty ? '−' + lpNum(g.omissionPenalty) : '0', '0,5 por omissão pequena; 1 por frase ou trecho']);
    } else if (g.kind === 'resumo') {
        rows.push(['Capacidade de síntese e concisão (CSC)', lpNum(g.csc) + ' de ' + g.cscMax, g.cscNote]);
        rows.push(['Correção e propriedade da linguagem (CGPL)', lpNum(g.cgpl) + ' de ' + g.cgplMax, g.cgplMax + ' − 0,5 × ' + g.ne + ' erro(s) de língua']);
    } else {
        rows.push(['Apresentação, estilo e coerência (A)', lpNum(g.a) + ' de ' + g.aMax, '']);
        rows.push(['Argumentação (B)', lpNum(g.b) + ' de ' + g.bMax, '']);
        rows.push(['Análise e reflexão (C)', lpNum(g.c) + ' de ' + g.cMax, g.abcNote]);
        rows.push(['Correção e propriedade da linguagem (CGPL)', lpNum(g.cgpl) + ' de ' + g.cgplMax, g.cgplMax + ' − 0,5 × ' + g.ne + ' erro(s) de língua']);
        if (g.linesEstimate) rows.push(['Linhas abaixo do mínimo (PTL)', g.ptl ? '−' + lpNum(g.ptl) : '0', 'cerca de ' + g.linesEstimate + ' linhas, pelo número de palavras']);
    }
    var html = '<p><strong>' + (g.kind === 'versao' ? 'Tradução com correções incorporadas' : 'Seu texto com correções incorporadas') + ':</strong></p><div class="lp-marked">' + (g.segments || []).map(function(sg) {
        if (sg.certo == null) return lpText(sg.t);
        return '<del class="lp-wrong">' + lpText(sg.t) + '</del> <strong class="lp-right">' + lpText(sg.certo) + '</strong>';
    }).join('') + '</div>';
    if (!(g.errors || []).length) html += '<p class="lp-meta">Nenhum erro marcado.</p>';
    if ((g.errors || []).length) {
        html += '<p><strong>Erros (' + g.errors.length + '):</strong></p><ul class="lp-errors">' + g.errors.map(function(e) {
            return '<li><del class="lp-wrong">' + escapeHtml(e.trecho) + '</del> → <strong class="lp-right">' + escapeHtml(e.correcao) + '</strong> <span class="lp-tag">' + escapeHtml(LP_TYPE_LABEL[e.tipo] || e.tipo) + '</span>' + (e.explicacao ? '<div>' + escapeHtml(e.explicacao) + '</div>' : '') + (e.exemplo ? '<div class="lp-example">Exemplo: <em>' + escapeHtml(e.exemplo) + '</em></div>' : '') + lpStudyHtml(e.estudo) + '</li>';
        }).join('') + '</ul>';
    }
    html += '<p class="lp-score"><strong>Nota na escala da banca: ' + lpNum(g.score) + ' de ' + g.total + '</strong></p>' +
        '<table class="lp-criteria">' + rows.map(function(r) {
            return '<tr><td>' + escapeHtml(r[0]) + (r[2] ? '<div class="lp-meta">' + escapeHtml(r[2]) + '</div>' : '') + '</td><td class="lp-criteria-n">' + escapeHtml(r[1]) + '</td></tr>';
        }).join('') + '</table>';
    html += '<p><strong>Versão corrigida:</strong></p><div class="lp-clean">' + lpText(g.corrected) + '</div>';
    if ((g.omissoes || []).length) {
        html += '<p><strong>Omissões:</strong></p><ul class="lp-errors">' + g.omissoes.map(function(o) {
            return '<li>"' + escapeHtml(o.trecho) + '" <span class="lp-tag">' + (o.tipo === 2 ? 'tipo 2, −1' : 'tipo 1, −0,5') + '</span></li>';
        }).join('') + '</ul>';
    }
    if ((g.revisar || []).length) html += '<p><strong>O que revisar:</strong> ' + g.revisar.map(escapeHtml).join('; ') + '</p>';
    if (g.modelo) html += '<details class="lp-model"><summary>' + (g.kind === 'resumo' ? 'Um resumo modelo' : 'Uma versão modelo') + '</summary><div class="lp-clean">' + lpText(g.modelo) + '</div></details>';
    return html;
}

// ── Cadernos do GoodNotes ───────────────────────────────────────────
function renderGuiaNotebooks(onlyLang) {
    var box = document.getElementById('guia-notebooks');
    if (!box) return;
    API.request('GET', '/api/baron-chat?notebooks=1').catch(function(err) {
        return { notebooks: [], message: err && err.message };
    }).then(function(data) {
        box = document.getElementById('guia-notebooks');
        if (!box) return;
        var list = ownNotebooks((data && data.notebooks) || []);
        if (onlyLang) {
            list = list.filter(function(nb) { return practiceLangCode(nb.subject_name) === onlyLang; });
            if (!list.length && !(data && data.message)) {
                box.innerHTML = '<p class="lp-meta">Nenhum caderno de ' + PRACTICE_LANGS[onlyLang].name.toLowerCase() + ' na pasta GoodNotes. Um caderno dentro de uma pasta com o nome da língua aparece aqui.</p>';
                return;
            }
        }
        if (!list.length) {
            box.innerHTML = '<p class="lp-meta">' + escapeHtml((data && data.message) || 'Nenhum caderno encontrado na pasta GoodNotes.') + '</p>';
            return;
        }
        var row = function(nb) {
            var when = nb.modifiedTime ? fmtData(nb.modifiedTime) : '';
            return '<div class="lp-row" style="align-items:center;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid var(--border-color,#eee)">' +
                '<div style="min-width:0"><strong>' + escapeHtml(nb.name) + '</strong>' +
                  '<div class="lp-meta">' + (nb.folder ? escapeHtml(nb.folder) + ' · ' : '') + 'atualizado em ' + escapeHtml(when) + '</div></div>' +
                '<button type="button" class="lp-chip" onclick="openNotebookViewer(' + _js(nb.id) + ',' + _js(nb.name) + ')"><i class="fas fa-book-open"></i> Abrir caderno</button>' +
            '</div>';
        };
        // Cadernos ligados a uma matéria primeiro; o resto da pasta fica recolhido.
        var linked = list.filter(function(nb) { return nb.subject_id; });
        var others = list.filter(function(nb) { return !nb.subject_id; });
        // Agrupa por matéria, na ordem do caderno mais recente de cada uma
        var groups = [];
        linked.forEach(function(nb) {
            var g = groups.find(function(x) { return x.name === nb.subject_name; });
            if (!g) { g = { name: nb.subject_name, items: [] }; groups.push(g); }
            g.items.push(nb);
        });
        if (onlyLang) { box.innerHTML = list.map(row).join(''); return; }
        box.innerHTML = (groups.length ? groups.map(function(g) {
                return '<div style="margin:10px 0 2px;font-weight:600">' + escapeHtml(g.name) + ' <span class="lp-meta">(' + g.items.length + ')</span></div>' + g.items.map(row).join('');
            }).join('') : '<p class="lp-meta">Nenhum caderno dentro de uma pasta com nome de matéria. Os outros arquivos da pasta estão abaixo.</p>') +
            (others.length ? '<details style="margin-top:8px"><summary class="lp-meta">Outros arquivos da pasta (' + others.length + ')</summary>' + others.map(row).join('') + '</details>' : '') +
            '';
    });
}

// Nas línguas, a pasta do GoodNotes também guarda os livros em PDF; só o caderno
// do aluno ("Caderno ...") aparece, e, se houver cópias, só a mais recente.
// Seção do Seu Guia que abre e fecha; lembra como você deixou.
function guiaFold(key, title, body) {
    var open = false;
    try { open = localStorage.getItem('eduflow.fold.' + key) === '1'; } catch (e) {}
    return '<details class="guia-section guia-fold"' + (open ? ' open' : '') + ' ontoggle="try{localStorage.setItem(\'eduflow.fold.' + key + '\', this.open ? \'1\' : \'0\')}catch(e){}">' +
        '<summary><h2>' + title + '<i class="fas fa-chevron-down guia-fold-icon"></i></h2></summary>' + body + '</details>';
}

function ownNotebooks(list) {
    // A lista vem do mais recente para o mais antigo. Línguas: só o caderno
    // (os livros de gramática ficam de fora), um por língua. Todas as matérias:
    // o mesmo caderno salvo em duas pastas aparece uma vez só (o mais recente),
    // e PDFs quase vazios (caderno novo sem nada escrito) não aparecem.
    var seenLang = {}, seenName = {};
    var norm = function(v) { return String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\.pdf$/i, '').replace(/\s*\(\d+\)$/, '').trim().toLowerCase(); };
    return (list || []).filter(function(nb) {
        if (nb.size && nb.size < 20000) return false;
        var key = (nb.subject_name || '') + '|' + norm(nb.name);
        if (seenName[key]) return false;
        var lang = practiceLangCode(nb.subject_name);
        if (lang) {
            if (!/^caderno/i.test(String(nb.name || '').trim())) return false;
            if (seenLang[lang]) return false;
            seenLang[lang] = true;
        }
        seenName[key] = true;
        return true;
    });
}

// Janela de leitura do caderno: o PDF vem do Drive em pedaços pelo portal e o
// pdf.js desenha as páginas aqui mesmo, sem baixar o arquivo.
var PDFJS_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
var PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
function loadPdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (window._pdfjsLoading) return window._pdfjsLoading;
    window._pdfjsLoading = new Promise(function(resolve, reject) {
        var sc = document.createElement('script');
        sc.src = PDFJS_URL;
        sc.onload = function() { window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER; resolve(window.pdfjsLib); };
        sc.onerror = function() { window._pdfjsLoading = null; reject(new Error('não consegui carregar o leitor de PDF')); };
        document.head.appendChild(sc);
    });
    return window._pdfjsLoading;
}

function fetchNotebookPdf(fileId, onProgress) {
    if (API.getToken() === 'preview-token') {
        return fetch('https://cdn.jsdelivr.net/gh/mozilla/pdf.js@v3.11.174/web/compressed.tracemonkey-pldi-09.pdf').then(function(r) { return r.arrayBuffer(); });
    }
    var chunks = [];
    function part(n) {
        return fetch('/api/baron-chat?notebookPdf=' + encodeURIComponent(fileId) + '&part=' + n, { headers: { Authorization: 'Bearer ' + API.getToken() } }).then(function(r) {
            if (!r.ok) return r.json().catch(function() { return {}; }).then(function(d) { throw new Error(d.error || ('erro ' + r.status)); });
            var parts = parseInt(r.headers.get('X-Notebook-Parts') || '1', 10);
            return r.arrayBuffer().then(function(buf) {
                chunks.push(new Uint8Array(buf));
                if (onProgress) onProgress(n + 1, parts);
                return n + 1 < parts ? part(n + 1) : null;
            });
        });
    }
    return part(0).then(function() {
        var total = chunks.reduce(function(s, c) { return s + c.length; }, 0);
        var all = new Uint8Array(total), off = 0;
        chunks.forEach(function(c) { all.set(c, off); off += c.length; });
        return all.buffer;
    });
}

function closeNotebookViewer() {
    var el = document.getElementById('nb-viewer');
    if (el) el.remove();
    document.body.style.overflow = '';
    _nbViewerToken = (_nbViewerToken || 0) + 1;
}
var _nbViewerToken = 0;
function openNotebookViewer(fileId, name) {
    closeNotebookViewer();
    var myToken = _nbViewerToken;
    var wrap = document.createElement('div');
    wrap.id = 'nb-viewer';
    wrap.className = 'nb-viewer';
    wrap.innerHTML = '<div class="nb-viewer-bar"><strong>' + escapeHtml(name || 'Caderno') + '</strong>' +
        '<span id="nb-viewer-info" class="lp-meta"></span>' +
        '<button type="button" class="lp-chip" id="nb-viewer-last" style="display:none" onclick="var p=document.querySelectorAll(\'#nb-viewer-pages canvas\');if(p.length)p[p.length-1].scrollIntoView({behavior:\'smooth\'})"><i class="fas fa-arrow-down"></i> Última página</button>' +
        '<button type="button" class="nb-viewer-close" onclick="closeNotebookViewer()" aria-label="Fechar"><i class="fas fa-xmark"></i></button></div>' +
        '<div id="nb-viewer-pages" class="nb-viewer-pages"><div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i> Abrindo o caderno…</div></div>';
    document.body.appendChild(wrap);
    document.body.style.overflow = 'hidden';
    var pagesBox = document.getElementById('nb-viewer-pages');
    var info = document.getElementById('nb-viewer-info');
    Promise.all([loadPdfJs(), fetchNotebookPdf(fileId, function(done, total) {
        if (info && total > 1) info.textContent = 'carregando ' + Math.round(done / total * 100) + '%';
    })]).then(function(r) {
        return r[0].getDocument({ data: new Uint8Array(r[1]) }).promise;
    }).then(function(pdf) {
        if (myToken !== _nbViewerToken) return;
        pagesBox.innerHTML = '';
        info.textContent = pdf.numPages + (pdf.numPages === 1 ? ' página' : ' páginas');
        var last = document.getElementById('nb-viewer-last');
        if (last && pdf.numPages > 2) last.style.display = '';
        var width = Math.min(pagesBox.clientWidth - 24, 900);
        var ratio = window.devicePixelRatio || 1;
        var n = 1;
        (function next() {
            if (n > pdf.numPages || myToken !== _nbViewerToken) return;
            var num = n++;
            pdf.getPage(num).then(function(page) {
                var base = page.getViewport({ scale: 1 });
                var scale = width / base.width;
                var vp = page.getViewport({ scale: scale * ratio });
                var canvas = document.createElement('canvas');
                canvas.width = vp.width; canvas.height = vp.height;
                canvas.style.width = Math.round(vp.width / ratio) + 'px';
                canvas.title = 'Página ' + num;
                pagesBox.appendChild(canvas);
                return page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
            }).then(next, next);
        })();
    }).catch(function(err) {
        if (myToken !== _nbViewerToken) return;
        pagesBox.innerHTML = '<p class="lp-meta" style="padding:20px">Não consegui abrir o caderno' + (err && err.message ? ' (' + escapeHtml(err.message) + ')' : '') + '.</p>';
    });
}

function reviewNotebook(fileId, btn) {
    var out = document.getElementById('guia-notebook-review');
    if (!out) return;
    if (btn) btn.disabled = true;
    out.innerHTML = '<p class="lp-meta"><i class="fas fa-spinner fa-spin"></i> O Barão está lendo as últimas páginas do caderno…</p>';
    API.request('POST', '/api/baron-chat', { action: 'notebook_review', fileId: fileId }).then(function(r) {
        if (!r || !r.review) {
            out.innerHTML = '<p class="lp-meta">' + escapeHtml((r && r.message) || 'Não consegui ler esse caderno agora.') + '</p>';
            return;
        }
        var pages = r.firstPage && r.lastPage ? (r.firstPage === r.lastPage ? 'página ' + r.firstPage : 'páginas ' + r.firstPage + ' a ' + r.lastPage) : '';
        out.innerHTML = '<div class="lp-source"><strong>' + escapeHtml(r.name) + '</strong>' + (r.subject_name ? ' · ' + escapeHtml(r.subject_name) : '') + (pages ? ' · ' + escapeHtml(pages) + ' de ' + r.totalPages : '') + '</div>' +
            '<div class="lp-correction">' + formatBaronText(r.review) + '</div>' +
            '<details style="margin-top:8px"><summary class="lp-meta">Ver o texto que o portal leu</summary><pre style="white-space:pre-wrap;font-size:.8rem">' + escapeHtml(r.excerpt || '') + '</pre></details>';
    }).catch(function(err) {
        out.innerHTML = '<p class="lp-meta">A revisão falhou' + (err && err.message ? ' (' + escapeHtml(err.message) + ')' : '') + '. Tente de novo.</p>';
    }).then(function() { if (btn) btn.disabled = false; });
}

/* ---------- Revisão da semana: seus erros ---------- */
var _guiaErr = { erros: [], cartoes: '', csv: '' };
// Mostra o item a julgar inteiro; o texto-base da questão fica recolhido.
function guiaErrorTextHtml(txt) {
    var parts = String(txt || '').split(' | ');
    if (parts.length < 2) {
        return '<div class="guia-error-text" style="margin:4px 0 8px;font-size:.92rem">' + escapeHtml(txt) + '</div>';
    }
    var stem = parts[0];
    var item = parts.slice(1).join(' | ');
    return '<details style="margin:4px 0 6px;font-size:.82rem;color:var(--text-secondary)"><summary style="cursor:pointer">Ver o texto da questão</summary>' +
        '<div style="margin-top:4px;white-space:pre-wrap">' + escapeHtml(stem) + '</div></details>' +
        '<div class="guia-error-text" style="margin:0 0 8px;font-size:.92rem">' + escapeHtml(item) + '</div>';
}

// Quando alguma alternativa é longa, o botão mostra só a letra; então a lista
// das alternativas com o texto inteiro aparece antes dos botões.
function guiaErrorOptionsHtml(opcoes) {
    var keys = Object.keys(opcoes || {}).sort();
    var longa = keys.some(function(k) { return String(opcoes[k]).length > 40; });
    if (!longa) return '';
    return '<ol type="A" style="margin:0 0 8px;padding-left:22px;font-size:.9rem;line-height:1.5">' +
        keys.map(function(k) { return '<li style="margin-bottom:4px">' + escapeHtml(String(opcoes[k])) + '</li>'; }).join('') + '</ol>';
}

function renderGuiaErrors() {
    var box = document.getElementById('guia-errors');
    if (!box) return;
    API.request('GET', '/api/questions?errors=1&days=7').catch(function() { return null; }).then(function(data) {
        box = document.getElementById('guia-errors');
        if (!box) return;
        if (!data) { box.innerHTML = '<p style="margin:0">Não consegui carregar seus erros agora.</p>'; return; }
        _guiaErr = data;
        var erros = data.erros || [];
        if (!erros.length) {
            box.innerHTML = '<p style="margin:0">Nenhum erro pendente nos últimos 7 dias. Quando você errar uma questão, ela aparece aqui para refazer.</p>';
            return;
        }
        box.innerHTML =
            '<div class="guia-errors-actions" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">' +
              '<button class="btn btn-sm btn-primary" onclick="copiarCartoesNoji()"><i class="fas fa-copy"></i> Copiar ' + erros.length + ' cartões para o Noji</button>' +
              '<button class="btn btn-sm btn-secondary" onclick="baixarCartoesNoji()"><i class="fas fa-download"></i> Baixar CSV</button>' +
            '</div>' +
            '<p class="guia-hint" style="margin:0 0 12px">No Noji, pelo navegador: crie um baralho, clique em Import Cards e cole os cartões (ou envie o CSV).</p>' +
            erros.slice(0, 10).map(function(q, i) {
                var txt = String(q.enunciado || '').replace(/^Q\d+\s+Item\s+\d+\s+TPS\s+\d{4}\s*:\s*/i, '');
                return '<div class="guia-error-item" id="gerr-' + i + '" style="padding:10px 0;border-top:1px solid var(--border)">' +
                    '<div class="guia-suggestion-meta">' + escapeHtml([q.subject, q.topic].filter(Boolean).join(' · ')) + (q.year ? ' · prova de ' + q.year : '') + '</div>' +
                    guiaErrorTextHtml(txt) +
                    guiaErrorOptionsHtml(q.opcoes) +
                    '<div id="gerr-act-' + i + '" style="display:flex;gap:6px;flex-wrap:wrap">' +
                      Object.keys(q.opcoes || {}).sort().map(function(k) {
                          return '<button class="btn btn-sm btn-secondary" onclick="refazerErro(' + i + ',' + _js(k) + ')">' + escapeHtml(String(q.opcoes[k]).length > 40 ? k.toUpperCase() : q.opcoes[k]) + '</button>';
                      }).join('') +
                    '</div><div id="gerr-res-' + i + '" style="margin-top:6px"></div></div>';
            }).join('') +
            (erros.length > 10 ? '<p class="guia-hint" style="margin:10px 0 0">Mais ' + (erros.length - 10) + ' nos cartões para o Noji.</p>' : '');
    });
}
function refazerErro(i, resposta) {
    var q = (_guiaErr.erros || [])[i];
    if (!q) return;
    var gab = String(q.gabarito || '').trim().toLowerCase();
    var correct = String(resposta).toLowerCase() === gab;
    var act = document.getElementById('gerr-act-' + i);
    if (act) act.querySelectorAll('button').forEach(function(b) { b.disabled = true; });
    var res = document.getElementById('gerr-res-' + i);
    var label = (q.opcoes || {})[gab] || gab.toUpperCase();
    if (res) {
        var txt = String(q.enunciado || '').replace(/^Q\d+\s+Item\s+\d+\s+TPS\s+\d{4}\s*:\s*/i, '');
        res.innerHTML = (correct
            ? '<span style="color:var(--success);font-weight:700"><i class="fas fa-check-circle"></i> Acertou. Sai da lista na próxima vez.</span>'
            : '<span style="color:var(--danger);font-weight:700"><i class="fas fa-times-circle"></i> Ainda não. O gabarito é ' + escapeHtml(label) + '.</span>') +
            (q.explicacao ? '<div class="guia-hint" style="margin-top:4px">' + escapeHtml(q.explicacao) + '</div>' : '') +
            ' <button class="btn btn-sm btn-secondary" style="margin-top:6px" onclick="porQueErrei(' + i + ')"><i class="fas fa-comments"></i> Por que errei?</button>';
    }
    API.request('POST', '/api/questions', { action: 'record', subject: q.subject || '', topic: q.topic || null, question_id: q.id, correct: correct }).catch(function() {});
}
function porQueErrei(i) {
    var q = (_guiaErr.erros || [])[i];
    if (!q) return;
    var gab = String(q.gabarito || '').trim().toLowerCase();
    var label = (q.opcoes || {})[gab] || gab.toUpperCase();
    var txt = String(q.enunciado || '').replace(/^Q\d+\s+Item\s+\d+\s+TPS\s+\d{4}\s*:\s*/i, '');
    // Texto de inglês é longo: o item vai primeiro, para não ser cortado.
    if (q.texto_chave && txt.lastIndexOf(' | ') > 0) txt = txt.slice(txt.lastIndexOf(' | ') + 3) + ' TEXTO: ' + txt.slice(0, txt.lastIndexOf(' | '));
    guiaQuick('Errei este item e quero entender. Explique por que o gabarito é "' + label + '" e qual ponto eu provavelmente confundi, sem refazer o item por mim: ' + txt.slice(0, 900));
    var chat = document.querySelector('.guia-chat-section');
    if (chat) chat.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function copiarCartoesNoji() {
    var text = _guiaErr.cartoes || '';
    if (!text) return;
    var done = function() { showToast('Cartões copiados. No Noji, cole em Import Cards.', 'info'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function() { baixarCartoesNoji(); });
    else baixarCartoesNoji();
}
function baixarCartoesNoji() {
    var csv = _guiaErr.csv || '';
    if (!csv) return;
    var blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'erros-da-semana-' + todayIsoLocal() + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function() { URL.revokeObjectURL(a.href); }, 2000);
}
function todayIsoLocal() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function renderStudentGuia() {
    var app = document.getElementById('app');
    var firstName = state.user && state.user.name ? escapeHtml(state.user.name.split(' ')[0]) : '';
    app.innerHTML = renderNavbar(studentNav()) + '<div class="container"><div class="page-content guia-page">' +
        '<div class="guia-header">' +
          '<p id="topo-clima" class="topo-clima" aria-live="polite"></p>' +
          '<img src="/baron-waving-sm.png" alt="Barão" class="guia-avatar" onerror="this.src=\'/baron-avatar.png\'">' +
          '<div><p class="guia-kicker">Seu Guia</p><h1>Olá' + (firstName ? ', ' + firstName : '') + '</h1>' +
          '<div id="guia-status" class="guia-status"><i class="fas fa-spinner fa-spin"></i> Olhando seu plano…</div></div>' +
        '</div>' +
        '<div class="guia-grid">' +
          '<div class="guia-col">' +
            '<section class="guia-section"><h2><i class="fas fa-calendar-day"></i> Hoje</h2>' +
              '<a class="btn btn-secondary btn-sm guia-noji-btn" style="margin:0 0 12px;display:inline-flex;gap:6px;align-items:center" href="' + NOJI_URL + '" target="_blank" rel="noopener"><i class="fas fa-layer-group"></i> Revisar no Noji</a>' +
              '<div id="master-week-panel"><div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i> Carregando…</div></div></section>' +
            '<section class="guia-section"><h2><i class="fas fa-rotate-left"></i> Revisão da semana</h2>' +
              '<p class="guia-hint">As questões que você errou nos últimos 7 dias. Refaça cada uma; quando acertar, ela sai da lista. Os cartões vão para o Noji.</p>' +
              '<div id="guia-errors" class="card guia-card"><div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i></div></div></section>' +
            '<section id="guia-news" class="guia-section" hidden></section>' +
            '<section class="guia-section"><h2><i class="fas fa-dumbbell"></i> Exercícios sugeridos</h2>' +
              '<div id="guia-suggestions" class="card guia-card"><div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i></div></div></section>' +
            '<section class="guia-section"><h2><i class="fas fa-language"></i> Treino de línguas</h2>' +
              '<div id="guia-lang-shortcut" class="card guia-card"></div></section>' +
            guiaFold('cadernos', '<i class="fas fa-pen-nib"></i> Seus cadernos',
              '<p class="guia-hint">Os cadernos do GoodNotes no seu Drive, para ler aqui mesmo.</p>' +
              '<div id="guia-notebooks" class="card guia-card"><div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i> Procurando seus cadernos…</div></div>') +
            guiaFold('material', '<i class="fas fa-book-open-reader"></i> Das provas e dos Guias de Estudo',
              '<p class="guia-hint">Trechos dos guias dos aprovados e questões oficiais ligados às suas aulas de hoje e ao seu ponto mais fraco.</p>' +
              '<div id="guia-material"><div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i> Procurando material…</div></div>') +
          '</div>' +
          '<section class="guia-section guia-chat-section"><h2><i class="fas fa-comments"></i> Converse com o Barão</h2>' +
            '<div class="card guia-chat">' +
              '<div id="guia-chat-messages" class="guia-chat-messages"><div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i></div></div>' +
              '<div class="guia-quick">' +
                '<button type="button" onclick="guiaQuick(\'O que eu devo estudar hoje e em que ordem?\')">O que estudo hoje?</button>' +
                '<button type="button" onclick="guiaQuick(\'Quais são meus pontos mais fracos agora e como treinar cada um?\')">Meus pontos fracos</button>' +
                '<button type="button" onclick="guiaQuick(\'Hoje meu tempo está curto. Me ajude a escolher o essencial sem me sobrecarregar.\')">Pouco tempo hoje</button>' +
                '<button type="button" onclick="guiaQuick(\'Vamos conversar um pouco em espanhol? Corrija meus erros com gentileza.\')">Praticar espanhol</button>' +
              '</div>' +
              '<form class="guia-input" onsubmit="event.preventDefault();sendGuiaMessage()">' +
                '<textarea id="guia-chat-input" rows="2" placeholder="Pergunte ao Barão…" onkeydown="if(event.key===\'Enter\'&&!event.shiftKey){event.preventDefault();sendGuiaMessage();}"></textarea>' +
                '<button type="submit" class="btn btn-primary" id="guia-send-btn" aria-label="Enviar"><i class="fas fa-paper-plane"></i></button>' +
              '</form>' +
            '</div>' +
          '</section>' +
        '</div>' +
    '</div></div>';
    if (window.atualizarPaisagemEClima) window.atualizarPaisagemEClima();

    API.request('GET', '/api/plans?kind=macro').catch(function() { return null; }).then(function(macro) {
        var st = guiaStatus(macro && macro.plan_json);
        var box = document.getElementById('guia-status');
        if (box) { box.className = 'guia-status ' + st.tone; box.innerHTML = '<strong>' + escapeHtml(st.title) + ':</strong> ' + escapeHtml(st.text); }
        if (macro && macro.plan_json) renderMasterWeekPanel(macro, { calm: true });
        else { var panel = document.getElementById('master-week-panel'); if (panel) panel.innerHTML = '<div class="card guia-card"><p>Sem Plano Mestre ativo.</p><button class="btn btn-primary btn-sm" onclick="navigate(\'student-macro-planner\')"><i class="fas fa-map"></i> Criar Plano Mestre</button></div>'; }
        _lp.todayLang = practiceTodayLanguage(macro && macro.plan_json);
        renderGuiaLangShortcut();
    });

    API.request('GET', '/api/activity?resource=performance').catch(function() { return null; }).then(function(data) {
        var box = document.getElementById('guia-suggestions');
        if (!box) return;
        var weak = (data && data.weakTopics || []).filter(function(t) {
            var code = practiceLangCode(t.subject);
            return code !== 'ES' && code !== 'FR';
        }).slice(0, 3);
        if (!weak.length) { box.innerHTML = '<p style="margin:0">Responda algumas questões e o Barão vai indicar onde treinar.</p>'; return; }
        box.innerHTML = weak.map(function(t) {
            return '<div class="guia-suggestion"><div><div class="guia-suggestion-title">' + escapeHtml(t.topic || t.subject) + '</div>' +
                '<div class="guia-suggestion-meta">' + escapeHtml(t.topic ? t.subject : '') + (t.topic ? ' · ' : '') + t.accuracy + '% de acerto (' + t.correct + '/' + t.total + ')</div></div>' +
                '<button class="btn btn-sm btn-primary" onclick="praticaTopico(' + _js(t.subject) + ',' + (t.topic ? _js(t.topic) : 'null') + ')"><i class="fas fa-dumbbell"></i> Praticar agora</button></div>';
        }).join('');
    });

    renderGuiaLangShortcut();

    if (window.renderBaraoNews) window.renderBaraoNews();
    renderGuiaErrors();
    renderGuiaNotebooks();
    API.request('GET', '/api/baron-chat?material=1').catch(function() { return null; }).then(function(data) {
        var box = document.getElementById('guia-material');
        if (!box) return;
        var groups = data && data.material || [];
        if (!groups.length) { box.innerHTML = '<div class="card guia-card"><p style="margin:0">Nada relacionado encontrado agora. Pergunte ao Barão sobre um tema e ele busca nas provas e nos guias.</p></div>'; return; }
        window._guiaMaterial = groups;
        box.innerHTML = groups.map(function(g, gi) {
            return '<div class="card guia-card guia-material-group"><div class="guia-material-head"><span class="guia-pill">' + escapeHtml(g.reason) + '</span><strong>' + escapeHtml(g.subject) + '</strong> · ' + escapeHtml(g.topic || '') + '</div>' +
                g.items.map(function(it, ii) {
                    var label = it.type === 'guide' ? 'Guia de Estudos ' + escapeHtml(it.title) + (it.page ? ', p. ' + it.page : '') : escapeHtml(it.title) + ' · questão oficial';
                    var text = String(it.content || '');
                    var short = text.length > 360 ? text.slice(0, 360) + '…' : text;
                    return '<div class="guia-material-item"><div class="guia-material-label"><i class="fas ' + (it.type === 'guide' ? 'fa-feather' : 'fa-file-signature') + '"></i> ' + label + '</div>' +
                        '<div class="guia-material-text" id="gm-' + gi + '-' + ii + '">' + escapeHtml(short).replace(/\n/g, '<br>') + '</div>' +
                        '<div class="guia-material-actions">' + (text.length > 360 ? '<button type="button" onclick="guiaExpandMaterial(' + gi + ',' + ii + ')">Ler tudo</button>' : '') +
                        '<button type="button" onclick="guiaAskMaterial(' + gi + ',' + ii + ')">Perguntar ao Barão</button></div></div>';
                }).join('') + '</div>';
        }).join('');
    });

    loadGuiaChat(false);
}

// A conversa mostra só o dia de estudo de hoje (que vira às 4h). As conversas
// antigas continuam guardadas e o Barão segue lembrando delas.
function loadGuiaChat(showOlder) {
    API.request('GET', '/api/baron-chat' + (showOlder ? '?older=1' : '')).catch(function() { return { messages: [] }; }).then(function(data) {
        var box = document.getElementById('guia-chat-messages');
        if (!box) return;
        var history = data && data.messages || [];
        if (showOlder) {
            // Põe as conversas anteriores acima da de hoje, sem tirar a de hoje.
            var btn = box.querySelector('.guia-older');
            if (btn) btn.remove();
            var first = box.firstChild;
            var mark = document.createElement('div');
            mark.className = 'guia-older';
            mark.innerHTML = '<span>Conversa de hoje</span>';
            box.insertBefore(mark, first);
            history.forEach(function(m) {
                var div = appendGuiaMessage(m.role, m.content);
                if (div) box.insertBefore(div, mark);
            });
            box.scrollTop = 0;
            return;
        }
        box.innerHTML = '';
        if (data && data.hasOlder) {
            var more = document.createElement('div');
            more.className = 'guia-older';
            more.innerHTML = '<button type="button" onclick="loadGuiaChat(true)"><i class="fas fa-clock-rotate-left"></i> Ver conversas anteriores</button>';
            box.appendChild(more);
        }
        if (!history.length) appendGuiaMessage('assistant', 'Olá! Sou o Barão. Conheço seu plano, suas aulas e seus pontos fracos. Pergunte o que quiser sobre o CACD, ou use um dos atalhos abaixo.');
        history.forEach(function(m) { appendGuiaMessage(m.role, m.content); });
    });
}

function appendGuiaMessage(role, text) {
    var box = document.getElementById('guia-chat-messages');
    if (!box) return null;
    var div = document.createElement('div');
    div.className = 'guia-msg ' + (role === 'user' ? 'from-user' : 'from-baron');
    div.innerHTML = role === 'user' ? '<div class="guia-bubble">' + escapeHtml(text).replace(/\n/g, '<br>') + '</div>'
        : '<img src="/baron-neutral-sm.png" alt="" onerror="this.style.display=\'none\'"><div class="guia-bubble">' + formatBaronText(text) + '</div>';
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
    return div;
}

function guiaExpandMaterial(gi, ii) {
    var it = window._guiaMaterial && window._guiaMaterial[gi] && window._guiaMaterial[gi].items[ii];
    var el = document.getElementById('gm-' + gi + '-' + ii);
    if (it && el) el.innerHTML = escapeHtml(it.content).replace(/\n/g, '<br>');
}

function guiaAskMaterial(gi, ii) {
    var g = window._guiaMaterial && window._guiaMaterial[gi];
    var it = g && g.items[ii];
    if (!it) return;
    var ref = it.type === 'guide' ? 'este trecho do Guia de Estudos ' + it.title + (it.page ? ' (p. ' + it.page + ')' : '') : 'esta questão oficial da ' + it.title;
    guiaQuick('Sobre ' + ref + ', ligado a ' + g.subject + ': o que ele ensina para a minha preparação? Se for questão, explique o gabarito.\n\n' + String(it.content).slice(0, 1500));
}

function guiaQuick(text) {
    var input = document.getElementById('guia-chat-input');
    if (input) input.value = text;
    sendGuiaMessage();
}

function sendGuiaMessage() {
    var input = document.getElementById('guia-chat-input');
    var text = (input ? input.value : '').trim();
    if (!text) return;
    input.value = '';
    appendGuiaMessage('user', text);
    var typing = appendGuiaMessage('assistant', '_Barão está escrevendo…_');
    if (typing) typing.classList.add('typing');
    var btn = document.getElementById('guia-send-btn');
    if (btn) btn.disabled = true;
    API.request('POST', '/api/baron-chat', { message: text }).then(function(data) {
        if (typing) typing.remove();
        appendGuiaMessage('assistant', data.reply || '');
    }).catch(function() {
        if (typing) typing.remove();
        appendGuiaMessage('assistant', 'Desculpe, tive um problema para responder. Tente de novo em instantes.');
    }).then(function() { if (btn) btn.disabled = false; });
}

/* ============================================================
   MAIN RENDER
   ============================================================ */
function render() {
    stopLessonVideo();
    if (state.view !== 'student-reader') document.body.classList.remove('leitor-noite-body');
    var floatBtn = document.getElementById('baron-float');
    if (floatBtn) floatBtn.style.display = (state.user && state.view !== 'login' && state.view !== 'reset' && state.view !== 'student-guia' && state.view !== 'student-reader') ? 'block' : 'none';
    if (['student-dashboard', 'student-subject', 'student-lesson', 'student-essay'].indexOf(state.view) === -1) applyTrackTheme(false);
    switch (state.view) {
        case 'login':             renderLoginView(); break;
        case 'reset':             renderResetView(); break;
        case 'admin-dashboard':   renderAdminDashboard(); break;
        case 'admin-subject':     renderAdminSubject(); break;
        case 'admin-users':       renderAdminUsers(); break;
        case 'admin-schema':      renderAdminSchema(); break;
        case 'student-planner':   renderStudentPlanner(); break;
        case 'student-dashboard': renderStudentDashboard(); break;
        case 'student-subject':   renderStudentSubject(); break;
        case 'student-lesson':         renderStudentLesson(); break;
        case 'student-macro-planner':  renderStudentMacroPlan(); break;
        case 'student-simulado':       renderStudentSimulado(); break;
        case 'student-performance':    renderStudentPerformance(); break;
        case 'student-guia':           renderStudentGuia(); break;
        case 'student-languages':      renderStudentLanguages(); break;
        case 'student-essay':          renderStudentEssay(); break;
        case 'student-materials':      renderStudentMaterials(); break;
        case 'student-readings':       renderStudentReadings(); break;
        case 'student-reader':         renderStudentReader(); break;
        case 'student-treino-tema':    renderStudentTreinoTema(); break;
        case 'student-tempo':          renderStudentTempo(); break;
        case 'student-edital':         renderStudentEdital(); break;
        default:                       renderLoginView();
    }
}
function renderLoginView() {
    document.getElementById('app').innerHTML = renderLogin();
    bindLogin();
}
function renderResetView() {
    document.getElementById('app').innerHTML = renderResetPassword();
    bindResetPassword();
}

/* ============================================================
   INITIALIZATION — check for saved token
   ============================================================ */
(function init() {
    var urlParams = new URLSearchParams(window.location.search);
    var resetToken = urlParams.get('reset');

    if (resetToken) {
        API.clearToken();
        state.resetToken = resetToken;
        navigate('reset');
        return;
    }

    var token = API.getToken();
    if (token) {
        API.getMe().then(function(data) {
            state.user = data.user;
            navigate(data.user.role === 'admin' ? 'admin-dashboard' : 'student-guia');
        }).catch(function() {
            API.clearToken();
            render();
        });
    } else {
        render();
    }
})();
