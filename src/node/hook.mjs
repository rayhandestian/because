// Runs a Node program through the rewriter. `node --import because/register app.js`, or use bin/because.mjs.

import module from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import util from 'node:util';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { instrument } from '../instrument.js';
import { createRuntime } from '../runtime.js';
import { createWhy } from '../why.js';
import { tell } from '../text.js';

const own = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));

const quietly = f => { const w = process.emitWarning; process.emitWarning = () => { /* TypeScript support is experimental; Node itself does not say so either */ }; try { return f(); } finally { process.emitWarning = w; } };

// Node finds out what a CommonJS file exports by looking at its text, and the rewritten text looks different. So the
// names are repeated at the end in a line that does nothing.
function exportsOf(ast) {
  const names = new Set(), from = new Set();
  const isExports = n => n.type === 'Identifier' ? n.name === 'exports' : n.type === 'MemberExpression' && !n.computed && n.object.type === 'Identifier' && n.object.name === 'module' && n.property.name === 'exports';
  const required = n => (n && n.type === 'CallExpression' && n.callee.type === 'Identifier' && n.callee.name === 'require' && n.arguments.length === 1 && typeof n.arguments[0].value === 'string' ? n.arguments[0].value : null);
  const key = k => (k.type === 'Identifier' ? k.name : typeof k.value === 'string' ? k.value : null);
  const walk = n => {
    if (n.type === 'AssignmentExpression' && n.operator === '=') {
      const l = n.left;
      if (l.type === 'MemberExpression' && isExports(l.object)) { const k = !l.computed ? l.property.name : typeof l.property.value === 'string' ? l.property.value : null; if (k) names.add(k); }
      if (l.type === 'MemberExpression' && isExports(l)) {
        const r = n.right;
        if (required(r)) from.add(required(r));
        if (r.type === 'ObjectExpression') for (const p of r.properties) {
          if (p.type === 'SpreadElement') { if (required(p.argument)) from.add(required(p.argument)); continue; }
          if (p.computed || !key(p.key)) break;
          names.add(key(p.key));
          if (p.value.type !== 'Identifier') break;
        }
      }
    } else if (n.type === 'CallExpression') {
      const c = n.callee, [a, b, d] = n.arguments;
      if (c.type === 'MemberExpression' && !c.computed && c.property.name === 'defineProperty' && a && isExports(a) && b && typeof b.value === 'string' && d && d.type === 'ObjectExpression') names.add(b.value);
      const star = c.type === 'Identifier' ? c.name : c.type === 'MemberExpression' && !c.computed ? c.property.name : '';
      if (/^(__exportStar|__export)$/.test(star) && a && required(a)) from.add(required(a));
    }
    for (const k in n) { if (k === 'parent' || k === 'loc' || k === 'binding' || k === 'scope') continue; const v = n[k]; if (Array.isArray(v)) { for (const x of v) if (x && typeof x.type === 'string') walk(x); } else if (v && typeof v.type === 'string') walk(v); }
  };
  walk(ast);
  if (!names.size && !from.size) return '';
  return `\n;0&&(module.exports={${[...[...names].map(k => `${JSON.stringify(k)}:a`), ...[...from].map(f => `...require(${JSON.stringify(f)})`)].join(',')}});`;
}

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
  Object.defineProperty(globalThis, '_b$', { value: rt.B, configurable: true, writable: true, enumerable: false });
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
      const guess = (r.format === undefined || r.format === null || r.format === 'typescript') && /\.([cm]?[jt]s)$|\/[^.]+$/.test(p);
      if (!(guess || /^(module|commonjs|module-typescript|commonjs-typescript)$/.test(r.format)) || !wanted(p)) return r;
      // for `require` Node leaves reading the file to itself
      let src = r.source === null || r.source === undefined ? fs.readFileSync(p, 'utf8') : typeof r.source === 'string' ? r.source : Buffer.from(r.source).toString('utf8');
      if (src.charCodeAt(0) === 0xfeff) src = src.slice(1);
      let format = guess ? (/ts$/.test(p) ? 'commonjs-typescript' : 'commonjs') : r.format;
      const typed = src;
      if (format.endsWith('-typescript')) { try { src = quietly(() => module.stripTypeScriptTypes(src)); } catch { return r; /* Node will say what is wrong */ } format = format.replace('-typescript', ''); }
      const file = { id: files.size, name: p, url };
      files.set(url, file);
      try {
        const source = instrument(src, { sites: rt.sites, file, sourceType: format });
        const i = skipped.findIndex(x => x[0] === p); if (i >= 0) skipped.splice(i, 1); // it was a module after all
        if (typed.length === src.length) file.src = typed; // show what was written, types included
        return { ...r, format: guess ? r.format : format, source: format === 'commonjs' ? source + exportsOf(file.ast) : source };
      } catch (e) {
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
  const storyOf = (e, id = rt.why(e)) => {
    if (!id) return '';
    try {
      const steps = why.errorStory(id);
      const [only] = steps;
      if (steps.length === 1 && only.value === e && !only.note && !only.error) return ''; // "it was made where it was thrown": the trace says so already
      return steps.length ? tell(steps, { color, name }) : '';
    } catch (x) { if (process.env.BECAUSE_DEBUG) throw x; return ''; }
  };
  const chain = (e, id) => {
    if ((e && told.has(e)) || opts.quiet) return '';
    const s = storyOf(e, id);
    if (!s) return '';
    if (e) told.add(e);
    return `\n\n  Because:\n\n${s}\n`;
  };
  const clean = frames => { const l = hide(frames); return l.length ? l : frames.filter(f => !(f.getFileName() || '').startsWith(`file://${own}/`)); };
  const hide = frames => frames.filter(f => { const n = f.getFileName() || ''; return !n.startsWith(`file://${own}/src/`) && !n.startsWith(`file://${own}/bin/`) && !n.startsWith('node:internal/modules/'); });
  // the columns of rewritten code would only mislead, but some programs count on there being one
  const here = f => { const n = f.getFileName() || ''; const t = String(f); return files.has(n) || files.has('file://' + n) ? t.replace(/:(\d+):\d+(\)?)$/, ':$1:1$2') : t; };
  Error.stackTraceLimit = Math.max(Error.stackTraceLimit, 30);
  const written = new WeakMap(); // functions the program puts into Error.prepareStackTrace -> the ones that hide our frames
  const ownTrace = (e, frames) => {
    let head;
    try { head = Error.prototype.toString.call(e); } catch { head = 'Error'; }
    return head + clean(frames).slice(0, 10).map(f => `\n    at ${here(f)}`).join('') + (opts.stacks === false ? '' : chain(e));
  };
  let current = ownTrace;
  Object.defineProperty(Error, 'prepareStackTrace', {
    configurable: true, enumerable: true,
    get: () => current,
    set(f) {
      if (typeof f !== 'function' || f === ownTrace) { current = ownTrace; return; }
      if (!written.has(f)) { const g = (e, frames) => f(e, clean(frames).slice(0, 10)); written.set(f, g); written.set(g, g); }
      current = written.get(f);
    },
  });
  // Node would point at the line of ours that passed the error on.
  process.on('uncaughtExceptionMonitor', e => {
    if (process.listenerCount('uncaughtException') || process.hasUncaughtExceptionCaptureCallback()) return;
    const known = rt.why(e);
    let t;
    if (e instanceof Error) {
      const st = String(e.stack);
      const m = /^(file:\/\/[^\n]+|\/[^\n]+):(\d+)\n([^\n]*)\n/.exec(st); // Node has written the line of code above it: show the original one
      if (m && !known) { const f = files.get(m[1]) || files.get('file://' + m[1]); if (f) { const line = f.src.split('\n')[m[2] - 1] ?? ''; try { e.stack = st.replace(m[0], `${m[1]}:${m[2]}\n${line}\n`).replace(/\n *\^+ *(?=\n)/, ''); } catch { /* frozen */ } } return; }
      if (e.name === 'SyntaxError' && !known) return;
      try { t = util.inspect(e); } catch { t = st; }
      t = t.replace(/(\.[cm]?[jt]s:\d+):1(?=\)?$)/gm, '$1');
      if (opts.stacks === false && known && !told.has(e)) t += chain(e);
    } else {
      if (!known) return;
      let s; try { s = util.inspect(e); } catch { s = 'something'; }
      t = `Uncaught ${s}${chain(null, known)}`;
    }
    process.stderr.write(`\n${t}\n`);
    process.exitCode = undefined;
    process.exit(1);
  });
  host.onError = (e, r) => {
    if (e.code !== 'ERR_ASSERTION') return;
    // `assert(x)` quotes the code it was called from, and that was ours
    if (/^The expression evaluated to a falsy value:/.test(e.message)) {
      const s = rt.sites[rt.trace.site(r)], m = `The expression evaluated to a falsy value:\n\n  ${s.file.src.slice(s.node.start, s.node.end)}\n`;
      const was = e.message;
      try { const st = e.stack; e.message = m; e.stack = st.replace(was, m); } catch { /* frozen */ }
    }
    // assertion errors write down their stack before we get to see them
    if (typeof e.stack === 'string' && !told.has(e)) {
      const s = e.stack.replace(/\n +at [^\n]*\/src\/(runtime|models)\.js[^\n]*/g, '');
      try { Object.defineProperty(e, 'stack', { value: opts.stacks === false ? s : s + chain(e), configurable: true, writable: true, enumerable: false }); } catch { /* frozen */ }
    }
  };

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
    for (const f of new Set([T, T.test, T.it, T.describe, T.suite, T.test?.only, T.it?.only])) {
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
        // the runner asks from where it was called, to say where the test is
        const site = rt.sites[s], at = site.node.loc.start, js = '(f,...a)=>f(...a)';
        let from = f;
        try { const go = vm.runInThisContext(js, { filename: site.file.url || site.file.name, lineOffset: at.line - 1, columnOffset: at.column - js.indexOf('f(') }); from = function (...a) { return go(f, ...a); }; } catch { /* then it will be somewhere in here */ }
        return rt.native(s, from, o, io, list, ids);
      });
    }
  }

  if (process.env.BECAUSE_STATS) process.on('exit', () => { process.stderr.write(`because: ${files.size} files, ${rt.sites.length} places, ${rt.trace.n} rows, ${skipped.length} skipped ${skipped.slice(0, 3).join(' ')}\n`); });

  const api = { rt, why, files, prints, skipped, name, tell: (steps, o) => tell(steps, { color, name, ...o }), storyOf };
  globalThis[Symbol.for('because')] = api;
  return api;
}
