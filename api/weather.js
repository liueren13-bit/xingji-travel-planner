'use strict';

const { amap, fail, getParams, handleError, json } = require('../lib/amap');

module.exports = async function weather(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return fail(res, 405, 'method_not_allowed', 'Only GET is supported.');
  }
  const city = getParams(req).get('adcode') || '';
  if (!/^\d{6}$/.test(city)) return fail(res, 400, 'invalid_adcode', '请提供六位行政区划 adcode。');
  try {
    const data = await amap('/v3/weather/weatherInfo', { city, extensions: 'all' });
    const live = (data.lives || [])[0] || null;
    return json(res, 200, {
      source: 'amap',
      fetchedAt: new Date().toISOString(),
      reportTime: live && live.reporttime ? live.reporttime : null,
      live: live ? {
        city: live.city,
        weather: live.weather,
        temperatureC: Number(live.temperature),
        windDirection: live.winddirection,
        windPower: live.windpower,
        humidity: Number(live.humidity)
      } : null,
      forecasts: data.forecasts || []
    });
  } catch (error) {
    return handleError(res, error);
  }
};
