'use strict';

const { fail, getParams, json } = require('../lib/amap');

module.exports = async function amapProxy(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return fail(res, 405, 'method_not_allowed', 'Only GET is supported.');
  }
  const securityCode = process.env.AMAP_SECURITY_JS_CODE;
  if (!securityCode) return fail(res, 503, 'provider_not_configured', '地图安全代理尚未配置。');
  const params = getParams(req);
  const path = params.get('path') || '';
  if (!/^\/?v\d+\/[a-zA-Z0-9/_-]+$/.test(path)) return fail(res, 400, 'invalid_proxy_path', 'Unsupported map service path.');

  const upstreamPath = '/' + path.replace(/^\/+/, '');
  const upstream = new URL(upstreamPath, 'https://restapi.amap.com');
  for (const [name, value] of params.entries()) {
    if (name !== 'path' && name !== 'jscode') upstream.searchParams.append(name, value);
  }
  upstream.searchParams.set('jscode', securityCode);
  try {
    const response = await fetch(upstream, {
      method: req.method,
      headers: { Accept: req.headers.accept || 'application/json' },
      signal: AbortSignal.timeout(10000)
    });
    res.statusCode = response.status;
    res.setHeader('Content-Type', response.headers.get('content-type') || 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(await response.text());
  } catch (_) {
    return json(res, 502, { error: { code: 'provider_unavailable', message: '地图代理暂时不可用。' } });
  }
};
