'use strict';

const { amap, fail, getParams, handleError, json, textParam } = require('../lib/amap');

module.exports = async function places(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return fail(res, 405, 'method_not_allowed', 'Only GET is supported.');
  }
  const params = getParams(req);
  const city = textParam(params, 'city', 60);
  const keyword = textParam(params, 'keyword', 40, '景点');
  const limit = Math.max(1, Math.min(25, Number(params.get('limit')) || 20));
  if (!city) return fail(res, 400, 'missing_city', '请提供 city 参数。');

  try {
    let data;
    let apiVersion = 'v5';
    try {
      data = await amap('/v5/place/text', {
        keywords: keyword,
        region: city,
        city_limit: 'true',
        show_fields: 'business,navi',
        page_size: limit,
        page_num: 1
      });
    } catch (_) {
      apiVersion = 'v3';
      data = await amap('/v3/place/text', {
        keywords: keyword,
        city,
        citylimit: 'true',
        extensions: 'all',
        offset: limit,
        page: 1
      });
    }
    const pois = (data.pois || []).map(poi => {
      const coordinates = String(poi.location || '').split(',').map(Number);
      const business = poi.business || poi.biz_ext || {};
      return {
        id: poi.id || null,
        name: poi.name || '',
        type: poi.type || '',
        typecode: poi.typecode || null,
        address: poi.address || '',
        location: coordinates.length === 2 && coordinates.every(Number.isFinite) ? { lng: coordinates[0], lat: coordinates[1] } : null,
        city: poi.cityname || city,
        district: poi.adname || '',
        rating: business.rating || poi.rating || null,
        openingHoursWeek: business.opentime_week || poi.opentime_week || null,
        openingHoursToday: business.opentime_today || poi.opentime_today || null,
        poiCostReference: business.cost ? Number(business.cost) : poi.cost ? Number(poi.cost) : null
      };
    }).filter(poi => poi.location);
    return json(res, 200, { source: 'amap', apiVersion, fetchedAt: new Date().toISOString(), city, count: pois.length, pois });
  } catch (error) {
    return handleError(res, error);
  }
};
