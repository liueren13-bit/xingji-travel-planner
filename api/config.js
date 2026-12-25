'use strict';

const { json } = require('../lib/amap');

module.exports = function config(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return json(res, 405, { error: { code: 'method_not_allowed', message: 'Only GET is supported.' } });
  }
  const mapEnabled = Boolean(process.env.AMAP_JS_API_KEY && process.env.AMAP_SECURITY_JS_CODE);
  return json(res, 200, {
    providers: { amapMap: mapEnabled },
    amapMapKey: mapEnabled ? process.env.AMAP_JS_API_KEY : null,
    serviceHost: mapEnabled ? '/_AMapService' : null
  });
};
