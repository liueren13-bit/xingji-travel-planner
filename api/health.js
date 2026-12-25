'use strict';

const { json } = require('../lib/amap');

module.exports = function health(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return json(res, 405, { error: { code: 'method_not_allowed', message: 'Only GET is supported.' } });
  }
  return json(res, 200, {
    providers: {
      amapPlaces: Boolean(process.env.AMAP_WEB_SERVICE_KEY),
      amapWeather: Boolean(process.env.AMAP_WEB_SERVICE_KEY),
      amapRoutes: Boolean(process.env.AMAP_WEB_SERVICE_KEY),
      hotelPois: Boolean(process.env.AMAP_WEB_SERVICE_KEY),
      hotelInventory: false,
      amapMap: Boolean(process.env.AMAP_JS_API_KEY && process.env.AMAP_SECURITY_JS_CODE),
      hotels: false
    }
  });
};
