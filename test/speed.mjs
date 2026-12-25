// How much slower are rewritten programs? Small loops that do nothing but one kind of thing, so these are the worst cases.
// node test/speed.mjs
import vm from 'node:vm';
import { instrument } from '../src/instrument.js';
import { createRuntime } from '../src/runtime.js';

const programs = {
  'calls (fib 24)': 'function fib(n) { return n < 2 ? n : fib(n - 1) + fib(n - 2); } fib(24)',
  'numbers in a loop': 'let s = 0; for (let i = 0; i < 300000; i++) s = (s + i * 3) % 1000003; s',
  'objects': 'const ps = []; for (let i = 0; i < 300; i++) ps.push({ x: i, y: i * 2, vx: 1, vy: -1 }); for (let f = 0; f < 200; f++) for (const p of ps) { p.x += p.vx; p.y += p.vy; if (p.x > 100) p.vx = -1; if (p.x < 0) p.vx = 1; } ps[3].x',
  'a grid of arrays': 'const g = []; for (let y = 0; y < 60; y++) g.push(new Array(60).fill(0)); for (let k = 0; k < 20; k++) for (let y = 1; y < 59; y++) for (let x = 1; x < 59; x++) g[y][x] = (g[y - 1][x] + g[y][x - 1] + k) % 7; g[5][5]',
  'texts': "let o = ''; for (let i = 0; i < 30000; i++) { o += `${i},`; if (o.length > 1000) o = ''; } o.length",
  'map, filter, reduce': 'let t = 0; const a = Array.from({ length: 1000 }, (_, i) => i); for (let k = 0; k < 50; k++) t += a.map(x => x * 2).filter(x => x % 3 === 0).reduce((p, c) => p + c, 0); t',
};
const best = f => { let b = Infinity; for (let i = 0; i < 9; i++) { const t = performance.now(); f(); b = Math.min(b, performance.now() - t); } return b; };
for (const [name, src] of Object.entries(programs)) {
  const plain = new vm.Script(`{${src}}`);
  const a = best(() => plain.runInThisContext());
  const rt = createRuntime({ maxChunks: 40 });
  globalThis._b$ = rt.B;
  const code = new vm.Script(instrument(`{${src}}`, { sites: rt.sites, file: { id: 0, name } }));
  const n = rt.trace.n;
  const b = best(() => code.runInThisContext());
  console.log(`${name.padEnd(20)} ${a.toFixed(2).padStart(7)} ms ${b.toFixed(1).padStart(7)} ms  ×${(b / a).toFixed(0).padEnd(3)} ${Math.round((rt.trace.n - n) / 9)} entries`);
}
