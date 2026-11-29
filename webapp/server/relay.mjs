// Stateless local relay for the Stips+ web client. It forwards the exact requests the Android app makes
// (same host, Referer, User-Agent and cookies) and keeps nothing: no logs, no cache, no session store.
// Run `npm run build && npm start` and open http://localhost:4173. Use it locally or self-host it; a public
// shared relay would put a server in the middle and share one IP address, which this project does not do.

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = 'https://stips.co.il';
const REFERER = `${SITE}/`;
const USER_AGENT =
  'StipsPlus/0.1 (Web; unofficial; +https://github.com/EyalShimshi/stips-plus)';
const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const PORT = Number(process.env.PORT || 4173);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

/** Cookies from stips.co.il sometimes carry Domain/Secure; on localhost the browser would drop them. */
function localCookie(cookie) {
  return cookie
    .split(/;(?=\s)/)
    .filter((part) => !/^\s*(domain|secure|samesite)\s*=/i.test(part))
    .join(';');
}

function safePath(urlPath) {
  const decoded = decodeURIComponent(urlPath);
  if (decoded.includes('\0') || decoded.split('/').includes('..')) return null;
  return path.join(DIST, decoded);
}

async function serveStatic(req, res, urlPath) {
  let file = safePath(urlPath === '/' ? '/index.html' : urlPath);
  if (!file) {
    res.writeHead(400).end('Bad path');
    return;
  }
  try {
    const stat = await fs.stat(file);
    if (stat.isDirectory()) file = path.join(file, 'index.html');
    const body = await fs.readFile(file);
    res.writeHead(200, {
      'content-type': MIME[path.extname(file)] || 'application/octet-stream',
      'cache-control': path.extname(file) === '.html' ? 'no-cache' : 'public, max-age=3600',
    });
    res.end(body);
  } catch {
    // Unknown paths are client routes.
    try {
      const body = await fs.readFile(path.join(DIST, 'index.html'));
      res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-cache' });
      res.end(body);
    } catch {
      res.writeHead(404).end('Build the app first: npm run build');
    }
  }
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return chunks.length ? Buffer.concat(chunks) : undefined;
}

async function relay(req, res, url) {
  const target = url.pathname.replace(/^\/stips/, '') + url.search;
  if (!target.startsWith('/') || target.startsWith('//')) {
    res.writeHead(400).end('Bad target');
    return;
  }
  const headers = new Headers();
  for (const name of ['accept', 'content-type', 'cookie', 'cache-control']) {
    const value = req.headers[name];
    if (value) headers.set(name, Array.isArray(value) ? value.join(', ') : value);
  }
  headers.set('referer', REFERER);
  headers.set('user-agent', USER_AGENT);

  let upstream;
  try {
    upstream = await fetch(`${SITE}${target}`, {
      method: req.method,
      headers,
      body: req.method === 'GET' || req.method === 'HEAD' ? undefined : await readBody(req),
      redirect: 'manual',
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' }).end('Stips could not be reached');
    return;
  }

  const outHeaders = {};
  for (const [name, value] of upstream.headers) {
    if (!['content-length', 'transfer-encoding', 'connection', 'content-encoding'].includes(name)) {
      outHeaders[name] = value;
    }
  }
  const cookies = upstream.headers.getSetCookie?.() || [];
  if (cookies.length) outHeaders['set-cookie'] = cookies.map(localCookie);
  res.writeHead(upstream.status, outHeaders);
  res.end(Buffer.from(await upstream.arrayBuffer()));
}

http
  .createServer((req, res) => {
    const url = new URL(req.url || '/', `http://localhost:${PORT}`);
    if (url.pathname.startsWith('/stips/')) {
      void relay(req, res, url);
    } else {
      void serveStatic(req, res, url.pathname);
    }
  })
  .listen(PORT, () => {
    console.log(`Stips+ web at http://localhost:${PORT} (relay: /stips/* -> ${SITE}/*)`);
  });
