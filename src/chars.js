// Which part of a text came from where? Given character number `at` of the text in row `id`, find the row that
// supplied that very character, and its position there. `shallow` goes back through texts that were put together, but
// stops at one that was cut out of a longer text.

export function charOrigin(rt, w, id, at, shallow = false) {
  const { valueOf } = rt;
  // the answer names the row as it was handed over (`id`), and where the trail from there ends (`row`)
  for (let step = 0; step < 5000; step++) {
    const t = w.trail(id);
    const r = t.row;
    if (!r) return { id: t.last ? t.last.id : id, at, row: 0 };
    const s = w.sites[r.site], n = s.node, v = r.v;
    if (typeof v !== 'string') return { id, at: undefined, row: r.id };
    let next = null;
    if (s.type === 'TPL') {
      let p = 0;
      for (let i = 0; i < n.quasis.length; i++) {
        p += n.quasis[i].value.cooked.length;
        if (at < p) return { id, at, row: r.id, written: { site: r.site, quasi: i } };
        if (i < n.expressions.length) {
          const q = r.x[i], len = textOf(valueOf(q)).length;
          if (at < p + len) { next = [q, at - p]; break; }
          p += len;
        }
      }
    } else if (s.type === 'BIN' && /^\+=?$/.test(n.operator)) {
      const a = valueOf(r.a), b = valueOf(r.b);
      // a number stuck to a text that looks like a number is a story of its own
      if (shallow && typeof a !== typeof b && [a, b].every(x => typeof x === 'number' || (typeof x === 'string' && x.trim() !== '' && Number.isFinite(+x)))) return { id, at, row: r.id };
      const left = textOf(a).length;
      next = at < left ? [r.a, at] : [r.b, at - left];
    } else if (s.type === 'RES' && n.callee) { if (!(shallow && CUTS.has(n.callee.property && n.callee.property.name))) next = builtin(rt, w, r, n, at); } else if (shallow) next = null;
    else if (s.type === 'GET' && r.b) next = piece(w, valueOf, r, at);
    else if ((s.type === 'ITEM' || s.type === 'PARAM') && r.b) next = piece(w, valueOf, r, at, true);
    if (!next || !next[0]) return { id, at, row: r.id };
    const src = valueOf(next[0]);
    if (typeof src !== 'string') { const z = w.trail(next[0]).row; return { id: next[0], at: undefined, row: z ? z.id : 0 }; }
    id = next[0]; at = next[1];
  }
  return { id, at, row: 0 };
}

const CUTS = new Set(['slice', 'substring', 'substr', 'charAt', 'at', 'split', 'match']);

export function textOf(v) { try { return typeof v === 'string' ? v : String(v); } catch { return ''; } }

// s[i], and the pieces of s.split(…)
function piece(w, valueOf, r, at) {
  const o = valueOf(r.b);
  const n = w.sites[r.site].node;
  if (typeof o === 'string') return n.computed && typeof valueOf(r.c) === 'number' ? [r.b, valueOf(r.c) + at] : null;
  if (!Array.isArray(o)) return null;
  const t = w.trail(r.b).row;
  if (!t || w.sites[t.site].type !== 'RES') return null;
  const c = w.sites[t.site].node.callee;
  if (!c || c.type !== 'MemberExpression' || c.computed) return null;
  const s = valueOf(t.x[0]);
  if (typeof s !== 'string') return null;
  const i = n.computed ? valueOf(r.c) : o.indexOf(r.v);
  if (c.property.name === 'split') {
    const sep = t.x[1] ? valueOf(t.x[1]) : undefined;
    let p = 0;
    for (let j = 0; j < o.length && j <= i; j++) {
      if (typeof o[j] !== 'string') return null;
      const f = typeof sep === 'string' ? p : s.indexOf(o[j], p);
      if (j === i) return [t.x[0], f + at];
      p = f + o[j].length + (typeof sep === 'string' ? sep.length : 0);
    }
  }
  if (c.property.name === 'match' && typeof o.index === 'number' && i === 0) return [t.x[0], o.index + at];
  if (c.property.name === 'match' && typeof r.v === 'string') { const f = s.indexOf(r.v); if (f >= 0) return [t.x[0], f + at]; }
  return null;
}

function builtin(rt, w, r, n, at) {
  const { valueOf } = rt;
  const c = n.callee, v = r.v;
  const self = r.x[0], arg = i => r.x[i + 1], av = i => (arg(i) ? valueOf(arg(i)) : undefined);
  if (c.type === 'Identifier' && c.name === 'String') return arg(0) ? [arg(0), at] : null;
  if (c.type !== 'MemberExpression' || c.computed) return null;
  const s = self ? valueOf(self) : undefined;
  const name = c.property.name;
  if (Array.isArray(s) && name === 'join') {
    const sep = av(0) === undefined ? ',' : String(av(0));
    let p = 0;
    // the row keeps the ids of the elements after the separator's
    for (let i = 2; i < r.x.length; i++) {
      const e = r.x[i] ? valueOf(r.x[i]) : undefined;
      const len = e === undefined || e === null ? 0 : textOf(e).length;
      if (at < p + len) return [r.x[i], at - p];
      p += len;
      if (at < p + sep.length) return arg(0) ? [arg(0), at - p] : null;
      p += sep.length;
    }
    return null;
  }
  if (typeof s === 'number') return [self, at];
  if (typeof s !== 'string') return null;
  switch (name) {
    case 'toString': case 'normalize': case 'toUpperCase': case 'toLowerCase': case 'toLocaleUpperCase': case 'toLocaleLowerCase':
      return v.length === s.length ? [self, at] : [self, 0];
    case 'trim': case 'trimStart': case 'trimEnd': return [self, s.indexOf(v) + at];
    case 'charAt': case 'at': { const i = av(0) || 0; return [self, i < 0 ? s.length + i : i]; }
    case 'slice': { let i = av(0) || 0; if (i < 0) i = Math.max(0, s.length + i); return [self, i + at]; }
    case 'substring': { const a = Math.max(0, av(0) || 0), b = av(1) === undefined ? s.length : Math.max(0, av(1) || 0); return [self, Math.min(a, b) + at]; }
    case 'substr': { let i = av(0) || 0; if (i < 0) i = Math.max(0, s.length + i); return [self, i + at]; }
    case 'padStart': { const d = v.length - s.length; return at >= d ? [self, at - d] : arg(1) ? [arg(1), at % String(av(1)).length] : null; }
    case 'padEnd': return at < s.length ? [self, at] : arg(1) ? [arg(1), (at - s.length) % String(av(1)).length] : null;
    case 'repeat': return s.length ? [self, at % s.length] : null;
    case 'concat': {
      if (at < s.length) return [self, at];
      let p = s.length;
      for (let i = 0; i < r.x.length - 1; i++) { const len = textOf(av(i)).length; if (at < p + len) return [arg(i), at - p]; p += len; }
      return null;
    }
    case 'replace': case 'replaceAll': {
      const pat = av(0), to = av(1);
      if (typeof to === 'function' || pat === undefined) return null;
      // do it again, this time keeping count
      let src = 0, out = 0, hit = null;
      const f = (...m) => {
        const off = m.find((x, i) => i > 0 && typeof x === 'number');
        const whole = m[0];
        const same = off - src;
        if (hit === null && at < out + same) hit = [self, src + (at - out)];
        out += same; src = off + whole.length;
        const put = whole.replace(typeof pat === 'string' ? pat : new RegExp(pat.source, pat.flags.replace(/[gy]/g, '')), to);
        if (hit === null && at < out + put.length) hit = typeof to === 'string' && put === to ? [arg(1), at - out] : [self, off];
        out += put.length;
        return put;
      };
      try { s[name](pat, f); } catch { return null; }
      // it changed only the first of several
      if (w.passed && name === 'replace' && (typeof pat === 'string' ? s.split(pat).length > 2 : !pat.global && (s.match(new RegExp(pat.source, pat.flags.replace(/[gy]/g, '') + 'g')) || []).length > 1)) w.passed(r);
      return hit || [self, src + (at - out)];
    }
  }
  return null;
}
