// A rewritten program must print exactly what the original prints. The big check is test/test262.mjs; these are the
// corners that were once wrong, and a few whole programs.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { instrument } from '../../src/instrument.js';
import { createRuntime } from '../../src/runtime.js';

export function run(src, rewritten) {
  const out = [];
  const log = (...a) => { out.push(a.map(x => { try { return typeof x === 'string' ? x : JSON.stringify(x, (k, v) => (typeof v === 'bigint' ? `${v}n` : typeof v === 'function' ? `fn ${v.name}` : v === undefined ? 'undefined' : Number.isNaN(v) ? 'NaN' : v)); } catch { return String(x); } }).join(' ')); };
  let code = src;
  if (rewritten) {
    const rt = createRuntime({ patchToString: true });
    globalThis._b$ = rt.B;
    code = instrument(src, { sites: rt.sites, file: { id: 0, name: 'x.js' } });
  }
  globalThis.log = log;
  try { vm.runInThisContext(`{${code}\n}`); } catch (e) { out.push(`threw ${e.name}: ${e.message}`); }
  return out;
}
const same = (name, src) => test(name, () => { const a = run(src, false); assert.ok(a.length, 'the program printed nothing'); assert.deepEqual(run(src, true), a); });

same('order of evaluation', `const t = []; const f = x => (t.push(x), x); const o = { get a() { t.push('get'); return { m(...z) { return z.length; } }; } };
  log(f(1) + f(2) * f(3), o.a.m(f(4), f(5)), [f(6), ...[f(7)], f(8)], { [f('k')]: f(9), ...{ z: f(10) } }); log(t);`);
same('names of functions', `const a = () => {}, b = function () {}, c = class {}, { d = () => {} } = {}; let e; e = () => {}; (e) = function () {}; const o = { f: () => {}, ['g' + 1]: () => {}, h() {} };
  log([a, b, c, d, e, o.f, o.g1, o.h].map(f => f.name));`);
same('closures in loops', `const fs = []; for (let i = 0; i < 3; i++) { fs.push(() => i); } for (const x of [7, 8]) fs.push(() => x); for (const k in { p: 1, q: 2 }) fs.push(() => k); log(fs.map(f => f()));`);
same('labels, switch, finally', `const out = []; a: for (let i = 0; i < 4; i++) { for (const j of [0, 1, 2]) { if (j === 1) continue a; if (i === 2) break a; out.push([i, j]); } }
  const g = x => { switch (x) { case 1: return 'one'; case 2: { out.push('two'); } case 3: out.push('three'); break; default: return 'other'; } try { return 'try'; } finally { out.push('fin'); } }; log([1, 2, 3, 4].map(g), out);`);
same('classes', `class A { #p = 1; static n = 0; x = this.#p + 1; constructor(q = 5) { A.n++; this.q = q; } get p() { return this.#p; } set p(v) { this.#p = v; } bump() { return ++this.#p; } static make() { return new this(7); } has(o) { return #p in o; } }
  class B extends A { y = super.p; constructor(...a) { super(...a); this.p += 10; } bump() { return super.bump() * 2; } } const b = B.make(); log(b.x, b.y, b.q, b.p, b.bump(), A.n, b.has(b), b.has({}), new A().q, b);`);
same('destructuring', `const { a, b: { c = 5, ...d } = {}, ...e } = { a: 1, b: { x: 2, y: 3 }, z: 4 }; let [p, , q = p, ...r] = 'hello'; [p, q] = [q, p]; const o = {}; [o.m, o['n']] = [1, 2]; const f = ({ k, l = k } = { k: 9 }, [m] = [k]) => [k, l, m]; log(a, c, d, e, p, q, r, o, f(), f({ k: 1 }));`);
same('generators', `function* g(n) { const got = yield n; log('got', got); try { yield* [1, 2]; } finally { log('closed'); } return 'end'; } const i = g(5); log(i.next(), i.next('hi'), i.next(), i.return('stop')); log([...g(1)]); for (const x of g(2)) { if (x === 1) break; }`);
same('optional chaining', `const o = { a: { f() { return this.v; }, v: 3 }, n: null }; log(o.a?.f(), o.b?.f(), o.n?.x.y.z, o.a.g?.(), o.a?.['v'], o?.a.f?.(), delete o?.n, (o.b?.c).d);`);
same('messages of errors', `const o = { a: {} }; const t = f => { try { f(); } catch (e) { log(e.name, e.message); } }; t(() => o.b.c); t(() => o.b.c()); t(() => o.a.c()); t(() => { o.b.c = 1; }); t(() => o()); t(() => new o.a()); t(() => missing); t(() => { const k = 1; k = 2; }); t(() => { x; let x; }); t(() => [...undefined]); t(() => { const { z } = null; }); t(() => null[Symbol.iterator]); t(() => 1 in 2);`);
same('conversions', `const v = { valueOf() { return 4; }, toString() { return 'four'; } }; log(v + 1, v * 2, \`\${v}\`, v > 3, +v, -v, ~v, v == 4, [v] + '', 10n ** 3n, typeof v, void 0, !v); let s = '1'; s += 1; s -= 1; s++; log(s, s--, --s);`);
same('getters, setters, proxies', `const t = []; const p = new Proxy({ a: 1 }, { get(o, k) { t.push('get ' + String(k)); return o[k]; }, set(o, k, v) { t.push('set ' + k); o[k] = v; return true; }, has(o, k) { t.push('has ' + k); return k in o; }, ownKeys(o) { t.push('keys'); return Reflect.ownKeys(o); } }); p.a++; p.b = p.a; log('a' in p, { ...p }, Object.keys(p), t);`);
same('arrays', `const a = [3, 1, 2]; a.push(5, 4); log(a.sort((x, y) => x - y), a.pop(), a.shift(), a.splice(1, 1, 8, 9), a, a.map((x, i, all) => x * i + all.length), a.reduce((x, y) => x + y), a.reduceRight((x, y) => x + '-' + y), a.findLast(x => x > 3), a.flatMap(x => [x, [x]]), a.concat([1], 2), a.at(-1), a.includes(8), [...a.entries()], Array.from({ length: 3 }, (_, i) => i * i), a.toSorted(), a.fill(0, 1, 2)); const h = [1, , 3]; log(h.length, 1 in h, h.map(x => 1)); `);
same('maps and sets', `const m = new Map([['a', 1]]); m.set('b', 2).set('a', 3); m.delete('zz'); const s = new Set([1, 1, 2]); s.add(3); log([...m], m.get('a'), m.size, [...s], [...m.values()], Object.fromEntries(m)); for (const [k, v] of m) log(k, v); m.forEach((v, k) => log(v, k));`);
same('functions as objects', `function f(a, b = 2, ...c) { return [a, b, c.length, arguments.length, this && this.t]; } log(f.length, f.name, f.call({ t: 1 }, 5), f.apply({ t: 2 }, [1, 2, 3, 4]), f.bind({ t: 3 }, 9)(8), new (function K() { this.z = 1; })(), String(function  x ( ) { }));`);
same('sloppy mode', `function f() { y9 = 5; return typeof y9; } log(f(), y9); const fr = Object.freeze({ q: 1 }); fr.q = 2; log(fr.q); if (true) { function hoisted() { return 1; } } log(hoisted());`);
same('tagged templates', "const tag = (s, ...v) => s.raw.join('|') + v.join(','); const o = { t(s) { return this === o && s.length; } }; log(tag`a${1}\\n${2}b`, o.t`x${1}y`);");

test('asynchronous programs', async () => {
  const src = `(async () => { const out = []; const wait = (v, ms) => new Promise(r => setTimeout(() => r(v), ms)); async function* g() { yield 1; yield await wait(2, 1); } for await (const x of g()) out.push(x); out.push(await Promise.all([wait('a', 3), 'b', (async () => 'c')()])); try { await (async () => { throw new Error('no'); })(); } catch ({ message }) { out.push(message); } await null; out.push(await { then(r) { r('thenable'); } }); return JSON.stringify(out); })()`;
  const rt = createRuntime();
  globalThis._b$ = rt.B;
  const plain = await vm.runInThisContext(src);
  assert.equal(await vm.runInThisContext(instrument(src, { sites: rt.sites, file: { id: 0, name: 'x.js' } })), plain);
});
test('lines stay where they were', () => {
  const src = 'let a = 1;\n\n\nfunction f(x) {\n  return (\n    x.y.z\n  );\n}\nf({});';
  const rt = createRuntime(); globalThis._b$ = rt.B;
  try { vm.runInThisContext(`{${instrument(src, { sites: rt.sites, file: { id: 0, name: 'x.js' } })}}`, { filename: 'lines.js' }); assert.fail(); } catch (e) { assert.match(e.stack, /lines\.js:6/); assert.match(e.stack, /lines\.js:9/); }
});
