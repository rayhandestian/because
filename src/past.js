// What did an object look like at some earlier moment?
//
// The history keeps the object itself, not a copy for every moment. But it also has an entry for every change, so the
// changes made since can be undone, last one first, on a copy.

import { UNSEEN } from './show.js';

const LISTS = new Set(['push', 'pop', 'shift', 'unshift', 'splice', 'sort', 'reverse', 'fill', 'copyWithin']);
const MAPS = new Set(['set', 'add', 'delete', 'clear']);
const WHOLE = new Set(['assign', 'defineProperty', 'defineProperties', 'setPrototypeOf']);

export function createPast(rt, row) {
  const { sites, trace, shadows, valueOf } = rt;
  const isObj = v => typeof v === 'object' && v !== null;
  const changes = new WeakMap(); // object -> numbers of the entries that changed it
  let scanned = 1;
  const kinds = []; // site -> 0 no change, 1 a property, 2 a method, 3 a deletion, 4 Object.assign and the like

  function kindOf(site) {
    if (kinds[site] !== undefined) return kinds[site];
    const s = sites[site], n = s && s.node;
    let k = 0;
    if (!n) k = 0;
    else if (s.type === 'SET' || s.type === 'FIELD') k = 1;
    else if (n.type === 'UnaryExpression' && n.operator === 'delete') k = 3;
    else if (s.type === 'RES' && n.callee && n.callee.type === 'MemberExpression' && !n.callee.computed) k = LISTS.has(n.callee.property.name) || MAPS.has(n.callee.property.name) || /^set[A-Z]/.test(n.callee.property.name) ? 2 : WHOLE.has(n.callee.property.name) ? 4 : 0;
    return (kinds[site] = k);
  }
  // One walk over the table, and later only over what is new.
  function read() {
    if (scanned >= trace.n) return;
    trace.scan((id, site, k, a, b, c, ch) => {
      const kind = kindOf(site);
      if (!kind) return;
      let of = b;
      if (kind === 2 || kind === 4) {
        const X = ch ? ch.X : null;
        if (!X || !(c > 0) || !X[c]) return;
        of = X[c + (kind === 4 ? 2 : 1)];
      }
      if (!(of > 0)) return;
      const o = valueOf(of);
      if (!isObj(o)) return;
      const l = changes.get(o);
      if (l) l.push(id); else changes.set(o, [id]);
    }, scanned);
    scanned = trace.n;
  }

  /** Every change to `o` after entry `id`, oldest first. */
  function since(o, id) {
    read();
    const l = changes.get(o);
    return l ? l.filter(i => i > id) : [];
  }

  function madeHere(o) { // did this program make it, so that every property it began with is known?
    const sh = shadows.get(o), r = sh && sh.origin ? row(sh.origin) : null;
    if (!r) return false;
    const s = sites[r.site];
    return s.type === 'ARR' || s.type === 'NEWRES' || (s.type === 'OBJ' && !s.node.properties.some(p => p.type === 'SpreadElement'));
  }

  /** A copy of `o` as it was at entry `id`; `o` itself if it has not changed since; null if that cannot be told. */
  function before(o, id) {
    if (!isObj(o) || rt.proxies.has(o)) return o;
    const list = since(o, id);
    if (!list.length) return o;
    if (list.length > 50000) return null;
    if (o instanceof Date) { // its setters answer with the new time
      const earlier = changes.get(o).filter(i => i <= id).map(row).filter(q => q && typeof q.v === 'number').pop();
      if (earlier) return new Date(earlier.v);
      const sh = shadows.get(o), q = sh && sh.origin ? row(sh.origin) : null, c = q && q.b ? row(q.b) : null;
      const args = c ? c.x.slice(1).map(i => (i ? valueOf(i) : undefined)) : [];
      return args.length && !args.some(isObj) ? new Date(...args) : null;
    }
    let c;
    const arr = Array.isArray(o), map = o instanceof Map, set = o instanceof Set;
    if (arr) c = o.slice(); else if (map) c = new Map(o); else if (set) c = new Set(o); else {
      c = Object.create(Object.getPrototypeOf(o));
      for (const k of Object.keys(o)) { const d = Object.getOwnPropertyDescriptor(o, k); Object.defineProperty(c, k, 'value' in d ? { ...d, configurable: true, writable: true } : { ...d, configurable: true }); }
    }
    for (let i = list.length - 1; i >= 0; i--) {
      const r = row(list[i]);
      if (!r) return null;
      const s = sites[r.site], n = s.node;
      switch (kindOf(r.site)) {
        case 1: case 3: {
          const m = n.type === 'AssignmentExpression' ? n.left : n.type === 'UpdateExpression' || n.type === 'UnaryExpression' ? n.argument : n.type === 'MemberExpression' ? n : null;
          let key, prev;
          if (kindOf(r.site) === 3) {
            if (r.x.length !== 2) continue; // the entry for the answer, true or false
            key = r.x[0] ? valueOf(r.x[0]) : m && !m.computed ? m.property.name : undefined; prev = r.x[1];
          } else if (s.type === 'FIELD') { if (n.computed) return null; key = n.key.type === 'Identifier' ? n.key.name : n.key.value; prev = r.c; } else if (!m) return null;
          else if (m.computed) { if (r.x.length !== 2) return null; key = valueOf(r.x[0]); prev = r.x[1]; } else { if (m.property.type === 'PrivateIdentifier') continue; key = m.property.name; prev = r.c; }
          if (typeof key === 'object' && key !== null) key = '[object Object]';
          if (arr && key === 'length') return null;
          if (prev) { try { c[key] = valueOf(prev); } catch { return null; } continue; }
          if (!madeHere(o)) return null;
          if (arr) { if (+key === c.length - 1) c.length--; else if (+key >= 0) delete c[key]; } else delete c[key];
          break;
        }
        case 2: {
          const name = n.callee.property.name, args = r.x.length - 1;
          if (arr) {
            if (name === 'push') { if (n.arguments.some(a => a.type === 'SpreadElement') && !args) return null; c.length = Math.max(0, c.length - args); } else if (name === 'unshift') c.splice(0, args);
            else if (name === 'pop') { if (r.v !== undefined) c.push(r.v); else return null; } else if (name === 'shift') { if (r.v !== undefined) c.unshift(r.v); else return null; } else if (name === 'reverse') c.reverse();
            else if (name === 'splice' && Array.isArray(r.v)) { const at = Math.trunc(+valueOf(r.x[1])) || 0, was = c.length - (args - 2 > 0 ? args - 2 : 0) + r.v.length; c.splice(at < 0 ? Math.max(0, was + at) : Math.min(at, was), Math.max(0, args - 2), ...before(r.v, r.id) || r.v); } else return null;
          } else if (/^set[A-Z]/.test(name)) continue; else if (map || set) {
            const key = r.x[1] ? valueOf(r.x[1]) : undefined;
            if (name === 'delete') { if (r.v !== true) continue; if (map) c.set(key, UNSEEN); else c.add(key); } else if (name === 'set' || name === 'add') {
              // was it there before?
              const older = changes.get(o).filter(q => q < r.id).map(row).filter(Boolean).reverse().find(q => sites[q.site].node.callee.property.name === 'clear' || (q.x[1] && Object.is(valueOf(q.x[1]), key)));
              const old = older && sites[older.site].node.callee.property.name;
              if (old === 'set') c.set(key, older.x[2] ? valueOf(older.x[2]) : UNSEEN);
              else if (old === 'add') continue;
              else if (old === 'delete' || old === 'clear') c.delete(key);
              else {
                const sh = shadows.get(o), q = sh && sh.origin ? row(sh.origin) : null, made = q && sites[q.site].type === 'NEWRES' ? sites[q.site].node : null;
                if (!made || made.arguments.length) return null;
                c.delete(key);
              }
            } else return null;
          } else continue; // some other object with a method of that name
          break;
        }
        default: return null;
      }
    }
    return c;
  }
  return { before, since };
}
