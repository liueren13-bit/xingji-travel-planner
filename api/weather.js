'use strict';

const { amap, fail, getParams, handleError, json } = require('../lib/amap');

const cache = new Map();
const geocodeCache = new Map();
const openMeteoCities = new Map([
  ['杭州', [30.2741, 120.1551]], ['上海', [31.2304, 121.4737]],
  ['北京', [39.9042, 116.4074]], ['成都', [30.5728, 104.0668]]
]);
const weatherLabels = new Map([
  [0, '晴'], [1, '大部晴朗'], [2, '多云'], [3, '阴'], [45, '雾'], [48, '雾凇'],
  [51, '毛毛雨'], [53, '毛毛雨'], [55, '毛毛雨'], [56, '冻毛毛雨'], [57, '冻毛毛雨'],
  [61, '小雨'], [63, '中雨'], [65, '大雨'], [66, '冻雨'], [67, '冻雨'],
  [71, '小雪'], [73, '中雪'], [75, '大雪'], [77, '雪粒'], [80, '阵雨'], [81, '阵雨'], [82, '强阵雨'],
  [85, '阵雪'], [86, '强阵雪'], [95, '雷雨'], [96, '雷雨伴冰雹'], [99, '强雷雨伴冰雹']
]);

function openMeteoWeatherLabel(code) {
  return weatherLabels.get(Number(code)) || '天气情况未知';
}

function validNumber(value) {
  return value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
}

function openMeteoWindDirection(degrees) {
  const directions = ['北风', '东北风', '东风', '东南风', '南风', '西南风', '西风', '西北风'];
  const value = Number(degrees);
  return Number.isFinite(value) ? directions[Math.round(value / 45) % 8] : '';
}

function cachedJson(res, body) {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=3600');
  res.end(JSON.stringify(body));
}

async function geocodeOpenMeteoCity(city) {
  const key = city.trim().replace(/\s+/g, ' ').toLocaleLowerCase('zh-CN');
  const cached = geocodeCache.get(key);
  if (cached && Date.now() - cached.cachedAt < 24 * 60 * 60 * 1000) return cached.location;

  const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
  url.search = new URLSearchParams({ name: city, count: '3', language: 'zh', countryCode: 'CN' }).toString();
  const response = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error('Weather geocoding provider returned HTTP ' + response.status);
  const payload = await response.json();
  const candidates = Array.isArray(payload.results) ? payload.results : [];
  const result = candidates.find(item => String(item.country_code || '').toUpperCase() === 'CN') || null;
  if (!result) return null;

  const location = { latitude: Number(result.latitude), longitude: Number(result.longitude) };
  if (!Number.isFinite(location.latitude) || !Number.isFinite(location.longitude)) return null;
  geocodeCache.set(key, { location, cachedAt: Date.now() });
  if (geocodeCache.size > 250) geocodeCache.delete(geocodeCache.keys().next().value);
  return location;
}

async function openMeteoWeather(latitude, longitude, res) {
  // Round to city-level precision so requests can be safely shared and cached.
  const lat = Number(latitude).toFixed(3);
  const lon = Number(longitude).toFixed(3);
  const cacheKey = `${lat},${lon}`;
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.cachedAt < 15 * 60 * 1000) return cachedJson(res, cached.body);

  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude: lat,
    longitude: lon,
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,wind_direction_10m',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max',
    timezone: 'Asia/Shanghai',
    forecast_days: '16'
  }).toString();
  const response = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
  if (!response.ok) return fail(res, 502, 'weather_provider_unavailable', '天气服务暂时不可用，请稍后重试。');
  const payload = await response.json();
  if (!payload.current || !payload.daily || !Array.isArray(payload.daily.time)) {
    return fail(res, 502, 'weather_provider_invalid_response', '天气服务返回的数据暂时无法使用。');
  }

  const fetchedAt = new Date().toISOString();
  const current = payload.current;
  const daily = payload.daily;
  const body = {
    source: 'open-meteo',
    attribution: 'Weather data by Open-Meteo.com, licensed under CC BY 4.0; location data based on GeoNames',
    fetchedAt,
    reportTime: current.time || null,
    live: {
      weather: openMeteoWeatherLabel(current.weather_code),
      temperatureC: validNumber(current.temperature_2m) ? Number(current.temperature_2m) : null,
      apparentTemperatureC: validNumber(current.apparent_temperature) ? Number(current.apparent_temperature) : null,
      windDirection: openMeteoWindDirection(current.wind_direction_10m),
      windSpeedKmh: validNumber(current.wind_speed_10m) ? Number(current.wind_speed_10m) : null,
      humidity: validNumber(current.relative_humidity_2m) ? Number(current.relative_humidity_2m) : null,
      precipitationMm: validNumber(current.precipitation) ? Number(current.precipitation) : null
    },
    forecasts: [{ casts: daily.time.map((date, index) => ({
      date,
      dayweather: openMeteoWeatherLabel(daily.weather_code?.[index]),
      nighttemp: validNumber(daily.temperature_2m_min?.[index]) ? String(Math.round(daily.temperature_2m_min[index])) : '--',
      daytemp: validNumber(daily.temperature_2m_max?.[index]) ? String(Math.round(daily.temperature_2m_max[index])) : '--',
      daywind: validNumber(daily.wind_speed_10m_max?.[index]) ? `最大风速 ${Math.round(daily.wind_speed_10m_max[index])} km/h` : '',
      daypower: validNumber(daily.precipitation_probability_max?.[index]) ? `降水概率 ${Math.round(daily.precipitation_probability_max[index])}%` : ''
    })) }]
  };
  cache.set(cacheKey, { body, cachedAt: Date.now() });
  return cachedJson(res, body);
}

module.exports = async function weather(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return fail(res, 405, 'method_not_allowed', 'Only GET is supported.');
  }
  const city = getParams(req).get('adcode') || '';
  const params = getParams(req);
  const demoCity = (params.get('city') || '').trim().slice(0, 60);
  if (demoCity) {
    if (demoCity.length < 2) return fail(res, 400, 'invalid_city', '请提供至少两个字符的中国城市或地区名称。');
    try {
      const coordinates = openMeteoCities.get(demoCity) || await geocodeOpenMeteoCity(demoCity);
      if (!coordinates) return fail(res, 404, 'location_not_found', '暂未找到这个中国城市或地区的天气位置，请尝试输入城市名。');
      return await openMeteoWeather(coordinates[0] ?? coordinates.latitude, coordinates[1] ?? coordinates.longitude, res);
    }
    catch { return fail(res, 502, 'weather_provider_unavailable', '天气服务暂时不可用，请稍后重试。'); }
  }
  if (!/^\d{6}$/.test(city)) return fail(res, 400, 'invalid_adcode', '请提供六位行政区划 adcode，或中国城市名称。');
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
