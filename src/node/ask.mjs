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

// Which value does this printed text come from? Returns { id, at } for the story, or null.
export function locate(api, p, from, len) {
  const { rt, why } = api;
  let pos = 0;
  let best = null;
  const call = why.siteOf(why.row(p.row)).node;
  for (let i = 0; i < p.args.length; i++) {
    const a = p.args[i];
    const t = typeof a === 'string' ? a : util.inspect(a);
    const lo = Math.max(from, pos), hi = Math.min(from + len, pos + t.length);
    if (lo < hi) {
      if (typeof a === 'string') {
        // the first character that was not simply typed in, or better, one that belongs to something odd
        for (let c = lo; c < hi; c++) {
          const o = charOrigin(rt, { row: why.row, inputs: why.inputs, trail: why.trail, sites: rt.sites }, p.ids[i], c - pos);
          const r = o && why.row(o.row);
          const odd = r ? why.oddness(o.at === undefined ? r.v : undefined === r.v ? undefined : 0) : 0;
          const lit = r && r.fixed ? why.siteOf(r).node : null;
          const literal = !r || o.written || (lit && lit.start >= call.start && lit.end <= call.end);
          const score = odd * 10 + (literal ? 0 : 5) + (o.at === undefined ? 1 : 0);
          if (!best || score > best.score) best = { score, id: p.ids[i], at: c - pos, arg: i };
        }
      } else if (typeof a === 'object' && a !== null) {
        const hit = within(rt, a, p.text.slice(from, from + len));
        const score = hit ? 8 : 4;
        if (!best || score > best.score) best = { score, id: hit ? hit.id : p.ids[i], arg: i, path: hit && hit.path };
      } else { const score = 6 + why.oddness(a) * 10; if (!best || score > best.score) best = { score, id: p.ids[i], arg: i }; }
    }
    pos += t.length + 1;
  }
  return best;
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
    let hit = locate(api, p, at, text.length);
    // the words themselves are simply in the program; the interesting part is what was put between them
    if (hit && hit.score < 5) hit = locate(api, p, 0, p.text.length) || hit;
    const r = why.row(p.row);
    const s = why.siteOf(r);
    const call = r.b > 0 ? why.row(r.b) : r;
    const first = { kind: 'print', title: 'It was printed here', hops: [], marks: [], when: why.when(call), ...why.place(s, s.node) };
    if (hit) {
      const args = s.node.arguments || [];
      const ast = args.length === p.args.length ? args[hit.arg] : null;
      if (ast) first.marks.push({ start: ast.start, end: ast.end, ast, id: hit.id, text: show(p.args[hit.arg], 60), odd: false });
    }
    const steps = [first, ...(hit ? why.story(hit.id, { at: hit.at, max: opts.steps }) : [])];
    return { found: true, title: `Why did it print ${show(text, 80)}?${n ? ` (it did so ${n + 1} times; this is the last)` : ''}`, steps, when: opts.when ? conditions(why, r.k) : [] };
  }
  return { found: false, title: `The program never printed ${show(text, 80)}.${near(prints, text)}`, steps: [] };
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
  const { why, files, rt } = api;
  const m = /^(?:(.*?\D.*?):)?(\d+)(?::(.*))?$/.exec(at);
  if (!m) return { found: false, title: `because: --at wants a line number, FILE:LINE or LINE:NAME, not ${at}` };
  const line = +m[2];
  const list = [...files.values()];
  const file = m[1] ? list.find(f => f.name === path.resolve(m[1])) || list.find(f => f.name.endsWith(m[1])) : list[0];
  if (!file) return { found: false, title: m[1] ? `${m[1]} was never loaded.` : 'No file was loaded.' };
  const ids = why.valuesAt(file, line, m[3]);
  if (!ids.length) {
    const not = why.whyNot(file, line);
    if (not === undefined) return { found: false, title: `There is no statement on line ${line} of ${api.name(file)}.` };
    if (not) return { found: true, title: `Why did line ${line} not run?`, steps: not };
    return { found: false, title: m[3] ? `Line ${line} ran, but \`${m[3]}\` is not one of its expressions.` : `Line ${line} ran, but produced no value.` };
  }
  const r = why.row(ids[0]);
  const same = ids.filter(i => rt.trace.site(i) === r.site);
  const values = same.slice(0, 8).map(i => show(rt.trace.value(i), 20)).reverse();
  const total = rt.trace.hits[r.site];
  const title = `Line ${line} of ${api.name(file)} ran ${total === 1 ? 'once' : `${total} times`}${total > 1 ? `; ${total > values.length ? 'the last values were' : 'its values were'} ${values.join(', ')}` : ''}.`;
  return { found: true, title, steps: why.story(ids[0], { max: opts.steps }), when: opts.when ? conditions(why, r.k) : [] };
}
