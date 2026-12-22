// Onde estudar cada tipo de erro dos treinos de língua.
// Capítulos tirados dos sumários dos manuais que estão no Drive do Rafael:
// - Inglês: English Grammar in Use, Raymond Murphy, 5ª ed. (Cambridge, 2019), por unidade.
// - Francês: Grammaire progressive du français, niveau intermédiaire (CLE International),
//   por capítulo e página.
// - Espanhol: Gramática básica del estudiante de español (GBE, nova edição revisada),
//   pelo índice que o Rafael fotografou em 22/12/2026 (o PDF do Drive é escaneado).
// Os links de exercícios são páginas do British Council conferidas em 22/12/2026.

const BC = 'https://learnenglish.britishcouncil.org/free-resources/grammar/';

const BOOKS = {
  EN: 'English Grammar in Use (Murphy)',
  FR: 'Grammaire progressive du français',
  ES: 'Gramática básica del estudiante de español'
};

const TOPICS = {
  ES: {
    genero: { label: 'gênero do substantivo', ref: 'capítulos 1 e 2, p. 14 a 19' },
    plural: { label: 'plural', ref: 'capítulo 3, p. 20' },
    adjetivo: { label: 'adjetivo: concordância e posição', ref: 'capítulo 4, p. 23' },
    apocope: { label: 'apócope (gran, buen, primer)', ref: 'capítulo 4F, p. 28, e capítulo 10, p. 61' },
    articulos: { label: 'artigos e contrações (al, del)', ref: 'capítulo 5, p. 30' },
    lo_neutro: { label: 'lo neutro e lo que', ref: 'capítulos 5E (p. 36) e 15C (p. 78)' },
    demostrativos: { label: 'demonstrativos', ref: 'capítulo 6, p. 37' },
    posesivos: { label: 'possessivos', ref: 'capítulo 7, p. 43' },
    indefinidos: { label: 'indefinidos e dupla negação', ref: 'capítulo 8, p. 50' },
    numerales: { label: 'numerais', ref: 'capítulos 9 e 10, p. 56 e 61' },
    cuantificadores: { label: 'muy, mucho, demasiado, bastante', ref: 'capítulo 11, p. 64' },
    pronombres: { label: 'pronomes pessoais e complemento', ref: 'capítulos 12 a 17, p. 68 a 85' },
    se: { label: 'reflexivos, se impessoal e gustar', ref: 'capítulo 18, p. 87' },
    formas_no_personales: { label: 'infinitivo, gerúndio e particípio', ref: 'capítulo 20, p. 107' },
    presente: { label: 'presente do indicativo', ref: 'capítulo 21, p. 114' },
    perfecto_indefinido: { label: 'pretérito perfecto e indefinido', ref: 'capítulos 22 a 24, p. 121 a 132' },
    imperfecto: { label: 'imperfecto e o contraste com os outros passados', ref: 'capítulos 25 e 26, p. 133 a 144' },
    pluscuamperfecto: { label: 'pluscuamperfecto', ref: 'capítulo 27, p. 146' },
    futuro: { label: 'futuro e futuro perfecto', ref: 'capítulos 28 e 29, p. 149 a 155' },
    condicional: { label: 'condicional', ref: 'capítulos 30 e 31, p. 156 a 160' },
    subjuntivo_formas: { label: 'formas do subjuntivo', ref: 'capítulo 32, p. 161' },
    indicativo_subjuntivo: { label: 'indicativo ou subjuntivo', ref: 'capítulo 33, p. 167' },
    imperativo: { label: 'imperativo', ref: 'capítulo 34, p. 183' },
    ser_estar: { label: 'ser e estar', ref: 'capítulo 35, p. 187' },
    haber_estar: { label: 'haber e estar', ref: 'capítulo 36, p. 190' },
    perifrasis: { label: 'perífrases verbais', ref: 'capítulo 37, p. 195' },
    preposiciones: { label: 'preposições e regência', ref: 'capítulos 38 e 39, p. 202 a 213' },
    por_para: { label: 'por e para', ref: 'capítulo 38D, p. 207' },
    preguntas: { label: 'perguntas e exclamações', ref: 'capítulo 40, p. 216' },
    comparativo: { label: 'comparativo e superlativo', ref: 'capítulo 41, p. 228' },
    conectores: { label: 'conectivos (pero, sino, porque, cuando, si...)', ref: 'capítulo 42, p. 236' },
    ortografia: { label: 'ortografia', ref: 'capítulo 43, p. 252' },
    acentuacion: { label: 'acentuação', ref: 'capítulo 44, p. 257' }
  },
  EN: {
    present: { label: 'presente simples e contínuo', ref: 'unidades 1 a 4', link: BC + 'b1-b2/stative-verbs' },
    past: { label: 'passado simples e contínuo', ref: 'unidades 5 e 6', link: BC + 'a1-a2/past-continuous-past-simple' },
    present_perfect: { label: 'present perfect', ref: 'unidades 7 a 14', link: BC + 'b1-b2/present-perfect' },
    past_perfect: { label: 'past perfect', ref: 'unidades 15 e 16', link: BC + 'b1-b2/past-perfect' },
    used_to: { label: 'used to e would', ref: 'unidade 18', link: BC + 'b1-b2-grammar/past-habits-used-to-would-past-simple' },
    future: { label: 'futuro', ref: 'unidades 19 a 25', link: BC + 'b1-b2/future-forms-will-be-going-present-continuous' },
    modals: { label: 'verbos modais', ref: 'unidades 26 a 37', link: BC + 'b1-b2/modals-permission-obligation' },
    conditionals: { label: 'orações com if e wish', ref: 'unidades 38 a 41', link: BC + 'b1-b2/conditionals-zero-first-second' },
    passive: { label: 'voz passiva', ref: 'unidades 42 a 46', link: BC + 'b1-b2/passives' },
    reported_speech: { label: 'discurso indireto', ref: 'unidades 47 e 48', link: BC + 'b1-b2/reported-speech-statements' },
    questions: { label: 'perguntas e question tags', ref: 'unidades 49 a 52', link: BC + 'a1-a2/question-forms' },
    gerund_infinitive: { label: '-ing ou to + verbo', ref: 'unidades 53 a 68', link: BC + 'b1-b2/verbs-followed-ing-or-infinitive-change-meaning' },
    countable: { label: 'contáveis e incontáveis', ref: 'unidades 69 a 71', link: BC + 'a1-a2/nouns-countable-uncountable' },
    articles: { label: 'artigos a/an e the', ref: 'unidades 72 a 78', link: BC + 'a1-a2-grammar/articles-the-or-no-article' },
    nouns: { label: 'plural, noun + noun e possessivo', ref: 'unidades 79 a 81', link: BC + 'a1-a2/possessive-s' },
    pronouns_determiners: { label: 'pronomes e determinantes', ref: 'unidades 82 a 91', link: BC + 'a1-a2-grammar/quantifiers-few-a-few-little-a-bit' },
    relative_clauses: { label: 'orações relativas', ref: 'unidades 92 a 97', link: BC + 'b1-b2/relative-clauses-defining-relative-clauses' },
    adjectives_adverbs: { label: 'adjetivos e advérbios', ref: 'unidades 98 a 104', link: BC + 'a1-a2/adjectives-ending-ed-ing' },
    comparatives: { label: 'comparativo e superlativo', ref: 'unidades 105 a 108', link: BC + 'b1-b2/modifying-comparatives' },
    word_order: { label: 'ordem das palavras', ref: 'unidades 109 a 112', link: null },
    connectors: { label: 'conectivos (although, unless, as, like...)', ref: 'unidades 113 a 120', link: BC + 'b1-b2/contrasting-ideas-although-despite-others' },
    prepositions: { label: 'preposições de tempo e lugar', ref: 'unidades 121 a 128', link: BC + 'a1-a2/prepositions-place' },
    dependent_prepositions: { label: 'regência (substantivo, adjetivo ou verbo + preposição)', ref: 'unidades 129 a 136', link: BC + 'b1-b2/verbs-prepositions' },
    phrasal_verbs: { label: 'phrasal verbs', ref: 'unidades 137 a 145', link: BC + 'b1-b2/phrasal-verbs' },
    spelling: { label: 'ortografia', ref: 'apêndice 6, p. 298', link: BC + 'b1-b2/capital-letters-apostrophes' }
  },
  FR: {
    adjectif: { label: 'adjetivo: gênero, número e posição', ref: 'chapitres 2 e 12, p. 12 e 54' },
    negation: { label: 'negação', ref: 'chapitres 3 e 34, p. 18 e 152' },
    articles: { label: 'substantivo e artigo', ref: 'chapitre 4, p. 22' },
    cest_il_est: { label: "c'est e il est", ref: 'chapitre 5, p. 32' },
    possessifs: { label: 'possessivos', ref: 'chapitre 6, p. 35' },
    demonstratifs: { label: 'demonstrativos', ref: 'chapitre 8, p. 40' },
    lieu: { label: 'preposições de lugar (à, en, dans, chez...)', ref: 'chapitres 10, 21 e 25, p. 44, 94 e 106' },
    indefinis: { label: 'indefinidos', ref: 'chapitre 15, p. 68' },
    present: { label: 'presente do indicativo', ref: 'chapitres 16 e 26, p. 74 e 108' },
    duree: { label: 'tempo e duração (depuis, pendant, il y a...)', ref: 'chapitres 17 e 41, p. 80 e 198' },
    adverbe: { label: 'advérbio', ref: 'chapitre 18, p. 84' },
    quantite: { label: 'partitivo e quantidade', ref: 'chapitre 19, p. 86' },
    pronom_en: { label: 'pronome en', ref: 'chapitre 20, p. 90' },
    comparatif: { label: 'comparativo e superlativo', ref: 'chapitre 22, p. 96' },
    pronom_y: { label: 'pronome y', ref: 'chapitre 24, p. 104' },
    pronominaux: { label: 'verbos pronominais', ref: 'chapitre 27, p. 120' },
    pronoms_complements: { label: 'pronomes complemento e tônicos', ref: 'chapitres 28 e 29, p. 124 e 132' },
    imperatif: { label: 'imperativo', ref: 'chapitre 30, p. 134' },
    relatifs: { label: 'pronomes relativos', ref: 'chapitre 32, p. 140' },
    interrogation: { label: 'interrogação', ref: 'chapitre 33, p. 148' },
    discours_indirect: { label: 'discurso indireto', ref: 'chapitres 35 e 45, p. 156 e 216' },
    gerondif: { label: 'gerúndio e particípio presente', ref: 'chapitre 36, p. 158' },
    prepositions_verbes: { label: 'regência: verbos com à e de', ref: 'chapitre 37, p. 160' },
    passe_compose: { label: 'passé composé e concordância do particípio', ref: 'chapitre 40, p. 174' },
    passif: { label: 'voz passiva', ref: 'chapitre 42, p. 204' },
    imparfait: { label: 'imparfait e passé composé', ref: 'chapitre 43, p. 206' },
    plus_que_parfait: { label: 'plus-que-parfait', ref: 'chapitre 44, p. 214' },
    futur: { label: 'futuro', ref: 'chapitres 39, 47 e 48, p. 166, 224 e 228' },
    conditionnel: { label: 'condicional', ref: 'chapitres 31 e 49, p. 136 e 230' },
    hypotheses: { label: 'hipóteses com si', ref: 'chapitre 50, p. 232' },
    subjonctif: { label: 'subjuntivo', ref: 'chapitre 51, p. 238' },
    connecteurs: { label: 'causa, consequência, finalidade e oposição', ref: 'chapitre 52, p. 250' }
  }
};

function topicKeys(code) {
  return Object.keys(TOPICS[code] || {});
}

// Lista para o prompt do corretor: "chave (descrição)".
function topicPromptList(code) {
  const t = TOPICS[code];
  if (!t) return '';
  return Object.keys(t).map(k => `${k} (${t[k].label})`).join('; ');
}

// Indicação de estudo pronta para a tela, ou null.
function studyFor(code, topic) {
  const t = TOPICS[code] && TOPICS[code][topic];
  if (!t) return null;
  return { topic, label: t.label, book: BOOKS[code], ref: t.ref, link: t.link || null };
}

module.exports = { BOOKS, TOPICS, topicKeys, topicPromptList, studyFor };
