// How often does the story lead to the mistake?
//
// Plants one small mistake at a time in a real library, runs the library's own tests, takes one test that now fails, and
// looks whether the line with the mistake is among the lines that the story of the failure shows. No hints are given.
// node run.mjs <folder with checkouts> <per module> <seed> <out.json> module…
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mutants, read } from './mutate.mjs';

const [libs, per, seed, out, ...mods] = process.argv.slice(2);
const child = path.join(path.dirname(fileURLToPath(import.meta.url)), 'child.mjs');
let state = +seed;
const rnd = () => { state = (state + 0x6d2b79f5) | 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const run = (...a) => new Promise(r => execFile(process.execPath, ['--no-warnings', '--max-old-space-size=3000', child, libs, ...a.map(String)], { timeout: 40000, maxBuffer: 1 << 28, env: { ...process.env, TZ: 'America/Los_Angeles' } }, (e, so, se) => { try { r(JSON.parse(so.trim().split('\n').pop())); } catch { r({ dead: true, why: (e && e.killed ? 'timeout ' : '') + se.slice(0, 300) }); } }));

const SRC = { 'commander.js': 'lib', ramda: 'source', csstree: 'lib', async: 'lib' };
const jobs = [];
for (const m of mods) {
  const at = SRC[m] || 'src', dir = path.join(libs, m, at);
  const all = [];
  for (const f of fs.readdirSync(dir, { recursive: true }).filter(x => /\.(js|ts)$/.test(x) && !x.endsWith('.d.ts') && x !== 'index.js' && !x.includes('__tests')).sort()) mutants(read(path.join(dir, f))).forEach((x, i) => { if (!x.multi) all.push({ mod: m, file: f, i, ...x }); });
  // as many of each kind as there are
  const kinds = {};
  for (const x of all) (kinds[x.kind] ||= []).push(x);
  const ks = Object.keys(kinds).sort();
  const pick = [];
  while (pick.length < +per && ks.some(k => kinds[k].length)) for (const k of ks) { const l = kinds[k]; if (l.length && pick.length < +per) pick.push(l.splice(Math.floor(rnd() * l.length), 1)[0]); }
  jobs.push(...pick);
}
const base = new Map();
for (const m of mods) { const r = await run(m, 'plain', '-', 0); base.set(m, new Set((r.failed || []).map(f => f.file + '#' + f.n))); }
const results = [];
const counts = { planted: jobs.length, unnoticed: 0, dead: 0 };
let next = 0;
const salt = jobs.map(() => rnd());
async function worker() {
  while (next < jobs.length) {
    const k = next++, j = jobs[k];
    const a = await run(j.mod, 'plain', j.file, j.i);
    if (a.dead) { counts.dead++; continue; }
    const f = a.failed.filter(x => !base.get(j.mod).has(x.file + '#' + x.n));
    if (!f.length) { counts.unnoticed++; continue; }
    const usable = f;
    const t = usable[Math.floor(salt[k] * usable.length)];
    const b = await run(j.mod, 'why', j.file, j.i, t.file, t.n);
    if (b.dead || !b.failed.length) { counts.dead++; results.push({ ...j, test: t, dead: b.why || 'did not fail when watched' }); continue; }
    const r = b.failed[0];
    const at = `${j.mod}/${SRC[j.mod] || 'src'}/${j.file}`, key = `${at}:${j.line}`;
    const step = r.steps.findIndex(s => (s.file === at && s.lines.includes(j.line)) || s.way.some(([f2, l]) => f2 === at && l === j.line));
    results.push({ ...j, test: { file: t.file, n: t.n, name: t.name }, failure: r.kind, error: r.error, step, steps: r.steps.length, storyLines: new Set(r.steps.flatMap(s => [...s.lines.map(l => s.file + ':' + l), ...s.way.map(w => w.join(':'))])).size, stack: r.stack.some(([f2, l]) => f2 === at && l === j.line), stackFn: r.stack.some(([f2]) => f2 === at), inData: r.data.includes(key), inFull: r.full.includes(key), ran: r.ran, lib: r.inLib, told: r.told, broken: r.broken });
    if (results.length % 25 === 0) process.stderr.write(`${results.length} `);
  }
}
await Promise.all(Array.from({ length: os.cpus().length }, worker));
const ok = results.filter(r => !r.dead);
fs.writeFileSync(out, JSON.stringify({ seed: +seed, per: +per, mods, counts, results }, null, 1));
const pc = (n, d = ok.length) => `${n}/${d} = ${((100 * n) / Math.max(1, d)).toFixed(1)}%`;
const med = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
console.log(counts, 'noticed and asked:', ok.length);
for (const [n, l] of [['all', ok], ...['wrong value', 'crash'].map(k => [k, ok.filter(r => r.failure === k)]), ...[...new Set(ok.map(r => r.kind))].sort().map(k => [k, ok.filter(r => r.kind === k)])]) {
  console.log(n.padEnd(18), 'story', pc(l.filter(r => r.step >= 0).length, l.length).padEnd(18), 'stack', pc(l.filter(r => r.stack).length, l.length).padEnd(17), 'data', pc(l.filter(r => r.inData).length, l.length).padEnd(18), 'data+control', pc(l.filter(r => r.inFull).length, l.length));
}
console.log('median lines: story', med(ok.map(r => r.storyLines)), 'ran', med(ok.map(r => r.ran)), 'data', med(ok.map(r => r.lib.data)), 'full', med(ok.map(r => r.lib.full)), 'steps', med(ok.map(r => r.steps)));
