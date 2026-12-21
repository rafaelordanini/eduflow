// Notícias e informações: classifica as notas do Itamaraty por tema do edital
// e agrupa por semana. Não chama IA.

const TEMAS = [
  { tema: 'América do Sul e Mercosul', palavras: ['mercosul', 'argentina', 'uruguai', 'paraguai', 'bolívia', 'bolivia', 'venezuela', 'colômbia', 'colombia', 'chile', 'peru', 'equador', 'guiana', 'suriname', 'unasul', 'celac', 'otca'] },
  { tema: 'Nações Unidas e multilateralismo', palavras: ['nações unidas', 'onu', 'conselho de segurança', 'assembleia geral', 'secretário-geral', 'unesco', 'oms', 'fao'] },
  { tema: 'BRICS, G20 e coalizões', palavras: ['brics', 'g20', 'g-20', 'ibas', 'g4', 'novo banco de desenvolvimento'] },
  { tema: 'Comércio e economia internacional', palavras: ['omc', 'comércio', 'comercial', 'tarifa', 'acordo de livre comércio', 'investimento', 'ocde', 'fmi', 'banco mundial'] },
  { tema: 'Meio ambiente e clima', palavras: ['clima', 'climática', 'cop', 'amazônia', 'amazonia', 'biodiversidade', 'desmatamento', 'florestas'] },
  { tema: 'Paz, segurança e conflitos', palavras: ['ataque', 'conflito', 'cessar-fogo', 'guerra', 'violência', 'terroris', 'nuclear', 'desarmamento', 'paz'] },
  { tema: 'Direitos humanos', palavras: ['direitos humanos', 'refugiad', 'migrant', 'racismo', 'gênero', 'indígena'] },
  { tema: 'Oriente Médio', palavras: ['israel', 'palestin', 'gaza', 'irã', 'ira ', 'síria', 'siria', 'líbano', 'libano', 'iêmen', 'iemen', 'arábia saudita'] },
  { tema: 'África', palavras: ['áfrica', 'africa', 'angola', 'moçambique', 'mocambique', 'nigéria', 'sudão', 'sudao', 'etiópia', 'egito', 'cplp'] },
  { tema: 'Europa e Rússia', palavras: ['ucrânia', 'ucrania', 'rússia', 'russia', 'união europeia', 'portugal', 'frança', 'alemanha', 'reino unido', 'otan'] },
  { tema: 'Estados Unidos e América do Norte', palavras: ['estados unidos', 'eua', 'canadá', 'canada', 'méxico', 'mexico', 'washington'] },
  { tema: 'Ásia e Pacífico', palavras: ['china', 'índia', 'india', 'japão', 'japao', 'coreia', 'indonésia', 'indonesia', 'asean', 'vietnã'] },
  { tema: 'Assistência consular', palavras: ['brasileiros no exterior', 'consular', 'repatriação', 'repatriacao', 'consulado'] },
];

function normaliza(texto) {
  return ' ' + String(texto || '').toLowerCase() + ' ';
}

// Devolve os temas do edital que a nota toca, do mais citado ao menos citado.
function temasDaNota(nota) {
  const texto = normaliza(`${nota.titulo || ''} ${nota.titulo || ''} ${nota.texto || ''}`);
  return TEMAS
    .map(t => ({ tema: t.tema, hits: t.palavras.reduce((n, p) => n + (texto.includes(p) ? 1 : 0), 0) }))
    .filter(t => t.hits > 0)
    .sort((a, b) => b.hits - a.hits)
    .map(t => t.tema);
}

// Segunda-feira da semana de uma data AAAA-MM-DD.
function inicioDaSemana(dataIso) {
  const d = new Date(`${String(dataIso).slice(0, 10)}T12:00:00Z`);
  const dia = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() - (dia - 1));
  return d.toISOString().slice(0, 10);
}

function agrupaPorSemana(notas) {
  const grupos = new Map();
  for (const nota of notas || []) {
    const semana = inicioDaSemana(nota.data);
    if (!grupos.has(semana)) grupos.set(semana, []);
    grupos.get(semana).push(nota);
  }
  return [...grupos.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([semana, itens]) => ({ semana, notas: itens.sort((a, b) => (a.data < b.data ? 1 : -1)) }));
}

// Resumo curto tirado do próprio texto da nota: as primeiras frases, até ~280 caracteres.
function resumoCurto(texto, limite = 280) {
  const limpo = String(texto || '').replace(/\s+/g, ' ').trim();
  if (limpo.length <= limite) return limpo;
  const frases = limpo.match(/[^.!?]+[.!?]+/g) || [limpo];
  let resumo = '';
  for (const frase of frases) {
    if ((resumo + frase).length > limite) break;
    resumo += frase;
  }
  return (resumo || limpo.slice(0, limite)).trim() + (resumo ? '' : '…');
}

module.exports = { TEMAS, temasDaNota, inicioDaSemana, agrupaPorSemana, resumoCurto };
