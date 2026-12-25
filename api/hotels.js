'use strict';

const { amap, fail, getParams, handleError, json, textParam, validCoordinate } = require('../lib/amap');

module.exports = async function hotels(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return fail(res, 405, 'method_not_allowed', 'Only GET is supported.');
  }

  const params = getParams(req);
  const city = textParam(params, 'city', 60);
  const location = params.get('location') || '';
  const keyword = textParam(params, 'keyword', 80, '酒店');
  const radius = Math.max(500, Math.min(5000, Number(params.get('radius')) || 3000));
  if (!city) return fail(res, 400, 'missing_city', '请提供 city 参数。');
  if (!validCoordinate(location)) return fail(res, 400, 'invalid_coordinates', 'location 必须是经度,纬度。');
  if (!keyword) return fail(res, 400, 'missing_keyword', '请提供酒店搜索关键词。');

  try {
    const data = await amap('/v3/place/around', {
      location,
      keywords: keyword,
      radius,
      sortrule: 'distance',
      extensions: 'all',
      offset: 20,
      page: 1
    });
    const results = (data.pois || []).map(poi => {
      const coordinates = String(poi.location || '').split(',').map(Number);
      if (coordinates.length !== 2 || !coordinates.every(Number.isFinite)) return null;
      return {
        id: poi.id || poi.name + poi.location,
        name: poi.name || '',
        address: poi.address || poi.adname || '地址待补充',
        location: { lng: coordinates[0], lat: coordinates[1] },
        distanceMeters: Number.isFinite(Number(poi.distance)) ? Number(poi.distance) : null,
        rating: poi.biz_ext && poi.biz_ext.rating ? poi.biz_ext.rating : null,
        source: 'amap_poi',
        nightlyPrice: null,
        availability: null
      };
    }).filter(Boolean);

    return json(res, 200, {
      source: 'amap_poi',
      fetchedAt: new Date().toISOString(),
      city,
      center: location,
      radiusMeters: radius,
      count: results.length,
      hotelInventoryConnected: false,
      hotels: results
    });
  } catch (error) {
    return handleError(res, error);
  }
};
