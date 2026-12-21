const progressHandler = require('../../lib/endpoints/progress');
const performanceHandler = require('../../lib/endpoints/performance');
const atualidadesHandler = require('../../lib/endpoints/atualidades');

/** Consolidates lesson progress and performance reports into one Vercel function. */
module.exports = function activityHandler(req, res) {
  const resource = req.query && req.query.resource;
  if (resource === 'progress') return progressHandler(req, res);
  if (resource === 'performance') return performanceHandler(req, res);
  if (resource === 'atualidades') return atualidadesHandler(req, res);
  return res.status(400).json({ error: 'Informe resource=progress, performance ou atualidades.' });
};
