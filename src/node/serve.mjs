// `because page.html`: serves a folder of web pages, and every script in them goes through the rewriter on the way.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripTypeScriptTypes } from 'node:module';
import { instrument } from '../instrument.js';

const TYPES = { '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.ts': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.txt': 'text/plain; charset=utf-8', '.csv': 'text/csv; charset=utf-8' };
const page = fileURLToPath(new URL('../../docs/page.js', import.meta.url));
const json = s => JSON.stringify(s).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

export function serve(root, { port = 0, host = '127.0.0.1', deps = false } = {}) {
  root = fs.realpathSync(root);
  let next = 1 << 20; // modules get their places here, scripts in the page itself; the two must not meet
  const modules = new Map(); // file -> { mtime, code }

  function module(file, url) {
    const { mtimeMs } = fs.statSync(file);
    const old = modules.get(file);
    if (old && old.mtimeMs === mtimeMs) return old.code;
    let src = fs.readFileSync(file, 'utf8');
    if (file.endsWith('.ts')) src = stripTypeScriptTypes(src);
    const base = next;
    const sites = []; sites.length = base;
    let code;
    try {
      const body = instrument(src, { sites, file: { id: base, name: url, url }, sourceType: 'module' });
      next = sites.length;
      code = `__because.adopt(${base},${json(src)},${json(url)},${json(url)});${body}`;
    } catch (e) { code = `console.warn(${json(`because: could not follow ${url}: ${e.message}`)});${src}`; }
    modules.set(file, { mtimeMs, code });
    return code;
  }

  function html(text, url) {
    const blank = t => t.replace(/[^\n]/g, ' ');
    let out = '', at = 0;
    const re = /(<script\b((?:[^>"']|"[^"]*"|'[^']*')*)>)([^]*?)<\/script\s*>/gi;
    for (let m; (m = re.exec(text));) {
      const attrs = m[2], type = (/\btype\s*=\s*["']?([^"'\s>]*)/i.exec(attrs) || [, ''])[1].toLowerCase(); // eslint-disable-line no-sparse-arrays
      if (/\bsrc\s*=/i.test(attrs) || !m[3].trim() || (type && !/^(module|text\/javascript|application\/javascript)$/.test(type))) continue;
      const from = m.index + m[1].length, to = from + m[3].length;
      const src = blank(text.slice(0, from)) + m[3] + blank(text.slice(to)); // positions stay those of the page
      out += text.slice(at, from);
      if (type === 'module') {
        const base = next, sites = []; sites.length = base;
        try { const body = instrument(src, { sites, file: { id: base, name: url, url }, sourceType: 'module' }); next = sites.length; out += `__because.adopt(${base},${json(src)},${json(url)},${json(url + '#' + base)});${body.replace(/<\/script/gi, '<\\/script')}`; } catch { out += m[3]; }
      } else out += `__because.classic(${json(src)},${json(url)},${json(text)})`;
      at = to;
    }
    out += text.slice(at);
    const tag = '<script src="/__because/page.js"></script>';
    const head = /<head\b[^>]*>/i.exec(out) || /<html\b[^>]*>/i.exec(out) || /<!doctype[^>]*>/i.exec(out);
    return head ? out.slice(0, head.index + head[0].length) + tag + out.slice(head.index + head[0].length) : tag + out;
  }

  const server = http.createServer((q, r) => {
    const send = (code, type, body) => { r.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' }); r.end(body); };
    // only for this computer, also when some other site's name has been pointed at it
    if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(q.headers.host || '')) return send(403, 'text/plain', 'only as localhost');
    let url;
    try { url = decodeURIComponent(new URL(q.url, 'http://x').pathname); } catch { return send(400, 'text/plain', 'bad address'); }
    if (url === '/__because/page.js') return send(200, TYPES['.js'], fs.readFileSync(page));
    let file = path.join(root, url);
    try {
      if (fs.statSync(file).isDirectory()) { if (!url.endsWith('/')) { r.writeHead(302, { location: url + '/' }); return r.end(); } file = path.join(file, 'index.html'); }
      file = fs.realpathSync(file);
      // nothing outside the folder, not even through a link
      if (file !== root && !file.startsWith(root + path.sep)) return send(403, 'text/plain', 'outside the folder');
      const ext = path.extname(file).toLowerCase(), type = TYPES[ext] || 'application/octet-stream';
      if (ext === '.html' || ext === '.htm') return send(200, type, html(fs.readFileSync(file, 'utf8'), url.endsWith('/') ? url + 'index.html' : url));
      if ((ext === '.js' || ext === '.mjs' || ext === '.ts') && q.headers['sec-fetch-dest'] === 'script' && (deps || !file.includes(`${path.sep}node_modules${path.sep}`))) {
        if (q.headers['sec-fetch-mode'] === 'cors' || ext !== '.js') return send(200, type, module(file, url));
        return send(200, type, `__because.classic(${json(fs.readFileSync(file, 'utf8'))},${json(url)})`);
      }
      return send(200, type, fs.readFileSync(file));
    } catch (e) { return send(e.code === 'ENOENT' ? 404 : 500, 'text/plain', e.code === 'ENOENT' ? `not found: ${url}` : String(e)); }
  });
  return new Promise((yes, no) => { server.once('error', no); server.listen(port, host, () => yes({ server, port: server.address().port })); });
}
