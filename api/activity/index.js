const progressHandler = require('../../lib/endpoints/progress');
const performanceHandler = require('../../lib/endpoints/performance');
const readingsHandler = require('../../lib/endpoints/readings');
const editalHandler = require('../../lib/endpoints/edital');

/** Consolidates lesson progress, performance reports, readings and the edital checklist into one Vercel function. */
module.exports = function activityHandler(req, res) {
  const resource = req.query && req.query.resource;
  if (resource === 'progress') return progressHandler(req, res);
  if (resource === 'performance') return performanceHandler(req, res);
  if (resource === 'readings') return readingsHandler(req, res);
  if (resource === 'edital') return editalHandler(req, res);
  return res.status(400).json({ error: 'Informe resource=progress, resource=performance, resource=readings ou resource=edital.' });
};
