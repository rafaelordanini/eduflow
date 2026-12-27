const progressHandler = require('../../lib/endpoints/progress');
const performanceHandler = require('../../lib/endpoints/performance');
const readingsHandler = require('../../lib/endpoints/readings');
const editalHandler = require('../../lib/endpoints/edital');
const newsHandler = require('../../lib/endpoints/news');

/** Consolidates lesson progress, performance reports, readings, the edital checklist and the weekly news into one Vercel function. */
module.exports = function activityHandler(req, res) {
  const resource = req.query && req.query.resource;
  if (resource === 'progress') return progressHandler(req, res);
  if (resource === 'performance') return performanceHandler(req, res);
  if (resource === 'readings') return readingsHandler(req, res);
  if (resource === 'edital') return editalHandler(req, res);
  if (resource === 'news') return newsHandler(req, res);
  return res.status(400).json({ error: 'Informe resource=progress, resource=performance, resource=readings, resource=edital ou resource=news.' });
};
