// One run of a library's tests with one bug planted. Called by run.mjs.
// node child.mjs <libs> <module> <mode: list|plain|why> <file> <mutant index> [test file] [test number]
import fs from 'node:fs';
import path from 'node:path';
import module from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { way } from '../../src/text.js';
import { mutants, apply, read } from './mutate.mjs';

const SRC = { 'commander.js': 'lib', ramda: 'source', csstree: 'lib', async: 'lib' };
const [libs, mod, mode, file, index, tfile, tnum] = process.argv.slice(2);
process.argv.length = 2; // some programs under test read it
const root = path.join(libs, mod);
const target = file && file !== '-' ? path.join(root, SRC[mod] || 'src', file) : null;
const say = o => { fs.writeSync(1, JSON.stringify(o) + '\n'); };

export const LIBS = {
  'commander.js': { src: 'lib', test: 'tests', files: /^(?!.*(executable|signals|incrementNodeInspectorPort|ts-imports|useColor)).*\.test\.js$/i },
  ramda: { src: 'source', test: 'test', files: /^[^/]+\.js$/ },
  csstree: { src: 'lib', test: 'lib/__tests', files: /^[^/]+\.js$/, setup: 'lib/__tests/helpers/setup.js' },
  async: { src: 'lib', test: 'test', files: /^[^/]+\.js$/ },
  'markdown-it': { src: 'src', test: 'test/markdown-it', files: /^(?!pathological).*\.test\.mjs$/ },
  'js-yaml': { src: 'src', test: 'test/core', files: /^(?!pathological|dist|dump-fuzzy).*\.test\.mjs$/ },
};
const own = LIBS[mod] || { src: 'src', test: 'test', files: /-test\.js$/ };
const shim = 'data:text/javascript,' + encodeURIComponent('import assert from "node:assert"; export {assert}; export const {it, test, describe, suite, expect, before, after, beforeEach, afterEach, mock} = globalThis.__tests; export default test;');
const list = [];
let hooks = { each: [], first: [] };
const it = (name, o, f) => { f = typeof o === 'function' ? o : f; if (typeof f !== 'function') return; const h = hooks; list.push({ name, f: async () => { for (const g of h.first) { if (!g.done) { g.done = true; await call(g); } } for (const g of h.each) await call(g); await call(f); } }); };
// a test may answer with a promise, or be given a function to call when it is done
const real = process.getBuiltinModule('node:test');
const ctx = () => ({ mock: real.mock, test: (n, o, f) => Promise.resolve((typeof o === 'function' ? o : f)(ctx())), after() {}, before() {}, beforeEach() {}, afterEach() {}, diagnostic() {}, skip() {} });
const call = f => (mod === 'commander.js' ? f(ctx()) : f.length ? new Promise((yes, no) => { const r = f(e => (e ? no(e) : yes())); if (r && r.then) r.then(yes, no); }) : f());
it.skip = () => {}; it.only = it; it.each = undefined;
const describe = (n, o, f) => { f = typeof o === 'function' ? o : f; const was = hooks; hooks = { each: was.each.slice(), first: was.first.slice() }; try { f.call({ timeout() {}, slow() {}, retries() {} }); } finally { hooks = was; } };
describe.skip = () => {}; describe.only = describe;
globalThis.__tests = { it, test: it, describe, suite: describe, expect: () => { throw new Error('no expect'); }, before: f => hooks.first.push(f), after() {}, beforeEach: f => hooks.each.push(f), afterEach() {}, mock: real.mock };
if (LIBS[mod]) Object.assign(globalThis, { it, describe, context: describe, before: globalThis.__tests.before, after() {}, beforeEach: globalThis.__tests.beforeEach, afterEach() {} });

const resolved = s => {
  if (s === 'vitest' || (s === 'node:test' && LIBS[mod])) return shim;
  if (s === mod && fs.existsSync(path.join(root, 'src/index.ts'))) return pathToFileURL(path.join(root, 'src/index.ts')).href;
  const m = /^(d3-[\w-]+|internmap)$/.exec(s);
  if (m && fs.existsSync(path.join(libs, m[1], 'src/index.js'))) return pathToFileURL(path.join(libs, m[1], 'src/index.js')).href;
  return null;
};
module.registerHooks({
  resolve(s, c, n) { const r = resolved(s); return r ? { url: r, ...(r.endsWith('.ts') ? {} : { format: 'module' }), shortCircuit: true } : n(s, c); },
  load(url, c, n) {
    if (target && url === pathToFileURL(target).href) {
      const src = read(target);
      return { format: 'module', shortCircuit: true, source: apply(src, mutants(src)[+index]) };
    }
    return n(url, c);
  },
});

let api = null;
if (mode === 'why') {
  const { install } = await import('../../src/node/hook.mjs');
  api = install({ quiet: true, wanted: p => p.startsWith(libs) && !p.includes('node_modules') });
}
process.chdir(root);
const testDir = path.join(root, own.test);
if (own.setup) await import(pathToFileURL(path.join(root, own.setup)).href).catch(() => {});
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const files = tfile ? [path.join(testDir, tfile)] : walk(testDir).filter(f => own.files.test(path.relative(testDir, f))).sort();
const failed = [];
for (const f of files) {
  list.length = 0;
  let broke = null;
  try { await import(pathToFileURL(f).href); } catch (e) { broke = e; }
  if (broke) list.splice(0, list.length, { name: 'loading the file', f: () => { throw broke; } });
  const mine = list.slice();
  for (let i = 0; i < mine.length; i++) {
    if (tnum !== undefined && !broke && i !== +tnum) continue;
    try { await Promise.race([mine[i].f(), new Promise((_, no) => setTimeout(() => no(Object.assign(new Error('took too long'), { late: true })), 3000))]); } catch (e) {
      if (e && e.late) continue;
      const r = { file: path.relative(testDir, f), n: broke ? -1 : i, name: mine[i].name, error: String(e && e.message).split('\n')[0].slice(0, 120), kind: e && (e.code === 'ERR_ASSERTION' || e.name === 'AssertionError') ? 'wrong value' : 'crash' };
      if (mode === 'why') {
        const { rt, why } = api;
        const rel = p => path.relative(libs, p);
        const id = rt.why(e);
        let steps = [];
        try { steps = id ? why.errorStory(id) : []; } catch (x) { r.broken = x.stack; }
        r.steps = steps.map((s, i) => ({ title: s.title, file: s.file ? rel(s.file.name) : null, lines: s.file ? [...new Set([s.line, ...s.marks.map(m => why.lineOf(s.file, m.start))])] : [], way: s.file ? way(s, steps[i - 1], false).map(h => [rel(h.file.name), h.line]) : [] }));
        r.stack = [...String(e.stack).matchAll(/file:\/\/([^\s)]+?):(\d+)/g)].map(m => [rel(m[1]), +m[2]]).filter(x => !x[0].startsWith('..'));
        const from = id ? [id, ...(rt.faults.get(id)?.id ? [rt.faults.get(id).id] : [])] : [];
        const linesOf = ids => { const s = new Set(); for (const i of ids) { const q = why.row(i); if (!q) continue; const t = why.siteOf(q); if (t.file && t.node.loc) for (let l = why.lineOf(t.file, t.node.start), n = 0; l <= why.lineOf(t.file, t.node.end) && n < 3; l++, n++) s.add(rel(t.file.name) + ':' + l); } return s; };
        r.data = [...linesOf(why.slice(from))];
        r.full = [...linesOf(why.slice(from, { control: true }))];
        const ran = new Set();
        rt.sites.forEach((s, k) => { if (rt.trace.hits[k] > 0 && s.file && s.node.loc) ran.add(rel(s.file.name) + ':' + why.lineOf(s.file, s.node.start)); });
        const isTest = l => l.startsWith(`${mod}/${own.test}/`);
        r.ran = [...ran].filter(l => !isTest(l)).length;
        r.inLib = { data: r.data.filter(l => !isTest(l)).length, full: r.full.filter(l => !isTest(l)).length };
        r.told = api.tell(steps, { color: false });
      }
      failed.push(r);
      if (mode === 'why') break;
    }
  }
}
say({ failed: failed.slice(0, 400) });
process.exit(0);
void fileURLToPath;
