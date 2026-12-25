'use strict';

const { amap, fail, getParams, handleError, json, validCoordinate } = require('../lib/amap');

function amountOrNull(value) {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}

module.exports = async function route(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return fail(res, 405, 'method_not_allowed', 'Only GET is supported.');
  }
  const params = getParams(req);
  const origin = params.get('origin') || '';
  const destination = params.get('destination') || '';
  const mode = params.get('mode') || 'walk';
  const city = params.get('city') || '';
  if (!validCoordinate(origin) || !validCoordinate(destination)) return fail(res, 400, 'invalid_coordinates', 'origin 和 destination 必须是经度,纬度。');
  if (!['walk', 'drive', 'transit'].includes(mode)) return fail(res, 400, 'invalid_mode', 'mode 仅支持 walk、drive 或 transit。');
  if (mode === 'transit' && !city) return fail(res, 400, 'missing_city', '公交规划需要 city 参数。');

  const endpoint = mode === 'walk' ? '/v3/direction/walking' : mode === 'drive' ? '/v3/direction/driving' : '/v3/direction/transit/integrated';
  const query = { origin, destination };
  if (mode === 'transit') Object.assign(query, { city, extensions: 'all', strategy: 0 });
  if (mode === 'drive') query.extensions = 'all';
  try {
    const data = await amap(endpoint, query);
    let routeData;
    if (mode === 'transit') {
      const best = (data.route && data.route.transits && data.route.transits[0]) || null;
      routeData = best ? {
        distanceMeters: Number(best.distance) || null,
        durationSeconds: Number(best.duration) || null,
        fare: amountOrNull(best.cost),
        walkingMeters: Number(best.walking_distance) || null,
        polyline: (best.segments || []).flatMap(segment => {
          const walking = segment.walking && segment.walking.steps ? segment.walking.steps.map(step => step.polyline || '') : [];
          const buses = segment.bus && segment.bus.buslines ? segment.bus.buslines.map(line => line.polyline || '') : [];
          return walking.concat(buses);
        }).flatMap(line => String(line).split(';')).filter(Boolean),
        summary: (best.segments || []).map(segment => {
          const bus = segment.bus && segment.bus.buslines && segment.bus.buslines[0];
          return bus ? bus.name : (segment.entrance && segment.entrance.name) || (segment.exit && segment.exit.name) || '步行接驳';
        })
      } : null;
    } else {
      const best = (data.route && data.route.paths && data.route.paths[0]) || null;
      routeData = best ? {
        distanceMeters: Number(best.distance) || null,
        durationSeconds: Number(best.duration) || null,
        toll: amountOrNull(best.tolls),
        taxiFare: amountOrNull(data.route.taxi_cost),
        polyline: (best.steps || []).flatMap(step => String(step.polyline || '').split(';')).filter(Boolean)
      } : null;
    }
    return json(res, 200, { source: 'amap', fetchedAt: new Date().toISOString(), mode, route: routeData });
  } catch (error) {
    return handleError(res, error);
  }
};
