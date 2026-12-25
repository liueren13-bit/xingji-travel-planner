'use strict';

const AMAP_ORIGIN = 'https://restapi.amap.com';

function json(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function getParams(req) {
  return new URL(req.url, 'http://localhost').searchParams;
}

function textParam(params, name, maxLength, fallback) {
  const value = (params.get(name) || fallback || '').trim();
  return value.length <= maxLength ? value : value.slice(0, maxLength);
}

function fail(res, status, code, message) {
  json(res, status, { error: { code: code, message: message } });
}

async function amap(path, query) {
  const key = process.env.AMAP_WEB_SERVICE_KEY;
  if (!key) {
    const error = new Error('AMAP_WEB_SERVICE_KEY is not configured');
    error.code = 'provider_not_configured';
    throw error;
  }
  const url = new URL(path, AMAP_ORIGIN);
  for (const [name, value] of Object.entries(query || {})) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(name, String(value));
  }
  url.searchParams.set('key', key);
  url.searchParams.set('output', 'JSON');

  const response = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error('Map provider returned HTTP ' + response.status);
  const payload = await response.json();
  if (payload.status !== '1') {
    const error = new Error('Map provider rejected the request: ' + String(payload.info || 'unknown error'));
    error.code = 'provider_request_failed';
    throw error;
  }
  return payload;
}

function handleError(res, error) {
  if (error && error.code === 'provider_not_configured') {
    return fail(res, 503, error.code, '真实地图服务尚未配置；请在 Vercel 环境变量中设置 AMAP_WEB_SERVICE_KEY。');
  }
  const code = error && error.code === 'provider_request_failed' ? error.code : 'provider_unavailable';
  return fail(res, 502, code, '地图服务暂时不可用，请稍后重试。');
}

function validCoordinate(value) {
  const parts = String(value || '').split(',').map(Number);
  return parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1]) &&
    parts[0] >= -180 && parts[0] <= 180 && parts[1] >= -90 && parts[1] <= 90;
}

function haversineMeters(a, b) {
  const rad = value => value * Math.PI / 180;
  const [lon1, lat1] = a.split(',').map(Number);
  const [lon2, lat2] = b.split(',').map(Number);
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

module.exports = { amap, fail, getParams, handleError, haversineMeters, json, textParam, validCoordinate };
