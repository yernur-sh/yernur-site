// Tiny static server for dist/ (local preview only). node:http and friends only.
// Run: npm run serve   (PORT=8080 by default)
// Like the .htaccess on the host, "/" redirects to the default language /en/ (dist/index.html itself stays
// reachable as /index.html and refreshes to en/ when a host ignores the redirect).
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { DEFAULT_LANG } from './lib/render.mjs';

const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || '127.0.0.1';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

async function sendFile(res, file, status = 200) {
  const body = await readFile(file);
  res.writeHead(status, {
    'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream',
    'Content-Length': body.length,
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

async function notFound(res) {
  try {
    await sendFile(res, path.join(DIST, '404.html'), 404);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Not Found');
  }
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' });
      return res.end();
    }
    const { pathname } = new URL(req.url, 'http://localhost');
    if (pathname === '/') {
      res.writeHead(302, { Location: `/${DEFAULT_LANG}/` });
      return res.end();
    }
    let decoded;
    try {
      decoded = decodeURIComponent(pathname);
    } catch {
      return notFound(res);
    }
    const file = path.join(DIST, path.normalize(decoded));
    if (file !== DIST && !file.startsWith(DIST + path.sep)) return notFound(res); // path traversal guard
    if (path.basename(file).startsWith('.')) return notFound(res); // hide .htaccess etc.

    let info;
    try {
      info = await stat(file);
    } catch {
      return notFound(res);
    }
    if (info.isDirectory()) {
      if (!pathname.endsWith('/')) {
        res.writeHead(301, { Location: pathname + '/' });
        return res.end();
      }
      return await sendFile(res, path.join(file, 'index.html')).catch(() => notFound(res));
    }
    return await sendFile(res, file);
  } catch (err) {
    console.error(err);
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('500 Internal Server Error');
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Serving ${DIST} at http://${HOST}:${PORT}/  (Ctrl+C to stop)`);
});
