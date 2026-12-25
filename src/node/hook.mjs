// Runs a Node program through the rewriter. `node --import because/register app.js`, or use bin/because.mjs.

import module from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import util from 'node:util';
import { fileURLToPath } from 'node:url';
import { instrument } from '../instrument.js';
import { createRuntime } from '../runtime.js';
import { createWhy } from '../why.js';
import { tell } from '../text.js';

const own = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));

export function install(opts = {}) {
  if (globalThis._b$) return globalThis[Symbol.for('because')];
  const files = new Map(); // url -> file
  const skipped = [];
  const prints = [];
  const color = opts.color ?? (process.env.FORCE_COLOR ? process.env.FORCE_COLOR !== '0' : process.stderr.isTTY && !process.env.NO_COLOR);
  const host = {
    resolve(file, spec) {
      const u = went.get(`${file.url}\n${spec}`);
      if (u) return files.get(u)?.id ?? null;
      if (!file.urls) file.urls = new Map();
      if (!file.urls.has(spec)) {
        let id = null;
        try { const u = module.createRequire(file.url).resolve(spec); id = files.get('file://' + u)?.id ?? null; } catch { /* a package that only has `import` */ }
        if (id === null) { try { id = files.get(new URL(spec, file.url).href)?.id ?? null; } catch { /* not a path */ } }
        file.urls.set(spec, id);
      }
      return file.urls.get(spec);
    },
  };
  const rt = createRuntime({ host, maxChunks: opts.maxChunks || 200 });
  globalThis._b$ = rt.B;
  const why = createWhy(rt);
  const cwd = process.cwd();
  const name = f => { const p = path.relative(cwd, f.name); return p.startsWith('..') ? f.name : p; };

  const wanted = opts.wanted || (p => (opts.deps || !p.includes(`${path.sep}node_modules${path.sep}`)) && (!['src', 'bin', 'vendor', 'register.mjs'].some(d => p.startsWith(path.join(own, d))) || process.env.BECAUSE_SELF));

  if (!module.registerHooks) throw new Error('because needs Node 22.15 or newer');
  const went = new Map(); // where each import led
  module.registerHooks({
    resolve(spec, context, nextResolve) {
      const r = nextResolve(spec, context);
      if (context.parentURL) went.set(`${context.parentURL}\n${spec}`, r.url);
      return r;
    },
    load(url, context, nextLoad) {
      const r = nextLoad(url, context);
      if (!url.startsWith('file:')) return r;
      const p = fileURLToPath(url);
      // a `require`d .js file outside a package with a type has no format yet; it is CommonJS unless it does not parse
      const guess = (r.format === undefined || r.format === null) && /\.(js|cjs)$|\/[^.]+$/.test(p);
      if (!(guess || /^(module|commonjs|module-typescript|commonjs-typescript)$/.test(r.format)) || !wanted(p)) return r;
      // for `require` Node leaves reading the file to itself
      let src = r.source === null || r.source === undefined ? fs.readFileSync(p, 'utf8') : typeof r.source === 'string' ? r.source : Buffer.from(r.source).toString('utf8');
      if (src.charCodeAt(0) === 0xfeff) src = src.slice(1);
      let format = guess ? 'commonjs' : r.format;
      if (format.endsWith('-typescript')) { src = module.stripTypeScriptTypes(src); format = format.replace('-typescript', ''); }
      const file = { id: files.size, name: p, url };
      files.set(url, file);
      try { return { ...r, format: guess ? r.format : format, source: instrument(src, { sites: rt.sites, file, sourceType: format }) }; } catch (e) {
        skipped.push([p, e.message]);
        files.delete(url);
        return guess ? r : { ...r, format, source: src };
      }
    },
  });

  // Everything the program prints, with the ids of what was printed.
  const record = (f, stream, joined) => {
    if (typeof f !== 'function') return;
    rt.models.set(f, (s, _f, o, io, args, ids) => {
      const text = joined ? util.format(...args) : typeof args[0] === 'string' ? args[0] : '';
      const v = rt.native(s, f, o, io, args, ids);
      prints.push({ row: rt.B.t, args, ids, text, stream });
      if (prints.length > 20000) prints.splice(0, 10000);
      return v;
    });
  };
  for (const m of ['log', 'info', 'debug', 'dir', 'table', 'group', 'groupCollapsed']) record(console[m], 'out', true);
  for (const m of ['error', 'warn', 'trace']) record(console[m], 'err', true);
  record(process.stdout.write, 'out', false);
  record(process.stderr.write, 'err', false);

  // Stack traces: leave our own frames out, and add the story of the error.
  const told = new WeakSet();
  const storyOf = (e) => {
    const id = rt.why(e);
    if (!id) return '';
    try {
      const steps = why.errorStory(id);
      return steps.length ? tell(steps, { color, name }) : '';
    } catch (x) { if (process.env.BECAUSE_DEBUG) throw x; return ''; }
  };
  const chain = e => {
    if (told.has(e) || opts.quiet) return '';
    const s = storyOf(e);
    if (!s) return '';
    told.add(e);
    return `\n\n  Because:\n\n${s}\n`;
  };
  const clean = frames => frames.filter(f => { const n = f.getFileName() || ''; return !n.startsWith(`file://${own}/src/`) && !n.startsWith(`file://${own}/bin/`) && !n.startsWith('node:internal/modules/'); });
  // the columns of rewritten code would only mislead
  const here = f => { const n = f.getFileName() || ''; const t = String(f); return files.has(n) || files.has('file://' + n) ? t.replace(/:(\d+):\d+(\)?)$/, ':$1$2') : t; };
  if (opts.stacks !== false) {
    Error.stackTraceLimit = Math.max(Error.stackTraceLimit, 30);
    Error.prepareStackTrace = (e, frames) => {
      let head;
      try { head = Error.prototype.toString.call(e); } catch { head = 'Error'; }
      return head + clean(frames).slice(0, 10).map(f => `\n    at ${here(f)}`).join('') + chain(e);
    };
    // Node would point at the line of ours that passed the error on.
    process.on('uncaughtExceptionMonitor', e => {
      if (process.listenerCount('uncaughtException') || process.hasUncaughtExceptionCaptureCallback() || !(e instanceof Error) || !rt.why(e)) return;
      let t; try { t = util.inspect(e); } catch { t = e.stack; }
      process.stderr.write(`\n${t}\n`);
      process.exit(process.exitCode || 1);
    });
    host.onError = (e) => {
      // assertion errors write down their stack before we get to see them
      if (e.code === 'ERR_ASSERTION' && typeof e.stack === 'string' && !told.has(e)) {
        const s = e.stack.replace(/\n +at [^\n]*\/src\/(runtime|models)\.js[^\n]*/g, '');
        try { Object.defineProperty(e, 'stack', { value: s + chain(e), configurable: true, writable: true, enumerable: false }); } catch { /* frozen */ }
      }
    };
  }

  // node:test shows the message of a failed test, but only parts of its stack
  const T = process.getBuiltinModule?.('node:test');
  const retell = e => {
    if (!(e instanceof Error) || opts.quiet) return;
    const st = e.stack; // with the story, if nobody has looked at it before
    const s = storyOf(e);
    if (!s || e.message.includes('\nBecause:\n')) return;
    const add = `\n\nBecause:\n\n${s}\n`;
    told.add(e);
    try { e.message += add; if (typeof st === 'string') e.stack = st.includes('  Because:\n') ? st : st + '\n' + add; } catch { /* frozen */ }
  };
  if (T) {
    for (const f of new Set([T, T.test, T.it, T.test?.only, T.it?.only])) {
      if (typeof f !== 'function') continue;
      rt.models.set(f, (s, _f, o, io, args, ids) => {
        const i = args.findLastIndex(a => typeof a === 'function');
        if (i < 0) return rt.native(s, f, o, io, args, ids);
        const cb = args[i];
        const wrapped = Object.defineProperty(function (...a) {
          let r;
          try { r = Reflect.apply(cb, this, a); } catch (e) { retell(e); throw e; }
          return r && typeof r.then === 'function' ? r.then(v => v, e => { retell(e); throw e; }) : r;
        }, 'length', { value: cb.length });
        const list = args.slice(); list[i] = wrapped;
        return rt.native(s, f, o, io, list, ids);
      });
    }
  }

  if (process.env.BECAUSE_STATS) process.on('exit', () => { process.stderr.write(`because: ${files.size} files, ${rt.sites.length} places, ${rt.trace.n} rows, ${skipped.length} skipped ${skipped.slice(0, 3).join(' ')}\n`); });

  const api = { rt, why, files, prints, skipped, name, tell: (steps, o) => tell(steps, { color, name, ...o }), storyOf };
  globalThis[Symbol.for('because')] = api;
  return api;
}
