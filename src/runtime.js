// What the rewritten program calls while it runs. Every function here does what the original expression did and writes a
// row of history. Names are short because they appear in the rewritten code thousands of times; see instrument.js.

import { Trace, MASK } from './trace.js';
import { installModels } from './models.js';

const apply = Reflect.apply;
const construct = Reflect.construct;
const isArray = Array.isArray;
const getProto = Object.getPrototypeOf;
const now = Date.now.bind(Date); // the playground gives programs a clock that can be stopped; ours has to go on
const getDesc = Object.getOwnPropertyDescriptor;
const has = Object.prototype.hasOwnProperty;
const hasOwn = (o, k) => apply(has, o, [k]);

// Property ids live in objects that have no prototype to trip over, but still get V8's fast layout.
export function Ids() {}
Ids.prototype = Object.create(null);

export class Shadow {
  constructor(o, born) {
    this.arr = isArray(o) || ArrayBuffer.isView(o);
    this.ids = this.arr ? [] : new Ids();
    this.props = null; // for names on arrays that are not indices
    this.born = born;
    this.origin = 0;
    this.touch = 0; // the last built-in that may have changed the object behind our back
    this.len = 0;
    this.rest = 0; // where properties without an id of their own came from
    this.map = null; // Map, Set, Storage: key -> id
    this.kind = null; // set by hosts: 'canvas', 'element', …
  }
  get(k) {
    if (!this.arr) return this.ids[k];
    if (typeof k === 'number' || isIndex(k)) {
      if (k < this.ids.length) return this.ids[k] || undefined;
      return this.props ? this.props[k] : undefined;
    }
    if (k === 'length') return this.len || undefined;
    return this.props ? this.props[k] : undefined;
  }
  set(k, id) {
    if (!this.arr) { this.ids[k] = id; return; }
    if ((typeof k === 'number' || isIndex(k)) && k <= this.ids.length + 1000) {
      while (this.ids.length < k) this.ids.push(0);
      this.ids[k] = id;
    } else if (k === 'length') this.len = id;
    else (this.props || (this.props = new Ids()))[k] = id;
  }
}
function isIndex(k) { return typeof k === 'string' && k.length < 11 && String(k >>> 0) === k; }

// Collections of our own: a program may replace Map.prototype.set, and that must not reach us.
const own = C => { class Safe extends C {} for (const k of Reflect.ownKeys(C.prototype)) if (k !== 'constructor') Object.defineProperty(Safe.prototype, k, Object.getOwnPropertyDescriptor(C.prototype, k)); return Safe; };
export const SafeMap = own(Map), SafeWeakMap = own(WeakMap), SafeSet = own(Set), SafeWeakSet = own(WeakSet);

export function createRuntime(options = {}) {
  const sites = options.sites || [];
  if (!sites.length) sites.push({ type: 'NONE' }, { type: 'MISSING' });
  const trace = new Trace(options);
  const shadows = new SafeWeakMap();
  const fnInfo = new SafeWeakMap();
  const infoBySite = [];
  const cells = new SafeWeakMap(); // promise -> { id }
  const genObjs = new SafeWeakMap();
  const genPend = new SafeMap();
  const globals = new SafeMap();
  const reg = new SafeMap(); // site of a function -> the row where it was handed to a built-in
  const modules = new SafeMap(); // file id -> exports
  const cellStack = [];
  const entered = []; // how often each function has been started
  const proxies = new SafeWeakSet();
  const held = []; // arguments waiting while a parameter's default value is worked out
  const dflt = [], dfltV = [];

  const NOARGS = [];
  let calls = 0; // how many program functions have started
  let oldV, oldI, condV, condI;

  let { S, K, A, B: BB, C, N, T, R, X } = trace.cur;
  function turn() {
    trace.grow();
    ({ S, K, A, B: BB, C, N, T, R, X } = trace.cur);
  }
  function node(site, a, b, c, v) {
    const id = trace.n;
    const j = id & MASK;
    if (j === 0) turn();
    trace.n = id + 1;
    S[j] = site; K[j] = B.k; A[j] = a; BB[j] = b; C[j] = c;
    if (typeof v === 'number') N[j] = v;
    else {
      const h = trace.heavy !== null && typeof v === 'object' && v !== null ? trace.heavy.get(v) : undefined;
      T[j] = h ? 2 : 1; N[j] = R.length; R.push(h || v);
    }
    trace.hits[site]++;
    return id;
  }
  // A row with more than three pointers; the list lives in the same chunk as the row.
  function nodeX(site, a, b, list, v) {
    if ((trace.n & MASK) === 0) { const id = node(0, 0, 0, 0, undefined); void id; }
    const x = X.length;
    X.push(list.length);
    for (let i = 0; i < list.length; i++) X.push(list[i]);
    return node(site, a, b, x, v);
  }

  // Is this something large? Then the table may have to let go of it one day.
  function weigh(v) {
    if (typeof v !== 'object' || v === null || proxies.has(v)) return;
    if (isArray(v)) { if (v.length >= 1000) trace.weigh(v, v.length * 24, `a list of ${v.length} items, no longer kept`); } else if (ArrayBuffer.isView(v)) { if (v.byteLength >= 16384) trace.weigh(v, v.byteLength, `${v.constructor ? v.constructor.name : 'a buffer'} of ${v.byteLength} bytes, no longer kept`); }
  }
  function shadowOf(o) {
    let sh = shadows.get(o);
    if (sh === undefined) {
      sh = new Shadow(o, trace.n);
      if (host.classify) sh.kind = host.classify(o);
      shadows.set(o, sh);
    }
    return sh;
  }
  const isObj = o => (typeof o === 'object' && o !== null) || typeof o === 'function';
  const same = (a, b) => a === b || (a !== a && b !== b);

  // The value a negative id stands for.
  function staticValue(id) {
    const s = sites[-id];
    if (!s) return undefined;
    if ('val' in s) return s.val;
    if (s.type === 'FN' || s.type === 'CLASS') { const n = s.node, name = n.id ? n.id.name : ''; return (s.val = Object.defineProperty(() => {}, 'name', { value: name })); }
    return (s.val = literalValue(s));
  }
  const valueOf = id => (id > 0 ? trace.value(id) : staticValue(id));

  // Every error gets a row the moment it appears, so that its story can be told later.
  const errRows = new SafeWeakMap(); // error -> row
  const faults = new SafeMap(); // row -> what went wrong there
  function blame(e, s, what, id, ids) {
    if (typeof e !== 'object' || e === null || errRows.has(e)) return e;
    const r = nodeX(what === 'native' ? s + 1 : s, 0, what === 'native' ? 0 : id, ids || [0], e);
    faults.set(r, { s, what, id: what === 'native' ? 0 : id });
    if (faults.size > 20000) faults.delete(faults.keys().next().value);
    errRows.set(e, r);
    if (host.onError) host.onError(e, r);
    return e;
  }
  // Do what cannot be done to null or undefined, and keep the error it causes.
  function fault(s, id, what, o, k, v) {
    try { if (what === 'get') void o[k]; else o[k] = v; } catch (e) { throw blame(e, s, what, id); }
  }
  function notCallable(s, id, what = 'is not a function') {
    const n = sites[s].node;
    const c = n.callee || n;
    const text = calleeText(c, sites[s].file.src);
    return blame(new TypeError(`${text} ${what}`), s, 'call', id);
  }

  // Is there no way to go through v one by one? Without running a getter: the engine will do that itself.
  function noItems(v) {
    if (v === null || v === undefined) return true;
    if (typeof v === 'string' || isArray(v)) return false;
    if (!isObj(v)) return typeof v[Symbol.iterator] !== 'function';
    for (let p = v; p !== null; p = getProto(p)) {
      if (proxies.has(p)) return false;
      const d = getDesc(p, Symbol.iterator);
      if (d) return !d.get && !d.set && typeof d.value !== 'function';
    }
    return true;
  }
  function cannotIterate(s, v, id) {
    const n = sites[s], of = n.of || n.node.right;
    const text = of ? calleeText(of, n.file.src) : '.for';
    return blame(new TypeError(`${text === '(intermediate value)' ? (isObj(v) ? 'object' : String(v)) : text} is not iterable`), s, 'iterate', id);
  }
  // `const { a } = null`
  function cannotTake(s, v, id) {
    const n = sites[s], p = n.node.properties[0];
    const key = p && p.type !== 'RestElement' && !p.computed ? `property '${p.key.type === 'Identifier' ? p.key.name : p.key.value}' of ` : '';
    const text = n.of ? calleeText(n.of, n.file.src) : n.round ? '.for' : v === null ? 'object null' : 'undefined';
    return blame(new TypeError(`Cannot destructure ${key}'${text}' as it is ${v}.`), s, 'take', id);
  }

  const info = (s) => {
    let i = infoBySite[s];
    if (!i) {
      const n = sites[s].node;
      infoBySite[s] = i = { s, gen: !!n.generator, async: !!n.async && !n.generator, cls: n.type.startsWith('Class'), ctor: false };
      if (i.cls) i.ctor = n.body.body.some(m => m.type === 'MethodDefinition' && m.kind === 'constructor');
    }
    return i;
  };

  // ---- calls -------------------------------------------------------------------------------------------------------

  // `function area({ width }) {…}` called without anything to take apart fails before its body starts. The engine says
  // so; this finds out which argument it was.
  function unfit(inf, args, ids) {
    const seek = (p, v, id, given) => {
      if (p.type === 'AssignmentPattern') { if (v === undefined) return null; p = p.left; }
      if (p.type === 'ArrayPattern') return noItems(v) ? { s: given, id, what: 'iterate' } : null;
      if (p.type !== 'ObjectPattern') return null;
      if (v === null || v === undefined) return { s: given, id, what: 'take' };
      for (const q of p.properties) {
        if (q.type === 'RestElement' || q.computed || !isObj(v) || proxies.has(v)) continue;
        const k = q.key.type === 'Identifier' ? q.key.name : String(q.key.value), d = getDesc(v, k);
        if (d && !('value' in d)) continue;
        const x = d ? d.value : k in v ? v[k] : undefined;
        const t = q.value.type === 'AssignmentPattern' ? q.value.left : q.value;
        if (!t.type.endsWith('Pattern') || (x === undefined && t !== q.value) || (x !== undefined && x !== null && !isObj(x))) continue;
        if (!t.tsid) { const file = sites[given].file; sites.push({ type: 'TAKE', node: t, file, of: k }, { type: 'SPREAD', node: t, file, name: k }); t.tsid = sites.length - 2; }
        const r = seek(q.value, x, B.dg(t.tsid, v, id, k, x), t.tsid + 1);
        if (r) return r;
      }
      return null;
    };
    let fn = sites[inf.s].node;
    if (fn.type.startsWith('Class')) { const m = fn.body.body.find(x => x.type === 'MethodDefinition' && x.kind === 'constructor'); if (!m) return null; fn = m.value; }
    const ps = fn.params || [];
    for (let i = 0; i < ps.length; i++) {
      if (ps[i].type === 'RestElement' || ps[i].type === 'Identifier') continue;
      const t = ps[i].type === 'AssignmentPattern' ? ps[i].left : ps[i];
      const r = seek(ps[i], args[i], i < args.length ? ids[i] || 0 : t.sid ? -t.sid : 0, t.sid || 0);
      if (r && r.s) return r;
    }
    return null;
  }
  function neverStarted(e, inf, args, ids, c) {
    if (!(e instanceof TypeError) || errRows.has(e)) return;
    const h = held[held.length - 1];
    if (B.pend !== ids && !(h && h.ids === ids)) return;
    if (h && h.ids === ids) held.pop();
    const u = unfit(inf, args, ids);
    if (u) { const k = B.k; B.k = c; blame(e, u.s, u.what, u.id); B.k = k; }
  }

  // f is one of the program's own functions
  function invoke(s, inf, f, fi, th, ti, args, ids) {
    const k0 = B.k;
    const c = nodeX(s, fi, 0, cat(ti, ids), undefined);
    let r;
    if (inf.gen) genPend.set(inf.s, { ids, ti, k: c });
    B.k = c; B.pend = ids; B.pt = ti; B.t = 0;
    const d = ++B.deep;
    if (inf.async) cellStack[d] = null;
    try { r = apply(f, th, args); if (inf.async && B.pend === ids) { const u = unfit(inf, args, ids); if (u) B.expect = { ...u, k: c }; } } catch (e) { neverStarted(e, inf, args, ids, c); throw e; } finally { B.k = k0; B.pend = null; B.deep = d - 1; }
    if (inf.async && cellStack[d]) cells.set(r, cellStack[d]);
    if (inf.gen) { genObjs.set(r, inf); B.t = -inf.s; }
    B.t = node(s + 1, B.t, c, 0, r);
    return r;
  }
  function direct(s, f, fi, args, ids) {
    const k0 = B.k;
    const c = nodeX(s, fi, 0, cat(0, ids), undefined);
    let r;
    B.k = c; B.pend = ids; B.pt = 0; B.t = 0;
    const d = ++B.deep;
    try { r = apply(f, undefined, args); } catch (e) { neverStarted(e, info(fnInfo.get(f) ? fnInfo.get(f).s : -fi), args, ids, c); throw e; } finally { B.k = k0; B.pend = null; B.deep = d - 1; }
    B.t = node(s + 1, B.t, c, 0, r);
    return r;
  }
  // The id of what another file exports under a name, also when it only passes it on.
  function exported(from, spec, name, depth) {
    const f = host.resolve && depth < 20 ? host.resolve(from, spec) : null;
    const m = f != null ? modules.get(f) : undefined;
    if (!m) return 0;
    if (m.table[name]) { try { return m.table[name]() || 0; } catch { return 0; } } // not initialised yet
    for (const [out, src, inner] of m.fwd || []) {
      if (out === name) return exported(m.file, src, inner, depth + 1);
      if (out === '*' && name !== 'default') { const id = exported(m.file, src, name, depth + 1); if (id) return id; }
    }
    return 0;
  }
  function callAny(s, f, fi, th, ti, args, ids) {
    if (typeof f !== 'function') throw notCallable(s, fi);
    const inf = fnInfo.get(f);
    if (inf !== undefined) return invoke(s, inf, f, fi, th, ti, args, ids);
    const m = models.get(f);
    if (m !== undefined) return m(s, f, th, ti, args, ids, fi);
    return native(s, f, th, ti, args, ids, fi);
  }
  // f is a built-in, or code we have not rewritten
  function native(s, f, th, ti, args, ids, fi = 0) {
    const k0 = B.k, d = B.deep;
    B.pend = null;
    let r;
    note(s, args, ids);
    const c0 = calls;
    B.t = 0;
    B.deep = d + 1;
    try { r = apply(f, th, args); } catch (e) { B.k = k0; throw blame(e, s, 'native', 0, cat(ti, ids)); } finally { B.k = k0; B.deep = d; }
    const back = calls !== c0 ? B.t : 0; // what the last callback returned
    const list = cat(ti, ids);
    if (back) list.push(back);
    weigh(r);
    const id = B.t = nodeX(s + 1, 0, fi > 0 ? -1 : 0, list, r);
    if (!pure.has(f)) touch(id, th, args);
    if (host.called && typeof th === 'object' && th !== null) { const sh = shadowOf(th); if (sh.kind !== null) host.called(sh, f, th, args, ids, id, r); }
    return r;
  }
  function touch(id, th, args) {
    if (typeof th === 'object' && th !== null) shadowOf(th).touch = id;
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (typeof a === 'object' && a !== null) { const sh = shadows.get(a); if (sh) sh.touch = id; }
    }
  }
  // Remember who was given a callback, so that "the timer fired" can say which timer.
  function note(s, args, ids) {
    for (let i = 0; i < args.length; i++) {
      if (typeof args[i] === 'function') {
        const inf = fnInfo.get(args[i]);
        if (inf) reg.set(inf.s, nodeX(s, 0, 0, cat(0, ids), undefined));
      }
    }
  }
  const pure = new SafeSet();

  // Give a program function its arguments' ids when a built-in calls it for us (map, sort, then …).
  function callback(s, cb, idsFor, after) {
    const inf = typeof cb === 'function' ? fnInfo.get(cb) : undefined;
    if (!inf) return cb;
    return function (...args) {
      const k0 = B.k;
      const ids = idsFor(args);
      B.k = nodeX(s, -inf.s, 0, cat(0, ids), args[0]);
      B.pend = ids; B.pt = 0; B.t = 0;
      const d = ++B.deep;
      if (inf.async) cellStack[d] = null;
      try {
        const r = apply(cb, this, args);
        if (inf.async && cellStack[d]) cells.set(r, cellStack[d]);
        B.pend = null;
        if (after) after(B.t, r, args);
        return r;
      } finally { B.k = k0; B.pend = null; B.deep = d - 1; }
    };
  }

  function ctorOwner(C0) { // the class whose constructor will really receive the arguments
    let c = C0;
    for (let i = 0; i < 50 && typeof c === 'function'; i++) {
      const inf = fnInfo.get(c);
      if (!inf) return null;
      if (!inf.cls || inf.ctor) return inf;
      if (!sites[inf.s].node.superClass) return null;
      c = getProto(c);
    }
    return null;
  }
  function make(s, C0, ci, args, ids) {
    if (typeof C0 !== 'function') throw notCallable(s, ci, 'is not a constructor');
    const k0 = B.k;
    const c = nodeX(s, ci, 0, cat(0, ids), undefined);
    const inf = fnInfo.get(C0);
    const m = inf ? undefined : models.get(C0);
    let r;
    const d = B.deep;
    if (inf) {
      B.k = c;
      if (ctorOwner(C0)) { B.pend = ids; B.pt = c; }
      B.lastNew = c;
    } else { note(s, args, ids); B.pend = null; }
    B.deep = d + 1;
    try {
      r = m && m.make ? m.make(s, C0, args, ids) : construct(C0, args);
    } catch (e) {
      if (e instanceof TypeError && / is not a constructor$/.test(e.message) && !fnInfo.has(C0) && !C0.prototype) throw notCallable(s, ci, 'is not a constructor');
      if (inf) neverStarted(e, inf, args, ids, c);
      B.k = k0;
      throw inf ? e : blame(e, s, 'native', 0, cat(0, ids));
    } finally { B.k = k0; B.pend = null; B.deep = d; }
    weigh(r);
    trace.complete(c, r);
    B.t = node(s + 1, 0, c, 0, r);
    const sh = !proxies.has(r) && ((inf && isObj(r)) || r instanceof Map || r instanceof Set || r instanceof Date || r instanceof Error) ? shadowOf(r) : shadows.get(r);
    if (sh) sh.origin = B.t;
    return r;
  }

  // ---- reading and writing properties ------------------------------------------------------------------------------

  // Which row explains o[k], given that it holds v?
  function lookup(o, k, v) {
    if (proxies.has(o)) return 0;
    let p = o;
    for (let depth = 0; depth < 20; depth++) {
      const sh = shadows.get(p);
      if (sh !== undefined) {
        let id = sh.get(k);
        if (id === undefined && sh.map && typeof k === 'string') id = sh.map.get(k);
        if (id !== undefined) {
          if (sh.touch !== 0 && (id < 0 ? sh.touch > sh.born : sh.touch > id) && !same(valueOf(id), v)) return sh.touch;
          return id;
        }
        if ((sh.touch !== 0 || sh.rest !== 0) && v !== undefined && hasOwn(p, k)) return sh.touch || sh.rest;
      }
      if (typeof v === 'function' || v === undefined) return 0;
      if (depth === 0 && hasOwn(p, k)) return 0;
      p = getProto(p);
      if (p === null || proxies.has(p)) return 0;
    }
    return 0;
  }
  function getStatic(s, o, io, k) {
    const c0 = calls, k0 = B.k;
    if (o === null || o === undefined) fault(s, io, 'get', o, k);
    B.pend = null;
    const v = o[k];
    let a = 0;
    if (calls !== c0) { a = B.t; B.k = k0; } else if (typeof o === 'object' || typeof o === 'function') a = lookup(o, k, v);
    B.t = node(s, a, io, 0, v);
    return v;
  }
  function getComputed(s, o, io, k, ik) {
    const c0 = calls, k0 = B.k;
    if (o === null || o === undefined) fault(s, io, 'get', o, k);
    else if (typeof k === 'object' && k !== null) k = toKey(k);
    B.pend = null;
    const v = o[k];
    let a = 0;
    if (calls !== c0) { a = B.t; B.k = k0; } else if (typeof o === 'object' || typeof o === 'function') a = lookup(o, k, v);
    B.t = node(s, a, io, ik, v);
    return v;
  }
  function stored(s, o, io, k, ik, v, iv) {
    const sh = shadowOf(o);
    const prev = sh.get(k);
    const id = ik === 0 ? node(s, iv, io, prev === undefined ? 0 : prev, v) : nodeX(s, iv, io, [ik, prev === undefined ? 0 : prev], v);
    sh.set(k, id);
    if (sh.arr && typeof k !== 'symbol' && !(k < sh.ids.length - 1) && k !== 'length') sh.len = id;
    if (sh.kind !== null) host.stored(sh, o, k, v, id);
    return id;
  }
  let loose; // assignment in sloppy mode ignores failures instead of throwing
  try { loose = new Function('o', 'k', 'v', 'o[k]=v'); } catch { loose = (o, k, v) => { if (!isObj(o)) return; Reflect.set(o, k, v, o); }; }

  function put(strict, s, o, io, k, ik, v, iv) {
    const c0 = calls, k0 = B.k;
    if (o === null || o === undefined) fault(s, io, 'set', o, k, v);
    else if (typeof k === 'object' && k !== null) k = toKey(k);
    B.pend = null;
    if (strict) o[k] = v; else loose(o, k, v);
    if (calls !== c0) B.k = k0;
    if (typeof o === 'object' || typeof o === 'function') {
      const id = stored(s, o, io, k, ik, v, iv);
      if (typeof v === 'function') { const inf = fnInfo.get(v); if (inf) reg.set(inf.s, id); }
    }
    B.t = iv;
    return v;
  }

  // ---- the vocabulary of rewritten programs ------------------------------------------------------------------------

  const B = {
    t: 0, k: 0, pend: null, pt: 0, ti: 0, deep: 0, o: undefined, oid: 0, badGet: 0, yid: 0, cv: undefined, sent: 0,
    thrown: null, lastNew: 0, expect: null,
    H: { because: 'argument not passed' },
    stopAt: 0,

    go(s) { trace.sitesUpTo(sites.length); if (B.deep === 0) B.k = 0; B.pend = null; void s; },
    v(v, i) { B.t = i; return v; },
    su(v, i) { B.t = i; B.pend = null; return v; },
    old() { B.t = oldI; return oldV; },
    d(s, v, i) { return (B.t = node(s, i, 0, 0, v)); },

    gv(s, v) {
      const g = globals.get(sites[s].name);
      B.t = node(s, g !== undefined && same(g.v, v) ? g.id : 0, 0, 0, v);
      return v;
    },
    gs(name, v, i = B.t, s = 0) {
      globals.set(name, { v, id: s ? node(s, i, 0, 0, v) : i });
      B.t = i;
      return v;
    },
    ex(site, table, fwd) { const f = sites[site].file; modules.set(f.id, { table, fwd, file: f }); },
    im(s, v, spec, name) {
      let id = 0;
      id = exported(sites[s].file, spec, name, 0);
      B.t = node(s, id, 0, 0, v);
      return v;
    },

    // operators
    add(s, a, ia, b, ib) { const c = calls, k = B.k; const r = a + b; if (calls !== c) return conv(s, a, ia, b, ib, r, k); B.t = node(s, ia, ib, 0, r); return r; },
    sub(s, a, ia, b, ib) { const c = calls, k = B.k; const r = a - b; if (calls !== c) return conv(s, a, ia, b, ib, r, k); B.t = node(s, ia, ib, 0, r); return r; },
    mul(s, a, ia, b, ib) { const c = calls, k = B.k; const r = a * b; if (calls !== c) return conv(s, a, ia, b, ib, r, k); B.t = node(s, ia, ib, 0, r); return r; },
    div(s, a, ia, b, ib) { const c = calls, k = B.k; const r = a / b; if (calls !== c) return conv(s, a, ia, b, ib, r, k); B.t = node(s, ia, ib, 0, r); return r; },
    mod(s, a, ia, b, ib) { const c = calls, k = B.k; const r = a % b; if (calls !== c) return conv(s, a, ia, b, ib, r, k); B.t = node(s, ia, ib, 0, r); return r; },
    exp(s, a, ia, b, ib) { const c = calls, k = B.k; const r = a ** b; if (calls !== c) return conv(s, a, ia, b, ib, r, k); B.t = node(s, ia, ib, 0, r); return r; },
    and(s, a, ia, b, ib) { const c = calls, k = B.k; const r = a & b; if (calls !== c) return conv(s, a, ia, b, ib, r, k); B.t = node(s, ia, ib, 0, r); return r; },
    or(s, a, ia, b, ib) { const c = calls, k = B.k; const r = a | b; if (calls !== c) return conv(s, a, ia, b, ib, r, k); B.t = node(s, ia, ib, 0, r); return r; },
    xor(s, a, ia, b, ib) { const c = calls, k = B.k; const r = a ^ b; if (calls !== c) return conv(s, a, ia, b, ib, r, k); B.t = node(s, ia, ib, 0, r); return r; },
    shl(s, a, ia, b, ib) { const c = calls, k = B.k; const r = a << b; if (calls !== c) return conv(s, a, ia, b, ib, r, k); B.t = node(s, ia, ib, 0, r); return r; },
    shr(s, a, ia, b, ib) { const c = calls, k = B.k; const r = a >> b; if (calls !== c) return conv(s, a, ia, b, ib, r, k); B.t = node(s, ia, ib, 0, r); return r; },
    ushr(s, a, ia, b, ib) { const c = calls, k = B.k; const r = a >>> b; if (calls !== c) return conv(s, a, ia, b, ib, r, k); B.t = node(s, ia, ib, 0, r); return r; },
    eq(s, a, ia, b, ib) { const c = calls, k = B.k; const r = a == b; if (calls !== c) return conv(s, a, ia, b, ib, r, k); B.t = node(s, ia, ib, 0, r); return r; }, // eslint-disable-line eqeqeq
    ne(s, a, ia, b, ib) { const c = calls, k = B.k; const r = a != b; if (calls !== c) return conv(s, a, ia, b, ib, r, k); B.t = node(s, ia, ib, 0, r); return r; }, // eslint-disable-line eqeqeq
    seq(s, a, ia, b, ib) { const r = a === b; B.t = node(s, ia, ib, 0, r); return r; },
    sne(s, a, ia, b, ib) { const r = a !== b; B.t = node(s, ia, ib, 0, r); return r; },
    lt(s, a, ia, b, ib) { const c = calls, k = B.k; const r = a < b; if (calls !== c) return conv(s, a, ia, b, ib, r, k); B.t = node(s, ia, ib, 0, r); return r; },
    gt(s, a, ia, b, ib) { const c = calls, k = B.k; const r = a > b; if (calls !== c) return conv(s, a, ia, b, ib, r, k); B.t = node(s, ia, ib, 0, r); return r; },
    le(s, a, ia, b, ib) { const c = calls, k = B.k; const r = a <= b; if (calls !== c) return conv(s, a, ia, b, ib, r, k); B.t = node(s, ia, ib, 0, r); return r; },
    ge(s, a, ia, b, ib) { const c = calls, k = B.k; const r = a >= b; if (calls !== c) return conv(s, a, ia, b, ib, r, k); B.t = node(s, ia, ib, 0, r); return r; },
    in(s, a, ia, b, ib) { const k = B.k; let r; try { r = a in b; } catch (e) { throw blame(e, s, 'op', ib, [ia, ib]); } B.k = k; B.t = node(s, ia, ib, 0, r); return r; },
    inst(s, a, ia, b, ib) { const k = B.k; let r; try { r = a instanceof b; } catch (e) { throw blame(e, s, 'op', ib, [ia, ib]); } B.k = k; B.t = node(s, ia, ib, 0, r); return r; },
    neg(s, v, i) { const c = calls, k = B.k; const r = -v; if (calls !== c) { B.k = k; i = B.t; } B.t = node(s, i, 0, 0, r); return r; },
    pos(s, v, i) { const c = calls, k = B.k; const r = +v; if (calls !== c) { B.k = k; i = B.t; } B.t = node(s, i, 0, 0, r); return r; },
    not(s, v, i) { const c = calls, k = B.k; const r = ~v; if (calls !== c) { B.k = k; i = B.t; } B.t = node(s, i, 0, 0, r); return r; },
    un(s, r, i) { B.t = node(s, i, 0, 0, r); return r; },
    inc(s, v, i, d) {
      const k = B.k;
      let r = v;
      oldV = d > 0 ? r++ : r--;
      oldI = i;
      B.k = k;
      B.t = node(s, i, 0, 0, r);
      return r;
    },
    ui(s, o, io, k, ik, d, post) { return update(true, s, o, io, k, ik, d, post); },
    us(s, o, io, k, ik, d, post) { return update(false, s, o, io, k, ik, d, post); },
    tp(s, ...r) {
      const q = sites[s].quasis || (sites[s].quasis = sites[s].node.quasis.map(x => x.value.cooked));
      const k = B.k;
      let out = q[0];
      const ids = [];
      for (let i = 0, j = 1; i < r.length; i += 2, j++) { out += `${r[i]}` + q[j]; ids.push(r[i + 1]); }
      B.k = k;
      B.t = nodeX(s, 0, 0, ids, out);
      return out;
    },

    // conditions
    c(s, v, i) { condV = v; condI = i; B.k = node(s, i, 0, 0, v); return v; },
    cn(s, v, i) { condV = v; condI = i; B.k = node(s, i, 0, 0, v); return v === null || v === undefined; },
    sv() { B.t = condI; return condV; },
    sw(s, v, i) { B.k = node(s, i, 0, 0, v); return v; },
    j(s, k, v, i) { const br = B.k; B.k = k; B.t = node(s, i, br, 0, v); return v; },
    lc(s, v, i, k, n) {
      if (k >= 0) B.k = k;
      B.k = node(s, i, n, 0, v);
      if ((n & 1023) === 0 || (trace.n & 0xfff) === 0) tick();
      return v;
    },
    uo(s, i, v) { B.t = node(s, i, 0, 0, undefined); void v; return undefined; },
    // the start of a loop over things: round 0
    e0(s, v, i, of) {
      B.pend = null;
      if (of && noItems(v)) throw cannotIterate(s, v, i);
      node(s, i, 0, 0, v);
      return v;
    },
    ds(s, v, i, arr) {
      if (arr) {
        if (noItems(v)) {
          if (isObj(v) && sites[s].of) throw cannotIterate(s, v, i);
          B.expect = { s, id: i, what: 'iterate', k: B.k }; // the engine words these well itself
        }
      } else if (v === null || v === undefined) throw cannotTake(s, v, i);
      return v;
    },
    it(s, i, k, n) { if (k >= 0) B.k = k; B.k = node(s, i, n, 0, true); if ((n & 1023) === 0) tick(); },
    oi(s, src, i, n, x, isOf) {
      let a = 0;
      if (isOf) {
        if (isArray(src) || ArrayBuffer.isView(src)) a = lookup(src, n - 1, x);
        else if (typeof src === 'object' && src !== null) {
          if (genObjs.has(src)) a = B.yid;
          else { const m = iterators.get(src); if (m) a = m(n - 1, x); else { const sh = shadows.get(src); if (sh && sh.map) a = mapItem(sh, src, x); } }
        }
      }
      B.t = node(s, a, i, 0, x);
      return B.t;
    },

    // properties
    gp: getStatic,
    g: getComputed,
    gn(s, k) { // the function of a method call; the object is in B.o
      const o = B.o;
      if (o === null || o === undefined) fault(s, B.oid, 'get', o, k);
      const c0 = calls, k0 = B.k;
      B.pend = null;
      const f = o[k];
      if (calls !== c0) B.k = k0;
      if (typeof f !== 'function') B.badGet = node(s, isObj(o) ? lookup(o, k, f) : 0, B.oid, 0, f);
      return f;
    },
    gf(s, k, ik) {
      const o = B.o;
      if (o === null || o === undefined) fault(s, B.oid, 'get', o, k);
      const c0 = calls, k0 = B.k;
      B.pend = null;
      const f = o[k];
      if (calls !== c0) B.k = k0;
      if (typeof f !== 'function') B.badGet = node(s, isObj(o) ? lookup(o, k, f) : 0, B.oid, ik, f);
      return f;
    },
    ss(s, o, io, k, v, iv) { return put(true, s, o, io, k, 0, v, iv); },
    zs(s, o, io, k, v, iv) { return put(false, s, o, io, k, 0, v, iv); },
    s(s, o, io, k, ik, v, iv) { return put(true, s, o, io, k, ik, v, iv); },
    z(s, o, io, k, ik, v, iv) { return put(false, s, o, io, k, ik, v, iv); },
    po(o, k, i) { B.t = i; return o === null || o === undefined || typeof k !== 'object' || k === null ? k : toKey(k); },
    sk(s, o, io, k, ik, id) { // the language itself has just stored something in o[k]
      if (!isObj(o) || (typeof k === 'object' && k !== null) || proxies.has(o)) return;
      const d = findData(o, k);
      stored(s, o, io, k, ik, d ? d.value : undefined, id);
    },
    pk(k, i) { B.t = i; return typeof k === 'object' && k !== null || typeof k === 'function' ? toKey(k) : k; },
    pg(s, o, io, k, v) { // a private member; only the class itself may read it, so it already has
      const sh = isObj(o) ? shadows.get(o) : undefined;
      const id = sh ? sh.get(k) : undefined;
      B.t = node(s, id === undefined ? 0 : id, io, 0, v);
      return v;
    },
    ps(s, o, io, k, v, iv) { stored(s, o, io, k, 0, v, iv); B.t = iv; return v; },
    de(s, o, io, k, ik, r) {
      if (isObj(o)) {
        const sh = shadows.get(o);
        if (sh) { const id = nodeX(s, 0, io, [ik, sh.get(k) || 0], undefined); if (sh.arr) sh.set(k, id); else { delete sh.ids[k]; (sh.gone || (sh.gone = new SafeMap())).set(k, id); } }
      }
      B.t = node(s, 0, io, 0, r);
      return r;
    },

    // literals of objects, arrays, functions
    p(t, v, i) { t.push(i); return v; },
    ck(t, k, ik) { const key = typeof k === 'object' && k !== null || typeof k === 'function' ? toKey(k) : k; t.push({ key }); B.t = ik; return key; },
    os(t, v, i) { t.push({ from: v, i }); return v; },
    sp(t, v, i, s) {
      const k0 = B.k;
      const out = [];
      if (isArray(v) && v[Symbol.iterator] === Array.prototype[Symbol.iterator]) {
        for (const x of v) out.push(x);
        const sh = shadows.get(v);
        for (let j = 0; j < out.length; j++) t.push((sh && lookup(v, j, out[j])) || i);
        return out;
      }
      if (noItems(v)) throw cannotIterate(s, v, i);
      const isArgs = isObj(v) && Object.prototype.toString.call(v) === '[object Arguments]';
      const isGen = isObj(v) && genObjs.has(v);
      const it = isObj(v) ? iterators.get(v) : undefined;
      const sh = isObj(v) ? shadows.get(v) : undefined;
      for (const x of v) {
        out.push(x);
        t.push((isArgs ? lookup(v, String(out.length - 1), x) : isGen ? B.yid : it ? it(out.length - 1, x) : sh && sh.map ? mapItem(sh, v, x) : 0) || i);
      }
      B.k = k0;
      return out;
    },
    O(s, t, o) {
      const sh = new Shadow(o, trace.n);
      const plan = sites[s].plan || (sites[s].plan = objectPlan(sites[s].node));
      let j = 0, mix = null;
      for (let q = 0; q < plan.length; q++) {
        const p = plan[q];
        if (p.kind === 'spread') {
          const m = t[j++];
          (mix || (mix = [])).push(m.i);
          copyIds(sh, m.from, o);
          sh.rest = m.i;
          continue;
        }
        let key = p.name;
        if (p.computed) key = t[j++].key;
        if (p.kind === 'method') { if (p.fn.fsid && typeof o[key] === 'function') fnInfo.set(o[key], info(p.fn.fsid)); sh.set(key, -p.fn.fsid); continue; }
        if (p.kind === 'skip') continue;
        const id = t[j++];
        sh.set(key, p.psid && id >= 0 ? node(p.psid, id, 0, 0, o[key]) : id);
      }
      shadows.set(o, sh);
      if (mix) { const n = Object.keys(o).length; if (n >= 500) trace.weigh(o, n * 80, `an object with ${n} properties, no longer kept`); }
      B.t = mix ? nodeX(s, 0, 0, mix, o) : node(s, 0, 0, 0, o);
      sh.origin = B.t;
      return o;
    },
    A(s, t, a) {
      const sh = new Shadow(a, trace.n);
      if (t !== null) {
        const els = sites[s].node.elements;
        if (els.includes(null)) { let j = 0; for (let i = 0; i < els.length && els[i]?.type !== 'SpreadElement'; i++) if (els[i]) sh.ids[i] = t[j++]; } else sh.ids = t.slice();
      }
      shadows.set(a, sh);
      weigh(a);
      B.t = node(s, 0, 0, 0, a);
      sh.origin = B.t;
      return a;
    },
    A0(s, a) {
      const sh = new Shadow(a, trace.n);
      const ids = sh.ids;
      for (let i = 0; i < a.length; i++) ids.push(-(s + 1 + i));
      shadows.set(a, sh);
      B.t = node(s, 0, 0, 0, a);
      sh.origin = B.t;
      return a;
    },
    F(s, f) { fnInfo.set(f, info(s)); return f; },
    nm(f, t) { const k = t[t.length - 1].key; return B.nm2(f, typeof k === 'symbol' ? (k.description === undefined ? '' : `[${k.description}]`) : String(k)); },
    nf(f, k) { return B.nm2(f, typeof k === 'symbol' ? (k.description === undefined ? '' : `[${k.description}]`) : String(k)); },
    nm2(f, name) {
      const d = Object.getOwnPropertyDescriptor(f, 'name');
      if (!d || (d.configurable && 'value' in d && typeof d.value === 'string')) Object.defineProperty(f, 'name', { value: name, configurable: true, enumerable: false, writable: false });
      return f;
    },
    C(s, c) {
      fnInfo.set(c, info(s));
      const plan = sites[s].plan || (sites[s].plan = sites[s].node.body.body
        .filter(m => m.type === 'MethodDefinition' && m.kind === 'method' && !m.computed && m.key.type !== 'PrivateIdentifier')
        .map(m => ({ name: m.key.type === 'Identifier' ? m.key.name : String(m.key.value), st: m.static, fn: m.value })));
      for (const m of plan) {
        const d = Object.getOwnPropertyDescriptor(m.st ? c : c.prototype, m.name);
        if (d && typeof d.value === 'function' && m.fn.fsid) fnInfo.set(d.value, info(m.fn.fsid));
      }
      B.t = -s;
      return c;
    },
    fd(s, o, k, v, i) {
      const sh = shadowOf(o);
      sh.set(typeof k === 'object' ? String(k) : k, node(s, i, 0, 0, v));
      return v;
    },

    // taking things apart
    dv(o, k) {
      if (o === null || o === undefined) return undefined;
      const d = isObj(o) ? findData(o, k) : undefined;
      return d ? d.value : undefined;
    },
    dg(s, o, io, k, v) {
      const a = isObj(o) ? (genObjs.has(o) ? B.yid : iterators.has(o) || !(isArray(o) || typeof k === 'string') ? 0 : lookup(o, k, v)) : 0;
      return node(s, a, io, 0, v);
    },
    dr(s, o, io, n, r) {
      const id = node(s, 0, io, 0, r);
      if (isArray(r)) { const sh = shadowOf(r); for (let i = 0; i < r.length; i++) sh.ids[i] = (isArray(o) ? lookup(o, n + i, r[i]) : 0) || io; }
      return id;
    },
    dor(s, o, io, r) {
      const id = node(s, 0, io, 0, r);
      if (isObj(r)) { const sh = shadowOf(r); copyIds(sh, o, r); sh.rest = io; }
      return id;
    },

    // calls
    f0(s, f, fi) { return callAny(s, f, fi, undefined, 0, [], []); },
    f1(s, f, fi, a, ia) { return callAny(s, f, fi, undefined, 0, [a], [ia]); },
    f2(s, f, fi, a, ia, b, ib) { return callAny(s, f, fi, undefined, 0, [a, b], [ia, ib]); },
    f3(s, f, fi, a, ia, b, ib, c, ic) { return callAny(s, f, fi, undefined, 0, [a, b, c], [ia, ib, ic]); },
    fN(s, f, fi, ...r) { const h = halves(r); return callAny(s, f, fi, undefined, 0, h.a, h.i); },
    fS(s, f, fi, ids, args) { return callAny(s, f, fi, undefined, 0, args, ids); },
    d0(s, f, fi) { return direct(s, f, fi, [], []); },
    d1(s, f, fi, a, ia) { return direct(s, f, fi, [a], [ia]); },
    d2(s, f, fi, a, ia, b, ib) { return direct(s, f, fi, [a, b], [ia, ib]); },
    d3(s, f, fi, a, ia, b, ib, c, ic) { return direct(s, f, fi, [a, b, c], [ia, ib, ic]); },
    dN(s, f, fi, ...r) { const h = halves(r); return direct(s, f, fi, h.a, h.i); },
    m0(s, o, io, f) { return method(s, f, o, io, [], []); },
    m1(s, o, io, f, a, ia) { return method(s, f, o, io, [a], [ia]); },
    m2(s, o, io, f, a, ia, b, ib) { return method(s, f, o, io, [a, b], [ia, ib]); },
    m3(s, o, io, f, a, ia, b, ib, c, ic) { return method(s, f, o, io, [a, b, c], [ia, ib, ic]); },
    mN(s, o, io, f, ...r) { const h = halves(r); return method(s, f, o, io, h.a, h.i); },
    mS(s, o, io, f, ids, args) { return method(s, f, o, io, args, ids); },
    nw(s, c, ci, ...r) { const h = halves(r); return make(s, c, ci, h.a, h.i); },
    nS(s, c, ci, ids, args) { return make(s, c, ci, args, ids); },
    sc(s, c, ids, id) {
      const parent = c ? getProto(c) : null;
      B.k = nodeX(s, 0, 0, cat(id, ids), undefined);
      if (parent && ctorOwner(parent)) { B.pend = ids; B.pt = id; } else B.pend = null;
      return NOARGS;
    },
    nx(s) { B.expect = { s, id: 0, what: 'native', k: B.k }; B.pend = null; return 0; },
    na(s, v, i, ids) { B.pend = null; B.expect = null; B.t = nodeX(s, 0, 0, ids ? cat(i, ids) : [i], v); return v; },

    // inside functions
    en(s) {
      calls++;
      entered[s] = (entered[s] || 0) + 1;
      const p = B.pend;
      if (p !== null) { B.pend = null; B.ti = B.pt; return p; }
      if (B.deep === 0) B.k = 0;
      B.k = node(s, reg.get(s) || 0, 0, 0, undefined);
      B.ti = B.k;
      return NOARGS;
    },
    // A default value for parameter `ps` of function `s`; `h` was run first.
    hd(s) { if (B.pend !== null) { held.push({ s, ids: B.pend, ti: B.pt }); B.pend = null; } },
    hg() { B.pend = null; },
    hi(i, v) { const h = held[held.length - 1]; void v; return (h && h.ids[i]) || 0; },
    dp(slot, h, v, i) { dflt[slot] = i || 0; dfltV[slot] = v; return v; },
    slv: undefined,
    sl(slot) { const id = dflt[slot] || 0; B.slv = id ? dfltV[slot] : undefined; dflt[slot] = undefined; dfltV[slot] = undefined; return id; },
    al(args, i) { const r = []; for (; i < args.length; i++) r.push(args[i]); return r; },
    eh(s) {
      if (B.pend === null && held.length && held[held.length - 1].s === s) {
        const h = held.pop();
        calls++;
        entered[s] = (entered[s] || 0) + 1;
        B.ti = h.ti;
        return h.ids;
      }
      if (B.deep === 0) held.length = 0;
      return B.en(s);
    },
    eg(s) {
      calls++;
      entered[s] = (entered[s] || 0) + 1;
      B.pend = null;
      const g = genPend.get(s);
      if (g) { B.ti = g.ti; B.k = g.k; return g.ids; }
      B.k = node(s, 0, 0, 0, undefined);
      B.ti = 0;
      return NOARGS;
    },
    pa(a, i, s, v) {
      if (dflt[s] !== undefined) { const id = dflt[s]; dflt[s] = undefined; dfltV[s] = undefined; return node(s, id, 0, 0, v); }
      if (a === NOARGS) weigh(v);
      if (a === NOARGS) return v === undefined ? -s : node(s, 0, B.k, 0, v);
      if (i >= a.length) return -s;
      const id = a[i];
      // what was handed over may be known only as part of something bigger
      return id && same(valueOf(id), v) ? node(s, id, 0, 0, v) : node(s, 0, id || 0, 0, v);
    },
    ra(a, i, s, r) {
      const sh = shadowOf(r);
      for (let j = 0; j < r.length; j++) sh.ids[j] = a[i + j] || B.k;
      return node(s, 0, 0, 0, r);
    },
    ag(s, args, a) { const sh = shadowOf(args); for (let i = 0; i < args.length; i++) sh.set(String(i), a[i] || B.k); },
    rt(s, v, i) { B.t = node(s, i || -s, 0, 0, v); return v; },
    ac() { return (cellStack[B.deep] = { id: 0 }); },
    ar(cell, s, v, i) {
      const c = isObj(v) ? cells.get(v) : undefined;
      cell.id = B.t = node(s, i || -s, 0, 0, v);
      if (c) cell.via = c;
      return v;
    },
    fe(s) { return node(s, 0, 0, 0, undefined); },
    ae(cell, i) { cell.id = B.t = i; },
    tw(s, v, i) {
      const id = node(s, i, 0, 0, v);
      if (isObj(v)) { if (!errRows.has(v)) { errRows.set(v, id); if (host.onError) host.onError(v, id); } } else B.thrown = { v, id };
      return v;
    },
    ct(s, e, k) {
      B.pend = null;
      const id = why(e);
      B.k = k;
      B.t = node(s, id, 0, 0, e);
      B.k = B.t;
      if (e === STOP) throw e;
      return B.t;
    },

    // waiting
    w1(s, k, v, i) { B.cv = v; B.yid = i; return { s, k, i, cell: isObj(v) ? cells.get(v) : undefined }; },
    wv() { return B.cv; },
    w2(w, v) {
      B.k = w.k; B.pend = null;
      B.t = node(w.s, brought(w.cell, v) || w.i, w.i, 0, v);
      return v;
    },
    y2(w, v) { B.k = w.k; B.pend = null; B.t = node(w.s, B.sent, w.i, 0, v); B.sent = 0; return v; },
  };

  // The id of what a promise brought, following it through the promises it was resolved with.
  function brought(c, v) {
    let id = 0;
    for (let n = 0; c && n < 50; n++) { id = c.id || id; if (c.fill && isArray(v)) { c.fill(v); c.fill = null; } c = c.via; }
    return id;
  }
  // `to` has just received copies of properties of `from`
  function copyIds(sh, from, to) {
    if (!isObj(from) || proxies.has(from)) return;
    const f = shadows.get(from);
    if (!f) return;
    const ks = Reflect.ownKeys(f.ids);
    for (let i = 0; i < ks.length; i++) { const k = ks[i]; if (k !== 'length' && hasOwn(to, k)) sh.set(k, lookup(from, k, to[k]) || f.origin); }
  }
  function method(s, f, o, io, args, ids) {
    if (typeof f !== 'function') throw notCallable(s, B.badGet);
    const inf = fnInfo.get(f);
    if (inf !== undefined) return invoke(s, inf, f, -inf.s, o, io, args, ids);
    const m = models.get(f);
    if (m !== undefined) return m(s, f, o, io, args, ids, 0);
    return native(s, f, o, io, args, ids);
  }
  // An operand was turned into a number or text by a method of the program: that method's answer is what counted.
  function conv(s, a, ia, b, ib, r, k) {
    const t = B.t;
    B.k = k;
    B.t = node(s, isObj(a) ? t : ia, isObj(b) ? t : ib, 0, r);
    return r;
  }
  function halves(r) {
    const a = [], i = [];
    for (let j = 0; j < r.length; j += 2) { a.push(r[j]); i.push(r[j + 1]); }
    return { a, i };
  }
  function update(strict, s, o, io, k, ik, d, post) {
    if (typeof k === 'object' && k !== null && o !== null && o !== undefined) k = toKey(k);
    const v = getComputed(s + 2, o, io, k, ik);
    const r = B.inc(s, v, B.t, d);
    const old = oldV, oi = oldI;
    put(strict, s + 1, o, io, k, sites[s + 1].node.computed ? ik : 0, r, B.t);
    if (post) { B.t = oi; return old; }
    return r;
  }
  function toKey(k) { const k0 = B.k; const p = { [k]: 0 }; B.k = k0; return Reflect.ownKeys(p)[0]; }
  function findData(o, k) {
    for (let p = o; p; p = getProto(p)) { const d = Object.getOwnPropertyDescriptor(p, k); if (d) return 'value' in d ? d : undefined; }
    return undefined;
  }
  function mapItem(sh, m, x) {
    if (m instanceof Map && isArray(x)) { // an entry: [key, value]
      const e = shadowOf(x);
      const id = sh.map.get(x[0]);
      e.ids[0] = (sh.keys && sh.keys.get(x[0])) || id || 0; e.ids[1] = id || 0;
      return id || 0;
    }
    return sh.map.get(x) || 0;
  }

  // The row that explains a caught or uncaught error.
  function why(e) {
    if (isObj(e)) {
      let id = errRows.get(e);
      if (id) return id;
      const x = B.expect;
      if (x && e instanceof TypeError && (x.what === 'native' || /iterable|iterator|destructure|undefined|null/.test(e.message))) { const k = B.k; B.k = x.k; blame(e, x.s, x.what, x.id); B.k = k; B.expect = null; return errRows.get(e) || 0; }
      // made, but never thrown: `reject(new Error('timed out'))`
      if (e instanceof Error && shadows.get(e)) { id = shadows.get(e).origin; if (id) return id; }
      return 0;
    }
    return B.thrown && same(B.thrown.v, e) ? B.thrown.id : 0;
  }

  const STOP = new Error('This program was stopped because it had been busy for too long.');
  function tick() { if (B.stopAt && now() > B.stopAt) { errRows.set(STOP, B.k); throw STOP; } }

  const iterators = new SafeWeakMap(); // iterator object -> (index, value) => id
  const models = new SafeMap();
  const host = options.host || {};
  if (!host.stored) host.stored = () => {};

  const rt = {
    B, now, brought, weigh, sites, proxies, copyIds, cat, trace, shadows, fnInfo, cells, genObjs, iterators, models, pure, host, globals, reg, faults, errRows, blame, entered, STOP, modules,
    node, nodeX, shadowOf, valueOf, staticValue, lookup, native, invoke, callAny, callback, touch, why, info, same, isObj, make, stored,
    startJob() { B.k = 0; B.deep = 0; B.pend = null; },
  };
  installModels(rt);

  // A function printed as text shows what its author wrote.
  const FP = Function.prototype, toStr = FP.toString;
  const shown = { toString() {
    const inf = typeof this === 'function' ? fnInfo.get(this) : undefined;
    if (inf === undefined) return apply(toStr, this, []);
    const n = sites[inf.s].node, m = n.parent && n.parent.value === n && (n.parent.type === 'MethodDefinition' || n.parent.method) ? n.parent : n;
    const text = sites[inf.s].file.src.slice(m.start, m.end);
    return m.static ? text.replace(/^static\s+/, '') : text;
  } }.toString;
  if (options.patchToString !== false) {
    Object.defineProperty(FP, 'toString', { value: shown, writable: true, configurable: true, enumerable: false });
    models.set(shown, (s, f, o, io, args, ids) => native(s, f, o, io, args, ids));
    pure.add(shown);
  }
  return rt;
}

function objectPlan(node) {
  return node.properties.map(p => {
    if (p.type === 'SpreadElement') return { kind: 'spread' };
    const name = p.computed ? null : p.key.type === 'Identifier' ? p.key.name : String(p.key.value);
    if (p.method) return { kind: 'method', name, computed: p.computed, fn: p.value };
    if (p.kind !== 'init' || (!p.computed && name === '__proto__' && !p.shorthand)) return { kind: 'skip', name, computed: p.computed };
    return { kind: 'init', name, computed: p.computed, psid: p.psid || 0 };
  });
}

export function literalValue(s) {
  const n = s.node;
  switch (s.type) {
    case 'LIT': return astLiteral(n);
    case 'DECL': return n && n.type === 'VariableDeclarator' && n.init ? astLiteral(n.init) : undefined;
    default: return undefined;
  }
}
function astLiteral(n) {
  if (n.type === 'Literal') return n.bigint ? BigInt(n.bigint) : n.value;
  if (n.type === 'TemplateLiteral') return n.quasis[0].value.cooked;
  if (n.type === 'UnaryExpression' && n.argument.type === 'Literal') return n.operator === '-' ? -n.argument.value : +n.argument.value;
  return undefined;
}

function cat(x, ids) { const out = [x]; for (let i = 0; i < ids.length; i++) out.push(ids[i]); return out; }

// The way V8 names the thing that could not be called.
function calleeText(n, src) {
  switch (n.type) {
    case 'Identifier': return n.name;
    case 'ThisExpression': return 'this';
    case 'Super': return '(intermediate value)';
    case 'MemberExpression': {
      const o = calleeText(n.object, src);
      if (n.property.type === 'PrivateIdentifier') return `${o}.#${n.property.name}`;
      if (!n.computed) return `${o}.${n.property.name}`;
      if (n.property.type === 'Literal' && typeof n.property.value === 'string') return `${o}.${n.property.value}`;
      if (n.property.type === 'Literal') return `${o}[${n.property.value}]`;
      return `${o}[${n.property.type === 'Identifier' ? n.property.name : '(intermediate value)'}]`;
    }
    case 'CallExpression': return `${calleeText(n.callee, src)}(...)`;
    case 'Literal': return typeof n.value === 'string' ? JSON.stringify(n.value) : String(n.raw);
    case 'ChainExpression': return calleeText(n.expression, src);
    default: return '(intermediate value)';
  }
}
