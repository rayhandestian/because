// Does a rewritten program still behave as the language says it should?
//
// Runs the official conformance tests of JavaScript twice, as they are and rewritten, and reports the tests that pass
// as they are and fail rewritten. Usage: node --experimental-vm-modules test/test262.mjs <test262 checkout> [filter]
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import os from 'node:os';
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { instrument, parse } from '../src/instrument.js';

const here = path.dirname(fileURLToPath(import.meta.url));

function* walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) yield* walk(p);
    else if (p.endsWith('.js') && !p.includes('_FIXTURE')) yield p;
  }
}

function meta(src) {
  const m = /\/\*---([^]*?)---\*\//.exec(src);
  const y = m ? m[1] : '';
  const list = k => {
    const a = new RegExp(`^${k}:\\s*\\[([^\\]]*)\\]`, 'm').exec(y);
    if (a) return a[1].split(',').map(s => s.trim()).filter(Boolean);
    const b = new RegExp(`^${k}:\\s*\\n((?:\\s+-\\s+.*\\n?)+)`, 'm').exec(y);
    return b ? b[1].split('\n').map(s => s.replace(/^\s+-\s+/, '').trim()).filter(Boolean) : [];
  };
  const neg = /^negative:\s*\n((?:\s+\w+:.*\n?)+)/m.exec(y);
  return {
    includes: list('includes'), flags: new Set(list('flags')),
    negative: neg ? { phase: /phase:\s*(\w+)/.exec(neg[1])?.[1], type: /type:\s*(\w+)/.exec(neg[1])?.[1] } : null,
  };
}

if (process.argv[2] === '--worker') {
  const root = process.argv[3];
  const runtimeSrc = fs.readFileSync(process.argv[4], 'utf8');
  const harness = new Map();
  const inc = f => { if (!harness.has(f)) harness.set(f, fs.readFileSync(path.join(root, 'harness', f), 'utf8')); return harness.get(f); };

  const runOne = async (file, strict, rewritten) => {
    const src0 = fs.readFileSync(file, 'utf8');
    const m = meta(src0);
    const module = m.flags.has('module');
    const src = strict ? '"use strict";\n' + src0 : src0;
    let done; const wait = new Promise(r => { done = r; });
    let printed = '';
    const ctx = vm.createContext({ print: x => { printed = String(x); done(); }, setTimeout }, { microtaskMode: undefined });
    vm.runInContext('globalThis.$262={global:globalThis,createRealm(){throw new Error("no realms")},evalScript(s){return (0,eval)(s)},gc(){},agent:{},detachArrayBuffer(b){structuredCloneX(b)}};', ctx);
    ctx.structuredCloneX = b => structuredClone(b, { transfer: [b] });
    if (!m.flags.has('raw')) for (const f of ['assert.js', 'sta.js', ...(m.flags.has('async') ? ['doneprintHandle.js'] : []), ...m.includes]) vm.runInContext(inc(f), ctx, { filename: f });
    let sites = null;
    if (rewritten) {
      vm.runInContext(runtimeSrc, ctx);
      sites = vm.runInContext('globalThis.__rt=because.createRuntime();globalThis._b$=__rt.B;delete globalThis.because;__rt.sites', ctx);
    }
    let n = 0;
    const re = (code, type, name) => (rewritten ? instrument(code, { sites, file: { id: n++, name }, sourceType: type }) : code);
    const finish = e => {
      const name = e && e.constructor && e.constructor.name;
      if (m.negative) return e ? (m.negative.type === name ? 'pass' : `fail: threw ${name}: ${e && e.message}`) : 'fail: did not throw';
      return e ? `fail: ${name}: ${String(e && e.message).slice(0, 300)}` : 'pass';
    };
    try {
      if (m.negative && m.negative.phase === 'parse') {
        // whether the text is a program at all is the parser's business, not ours
        return 'skip';
      }
      if (module) {
        const cache = new Map();
        const load = (f) => {
          if (cache.has(f)) return cache.get(f);
          const mod = new vm.SourceTextModule(re(fs.readFileSync(f, 'utf8'), 'module', f), { context: ctx, identifier: f, importModuleDynamically: async (s, r) => { const x = load(path.resolve(path.dirname(r.identifier), s)); if (x.status === 'unlinked') await x.link(link); await x.evaluate(); return x; } });
          cache.set(f, mod);
          return mod;
        };
        const link = (s, r) => load(path.resolve(path.dirname(r.identifier), s));
        const mod = load(file);
        await mod.link(link);
        await mod.evaluate({ timeout: 8000 });
      } else {
        vm.runInContext(re(src, 'script', file), ctx, { filename: file, timeout: 8000, importModuleDynamically: vm.constants?.USE_MAIN_CONTEXT_DEFAULT_LOADER });
      }
      if (m.flags.has('async')) {
        await Promise.race([wait, new Promise(r => setTimeout(r, 3000))]);
        if (printed !== 'Test262:AsyncTestComplete') return 'fail: ' + (printed || 'never finished');
      }
      return finish(null);
    } catch (e) { return finish(e); }
  };
  process.on('uncaughtException', () => {});
  process.on('unhandledRejection', () => {});
  process.on('message', async ({ file }) => {
    const m = meta(fs.readFileSync(file, 'utf8'));
    const out = [];
    const modes = m.flags.has('module') || m.flags.has('raw') || m.flags.has('noStrict') ? [false] : m.flags.has('onlyStrict') ? [true] : [false, true];
    for (const strict of modes) {
      const plain = await runOne(file, strict, false);
      const ours = plain === 'pass' ? await runOne(file, strict, true) : plain;
      out.push({ strict, plain, ours });
    }
    process.send({ file, out });
  });
  process.send('ready');
} else {
  const root = path.resolve(process.argv[2]);
  const filter = process.argv[3] || 'test/language';
  const { build } = await import(process.env.ESBUILD || 'esbuild');
  const bundle = path.join(os.tmpdir(), `because-rt-${process.pid}.js`);
  await build({ entryPoints: [path.join(here, '../src/runtime.js')], bundle: true, format: 'iife', globalName: 'because', banner: { js: '"use strict";' }, outfile: bundle, logLevel: 'error' });
  const files = [...walk(path.join(root, filter.endsWith('.js') ? path.dirname(filter) : filter))].filter(f => !filter.endsWith('.js') || f.endsWith(path.basename(filter)));
  const n = { runs: 0, plainPass: 0, bothPass: 0, skip: 0, plainFail: 0 };
  const bad = [];
  let next = 0, active = 0;
  await new Promise(resolve => {
    const start = () => {
      const w = fork(fileURLToPath(import.meta.url), ['--worker', root, bundle], { execArgv: ['--experimental-vm-modules', '--no-warnings', '--max-old-space-size=2000'], stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
      active++;
      let cur = null, timer = null, count = 0;
      const feed = () => {
        clearTimeout(timer);
        if (next >= files.length) { cur = null; w.kill(); return; }
        if (count++ > 400) { cur = null; w.kill(); return; }
        cur = files[next++];
        w.send({ file: cur });
        timer = setTimeout(() => { bad.push([cur, false, 'fail: worker timed out']); cur = null; w.kill('SIGKILL'); }, 40000);
      };
      w.on('message', msg => {
        if (msg !== 'ready') {
          for (const o of msg.out) {
            n.runs++;
            if (o.plain === 'skip') n.skip++;
            else if (o.plain !== 'pass') n.plainFail++;
            else { n.plainPass++; if (o.ours === 'pass') n.bothPass++; else bad.push([msg.file, o.strict, o.ours]); }
          }
        }
        feed();
      });
      w.on('exit', () => { clearTimeout(timer); if (cur) bad.push([cur, false, 'fail: worker died']); active--; if (next < files.length) start(); else if (!active) resolve(); });
    };
    for (let i = 0; i < Math.max(1, os.cpus().length); i++) start();
  });
  fs.unlinkSync(bundle);
  bad.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify({ filter, ...n, bad: bad.map(([f, s, why]) => ({ file: path.relative(root, f), strict: s, why })) }, null, 1));
  console.log(JSON.stringify(n), 'only rewritten fails:', bad.length);
  if (!process.env.QUIET) for (const [f, s, why] of bad.slice(0, +process.env.MAX || 60)) console.log(`${path.relative(root, f)}${s ? ' [strict]' : ''}\n    ${why}`);
}
void parse;
