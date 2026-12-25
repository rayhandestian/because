// Runs one program in a page of its own and answers questions about what it shows. Lives inside the frame of the
// playground, and inside real pages when they are served by `because page.html`.

import { instrument } from '../instrument.js';
import { createRuntime } from '../runtime.js';
import { createWhy } from '../why.js';
import { charOrigin } from '../chars.js';
import { sentence, whenText, way } from '../text.js';
import { show } from '../show.js';
import { installCanvas } from './canvas.js';
import { installDom } from './dom.js';
import { installClock } from './clock.js';

export function boot(win, { onPrint = () => {}, onError = () => {}, onTick = () => {}, clock: wantClock = true, maxChunks = 130, budgetMs = 4000, keepRaw = false } = {}) {
  const files = [];
  const host = { resolve: (file, spec) => { try { const u = new URL(spec, file.url || win.document.baseURI).href; const f = files.find(x => x.url === u); return f ? f.id : null; } catch { return null; } } };
  const rt = createRuntime({ host, maxChunks });
  win._b$ = rt.B;
  const why = createWhy(rt);
  const w = { row: why.row, inputs: why.inputs, trail: why.trail, sites: rt.sites };
  const canvas = installCanvas(rt, win);
  const dom = installDom(rt, win);
  const prints = [];
  const errors = [];

  const guard = () => { rt.B.stopAt = rt.now() + budgetMs; };
  const failed = e => {
    const id = rt.why(e);
    const rec = { error: e, id, message: e && e.message !== undefined ? `${e.name || 'Error'}: ${e.message}` : String(e) };
    errors.push(rec);
    if (errors.length < 200) onError(rec);
  };
  const clock = wantClock ? installClock(win, { onError: failed, startJob: () => { rt.startJob(); guard(); }, onTick: moved => { if (canvas) canvas.nextTick(); onTick(moved); } }) : null;
  if (clock) for (const k of ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame']) rt.pure.add(win[k]);
  if (clock) { rt.pure.add(win.performance.now); rt.pure.add(win.Date.now); }
  for (const k of ['createElement', 'getElementById', 'querySelector', 'querySelectorAll', 'createTextNode', 'getContext']) for (const P of [win.Document, win.Element, win.HTMLCanvasElement]) { const f = P && P.prototype[k]; if (f) rt.pure.add(f); }

  // the console of the program
  for (const m of ['log', 'info', 'debug', 'warn', 'error']) {
    const f = win.console[m];
    rt.models.set(f, (s, _f, o, io, args, ids) => {
      rt.B.t = rt.nodeX(s + 1, 0, 0, rt.cat(io, ids), undefined);
      const p = { row: rt.B.t, level: m, parts: parts(args, ids) };
      if (keepRaw) p.raw = args;
      prints.push(p);
      if (prints.length > 3000) prints.splice(0, 1000);
      onPrint(p);
      return undefined;
    });
  }
  // What a line on the console consists of: pieces of text, each with the row it came from.
  function parts(args, ids) {
    const out = [];
    args.forEach((a, i) => {
      if (i) out.push({ text: ' ' });
      if (typeof a === 'string') out.push({ text: a, id: ids[i], chars: true });
      else if (typeof a === 'object' && a !== null) inspect(a, ids[i], out, 0, new Set());
      else out.push({ text: show(a), id: ids[i], v: typeof a });
    });
    return out;
  }
  function inspect(o, id, out, depth, seen) {
    if (seen.has(o) || depth > 3 || (!Array.isArray(o) && Object.getPrototypeOf(o) !== Object.prototype && Object.getPrototypeOf(o) !== null && !Object.keys(o).length)) { out.push({ text: show(o, 60), id }); return; }
    seen.add(o);
    const arr = Array.isArray(o), ks = arr ? o.map((_, i) => i) : Object.keys(o);
    out.push({ text: arr ? '[' : '{ ', id });
    ks.slice(0, 60).forEach((k, i) => {
      if (i) out.push({ text: ', ' });
      if (!arr) out.push({ text: `${k}: `, id });
      const v = o[k], vi = rt.lookup(o, k, v) || id;
      if (typeof v === 'object' && v !== null) inspect(v, vi, out, depth + 1, seen); else out.push({ text: show(v, 80), id: vi, v: typeof v });
    });
    if (ks.length > 60) out.push({ text: `, … ${ks.length - 60} more` });
    out.push({ text: arr ? ']' : ' }', id });
  }

  // ---- running -----------------------------------------------------------------------------------------------------

  function rewrite(src, { name = 'program.js', type = 'script', shown, url, lib = false } = {}) {
    const file = { id: files.length, name, url, lib };
    if (lib) rt.libs = true;
    const code = instrument(src, { sites: rt.sites, file, sourceType: type });
    file.shown = shown || src;
    files.push(file);
    rt.trace.sitesUpTo(rt.sites.length);
    return code;
  }
  function run(src, o = {}) {
    let code;
    try { code = rewrite(src, o); } catch (e) { onError({ error: e, id: 0, message: `${e.name}: ${e.message}`, syntax: true, line: e.loc && e.loc.line, pos: e.pos }); return false; }
    guard();
    rt.startJob();
    try { (0, win.eval)(code); } catch (e) { failed(e); }
    rt.startJob();
    return true;
  }
  win.addEventListener('error', e => { if (e.error) { failed(e.error); e.preventDefault(); } });
  win.addEventListener('unhandledrejection', e => { failed(e.reason); e.preventDefault(); });

  // ---- answers, as plain data --------------------------------------------------------------------------------------

  function plain(steps) {
    return steps.map((s, i) => ({
      kind: s.kind, title: sentence(s), note: s.note || null, id: s.id, value: s.value === undefined ? 'undefined' : why.showAt(s.value, s.id, 60),
      file: s.file ? s.file.id : null, name: s.file ? s.file.name : null, line: s.line || 0, from: s.from, to: s.to, start: s.start, end: s.end,
      when: whenText(s, steps[i - 1]).replace(/^, /, ''),
      marks: (s.marks || []).filter(m => m.ast).map(m => ({ start: m.start, end: m.end, text: m.text, id: m.id || 0, odd: !!m.odd, literal: !!m.literal, color: colorOf(m.v) })),
      more: s.more || null, followed: s.followed || 0, color: colorOf(s.value),
      way: s.file ? way(s, steps[i - 1], false).map(h => ({ file: h.file.id, line: h.line, start: h.start, end: h.end, text: h.text })) : [],
      pieces: s.pieces ? s.pieces.slice(-60).map(p => ({ id: p.id, text: show(p.v, 16) })) : null, count: s.count || 0,
    }));
  }
  const colorOf = v => (typeof v === 'string' && v.length < 60 && /^(#[0-9a-f]{3,8}|(rgb|hsl|hwb|lab|lch|oklab|oklch)a?\([^)]*\)|[a-z]{3,20})$/i.test(v) && win.CSS && win.CSS.supports('color', v) ? v : null);

  const story = (id, o) => plain(why.story(id, o));
  const errorStory = id => plain(why.errorStory(id));
  const at = id => plain([why.make(why.trail(id), null)].filter(Boolean));

  const libStep = (s, title) => ({ kind: 'library', title: title.replace(/^it was (put on the page|set|painted|printed|written) here$/, (_, w) => `\`${s.file.name.split('/').pop()}\` ${w === 'set' ? 'set it' : w.replace(/^put on/, 'put it on').replace(/^(painted|printed|written)$/, '$1 it').replace('written it', 'wrote it')}`), hops: [], marks: [], when: null });
  // The call that printed or painted something, as a first step.
  function callStep(id, title) {
    const r = why.row(id);
    if (!r) return null;
    const s = why.siteOf(r);
    if (s.file.lib) return libStep(s, title);
    const n = s.node, call = r.b > 0 ? why.row(r.b) : r;
    const st = { kind: 'call', title, hops: [], marks: [], id, when: why.when(call), ...why.place(s, n) };
    for (const i of why.inputs(r)) {
      if (i.role !== 'arg' || !i.id) continue;
      const q = why.row(i.id);
      if (!q) continue;
      st.marks.push({ start: i.ast.start, end: i.ast.end, ast: i.ast, id: i.id, v: q.v, text: show(q.v, 24), odd: why.oddness(q.v) > 0, literal: q.fixed && s.file === why.siteOf(q).file && why.siteOf(q).node.start >= i.ast.start && why.siteOf(q).node.end <= i.ast.end });
    }
    return st;
  }
  // Conditions, loops and calls, from the outside in.
  function reasons(k, max = 14) {
    const out = [];
    for (const f of why.frames(k, 200)) {
      if (f.file && f.file.lib && out.length) continue; // how a library goes about it
      if (f.kind === 'if' || f.kind === 'switch') out.push(...why.conditionSteps(f));
      else if (f.kind === 'call') out.push({ ...callStep(f.id, `\`${f.callee}\` was called`), kind: 'call' });
      else if (f.kind === 'each' || f.kind === 'loop') { const n = f.node; out.push({ kind: 'loop', id: f.id, title: `this was round ${f.round} of a loop`, hops: [], marks: [], when: null, ...why.place({ file: f.file }, f.test || n.right || n) }); } else if (f.kind === 'event') out.push(eventStep(f));
      if (out.length >= max) break;
    }
    return plain(why.ownSteps(out));
  }
  function eventStep(f) {
    const by = f.by ? why.row(f.by) : null;
    if (by) {
      const s = why.siteOf(by), n = s.node, callee = n.callee ? why.brief(s, n.callee) : n.left ? why.brief(s, n.left) : '';
      const what = /requestAnimationFrame/.test(callee) ? 'the browser asked for the next picture' : /setTimeout/.test(callee) ? 'a timer ran out' : /setInterval/.test(callee) ? 'a timer came round again' : /addEventListener$|on\w+$/.test(callee) ? `an event arrived${n.arguments && n.arguments[0] && n.arguments[0].type === 'Literal' ? `: ${n.arguments[0].value}` : ''}` : `\`${callee}\` called it back`;
      return { kind: 'event', id: f.by, title: what, hops: [], marks: [], when: null, ...why.place(s, n) };
    }
    return { kind: 'event', id: f.id, title: 'the browser called this function', hops: [], marks: [], when: null, ...why.place({ file: f.file }, f.node) };
  }

  // ---- light: which words of the code are behind something? --------------------------------------------------------

  // A quick look at the history of some rows: [{ file, start, end, w }], w from 1 (here) down to 0 (long ago).
  function light(ids, max = rt.libs ? 6000 : 900) {
    const spans = new Map();
    const seen = new Set();
    let ring = ids.filter(Boolean).map(i => (typeof i === 'object' ? i : { id: i, w: 1 }));
    let n = 0;
    for (let depth = 0; ring.length && n < max && depth < (rt.libs ? 400 : 60); depth++) {
      const next = [];
      for (const { id, w } of ring) {
        if (seen.has(id) || n >= max) continue;
        seen.add(id); n++;
        const r = why.row(id);
        if (!r) continue;
        const s = why.siteOf(r);
        if (!s.file) continue;
        if (!s.file.lib) for (const a of words(s, r)) {
          const key = `${s.file.id}:${a.start}:${a.end}`;
          const old = spans.get(key);
          if (!old || old.w < w) spans.set(key, { file: s.file.id, start: a.start, end: a.end, w });
        }
        const t = s.type;
        const to = [];
        if (r.a) to.push(r.a);
        if (r.b && t !== 'LOOP' && t !== 'EACH') to.push(r.b);
        if (t !== 'SET') for (const x of r.x) if (x) to.push(x);
        if (t === 'GET' && r.c && !r.x.length) to.push(r.c);
        const pass = t === 'DECL' || t === 'DEF' || t === 'SET' || t === 'JOIN' || t === 'RETURN' || t === 'GET' || t === 'TAKE' || t === 'ITEM' || t === 'PROP' || t === 'RES';
        for (const x of to) next.push({ id: x, w: s.file.lib ? w * 0.999 : w * (pass ? 0.95 : 0.8) });
      }
      ring = next.sort((a, b) => b.w - a.w);
    }
    return [...spans.values()];
  }
  // The words that stand for a row.
  function words(s, r) {
    const n = s.node;
    switch (s.type) {
      case 'LIT': return [n];
      case 'DECL': return r.fixed ? (n.init ? [n.id, n.init] : [n.id]) : [n.id || n];
      case 'PARAM': return [n];
      case 'BIN': return [between(s, n)];
      case 'UN': return [{ start: n.start, end: n.argument.start }];
      case 'UPDATE': return [n];
      case 'GET': case 'TAKE': return n.type === 'MemberExpression' ? [n.property] : [n];
      case 'SET': return n.type === 'AssignmentExpression' ? [n.left] : [n];
      case 'DEF': return n.left ? [n.left] : [];
      case 'CALL': case 'RES': case 'NEW': case 'NEWRES': return n.callee ? [n.callee.type === 'MemberExpression' ? n.callee.property : n.callee] : [];
      case 'PROP': return [n.key];
      case 'ITEM': return [n.left.type === 'VariableDeclaration' ? n.left.declarations[0].id : n.left];
      case 'GLOBAL': return [n];
      case 'RETURN': return [{ start: n.start, end: n.start + 6 }];
      default: return [];
    }
  }
  function between(s, n) { // the operator itself
    const src = s.file.src, op = n.operator;
    const i = src.indexOf(op, n.left.end);
    return i >= 0 && i < n.right.start ? { start: i, end: i + op.length } : n;
  }

  // ---- questions about pixels --------------------------------------------------------------------------------------

  function layersAt(cv, x, y, moment) {
    const l = canvas && canvas.logs.get(cv);
    if (!l) return [];
    const m = moment || { seg: l.seg, n: l.seg.ops.length };
    return canvas.hit(l, m.seg, m.n, x, y).map(h => ({ ...h, log: l, seg: m.seg }));
  }
  /** Everything the panel needs to know about one painted layer. */
  function aboutLayer(h) {
    const q = [];
    const deep = h.through && h.through[0] && !h.through[0].erased ? h.through[0] : null;
    const src = deep || h;
    if (/Text$/.test(src.op.f) && src.ids.text[0]) q.push({ key: 'text', q: `Why does it say “${clip(src.text)}”?`, id: src.ids.text[0], at: src.char });
    const c = src.ids.color;
    if (c.length) q.push({ key: 'color', q: 'Why this colour?', ids: c, id: c[0] });
    const p = src.ids.place.filter(Boolean);
    if (p.length) q.push({ key: 'place', q: 'Why here?', ids: p, id: p[p.length - 1] });
    if (src.ids.size.length) q.push({ key: 'size', q: src.op.f === 'stroke' ? 'Why this thick?' : 'Why this size?', ids: src.ids.size, id: src.ids.size[0] });
    q.push({ key: 'reason', q: 'Why is it there at all?', reason: src.row });
    const r = why.row(src.row), s = why.siteOf(r);
    return { row: src.row, name: src.op.f, text: src.text, char: src.char, color: src.color ? `rgb(${src.color.join(',')})` : null, file: s.file.id, start: s.node.start, end: s.node.end, line: why.lineOf(s.file, s.node.start), questions: q, copied: !!deep };
  }
  const clip = t => (t && t.length > 28 ? t.slice(0, 27) + '…' : t);

  /** The answer to one of the questions above. */
  function answer(layer, key) {
    const q = layer.questions.find(x => x.key === key);
    if (!q) return [];
    if (key === 'reason') { const r = why.row(layer.row); return [...plain([callStep(layer.row, 'it was painted here')]), ...reasons(why.row(r.b > 0 ? r.b : r.id).k)]; }
    if (key === 'text') return [...plain([callStep(layer.row, 'it was written here')]), ...story(q.id, { at: q.at })];
    if (key === 'place') return placeStory(layer, q);
    return styleStory(q);
  }
  // A style is set by an assignment; show that line first, then where its value came from.
  function styleStory(q) {
    const out = [];
    for (const id of q.ids.slice(0, 3)) {
      const r = why.row(id);
      if (!r) continue;
      const s = why.siteOf(r);
      if (s.type === 'SET') {
        const n = s.node, v = why.row(r.a);
        const title = `\`${why.brief(s, n.left || n)}\` was set to ${show(r.v)}`;
        const st = { kind: 'set', id, title, hops: [], marks: [], when: why.when(r), value: r.v, ...why.place(s, n) };
        if (v && n.right) st.marks.push({ start: n.right.start, end: n.right.end, ast: n.right, id: r.a, v: v.v, text: show(v.v), odd: false });
        const rest = why.story(r.a);
        // do not say the same line twice
        if (rest[0] && rest[0].from === st.from && rest[0].file === st.file && rest[0].marks.length) out.push(...rest); else out.push(st, ...rest);
      } else out.push(callStep(id, `the colour was made here`), ...why.story(r.x[2] || r.x[1] || id));
      if (out.length > 1) break;
    }
    return plain(out);
  }
  function placeStory(layer, q) {
    const steps = [];
    const seen = new Set();
    for (const id of q.ids.slice().reverse()) {
      const r = why.row(id);
      if (!r) continue;
      const s = why.siteOf(r);
      if (s.type !== 'RES') continue; // a coordinate, not a call
      const key = r.site;
      if (seen.has(key)) continue;
      seen.add(key);
      const name = s.node.callee && s.node.callee.property ? s.node.callee.property.name : '';
      const what = /^(translate|rotate|scale|transform|setTransform)$/.test(name) ? `everything after \`${name}\` is ${{ translate: 'moved', rotate: 'turned', scale: 'scaled' }[name] || 'transformed'}` : `the shape goes through here`;
      steps.push(callStep(id, what));
      if (steps.length >= 6) break;
    }
    if (!seen.has(why.row(layer.row).site) && /Rect$|Text$|drawImage|putImageData/.test(layer.name)) steps.unshift(callStep(layer.row, 'it was painted at this position'));
    return plain(steps);
  }
  const lightLayer = h => {
    const src = h.through && h.through[0] && !h.through[0].erased ? h.through[0] : h;
    return light([src.row, ...src.ids.color.map(id => ({ id, w: 0.98 })), ...src.ids.text.map(id => ({ id, w: 0.98 })), ...src.ids.place.slice(-12).map(id => ({ id, w: 0.9 }))]);
  };

  // ---- questions about words of the code ---------------------------------------------------------------------------

  // What did this piece of code influence? The painted calls, printed lines and elements that it reached.
  function reach(fileId, pos, moment) {
    const f = files[fileId];
    if (!f) return null;
    const target = nodeAt(f, pos);
    if (!target) return null;
    const { node, how } = target;
    let hot;
    if (how === 'inside') { // everything that ran because of this call, loop or function
      const inIt = new Set();
      const memo = new Map([[0, false]]);
      const under = k => {
        const path = [];
        let q = k, v;
        while ((v = memo.get(q)) === undefined) {
          path.push(q);
          const r = rt.trace.row(q);
          if (!r) { v = false; break; }
          const s = rt.sites[r.site];
          if (s.file === f && s.node.start >= node.start && s.node.end <= node.end && s.type !== 'LIT') { v = true; break; }
          q = r.k;
        }
        for (const p of path) memo.set(p, v);
        return v;
      };
      hot = id => { const r = rt.trace.row(id); if (!r) return false; const s = rt.sites[r.site]; return (s.file === f && s.node.start >= node.start && s.node.end <= node.end) || under(r.k); };
      void inIt;
    } else {
      const want = new Uint8Array(rt.sites.length);
      for (let i = f.firstSite; i < f.lastSite; i++) { const s = rt.sites[i]; if (s.node && s.node.start >= node.start && s.node.end <= node.end) want[i] = 1; }
      if (target.also) for (const i of target.also) want[i] = 1;
      const marks = why.influence(i => want[i] === 1);
      hot = id => marks[id] === 1;
    }
    const out = { node: { start: node.start, end: node.end, file: fileId }, how, layers: [], prints: [] };
    if (canvas) {
      for (const [cv, l] of canvas.logs) {
        const m = (moment && moment.canvas === cv && moment) || { seg: l.seg, n: l.seg.ops.length };
        const st = canvas.states(m.seg);
        const cache = new Map();
        const is = id => { let v = cache.get(id); if (v === undefined) { v = !!id && hot(id); cache.set(id, v); } return v; };
        for (let i = 0; i < m.n && i < m.seg.ops.length; i++) {
          const op = m.seg.ops[i], s = st[i];
          if (!s || op.f === 'clearRect') continue;
          let on = is(op.id) || op.ids.some(is);
          if (!on) { const stroke = /^stroke/.test(op.f); on = is(s.ids[stroke ? 'strokeStyle' : 'fillStyle']) || is(s.ids.globalAlpha) || (stroke && is(s.ids.lineWidth)) || (/Text$/.test(op.f) && is(s.ids.font)); }
          if (!on) for (let p = s.mi; p && !on; p = p.prev) on = is(p.op.id);
          if (!on && (op.f === 'fill' || op.f === 'stroke')) for (let p = s.path; p && !on; p = p.prev) on = is(p.op.id);
          if (on) out.layers.push({ canvas: cv, op, s, i });
        }
      }
    }
    prints.forEach((p, i) => { if (hot(p.row) || p.parts.some(x => x.id && hot(x.id))) out.prints.push(i); });
    return out;
  }
  // The piece of code under a character: a literal or name influences by its value, a call or statement by what runs in it.
  function nodeAt(f, pos) {
    let best = null;
    why.walkAst(f.ast, n => {
      if (n.start === undefined) return true;
      if (pos < n.start || pos >= n.end) return false;
      best = n;
      return true;
    });
    if (!best || best.type === 'Program' || best.type === 'BlockStatement') return null;
    let n = best;
    const p = n.parent;
    if (n.type === 'Literal' || n.type === 'TemplateElement') return { node: n.type === 'TemplateElement' ? p : n, how: 'value' };
    if (n.type === 'Identifier') {
      if (p.type === 'CallExpression' && p.callee === n) return { node: p, how: 'inside' };
      if (p.type === 'MemberExpression' && p.property === n && p.parent.type === 'CallExpression' && p.parent.callee === p) return { node: p.parent, how: 'inside' };
      if (/Function/.test(p.type)) return { node: p.id === n ? p : n, how: p.id === n ? 'inside' : 'value', also: p.id === n ? null : [n.binding && n.binding.sid].filter(Boolean) };
      if (p.type === 'VariableDeclarator' && p.id === n && p.init) return { node: p.init, how: 'value', also: [n.binding && n.binding.sid].filter(Boolean) };
      if (p.type === 'Property' && p.key === n) return { node: p.value, how: 'value' };
      if (p.type === 'AssignmentExpression' && p.left === n) return { node: p, how: 'value' };
      if (n.binding && n.binding.decl && n.binding.decl.init && n.binding.decl.id === n.binding.node) return { node: n.binding.decl.init, how: 'value', also: [n.binding.sid].filter(Boolean) };
      if (n.binding && n.binding.kind === 'param' && n.binding.sid) return { node: n, how: 'value', also: [n.binding.sid] };
      if (p.type === 'MemberExpression' && p.property === n) return { node: p, how: 'value' };
      return { node: n, how: 'value' };
    }
    while (n && !/Statement$|Declaration$|Expression$/.test(n.type)) n = n.parent;
    return n && n.type !== 'BlockStatement' ? { node: n, how: /^(If|For|While|DoWhile|Function|Switch)/.test(n.type) ? 'inside' : 'value' } : null;
  }

  /** Which lines ran, and how often? For shading the code. */
  function coverage(fileId) {
    const f = files[fileId];
    const out = [];
    why.walkAst(f.ast, n => {
      if (/Statement$|^VariableDeclaration$/.test(n.type) && n.type !== 'BlockStatement' && n.type !== 'EmptyStatement') { const r = why.ran(f, n); if (r === false) { out.push([n.start, n.end]); return false; } }
      return true;
    });
    return out;
  }

  return {
    rt, why, canvas, dom, clock, prints, errors, files, run, rewrite, story, errorStory, at, plain, reasons, callStep: (id, t) => plain([callStep(id, t)].filter(Boolean)),
    light, libStep, layersAt, aboutLayer, answer, lightLayer, reach, coverage, nodeAt, guard,
    whyNot: (fileId, line) => { const s = why.whyNot(files[fileId], line); return s && s.title ? { title: s.title, steps: plain(s.steps) } : s ? plain(s) : s; },
    charAt: (id, k) => charOrigin(rt, w, id, k),
    failed,
  };
}
