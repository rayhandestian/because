// What JavaScript's own functions do with the ids of the things they are given.
//
// Without a model a built-in is a black box: its result depends on everything that went in. That is always safe, but
// for functions that only move things around we can do better: `xs.pop()` returns what one particular line put there.
// Most array methods are modelled by running the same method on the array of ids.

import { SafeMap, SafeWeakMap, SafeSet } from './runtime.js';

export function installModels(rt) {
  const { B, sites, proxies, copyIds, cat, shadows, fnInfo, cells, genObjs, iterators, models, pure, node, nodeX, shadowOf, lookup, native, invoke, callAny, callback, isObj } = rt;
  const apply = Reflect.apply;
  const isArray = Array.isArray;
  const AP = Array.prototype;

  const model = (f, m) => { if (typeof f === 'function') models.set(f, m); };
  // a result row; `a` is where the value itself came from, if one place can be named
  const res = (s, ti, ids, v, a = 0) => { if (typeof v === 'object') rt.weigh(v); B.t = nodeX(s + 1, a, 0, cat(ti, ids), v); return v; };
  const run = (s, f, o, args, ti, ids) => {
    const k0 = B.k, d = B.deep;
    B.pend = null; B.deep = d + 1;
    try { return apply(f, o, args); } catch (e) { B.k = k0; throw rt.blame(e, s, 'native', 0, cat(ti, ids)); } finally { B.k = k0; B.deep = d; }
  };

  // ids of an array, as long as the array itself
  function idsOf(a) {
    const sh = shadowOf(a);
    if (sh.touch) { for (let i = 0; i < a.length; i++) if (Object.prototype.hasOwnProperty.call(a, i)) sh.ids[i] = lookup(a, i, a[i]); sh.touch = 0; }
    if (sh.ids.length > a.length) sh.ids.length = a.length;
    if (a.length < 100000) while (sh.ids.length < a.length) sh.ids.push(0); else sh.ids.length = a.length;
    return sh.ids;
  }
  const real = o => isArray(o) && !proxies.has(o);
  // positions given as objects would be converted twice, once for the array and once for its ids
  const plainIndices = (name, args) => { for (let i = name === 'fill' ? 1 : 0; i < args.length && i < 3; i++) if (args[i] !== undefined && typeof args[i] !== 'number' && !(name === 'splice' && i > 1)) return false; return true; };

  function mutator(name, how) {
    const f = AP[name];
    model(f, (s, _f, o, io, args, ids) => {
      if (!real(o) || Object.isFrozen(o) || (name !== 'push' && name !== 'unshift' && !plainIndices(name, args))) return native(s, f, o, io, args, ids);
      const xs = idsOf(o);
      const r = run(s, f, o, args, io, ids);
      const sh = shadows.get(o);
      const a = how(xs, args, ids, s, io, r, sh) || 0;
      res(s, io, ids, r, a);
      if (xs.length !== o.length) xs.length = o.length;
      sh.len = B.t;
      sh.moved = B.t;
      return r;
    });
  }
  const putAll = (s, io, args, ids) => args.map((v, i) => node(s + 2, ids[i], io, 0, v));
  mutator('push', (xs, args, ids, s, io) => { for (const id of putAll(s, io, args, ids)) xs.push(id); });
  mutator('unshift', (xs, args, ids, s, io) => { xs.unshift(...putAll(s, io, args, ids)); });
  mutator('pop', xs => xs.pop());
  mutator('shift', xs => xs.shift());
  mutator('reverse', xs => { xs.reverse(); });
  mutator('splice', (xs, args, ids, s, io, r) => {
    const put = putAll(s, io, args.slice(2), ids.slice(2));
    const out = apply(AP.splice, xs, [...args.slice(0, 2), ...put]);
    if (isArray(r)) { const sh = shadowOf(r); for (let i = 0; i < r.length; i++) sh.ids[i] = out[i] || 0; }
  });
  mutator('fill', (xs, args, ids, s, io, r) => { const [id] = putAll(s, io, args.slice(0, 1), ids); apply(AP.fill, xs, [id, ...args.slice(1)]); void r; });
  mutator('copyWithin', (xs, args) => { xs.copyWithin(...args); });

  // result arrays built out of the elements of others
  function builder(name, how) {
    const f = AP[name];
    model(f, (s, _f, o, io, args, ids) => {
      if (!real(o) || (name !== 'concat' && name !== 'toReversed' && name !== 'with' && !plainIndices(name, args))) return native(s, f, o, io, args, ids);
      const xs = idsOf(o);
      const r = run(s, f, o, args, io, ids);
      if (isArray(r)) { const sh = shadowOf(r); const got = how(xs, args, ids, r); for (let i = 0; i < r.length; i++) sh.ids[i] = got[i] || 0; }
      return res(s, io, ids, r);
    });
  }
  builder('slice', (xs, args) => xs.slice(...args));
  builder('concat', (xs, args, ids) => {
    const out = xs.slice();
    args.forEach((a, i) => { if (isArray(a)) for (const q of idsOf(a)) out.push(q); else out.push(ids[i]); });
    return out;
  });
  builder('toReversed', xs => xs.slice().reverse());
  builder('with', (xs, args, ids) => { const out = xs.slice(); out[args[0] < 0 ? out.length + args[0] : args[0]] = ids[1]; return out; });
  builder('toSpliced', (xs, args, ids) => { const out = xs.slice(); out.splice(args[0], args[1], ...ids.slice(2)); return out; });
  model(AP.flat, (s, f, o, io, args, ids) => {
    if (!real(o)) return native(s, f, o, io, args, ids);
    const out = [];
    const walk = (a, depth) => { const xs = idsOf(a); a.forEach((v, i) => { if (isArray(v) && depth > 0) walk(v, depth - 1); else out.push(xs[i]); }); };
    walk(o, args[0] === undefined ? 1 : args[0]);
    const r = run(s, f, o, args, io, ids);
    const sh = shadowOf(r); for (let i = 0; i < r.length; i++) sh.ids[i] = out[i] || 0;
    return res(s, io, ids, r);
  });
  model(AP.at, (s, f, o, io, args, ids) => {
    if (!real(o) || !plainIndices('at', args)) return native(s, f, o, io, args, ids);
    const r = run(s, f, o, args, io, ids);
    const i = args[0] < 0 ? o.length + args[0] : args[0];
    return res(s, io, ids, r, lookup(o, i, r));
  });
  model(AP.join, (s, f, o, io, args, ids) => {
    if (!real(o) || o.length > 5000) return native(s, f, o, io, args, ids);
    const xs = idsOf(o);
    return res(s, io, [ids[0] || 0, ...xs], run(s, f, o, args, io, ids));
  });

  // methods that call back
  const elemIds = (o, io, i, args, at) => { const a = []; for (let j = 0; j < at; j++) a.push(0); a.push(lookup(o, i, args[at]) || io, 0, io); return a; };
  function looper(name, finish) {
    const f = AP[name];
    model(f, (s, _f, o, io, args, ids) => {
      if (!real(o) || !fnInfo.has(args[0])) return native(s, f, o, io, args, ids);
      const got = [];
      const cb = callback(s, args[0], a => elemIds(o, io, a[1], a, 0), (id, r, a) => { got.push([id, r, a[1]]); });
      const r = run(s, f, o, [cb, ...args.slice(1)], io, ids);
      const k0 = B.k;
      const out = finish ? finish(o, r, got, s) : 0;
      B.k = k0;
      return res(s, io, name === 'forEach' ? ids : [...ids, ...(finish && got.length ? [got[got.length - 1][0]] : [])], r, out || 0);
    });
  }
  looper('forEach');
  looper('map', (o, r, got) => { if (isArray(r)) { const sh = shadowOf(r); for (const [id, , i] of got) sh.ids[i] = id; } });
  looper('filter', (o, r, got) => {
    if (!isArray(r)) return;
    const sh = shadowOf(r), xs = idsOf(o);
    let j = 0;
    // each survivor is there because its test came out true
    for (const [id, keep, i] of got) if (keep) sh.ids[j++] = xs[i] || id;
  });
  looper('flatMap', (o, r, got) => {
    const out = [];
    for (const [id, v] of got) if (isArray(v)) for (const q of idsOf(v)) out.push(q); else out.push(id);
    const sh = shadowOf(r); for (let i = 0; i < r.length; i++) sh.ids[i] = out[i] || 0;
  });
  for (const n of ['find', 'findLast']) looper(n, (o, r, got) => { const g = got[got.length - 1]; return g && g[1] ? idsOf(o)[g[2]] : 0; });
  for (const n of ['findIndex', 'findLastIndex']) looper(n, (o, r, got) => (got.length ? got[got.length - 1][0] : 0));
  for (const n of ['some', 'every']) looper(n, (o, r, got) => (got.length ? got[got.length - 1][0] : 0));
  for (const n of ['reduce', 'reduceRight']) {
    const f = AP[n];
    model(f, (s, _f, o, io, args, ids) => {
      if (!real(o) || !fnInfo.has(args[0])) return native(s, f, o, io, args, ids);
      let last = args.length > 1 ? ids[1] : 0, first = true;
      const cb = callback(s, args[0], a => {
        if (first && args.length < 2) last = lookup(o, n === 'reduce' ? 0 : o.length - 1, a[0]);
        first = false;
        return [last || io, lookup(o, a[2], a[1]) || io, 0, io];
      }, id => { last = id; });
      const r = run(s, f, o, [cb, ...args.slice(1)], io, ids);
      return res(s, io, ids, r, last);
    });
  }
  for (const n of ['sort', 'toSorted']) {
    const f = AP[n];
    model(f, (s, _f, o, io, args, ids) => {
      if (!real(o)) return native(s, f, o, io, args, ids);
      const xs = idsOf(o);
      const byValue = new SafeMap();
      for (let i = o.length - 1; i >= 0; i--) { const l = byValue.get(o[i]); if (l) l.push(xs[i]); else byValue.set(o[i], [xs[i]]); }
      const find = v => { const l = byValue.get(v); return l ? l[l.length - 1] || io : io; };
      const told = [];
      let bad = 0; // the first answer that is no answer
      const cmp = fnInfo.has(args[0]) ? callback(s, args[0], a => [find(a[0]), find(a[1])], (id, v) => { told.push(id); if (!bad && (typeof v !== 'number' || v !== v)) bad = id; }) : args[0];
      const r = run(s, f, o, args.length ? [cmp] : [], io, ids);
      const order = nodeX(s + 1, 0, 0, [io, ...ids, ...told.slice(0, 300)], r);
      const sh = shadowOf(r);
      if (bad) (rt.badCompare || (rt.badCompare = new Map())).set(order, bad);
      for (let i = 0; i < r.length; i++) { const l = byValue.get(r[i]); sh.ids[i] = (l && l.pop()) || 0; }
      sh.moved = order;
      B.t = order;
      return r;
    });
  }

  // the same for arrays of numbers
  const TA = typeof Uint8Array !== 'undefined' ? Object.getPrototypeOf(Uint8Array) : null;
  if (TA) {
    model(TA.from, (s, f, o, io, args, ids) => {
      if (typeof o !== 'function' || fnInfo.has(o)) return native(s, f, o, io, args, ids);
      const src = args[0], got = [];
      const cb = fnInfo.has(args[1]) ? callback(s, args[1], a => [(isArray(src) && lookup(src, a[1], a[0])) || ids[0], 0], id => { got.push(id); }) : args[1];
      const r = run(s, f, o, cb === undefined ? args : [src, cb, args[2]], io, ids);
      const sh = shadowOf(r);
      for (let i = 0; i < r.length; i++) sh.ids[i] = got[i] || (isArray(src) && lookup(src, i, src[i])) || ids[0];
      return res(s, io, ids, r);
    });
    model(TA.prototype.map, (s, f, o, io, args, ids) => {
      if (!fnInfo.has(args[0])) return native(s, f, o, io, args, ids);
      const got = [];
      const r = run(s, f, o, [callback(s, args[0], a => [lookup(o, a[1], a[0]) || io, 0, io], id => { got.push(id); }), ...args.slice(1)], io, ids);
      const sh = shadowOf(r); for (let i = 0; i < r.length; i++) sh.ids[i] = got[i] || 0;
      return res(s, io, ids, r);
    });
    for (const n of ['fill', 'set', 'slice']) {
      const f = TA.prototype[n];
      model(f, (s, _f, o, io, args, ids) => {
        const from = n === 'slice' ? [] : null;
        const r = run(s, f, o, args, io, ids);
        const sh = shadowOf(o);
        if (n === 'fill') { const id = node(s + 2, ids[0], io, 0, args[0]); const a = +args[1] || 0, b = args[2] === undefined ? o.length : +args[2]; for (let i = a < 0 ? o.length + a : a; i < (b < 0 ? o.length + b : b); i++) sh.set(i, id); } else if (n === 'set') { const off = +args[1] || 0; if (args[0] && args[0].length < 100000) for (let i = 0; i < args[0].length; i++) sh.set(off + i, lookup(args[0], i, args[0][i]) || ids[0]); } else if (from && r.length < 100000) { const a = +args[0] || 0, k = a < 0 ? Math.max(0, o.length + a) : a, rs = shadowOf(r); for (let i = 0; i < r.length; i++) rs.ids[i] = lookup(o, k + i, r[i]) || io; }
        return res(s, io, ids, r, n === 'fill' ? io : 0);
      });
    }
  }

  // Array.from, Array.of, Object.*
  model(Array.from, (s, f, o, io, args, ids) => {
    const src = args[0];
    if (o !== Array || !isObj(src)) return native(s, f, o, io, args, ids);
    const got = [];
    const from = i => (isArray(src) ? lookup(src, i, src[i]) : isObj(src) && shadows.get(src)?.map ? 0 : 0) || ids[0];
    const cb = fnInfo.has(args[1]) ? callback(s, args[1], a => [from(a[1]), 0], id => { got.push(id); }) : args[1];
    const it = iterators.get(src);
    const r = run(s, f, o, cb === undefined ? [src] : [src, cb, args[2]], io, ids);
    const sh = shadowOf(r);
    const m = shadows.get(src);
    for (let i = 0; i < r.length; i++) sh.ids[i] = got.length ? got[i] : it ? it(i, r[i]) : isArray(src) ? from(i) : (m && m.map ? itemOf(m, src, r[i]) : 0) || ids[0];
    return res(s, io, ids, r);
  });
  function itemOf(m, src, x) {
    if (src instanceof Map && isArray(x)) { const e = shadowOf(x), id = m.map.get(x[0]) || 0; e.ids[0] = (m.keys && m.keys.get(x[0])) || id; e.ids[1] = id; return id; }
    return m.map.get(x) || 0;
  }
  model(Object.assign, (s, f, o, io, args, ids) => {
    const [t, ...src] = args;
    if (!isObj(t) || proxies.has(t) || src.some(x => proxies.has(x))) return native(s, f, o, io, args, ids);
    const r = run(s, f, o, args, io, ids);
    const sh = shadowOf(t);
    src.forEach((x, i) => {
      if (!isObj(x)) return;
      for (const k of Object.keys(x)) { const d = Object.getOwnPropertyDescriptor(x, k), e = Object.getOwnPropertyDescriptor(t, k); if (!e || !('value' in e)) continue; const v = e.value; if (d && 'value' in d && !rt.same(d.value, v)) continue; const id = node(s + 2, lookup(x, k, v) || ids[i + 1], ids[0], 0, v); sh.set(k, id); if (sh.kind !== null) rt.host.stored(sh, t, k, v, id); }
    });
    return res(s, io, ids, r, ids[0]);
  });
  model(Object.keys, (s, f, o, io, args, ids) => {
    const r = run(s, f, o, args, io, ids);
    if (isObj(args[0]) && !proxies.has(args[0])) { const sh = shadowOf(r); r.forEach((k, i) => { const from = shadows.get(args[0]); sh.ids[i] = !isArray(args[0]) && from && from.get(k) ? ids[0] : 0; }); }
    return res(s, io, ids, r);
  });
  model(Object.values, (s, f, o, io, args, ids) => {
    const r = run(s, f, o, args, io, ids);
    if (isObj(args[0]) && !proxies.has(args[0])) { const ks = Object.keys(args[0]), sh = shadowOf(r); r.forEach((v, i) => { sh.ids[i] = lookup(args[0], ks[i], v) || ids[0]; }); }
    return res(s, io, ids, r);
  });
  model(Object.entries, (s, f, o, io, args, ids) => {
    const r = run(s, f, o, args, io, ids);
    if (isObj(args[0]) && !proxies.has(args[0])) r.forEach(e => { const sh = shadowOf(e); sh.ids[0] = ids[0]; sh.ids[1] = lookup(args[0], e[0], e[1]) || ids[0]; });
    return res(s, io, ids, r);
  });
  model(Object.fromEntries, (s, f, o, io, args, ids) => {
    const src = args[0];
    const r = run(s, f, o, args, io, ids);
    if (isArray(src)) { const sh = shadowOf(r); for (const e of src) if (isArray(e)) sh.set(typeof e[0] === 'symbol' ? e[0] : String(e[0]), lookup(e, 1, e[1]) || ids[0]); } else if (src instanceof Map) { const m = shadows.get(src); if (m && m.map) { const sh = shadowOf(r); for (const [k] of src) sh.set(String(k), m.map.get(k) || ids[0]); } }
    return res(s, io, ids, r);
  });
  // these hand back what they were given
  for (const f of [Object.freeze, Object.seal, Object.preventExtensions, Object.setPrototypeOf, Object.defineProperties]) model(f, (s, _f, o, io, args, ids) => res(s, io, ids, run(s, f, o, args, io, ids), ids[0]));
  model(Object.defineProperty, (s, f, o, io, args, ids) => {
    const [t, k, d] = args;
    const r = run(s, f, o, args, io, ids);
    const e = isObj(t) && !proxies.has(t) && isObj(d) && typeof k !== 'object' ? Object.getOwnPropertyDescriptor(t, k) : null;
    if (e && 'value' in e) shadowOf(t).set(typeof k === 'symbol' ? k : String(k), node(s + 2, lookup(d, 'value', e.value) || ids[2], ids[0], 0, e.value));
    return res(s, io, ids, r, ids[0]);
  });

  // ---- Map, Set ----------------------------------------------------------------------------------------------------
  const weak = o => o instanceof WeakMap || (typeof WeakSet !== 'undefined' && o instanceof WeakSet);
  const mapOf = o => { const sh = shadowOf(o); return sh.map || (sh.map = weak(o) ? new SafeWeakMap() : new SafeMap()); };
  const collection = (C, f) => { for (const [name, m] of Object.entries(f)) model(C.prototype[name], m); };
  const isMap = o => o instanceof Map || o instanceof WeakMap;
  const get = (s, f, o, io, args, ids) => {
    if (!isMap(o)) return native(s, f, o, io, args, ids);
    const r = run(s, f, o, args, io, ids);
    const sh = shadows.get(o);
    return res(s, io, ids, r, (sh && sh.map && sh.map.get(args[0])) || 0);
  };
  const set = (s, f, o, io, args, ids) => {
    if (!isMap(o)) return native(s, f, o, io, args, ids);
    const r = run(s, f, o, args, io, ids);
    const id = node(s + 2, ids[1] || 0, io, 0, args[1]);
    mapOf(o).set(args[0], id);
    const sh = shadows.get(o); if (!weak(o)) (sh.keys || (sh.keys = new SafeMap())).set(args[0], ids[0]);
    sh.len = id;
    return res(s, io, ids, r, io);
  };
  const del = (s, f, o, io, args, ids) => { const sh = shadows.get(o); if (sh && sh.map) sh.map.delete(args[0]); if (sh && sh.keys) sh.keys.delete(args[0]); const r = run(s, f, o, args, io, ids); res(s, io, ids, r); if (sh && r && !isObj(args[0])) { const g = sh.gone || (sh.gone = new SafeMap()); g.set(args[0], B.t); if (g.size > 2000) g.delete(g.keys().next().value); } return r; };
  const has = (s, f, o, io, args, ids) => { const r = run(s, f, o, args, io, ids); const sh = shadows.get(o); return res(s, io, ids, r, (sh && sh.map && sh.map.get(args[0])) || 0); };
  const each = (s, f, o, io, args, ids) => {
    const m = shadows.get(o)?.map;
    const cb = callback(s, args[0], a => { const id = (m && m.get(a[1])) || io; return [id, id, io]; });
    return res(s, io, ids, run(s, f, o, [cb, ...args.slice(1)], io, ids));
  };
  const clear = (s, f, o, io, args, ids) => { const r = run(s, f, o, args, io, ids); const sh = shadows.get(o); res(s, io, ids, r); if (sh) { sh.map = null; sh.touch = B.t; } return r; };
  collection(Map, { get, set, has, delete: del, forEach: each, clear });
  collection(WeakMap, { get, set, has, delete: del });
  const add = (s, f, o, io, args, ids) => { const r = run(s, f, o, args, io, ids); const m = mapOf(o); if (!m.has(args[0])) m.set(args[0], node(s + 2, ids[0], io, 0, args[0])); shadows.get(o).len = m.get(args[0]); return res(s, io, ids, r, io); };
  collection(Set, { add, has, delete: del, forEach: each, clear });
  if (typeof WeakSet !== 'undefined') collection(WeakSet, { add, has, delete: del });

  const fromIterable = isM => ({
    make(s, C, args, ids) {
      const src = args[0];
      const r = Reflect.construct(C, args);
      if (isArray(src)) {
        const m = mapOf(r);
        src.forEach((e, i) => {
          if (isM) { if (isArray(e)) { m.set(e[0], lookup(e, 1, e[1]) || lookup(src, i, e) || ids[0]); const sh = shadows.get(r); (sh.keys || (sh.keys = new SafeMap())).set(e[0], lookup(e, 0, e[0]) || ids[0]); } } else if (!m.has(e)) m.set(e, lookup(src, i, e) || ids[0]);
        });
      } else if (isObj(src) && shadows.get(src)?.map) { const from = shadows.get(src).map, m = mapOf(r); for (const [k, id] of from) m.set(k, id); }
      return r;
    },
  });
  const asModel = (C, m) => { const f = (s, _f, o, io, args, ids) => native(s, C, o, io, args, ids); f.make = m.make; models.set(C, f); };
  asModel(Map, fromIterable(true));
  asModel(Set, fromIterable(false));

  // iterators that somebody will loop over
  const iter = (proto, name, make) => {
    const f = proto[name];
    model(f, (s, _f, o, io, args, ids) => { const r = run(s, f, o, args, io, ids); const m = make(o, io); if (m) iterators.set(r, m); return res(s, io, ids, r); });
  };
  iter(AP, 'values', (o, io) => real(o) && ((i, v) => lookup(o, i, v) || io));
  iter(AP, 'entries', (o, io) => real(o) && ((i, e) => { if (!isArray(e)) return io; const id = lookup(o, i, e[1]) || io; const sh = shadowOf(e); sh.ids[0] = io; sh.ids[1] = id; return id; }));
  const mapIter = kind => (o, io) => {
    const sh = shadows.get(o);
    if (!sh || !sh.map) return null;
    let keys = null, at = 0; // asked for one after the other
    return (i, x) => {
      if (kind === 'entries') return itemOf(sh, o, x) || io;
      if (kind === 'keys') return (sh.keys && sh.keys.get(x)) || sh.map.get(x) || io;
      if (!(o instanceof Map)) return sh.map.get(x) || io;
      if (!keys || i < at) { keys = o.keys(); at = 0; }
      for (; at < i; at++) keys.next();
      at++;
      const { value, done } = keys.next();
      return done ? io : sh.map.get(value) || io;
    };
  };
  for (const n of ['entries', 'values', 'keys']) iter(Map.prototype, n, mapIter(n));
  iter(Set.prototype, 'values', mapIter('values'));

  // ---- functions ---------------------------------------------------------------------------------------------------
  const FP = Function.prototype;
  model(FP.call, (s, f, o, io, args, ids) => { if (typeof o !== 'function') return native(s, f, o, io, args, ids); B.badGet = io; return callAny(s, o, io, args[0], ids[0] || 0, args.slice(1), ids.slice(1)); });
  model(FP.apply, (s, f, o, io, args, ids) => {
    const list = args[1];
    if (typeof o !== 'function' || (list !== undefined && list !== null && !isArray(list) && Object.prototype.toString.call(list) !== '[object Arguments]')) return native(s, f, o, io, args, ids);
    const a = list ? AP.slice.call(list) : [];
    return callAny(s, o, io, args[0], ids[0] || 0, a, a.map((v, i) => lookup(list, isArray(list) ? i : String(i), v) || ids[1]));
  });
  const bound = new SafeWeakMap();
  // can it be used with `new`? Asking runs none of its code
  const canNew = f => { try { new (new Proxy(f, { construct: () => ({}) }))(); return true; } catch { return false; } };
  model(FP.bind, (s, f, o, io, args, ids) => {
    let target = o;
    if (fnInfo.has(o) && !fnInfo.get(o).cls) {
      // whoever calls the bound function, even the browser, the bound arguments keep their ids
      const given = ids.slice(1), inf = fnInfo.get(o);
      const go = (me, a) => { const list = given.slice(); while (list.length < a.length) list.push(0); return invoke(s, inf, o, io, me, ids[0] || 0, a, list); };
      target = canNew(o) ? function (...a) { return new.target ? Reflect.construct(o, a, new.target === target ? o : new.target) : go(this, a); } : { bound(...a) { return go(this, a); } }.bound;
      for (const k of ['name', 'length', 'prototype']) {
        const d = Object.getOwnPropertyDescriptor(o, k);
        if (d && !('value' in d)) target = o; // somebody watches; stay out of the way
        else if (d && target !== o) Object.defineProperty(target, k, d);
      }
    }
    const r = run(s, f, target, args, io, ids);
    if (fnInfo.has(o) && !fnInfo.get(o).cls) {
      bound.set(r, true);
      models.weak.set(r, (s2, f2, th, ti, a2, i2) => invoke(s2, fnInfo.get(o), o, io, args[0], ids[0] || 0, [...args.slice(1), ...a2], [...ids.slice(1), ...i2]));
      const inf = fnInfo.get(o); rt.reg.set(inf.s, 0);
    }
    return res(s, io, ids, r);
  });
  model(Reflect.apply, (s, f, o, io, args, ids) => {
    if (typeof args[0] !== 'function' || !isArray(args[2])) return native(s, f, o, io, args, ids);
    return callAny(s, args[0], ids[0], args[1], ids[1], args[2].slice(), args[2].map((v, i) => lookup(args[2], i, v) || ids[2]));
  });
  // a small second table for functions that come and go
  const get0 = models.get.bind(models);
  models.weak = new SafeWeakMap();
  models.get = f => { const m = get0(f); return m !== undefined ? m : models.weak.get(f); };

  // ---- promises and generators -------------------------------------------------------------------------------------
  const PP = Promise.prototype;
  const settle = (cell, id, v) => { cell.id = id; const c = isObj(v) ? cells.get(v) : undefined; if (c) cell.via = c; };
  const known = (p, v) => rt.brought(cells.get(p), v);
  model(PP.then, (s, f, o, io, args, ids) => {
    const cell = { id: 0 };
    const wrap = (cb, bad) => callback(s, cb, a => [(bad ? 0 : known(o, a[0])) || io], (id, r) => settle(cell, id, r));
    const r = run(s, f, o, [wrap(args[0]), wrap(args[1], true)], io, ids);
    if (typeof args[0] !== 'function') cell.via = cells.get(o);
    cells.set(r, cell);
    return res(s, io, ids, r);
  });
  const PromiseModel = (s, f, o, io, args, ids) => native(s, f, o, io, args, ids);
  PromiseModel.make = (s, C, args, ids) => {
    const [ex] = args;
    if (!fnInfo.has(ex)) return Reflect.construct(C, args);
    const cell = { id: 0 };
    const r = new C((yes, no) => {
      models.weak.set(yes, (s2, f2, th, ti, a2, i2) => { if (!cell.id && !cell.via) settle(cell, i2[0] || 0, a2[0]); return native(s2, f2, th, ti, a2, i2); });
      return invoke(s, fnInfo.get(ex), ex, ids[0], undefined, 0, [yes, no], [0, 0]);
    });
    cells.set(r, cell);
    return r;
  };
  models.set(Promise, PromiseModel);
  model(Promise.resolve, (s, f, o, io, args, ids) => { const r = run(s, f, o, args, io, ids); if (!cells.has(r)) cells.set(r, { id: ids[0] || 0 }); return res(s, io, ids, r); });
  model(Promise.all, (s, f, o, io, args, ids) => {
    const list = args[0];
    const r = run(s, f, o, args, io, ids);
    if (!isArray(list)) return res(s, io, ids, r);
    const items = list.map((p, i) => [p, lookup(list, i, p)]);
    // whoever waits for the list of results gives its items their ids; to wait for it here would hide a failure
    cells.set(r, { id: 0, fill: out => { const sh = shadowOf(out); items.forEach(([p, id], i) => { sh.ids[i] = known(p, out[i]) || id || 0; }); } });
    return res(s, io, ids, r);
  });
  const Gen = Object.getPrototypeOf(Object.getPrototypeOf((function* () { /* */ })()));
  for (const n of ['next', 'return', 'throw']) {
    const f = Gen[n];
    model(f, (s, _f, o, io, args, ids) => {
      B.sent = ids[0] || 0;
      const r = run(s, f, o, args, io, ids);
      if (isObj(r) && genObjs.has(o)) shadowOf(r).set('value', r.done ? B.t : B.yid);
      return res(s, io, ids, r);
    });
  }

  if (typeof Proxy !== 'undefined') {
    const m = (s, f, o, io, args, ids) => native(s, f, o, io, args, ids);
    m.make = (s, C, args) => { const r = Reflect.construct(C, args); proxies.add(r); return r; };
    models.set(Proxy, m);
    model(Proxy.revocable, (s, f, o, io, args, ids) => { const r = native(s, f, o, io, args, ids); proxies.add(r.proxy); return r; });
  }

  // ---- things that change nothing ----------------------------------------------------------------------------------
  const G = globalThis;
  for (const o of [Math, JSON, String.prototype, Number.prototype, Number, String, G.console, G.Intl && Intl.NumberFormat.prototype, G.performance]) {
    if (!o) continue;
    for (const k of Object.getOwnPropertyNames(o)) { let f; try { f = o[k]; } catch { continue; } if (typeof f === 'function') pure.add(f); }
  }
  for (const k of Object.getOwnPropertyNames(Date.prototype)) if (/^(get|to|valueOf)/.test(k)) pure.add(Date.prototype[k]);
  for (const f of [parseInt, parseFloat, isNaN, isFinite, String, Number, Boolean, BigInt, Symbol, Array.isArray, Object.is, Object.getPrototypeOf, Object.getOwnPropertyNames,
    Object.prototype.toString, Object.prototype.hasOwnProperty, Object.hasOwn, AP.indexOf, AP.includes, AP.lastIndexOf, AP.join, AP.slice, AP.concat, AP.at, AP.keys, AP.toString, Object.isFrozen,
    G.setTimeout, G.setInterval, G.clearTimeout, G.clearInterval, G.requestAnimationFrame, G.queueMicrotask, G.structuredClone]) if (f) pure.add(f);
  void sites;
}
