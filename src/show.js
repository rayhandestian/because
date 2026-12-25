// Values in a few characters.

import { Gone } from './trace.js';

export const UNSEEN = Symbol('not known'); // stands in for a value that can no longer be told

export function show(v, max = 40) {
  if (v === UNSEEN) return '…';
  switch (typeof v) {
    case 'string': return quote(v, max);
    case 'number': return Object.is(v, -0) ? '-0' : numberText(v);
    case 'bigint': return `${v}n`;
    case 'undefined': return 'undefined';
    case 'boolean': return String(v);
    case 'symbol': return v.toString();
    case 'function': return nameOf(v) ? `${isClass(v) ? 'class ' : ''}${nameOf(v)}${isClass(v) ? '' : '()'}` : 'a function';
  }
  if (v === null) return 'null';
  if (v instanceof Gone) return v.text;
  if (typeof process !== 'undefined' && v === process.env) return 'the environment'; // it may hold secrets
  try { return showObject(v, max); } catch { return 'an object'; }
}
const nameOf = f => { try { return typeof f.name === 'string' ? f.name : ''; } catch { return ''; } };
const isClass = f => { try { const d = Object.getOwnPropertyDescriptor(f, 'prototype'); return !!d && !d.writable; } catch { return false; } };

export function numberText(v) {
  const s = String(v);
  if (s.length <= 12 || !Number.isFinite(v) || Number.isInteger(v) || /e/.test(s)) return s;
  const r = String(+v.toPrecision(8));
  return r.length < 9 ? s : r + '…'; // 0.30000000000000004 must not pass for 0.3
}
export function quote(s, max = 40) {
  if (s.length > max) s = s.slice(0, max - 1) + '…';
  const q = s.includes("'") && !s.includes('"') ? '"' : "'";
  return q + s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/\t/g, '\\t').replace(q === "'" ? /'/g : /"/g, '\\' + q) + q;
}

function showObject(o, max) {
  if (Array.isArray(o)) {
    const parts = [];
    let len = 2;
    for (let i = 0; i < o.length; i++) {
      const p = i in o ? small(o[i]) : '';
      len += p.length + 2;
      if (len > max) { parts.push('…'); return `[${parts.join(', ')}] (${o.length})`; }
      parts.push(p);
    }
    return `[${parts.join(', ')}]`;
  }
  const c = ctorName(o);
  if (o instanceof Error) return `${c}: ${o.message}`.slice(0, max * 2);
  if (o instanceof Date) return isNaN(o) ? 'an invalid date' : o.toISOString();
  if (o instanceof RegExp) return String(o);
  if (typeof URL !== 'undefined' && o instanceof URL) return quote(o.href, max);
  if (o instanceof Map || o instanceof Set) return `${c}(${o.size})`;
  if (typeof Node !== 'undefined' && o instanceof Node && o.nodeName) return o.nodeType === 1 ? `<${o.nodeName.toLowerCase()}${o.id ? ` id="${o.id}"` : ''}>` : c; // eslint-disable-line no-undef
  if (ArrayBuffer.isView(o) && 'length' in o) return `${c}(${o.length})`;
  const keys = Object.keys(o);
  if (!keys.length && /^Canvas(Gradient|Pattern)$/.test(c)) return `a ${c.slice(6).toLowerCase()}`;
  if (!keys.length && c && c !== 'Object') return `${/^([AEIO]|U(?![A-Z]|ni|se))/.test(c) ? 'an' : 'a'} ${c}`;
  const parts = [];
  let len = 4;
  for (const k of keys) {
    const d = Object.getOwnPropertyDescriptor(o, k);
    const p = `${/^[\w$]+$/.test(k) ? k : quote(k)}: ${d && 'value' in d ? small(d.value) : '…'}`;
    len += p.length + 2;
    if (len > max && parts.length) { parts.push('…'); break; }
    parts.push(p);
  }
  const pre = c && c !== 'Object' ? c + ' ' : '';
  return parts.length ? `${pre}{ ${parts.join(', ')} }` : `${pre}{}`;
}
function small(v) {
  if (typeof v === 'object' && v !== null) return Array.isArray(v) ? (v.length ? '[…]' : '[]') : v instanceof Date ? show(v) : ctorName(v) && ctorName(v) !== 'Object' ? ctorName(v) : '{…}';
  return typeof v === 'function' && !isClass(v) ? 'function' : show(v, 18);
}
export function ctorName(o) {
  try { const p = Object.getPrototypeOf(o); return p === null ? '' : (p.constructor && p.constructor.name) || ''; } catch { return ''; }
}
