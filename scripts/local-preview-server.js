'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const port = Number(process.env.PORT || 4173);
const contentTypes = { '.html': 'text/html; charset=utf-8', '.json': 'application/json; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json; charset=utf-8' };
const api = {
  '/api/amap-proxy': require('../api/amap-proxy'),
  '/api/config': require('../api/config'),
  '/api/health': require('../api/health'),
  '/api/hotels': require('../api/hotels'),
  '/api/places': require('../api/places'),
  '/api/plan': require('../api/plan'),
  '/api/route': require('../api/route'),
  '/api/weather': require('../api/weather')
};

http.createServer((req, res) => {
  const parsed = new URL(req.url, `http://${req.headers.host}`);
  let pathname = decodeURIComponent(parsed.pathname);
  if (pathname.startsWith('/_AMapService/')) {
    const proxiedPath = pathname.slice('/_AMapService/'.length);
    req.url = '/api/amap-proxy?path=' + encodeURIComponent(proxiedPath) + '&' + parsed.searchParams.toString();
    pathname = '/api/amap-proxy';
  }
  if (api[pathname]) {
    api[pathname](req, res);
    return;
  }
  const requested = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = path.resolve(root, requested);
  if (!file.startsWith(root + path.sep) && file !== path.join(root, 'index.html')) {
    res.writeHead(403).end('Forbidden');
    return;
  }
  fs.readFile(file, (error, data) => {
    if (error) {
      res.writeHead(error.code === 'ENOENT' ? 404 : 500).end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': contentTypes[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  });
}).listen(port, '127.0.0.1', () => process.stdout.write(`行迹开发预览: http://127.0.0.1:${port}\n`));
