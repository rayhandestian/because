// Questions from the command line: about a text the program printed, or about a line of its code.

import path from 'node:path';
import util from 'node:util';
import { charOrigin } from '../chars.js';
import { show } from '../show.js';

export function answer(api, ask, opts) {
  const res = ask.why !== undefined ? printed(api, ask.why, opts) : atLine(api, ask.at, opts);
  if (opts.json) return { found: res.found, text: JSON.stringify({ question: ask, ...res, steps: (res.steps || []).map(s => plain(api, s)), when: (res.when || []).map(s => plain(api, s)) }, null, 2) + '\n' };
  let text = `\n${api.tell([], {})}`;
  text = `\n${res.title}\n\n`;
  if (res.steps && res.steps.length) text += api.tell(res.steps) + '\n';
  if (res.when && res.when.length) text += `\n  And it ran at all because:\n\n${api.tell(res.when)}\n`;
  return { found: res.found, text };
}

function plain(api, s) {
  return {
    title: s.title, kind: s.kind, file: s.file ? api.name(s.file) : undefined, line: s.line,
    code: s.file ? s.file.src.slice(s.from, s.to).slice(0, 400) : undefined,
    values: s.marks.map(m => ({ code: m.ast && s.file ? s.file.src.slice(m.start, m.end) : undefined, value: m.text })),
    function: s.when?.fn || undefined, round: s.when?.rounds?.[0]?.round,
  };
}

// Which value does this printed text come from? Returns { id, at } for the story, or null. Of several, something odd
// comes first, then what was worked out before what was simply typed into the call; and of those the last, because
// people write "name: value".
export function locate(api, p, from, len) {
  const { rt, why } = api;
  let pos = 0;
  let best = null;
  const call = why.siteOf(why.row(p.row)).node;
  const typed = lit => { // written into the call itself, and not picked by a condition there
    if (!lit || lit.start < call.start || lit.end > call.end) return false;
    for (let n = lit; n && n !== call; n = n.parent) if (/^(Conditional|Logical)Expression$/.test(n.type) || /Function/.test(n.type)) return false;
    return true;
  };
  for (const { i, a, t, skip, off } of pieces(p.args)) {
    pos += skip;
    const lo = Math.max(from, pos), hi = Math.min(from + len, pos + t.length);
    if (lo < hi) {
      if (typeof a === 'string') {
        for (let c = lo; c < hi; c++) {
          if (/\s/.test(a[c - pos]) && hi - lo > 1) continue;
          const o = charOrigin(rt, { row: why.row, inputs: why.inputs, trail: why.trail, sites: rt.sites }, p.ids[i], c - pos + off);
          const r = o && why.row(o.row);
          const odd = r ? why.oddness(o.at === undefined ? r.v : undefined === r.v ? undefined : 0) : 0;
          const plain = !r || o.written || (r.fixed && typed(why.siteOf(r).node));
          const score = odd * 10 + (plain ? 0 : 5);
          const part = o ? `${o.row}` : '';
          if (!best || score > best.score || (score === best.score && score > 0 && part !== best.part)) best = { score, id: p.ids[i], at: c - pos + off, arg: i, part, plain };
        }
      } else if (typeof a === 'object' && a !== null) {
        const hit = within(rt, a, p.text.slice(from, from + len));
        const score = hit ? 8 : 4;
        if (!best || score > best.score) best = { score, id: hit ? hit.id : p.ids[i], arg: i, path: hit && hit.path };
      } else { const score = 6 + why.oddness(a) * 10; if (!best || score >= best.score) best = { score, id: p.ids[i], arg: i, plain: p.ids[i] < 0 && typed(why.siteOf(why.row(p.ids[i])).node) }; }
    }
    pos += t.length;
  }
  return best;
}
// The arguments in the order in which they were printed: `t` is the text, `a` the value it came from, `skip` the
// number of characters before it. A text full of %s and %d is taken apart, with the others put in between.
function pieces(args) {
  const all = [], text = a => (typeof a === 'string' ? a : util.inspect(a));
  let next = 0;
  if (typeof args[0] === 'string' && args.length > 1 && /%[sdifjoOc%]/.test(args[0])) {
    next = 1;
    let off = 0;
    const plain = (from, to) => { if (to > from) all.push({ i: 0, a: args[0].slice(from, to), t: args[0].slice(from, to), skip: 0, off: from }); };
    for (const m of args[0].matchAll(/%([sdifjoOc%])/g)) {
      if (m[1] !== '%' && next >= args.length) break;
      plain(off, m.index); off = m.index + 2;
      if (m[1] === '%') { all.push({ i: 0, a: '%', t: '%', skip: 0, off: m.index }); continue; }
      const a = args[next], t = util.format(m[0], a);
      all.push({ i: next, a: t === a ? a : typeof a === 'string' ? +t : a, t, skip: 0, off: 0 });
      next++;
    }
    plain(off, args[0].length);
  }
  for (let i = next; i < args.length; i++) all.push({ i, a: args[i], t: text(args[i]), skip: i ? 1 : 0, off: 0 });
  return all;
}
function within(rt, o, needle, path_ = '', depth = 0, seen = new Set()) {
  if (depth > 6 || seen.has(o)) return null;
  seen.add(o);
  const entries = o instanceof Map ? [...o] : Object.entries(o);
  for (const [k, v] of entries) {
    const t = typeof v === 'string' ? v : typeof v === 'object' && v !== null ? null : String(v);
    if (t !== null && (t === needle || `${k}: ${util.inspect(v)}`.includes(needle) || util.inspect(v) === needle)) {
      const sh = rt.shadows.get(o);
      const id = o instanceof Map ? sh?.map?.get(k) : rt.lookup(o, k, v);
      if (id) return { id, path: `${path_}.${String(k)}` };
    }
  }
  for (const [k, v] of entries) if (typeof v === 'object' && v !== null) { const h = within(rt, v, needle, `${path_}.${String(k)}`, depth + 1, seen); if (h) return h; }
  return null;
}

function printed(api, text, opts) {
  const { why, prints } = api;
  for (let i = prints.length - 1; i >= 0; i--) {
    const p = prints[i];
    const at = p.text.indexOf(text);
    if (at < 0) continue;
    const n = prints.slice(0, i).filter(q => q.text.includes(text)).length;
    return { found: true, title: `Why did it print ${show(text, 80)}?${n ? ` (it did so ${n + 1} times; this is the last)` : ''}`, ...explain(api, p, at, text.length, opts) };
  }
  return { found: false, title: `The program never printed ${show(text, 80)}.${near(prints, text)}`, steps: [] };
}
// The story of a part of something that was printed.
function explain(api, p, at, length, opts) {
  const { why } = api;
  const hit = locate(api, p, at, length);
  const r = why.row(p.row);
  const s = why.siteOf(r);
  const call = r.b > 0 ? why.row(r.b) : r;
  const first = { kind: 'print', title: 'It was printed here', hops: [], marks: [], when: why.when(call), ...why.place(s, s.node) };
  if (hit) {
    const args = s.node.arguments || [];
    const ast = args.length === p.args.length ? args[hit.arg] : null;
    if (ast) first.marks.push({ start: ast.start, end: ast.end, ast, id: hit.id, text: why.showAt(p.args[hit.arg], p.row, 60), odd: false });
  }
  const steps = [first, ...(hit ? why.story(hit.id, { at: hit.at, max: Math.max(1, opts.steps - 1), consumer: why.row(p.row) }) : [])];
  // words that are simply part of the call: what is left to say is why the call was made
  if (hit && hit.plain) { const f = why.frames(r.k, 1)[0]; if (f && (f.kind === 'if' || f.kind === 'switch')) { const [c] = why.conditionSteps(f); c.title = `It was printed because ${c.title}`; steps.push(c, ...(c.next && !c.next.literal ? why.story(c.next.id, { max: 4 }) : [])); } }
  return { steps, when: opts.when ? conditions(why, r.k) : [] };
}
function near(prints, text) {
  const l = text.toLowerCase();
  const p = prints.find(q => q.text.toLowerCase().includes(l));
  return p ? ` It did print ${show(p.text, 100)}.` : '';
}

export function conditions(why, k, max = 6) {
  const out = [];
  for (const f of why.frames(k)) {
    if (f.kind === 'if' || f.kind === 'switch') out.push(...why.conditionSteps(f));
    else if (f.kind === 'call') out.push({ kind: 'call', title: `\`${f.callee}\` was called`, hops: [], marks: [], when: why.when(why.row(f.id)), ...why.place({ file: f.file }, f.node) });
    if (out.length >= max) break;
  }
  return out;
}

function atLine(api, at, opts) {
  const { why, files, rt, prints } = api;
  const m = /^(?:(.*?\D.*?):)?(\d+)(?::(.*))?$/.exec(at);
  if (!m) return { found: false, title: `because: --at wants a line number, FILE:LINE or LINE:NAME, not ${at}` };
  const line = +m[2];
  const list = [...files.values()];
  const file = m[1] ? list.find(f => f.name === path.resolve(m[1])) || list.find(f => f.name.endsWith(m[1])) : list[0];
  if (!file) return { found: false, title: m[1] ? `${m[1]} was never loaded.` : 'No file was loaded.' };
  const ids = why.valuesAt(file, line, m[3]);
  if (!ids.length) {
    const not = why.whyNot(file, line);
    if (not && not.title) return { found: true, title: not.title, steps: not.steps };
    if (not === undefined) return { found: false, title: `There is no statement on line ${line} of ${api.name(file)}.` };
    if (not) return { found: true, title: `Why did line ${line} not run?`, steps: not };
    return { found: false, title: m[3] ? `Line ${line} ran, but \`${m[3]}\` is not one of its expressions.` : `Line ${line} ran, but produced no value.` };
  }
  // a line that prints: what it printed is more interesting than what `console.log` gives back
  const p = m[3] ? null : prints.findLast(q => ids.includes(q.row));
  if (p) {
    const res = explain(api, p, 0, p.text.length, opts), n = rt.trace.hits[why.row(p.row).site];
    return { found: true, title: `Line ${line} of ${api.name(file)} ran ${n === 1 ? 'once' : `${n} times`}${n === 1 ? ' and' : '. The last time it'} printed ${show(p.text, 80)}.`, ...res };
  }
  const r = why.row(ids[0]);
  const same = ids.filter(i => rt.trace.site(i) === r.site);
  const values = same.slice(0, 8).map(i => why.showAt(rt.trace.value(i), i, 20)).reverse();
  const total = rt.trace.hits[r.site];
  const title = `Line ${line} of ${api.name(file)} ran ${total === 1 ? 'once' : `${total} times`}${total > 1 ? `; ${total > values.length ? 'the last values were' : 'its values were'} ${values.join(', ')}` : ''}.`;
  return { found: true, title, steps: why.story(ids[0], { max: opts.steps }), when: opts.when ? conditions(why, r.k) : [] };
}
