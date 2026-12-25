// One run of a library's tests with one bug planted. Called by run.mjs.
// node child.mjs <libs> <module> <mode: list|plain|why> <file> <mutant index> [test file] [test number]
import fs from 'node:fs';
import path from 'node:path';
import module from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { way } from '../../src/text.js';
import { mutants, apply } from './mutate.mjs';

const [libs, mod, mode, file, index, tfile, tnum] = process.argv.slice(2);
const root = path.join(libs, mod);
const target = file && file !== '-' ? path.join(root, 'src', file) : null;
const say = o => { fs.writeSync(1, JSON.stringify(o) + '\n'); };

const shim = 'data:text/javascript,' + encodeURIComponent('import assert from "node:assert"; export {assert}; export const {it, test, describe, expect, beforeEach, afterEach} = globalThis.__tests;');
const list = [];
const it = (name, f) => { list.push({ name, f }); };
it.skip = () => {}; it.only = it;
const describe = (n, f) => f();
globalThis.__tests = { it, test: it, describe, expect: () => { throw new Error('no expect'); }, beforeEach() {}, afterEach() {} };

const resolved = s => {
  if (s === 'vitest') return shim;
  const m = /^(d3-[\w-]+|internmap)$/.exec(s);
  if (m && fs.existsSync(path.join(libs, m[1], 'src/index.js'))) return pathToFileURL(path.join(libs, m[1], 'src/index.js')).href;
  return null;
};
module.registerHooks({
  resolve(s, c, n) { const r = resolved(s); return r ? { url: r, format: 'module', shortCircuit: true } : n(s, c); },
  load(url, c, n) {
    if (target && url === pathToFileURL(target).href) {
      const src = fs.readFileSync(target, 'utf8');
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
const testDir = path.join(root, 'test');
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const files = tfile ? [path.join(testDir, tfile)] : walk(testDir).filter(f => /-test\.js$/.test(f)).sort();
const failed = [];
for (const f of files) {
  list.length = 0;
  try { await import(pathToFileURL(f).href); } catch (e) { if (mode !== 'why') failed.push({ file: path.relative(testDir, f), n: -1, error: String(e.message).slice(0, 100) }); continue; }
  const mine = list.slice();
  for (let i = 0; i < mine.length; i++) {
    if (tnum !== undefined && i !== +tnum) continue;
    try { await mine[i].f(); } catch (e) {
      const r = { file: path.relative(testDir, f), n: i, name: mine[i].name, error: String(e && e.message).split('\n')[0].slice(0, 120), kind: e && e.code === 'ERR_ASSERTION' ? 'wrong value' : 'crash' };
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
        r.ran = [...ran].filter(l => !l.includes('/test/')).length;
        r.inLib = { data: r.data.filter(l => !l.includes('/test/')).length, full: r.full.filter(l => !l.includes('/test/')).length };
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
