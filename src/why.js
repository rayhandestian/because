// From a value back to its causes.
//
// The history knows everything that went into a value, which is usually thousands of things. A person wants the few that
// matter, in order, each with the line of code and the values it worked with. That is what `story` puts together.

import { show as showNow, quote, ctorName } from './show.js';
import { charOrigin } from './chars.js';
import { createPast } from './past.js';

export function createWhy(rt) {
  const { sites, trace, shadows, valueOf, faults } = rt;

  function row(id) {
    if (id < 0) return { id, site: -id, k: 0, a: 0, b: 0, c: 0, v: valueOf(id), x: [], fixed: true };
    return id > 0 ? trace.row(id) : null;
  }
  const siteOf = r => sites[r.site];
  const isObj = v => (typeof v === 'object' && v !== null) || typeof v === 'function';

  // Objects change. Inside `timed` they are shown the way they were at that moment.
  const past = createPast(rt, row);
  let moment = 0;
  function timed(id, f) { const was = moment; moment = id > 0 ? id : 0; try { return f(); } finally { moment = was; } }
  const then = v => (moment && typeof v === 'object' && v !== null ? past.before(v, moment) : v); // null: cannot be told
  function show(v, max) { const p = then(v); return p === null && v !== null ? `${showNow(v, max)} in the end` : showNow(p, max); }
  const showAt = (v, id, max) => timed(id, () => show(v, max));

  // ---- one row, read as a piece of the program ---------------------------------------------------------------------

  // What went into it: [{ ast, id, role }]
  function inputs(r) {
    const s = siteOf(r), n = s.node;
    const list = [];
    const add = (ast, id, role) => { if (ast) list.push({ ast, id: id || 0, role }); };
    switch (s.type) {
      case 'BIN': add(n.left, r.a, 'left'); add(n.right, r.b, 'right'); break;
      case 'UN': case 'UPDATE': add(n.argument, r.a, 'arg'); break;
      case 'TPL': n.expressions.forEach((e, i) => add(e, r.x[i], 'part')); break;
      case 'GET': add(n.object, r.b, 'object'); if (n.computed) add(n.property, r.c, 'key'); break;
      case 'JOIN': {
        const br = row(r.b);
        if (n.type === 'ConditionalExpression') { add(n.test, br && br.a, 'test'); add(br && br.v ? n.consequent : n.alternate, r.a, 'value'); } else {
          add(n.left, br && br.a, 'test');
          const right = br && (n.operator[0] === '&' ? !!br.v : n.operator[0] === '|' ? !br.v : br.v === null || br.v === undefined);
          if (right) add(n.right, r.a, 'value');
        }
        break;
      }
      case 'RES': case 'NATIVE': case 'SUPER': {
        if (r.b > 0) { const c = row(r.b); if (c) callInputs(n, c, add); } else callInputs(n, r, add);
        break;
      }
      case 'CALL': case 'NEW': callInputs(n, r, add); break;
      case 'NEWRES': { const c = row(r.b); if (c) callInputs(n, c, add); break; }
      case 'DECL': add(n.init || n.right, r.a, 'value'); break;
      case 'DEF': add(n.right || n.declaration, r.a, 'value'); break;
      case 'SET': add(n.type === 'AssignmentExpression' ? n.right : null, r.a, 'value'); break;
      case 'RETURN': case 'THROW': add(n.argument, r.a, 'value'); break;
      case 'AWAIT': add(n.argument, r.b, 'value'); break;
      case 'BRANCH': case 'LOOP': add(s.test, r.a, 'test'); break;
      case 'EACH': case 'ITEM': add(n.right, s.type === 'ITEM' ? r.b : r.a, 'object'); break;
      case 'FIELD': case 'PROP': add(n.value, r.a, 'value'); break;
      case 'TAKE': add(null, r.b, 'object'); break;
    }
    return list;
  }
  function callInputs(n, c, add) {
    const callee = n.callee || n.tag;
    if (callee) {
      if (callee.type === 'MemberExpression') add(callee.object, c.x[0], 'object');
      else if (c.a) add(callee, c.a, 'callee');
    }
    const args = n.arguments || (n.quasi ? n.quasi.expressions : n.type === 'ImportExpression' ? [n.source] : []);
    if (args.some(a => a.type === 'SpreadElement')) { args.forEach((a, i) => { if (a.type !== 'SpreadElement' && !args.slice(0, i).some(z => z.type === 'SpreadElement')) add(a, c.x[i + 1], 'arg'); }); return; }
    args.forEach((a, i) => add(a, c.x[i + 1], 'arg'));
  }

  // Rows that only hand a value on. Returns the row it came from, or 0 when the value was made here.
  function handedFrom(r) {
    switch (siteOf(r).type) {
      case 'RES': return r.a && !handsOut(r) ? r.a : 0;
      case 'FN': return !r.fixed && r.a && r.v !== undefined ? r.a : 0; // `async () => value`
      case 'DECL': case 'DEF': case 'SET': case 'PUT': case 'FIELD': case 'PROP': case 'JOIN': case 'RETURN': case 'THROW': case 'CATCH':
      case 'IMPORT': case 'GLOBAL': case 'ITEM': case 'TAKE': case 'GET': case 'AWAIT': case 'PARAM': return r.a;
      case 'YIELD': return r.a;
      default: return 0;
    }
  }
  // A call of an async function gives a promise, whatever the function returns; a generator is not what it yields.
  function handsOut(r) {
    if (r.a < 0 && sites[-r.a].type === 'FN') return typeof r.v !== 'function';
    return isObj(r.v) && ctorName(r.v) === 'Promise' && valueOf(r.a) !== r.v;
  }
  // Follow a value back to where it was made.
  function trail(id, limit = 400) {
    const hops = [];
    let r = row(id);
    while (r && hops.length < limit) {
      const next = handedFrom(r);
      if (!next) break;
      const n = row(next);
      if (!n) return { row: null, hops, lost: true, last: r };
      hops.push(r);
      r = n;
    }
    return { row: r, hops, last: hops[hops.length - 1] || r };
  }

  const inside = (a, b) => a && b && a.start >= b.start && a.end <= b.end;

  // The parts of the expression that were worked out somewhere else.
  function leaves(r, out = [], root = exprOf(r)) {
    for (const i of inputs(r)) {
      const c = i.id ? row(i.id) : null;
      if (c && !c.fixed && siteOf(c).file === siteOf(r).file && !isLeaf(c) && inside(siteOf(c).node, i.ast) && inside(i.ast, root)) { leaves(c, out, root); continue; }
      if (i.role === 'callee') continue;
      const v = c ? c.v : undefined;
      if (typeof v === 'function' && (i.role === 'object' || i.role === 'arg')) { if (i.role === 'object') continue; }
      if (c && siteOf(c).type === 'GLOBAL' && isObj(v)) continue; // Math, console
      if (c && i.role === 'object' && isObj(v)) { const m = trail(i.id).row; if (m && /^(GLOBAL|IMPORT)$/.test(siteOf(m).type) && !m.a) continue; } // fs, assert
      out.push({ ast: i.ast, id: i.id, v, known: !!c, role: i.role, literal: !!c && c.fixed && siteOf(c).type === 'LIT' && inside(siteOf(c).node, i.ast) });
    }
    return out;
  }
  function isLeaf(c) { // rows that are looked up rather than worked out
    const t = siteOf(c).type;
    if (t === 'RES') return c.b > 0 || !(siteOf(c).node.arguments || [0]).length || SOURCES.has(calledName(siteOf(c).node));
    return t === 'GET' || t === 'NEWRES' || t === 'OBJ' || t === 'ARR' || t === 'AWAIT' || t === 'YIELD' || t === 'GLOBAL' || t === 'IMPORT';
  }
  function exprOf(r) {
    const s = siteOf(r), n = s.node;
    switch (s.type) {
      case 'DECL': return n.init || n;
      case 'BRANCH': case 'LOOP': return s.test || n;
      default: return n;
    }
  }

  // ---- values that look like something went wrong ------------------------------------------------------------------

  function oddness(v) {
    if (v !== v) return 5; // NaN
    if (v === undefined) return 4;
    if (v === null) return 3;
    if (v === Infinity || v === -Infinity) return 3;
    if (typeof v === 'string' && /\bNaN\b|\bundefined\b|\[object \w+\]|Invalid Date/.test(v)) return 2;
    return 0;
  }

  // Which part of an expression deserves the next look?
  function suspect(ls, v, r) {
    const open = ls.filter(l => l.id !== 0 && !l.literal && l.role !== 'test');
    if (!open.length) return null;
    const by = f => open.find(f);
    const n = siteOf(r).node;
    if (v !== v) {
      return by(l => l.v !== l.v) || by(l => l.v === undefined) || by(l => typeof l.v === 'string') || by(l => isObj(l.v)) || by(l => Math.abs(l.v) === Infinity) || by(l => l.v === 0) || open[0];
    }
    if (v === Infinity || v === -Infinity) return by(l => Math.abs(l.v) === Infinity) || (n.operator && n.operator[0] === '/' && by(l => l.role === 'right')) || open[0];
    if (typeof v === 'string' && oddness(v)) { const o = open.slice().sort((a, b) => oddness(b.v) - oddness(a.v))[0]; if (oddness(o.v) || isObj(o.v)) return o; }
    if (v === undefined || v === null) return by(l => l.v === undefined || l.v === null) || open.find(l => l.role === 'object') || open[0];
    // a number stuck to a text: the text is the surprise
    if (typeof v === 'string' && /^\+=?$/.test(n.operator || '') && open.some(l => typeof l.v === 'number')) { const t = by(l => typeof l.v === 'string' && l.v.trim() !== '' && Number.isFinite(+l.v)); if (t) return t; }
    const strange = open.filter(l => oddness(l.v) > 2);
    if (strange.length) return strange.reduce((a, b) => (oddness(b.v) > oddness(a.v) ? b : a));
    // something that is simply written in the program explains little, unless a function chose to return it
    const live = open.filter(l => { const t = trail(l.id); return t.row && (!t.row.fixed || t.hops.some(h => siteOf(h).type === 'RETURN' || siteOf(h).type === 'JOIN')); });
    const pool = live.length ? live : open;
    if (typeof v === 'number' && n.operator && /^[+-]/.test(n.operator)) return pool.reduce((a, b) => (Math.abs(b.v) > Math.abs(a.v) ? b : a));
    return pool.find(l => l.role !== 'object') || pool[0];
  }

  // ---- places ------------------------------------------------------------------------------------------------------

  const lineOf = (file, pos) => {
    const ls = file.lines || (file.lines = lineStarts(file.src));
    let lo = 0, hi = ls.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (ls[m] <= pos) lo = m; else hi = m - 1; }
    return lo + 1;
  };
  function lineStarts(src) { const out = [0]; for (let i = src.indexOf('\n'); i >= 0; i = src.indexOf('\n', i + 1)) out.push(i + 1); return out; }
  const text = (s, n) => s.file.src.slice(n.start, n.end);
  function brief(s, n, max = 48) { const t = text(s, n).replace(/\s+/g, ' '); return t.length > max ? t.slice(0, max - 1) + '…' : t; }

  // The smallest piece of code that reads well on its own around `n`.
  function statement(n) {
    let m = n;
    while (m.parent) {
      const p = m.parent;
      if (/Statement$|Declaration$|^Program$|^SwitchCase$|^ClassBody$|^PropertyDefinition$|^StaticBlock$/.test(m.type)) break;
      if ((p.type === 'ArrowFunctionExpression') && p.body === m) break;
      if (p.type === 'Property' && p.parent.type === 'ObjectExpression') { m = p; break; }
      m = p;
    }
    return m;
  }

  function fnOf(n) {
    for (let m = n.parent; m; m = m.parent) if (/Function/.test(m.type)) return m;
    return null;
  }
  function fnName(f) {
    if (!f) return '';
    if (f.id) return f.id.name;
    const p = f.parent;
    if (!p) return '';
    if (p.type === 'MethodDefinition' || p.type === 'Property' || p.type === 'PropertyDefinition') {
      const k = p.key.type === 'Identifier' || p.key.type === 'PrivateIdentifier' ? p.key.name : p.key.value;
      if (p.kind === 'constructor') { const c = p.parent.parent; return `new ${c.id ? c.id.name : 'class'}`; }
      return p.computed ? '' : String(k);
    }
    if (p.type === 'VariableDeclarator' && p.id.type === 'Identifier') return p.id.name;
    if (p.type === 'AssignmentExpression') return p.left.type === 'Identifier' ? p.left.name : p.left.type === 'MemberExpression' && !p.left.computed ? p.left.property.name : '';
    return '';
  }

  // The conditions, loops and calls that led to this row, nearest first.
  function frames(k, max = 60) {
    const out = [];
    let r = row(k);
    let last = null;
    while (r && out.length < max) {
      const s = siteOf(r);
      // a loop that can be left early hangs each round on the one before; one frame per loop is enough
      if (!(last && last.site === r.site && (s.type === 'LOOP' || s.type === 'EACH'))) out.push(frame(r, s));
      last = r;
      r = row(r.k);
    }
    return out;
  }
  function frame(r, s) {
    const n = s.node, line = lineOf(s.file, n.start);
    const f = { id: r.id, file: s.file, line, node: n, value: r.v };
    switch (s.type) {
      case 'BRANCH': return { ...f, kind: s.isSwitch ? 'switch' : 'if', test: s.test, input: r.a, truth: !!r.v };
      case 'LOOP': return { ...f, kind: 'loop', test: s.test, input: r.a, round: r.b };
      case 'EACH': return { ...f, kind: 'each', input: r.a, round: r.b };
      case 'CALL': case 'NEW': case 'SUPER': return { ...f, kind: 'call', callee: calleeOf(r, s), args: r.x.slice(1) };
      case 'FN': case 'CLASS': return { ...f, kind: 'event', name: fnName(n), by: r.a };
      case 'CATCH': return { ...f, kind: 'catch', input: r.a };
      default: return { ...f, kind: 'other' };
    }
  }
  function calleeOf(r, s) {
    const n = s.node;
    if (n.type === 'NewExpression') return 'new ' + brief(s, n.callee, 30);
    return n.callee ? brief(s, n.callee, 30) : brief(s, n, 30);
  }

  // "in lineTotal(), round 2 of the loop on line 8"
  function when(r) {
    const s = siteOf(r);
    const here = fnOf(s.node);
    const bits = [];
    let k = r.k;
    let g = 0;
    for (let q = row(k); q && g++ < 5000; q = row(q.k)) {
      const t = siteOf(q);
      if ((t.type === 'LOOP' || t.type === 'EACH') && q.b > 0 && inside(s.node, t.node) && s.file === t.file && !(t.type === 'LOOP' && inside(s.node, t.test))) {
        bits.push({ round: q.b, line: lineOf(t.file, t.node.start), id: q.id });
        break;
      }
      if (t.type === 'CALL' || t.type === 'NEW' || t.type === 'FN' || t.type === 'SUPER') break;
    }
    return { fn: fnName(here), rounds: bits };
  }

  // For something that is simply written in the program: the moment it was picked up.
  const onlyAround = (w, r) => ({ ...w, rounds: w.rounds.filter(q => { const t = row(q.id); return t && inside(siteOf(r).node, siteOf(t).node); }) });
  function whenFixed(r, last) {
    let h = last && !last.fixed ? last : null;
    if (h && siteOf(h).type === 'PARAM') h = row(h.k);
    const f = fnOf(siteOf(r).node);
    return h && siteOf(h).file === siteOf(r).file && fnOf(siteOf(h).node) === f ? onlyAround(when(h), r) : { fn: fnName(f), rounds: [] };
  }

  // ---- the story ---------------------------------------------------------------------------------------------------

  /** A list of steps from the value back to its cause. */
  function story(id, opts) {
    let steps = tellStory(id, rt.libs ? { ...opts, max: 60 } : opts);
    if (rt.libs) steps = ownSteps(steps).slice(0, (opts && opts.max) || 12);
    if (steps.length > 1 && steps[steps.length - 1].kind === 'function' && steps[steps.length - 2].kind !== 'missing') steps.pop(); // "this function is written here", unless something else was expected
    steps = steps.filter((x, i) => !(i && x.kind === 'object' && steps[i - 1].kind === 'object' && steps[i - 1].file === x.file && x.start >= steps[i - 1].start && x.end <= steps[i - 1].end && !oddness(x.value)));
    for (let i = 1; i < steps.length; i++) if (steps[i - 1].kind === 'missing' && steps[i - 1].onObject && (steps[i].kind === 'object' || steps[i].kind === 'literal')) steps[i].title = 'it was made here';
    return steps;
  }
  // What happens inside a library is its own business: keep the steps in the program's own files.
  function ownSteps(steps) {
    const mine = steps.filter(s => !s.file || !s.file.lib);
    return mine.length ? mine : steps.slice(0, 1);
  }
  function tellStory(id, opts = {}) {
    const { max = 12, follow = [], at } = opts;
    const steps = [];
    const seen = new Set(), told = new Set(), placesSeen = new Map();
    let lastSite = 0, skipped = 0, consumer = opts.consumer || null;
    let cur = id, label = null, ch = at, choices = 0;
    for (let q = 0; q < max; q++) {
      let r0 = row(cur);
      if (!r0) { steps.push({ kind: 'lost', title: 'This happened too long ago; its history has been let go.' }); break; }
      if (q && faults.has(cur) && !opts.inner) { steps.push(...errorStory(cur, { max: Math.max(2, max - q), inner: true })); break; }
      // a single character of a text has a history of its own
      if (ch !== undefined && typeof r0.v === 'string') {
        let first = null;
        const o = charOrigin(rt, { row, inputs, trail, sites, passed: r => { first = first || r; } }, cur, ch, true);
        if (first && !told.has('r' + first.id)) {
          told.add('r' + first.id);
          const s = siteOf(first), n = s.node, x = first.x[1] ? valueOf(first.x[1]) : undefined;
          steps.push({ kind: 'made', id: first.id, value: first.v, title: `\`${brief(s, n, 60)}\` changed only the first of several`, hops: [], marks: [], when: when(first), note: typeof x === 'string' ? '`replaceAll` would change every one.' : 'With the flag `g` it would change every one.', ...place(s, n) });
        }
        if (o && o.id !== cur) { cur = o.id; ch = o.at; r0 = row(cur); if (!r0) continue; }
      }
      const t = trail(cur);
      t.from = consumer;
      const o = follow[q] === undefined ? orderOf(t, told) : null;
      if (o) { steps.push(o); told.add(o.id); if (o.settled) { cur = o.next.id; o.followed = cur; ch = undefined; label = null; continue; } }
      // a value that was only stored under a condition: the condition is part of the reason
      if (follow[q] === undefined && choices < 4) { const cs = choicesOf(t, r0, told, 4 - choices); const c = cs[cs.length - 1]; if (c) {
          for (const x of cs) { choices++; steps.push(x); }
          consumer = row(c.id) || consumer;
          const n = c.next;
          if (c.settled && n && n.id && !n.literal && !(n.id < 0 && siteOf(row(n.id)).type === 'LIT') && pickable(n.id, seen)) { c.followed = n.id; cur = n.id; ch = undefined; label = null; continue; }
        } }
      if (follow[q] === undefined && choices < 4) {
        const o = omitted(t, r0.fixed && consumer ? consumer : r0, consumer);
        if (o && !told.has('o' + siteOf(row(o.id)).node.start)) {
          choices++; told.add('o' + siteOf(row(o.id)).node.start); steps.push(o); consumer = row(o.id) || consumer;
          if (o.next && o.next.id && !o.next.literal && pickable(o.next.id, seen)) { o.followed = o.next.id; cur = o.next.id; ch = undefined; label = null; continue; }
          break;
        }
      }
      const step = make(t, label);
      const pick = follow[q];
      if (!step) break;
      if (seen.has(step.id)) break;
      seen.add(step.id);
      // the same place many times over (a loop, a recursion): told once or twice, then skipped until something else comes
      const seenHere = placesSeen.get(step.site) || 0, again = step.site !== undefined && pick === undefined && !step.nav && (seenHere > 1 || (seenHere && lastSite === step.site));
      placesSeen.set(step.site, seenHere + 1); lastSite = step.site;
      if (again && step.next && step.next.id && skipped < 20000) {
        skipped++; q--;
        cur = step.next.id; label = null; ch = undefined;
        continue;
      }
      if (skipped) { const b = steps[steps.length - 1]; if (b) b.more = [...(b.more || []), { text: `and the same ${times(skipped)} before that` }]; skipped = 0; }
      // reaching into data made in one go (say, by JSON.parse): one step for the whole way down
      const before = steps[steps.length - 1];
      if (!(step.nav && before && before.nav && pick === undefined)) steps.push(step); else before.followed = step.id;
      let next = null;
      if (pick !== undefined) next = step.marks.find(m => m.id === pick) || { id: pick, ast: null };
      else next = step.next;
      if (!next || !next.id) break;
      step.followed = next.id;
      label = next.ast ? { text: brief(siteOf(t.row || r0), next.ast), v: next.v } : null;
      if (t.row && !t.row.fixed) consumer = t.row; else if (t.last && !t.last.fixed) consumer = t.last;
      cur = next.id;
      ch = undefined;
    }
    return steps;
  }

  // An element is where it is because something reordered the array.
  function orderOf(t, told) {
    // the thing itself, or the property of a thing, that was picked by its position in a sorted list
    const hops = t.hops.slice();
    for (const h of t.hops) if (/^(GET|TAKE)$/.test(siteOf(h).type) && h.b > 0 && !(siteOf(h).node.computed)) for (const q of trail(h.b, 6).hops) hops.push(q);
    for (const h of hops) {
      const s = siteOf(h);
      if (!/^(GET|ITEM|TAKE)$/.test(s.type) || !h.b) continue;
      if (s.type === 'GET' && !s.node.computed) continue;
      const o = valueOf(h.b);
      const sh = Array.isArray(o) ? shadows.get(o) : null;
      if (!sh || !sh.moved || sh.moved > h.id || told.has(sh.moved)) continue;
      const m = row(sh.moved);
      if (!m) continue;
      const ms = siteOf(m), c = ms.node.callee;
      if (!c || c.type !== 'MemberExpression') continue;
      const name = c.property.name;
      if (!/^(sort|toSorted|reverse)$/.test(name)) continue;
      const st = { id: m.id, kind: 'order', site: m.site, value: m.v, hops: [], marks: [], when: when(m), next: null, ...place(ms, ms.node) };
      const what = s.type === 'TAKE' && s.node.type === 'Identifier' ? `\`${s.node.name}\`` : s.type === 'GET' && /^(Identifier|MemberExpression)$/.test(s.node.object.type) ? `\`${brief(s, s.node, 30)}\`` : 'this item';
      const order = showAt(o, m.id, 60);
      st.title = `${what} is ${showAt(h.v, h.id)} because \`${name}()\` put ${order} in this order`;
      st.marks.push({ start: c.object.start, end: c.object.end, ast: c.object, id: m.x[0], v: o, text: order });
      if (name !== 'reverse' && !(ms.node.arguments || []).length && o.some(x => typeof x === 'number' || /^\s*-?\d/.test(String(x)))) st.note = 'Without a function to compare with, `sort()` compares texts: "10" comes before "9".';
      const bad = rt.badCompare && rt.badCompare.get(m.id);
      if (bad) { st.next = { id: bad, v: valueOf(bad), ast: ms.node.arguments[0] }; st.note = `The function given to \`${name}()\` answered ${show(valueOf(bad))}. It has to answer with a number.`; st.settled = true; }
      return st;
    }
    return null;
  }

  // `if (x > most) most = x`: when the value came through such a line, show the condition with its values, and say how
  // the same condition turned out afterwards.
  function choicesOf(t, from, told, max) {
    const all = [];
    for (let c; all.length < 12 && (c = choiceOf(t, from, told)); ) all.push(c);
    if (all.length <= 1) return all;
    // when the value itself is simply written somewhere, the decision nearest to that place says the most
    const last = all[all.length - 1];
    if (!last.settled) return all.slice(0, Math.min(2, max));
    return all.length > 2 ? [all[0], last].slice(-Math.max(1, max)) : all.slice(-Math.max(1, max));
  }
  function choiceOf(t, from, told) {
    for (const h of t.row ? [...t.hops, t.row] : t.hops) {
      const s = siteOf(h);
      if (told.has(h.site) || s.file.lib) continue;
      if (s.type === 'FNEND' && !h.fixed) {
        const body = s.node.body.body, end = body && body[body.length - 1];
        if (end && end.type === 'ExpressionStatement') continue; // a forgotten `return` is the likelier story
        const f = fnOf(s.node.body), fn = s.node;
        void f;
        for (let q = row(h.k), g = 0; q && g++ < 200; q = row(q.k)) {
          const qs = siteOf(q);
          if (qs.file !== s.file || !inside(qs.node, fn) || fnOf(qs.node) !== fn) break;
          if (qs.type !== 'BRANCH' || qs.node.type !== 'IfStatement' || !hasReturn(q.v ? qs.node.alternate : qs.node.consequent)) continue;
          told.add(h.site);
          const st = conditionSteps({ id: q.id, kind: 'if' })[0];
          st.kind = 'choice'; st.settled = true;
          st.title = `${fnName(fn) ? `\`${fnName(fn)}()\`` : 'this function'} ended without returning anything, because \`${brief(qs, qs.test)}\` was ${outcome(q)}`;
          return st;
        }
        continue;
      }
      const v = showAt(h.v, h.id);
      // `colors[level]`: a value that was simply lying in a table was picked by its position
      if (s.type === 'GET' && s.node.computed && h.c > 0 && t.row && (t.row.fixed || /^(ARR|OBJ)$/.test(siteOf(t.row).type)) && isObj(valueOf(h.b))) {
        const k = trail(h.c).row;
        const counter = k && ((siteOf(k).type === 'UPDATE' && siteOf(k).node.parent.type === 'ForStatement') || siteOf(k).type === 'ITEM');
        if (k && !k.fixed && !counter) {
          told.add(h.site);
          const key = valueOf(h.c), n = s.node;
          const st = { kind: 'choice', id: h.id, hops: [], marks: [], when: when(h), settled: true, title: `\`${brief(s, n, 40)}\` was ${v}: \`${brief(s, n.property, 30)}\` was ${showNow(key)}`, ...place(s, n) };
          st.marks.push({ start: n.property.start, end: n.property.end, ast: n.property, id: h.c, v: key, text: show(key, 24), odd: oddness(key) > 0 });
          st.next = st.marks[0];
          return st;
        }
      }
      let b = null, title = null, whole = null, extra = null;
      const was = q => `\`${brief(siteOf(q), siteOf(q).test)}\` was ${outcome(q)}`;
      if (s.type === 'JOIN') { // `late ? 'red' : 'green'`: worth telling when the outcome itself is simply written there
        if ((h.a >= 0 && s.node.type !== 'ConditionalExpression') || !h.b) continue;
        b = row(h.b);
        if (!b || siteOf(b).type !== 'BRANCH') continue;
        title = `this is ${v}, because ${was(b)}`;
        whole = s.node;
        if (s.node.type === 'LogicalExpression' && s.node.operator === '||') { const x = b.a ? valueOf(b.a) : b.v; const cmp = /^(BinaryExpression|LogicalExpression|UnaryExpression)$/.test(s.node.left.type), lit = s.node.right.type === 'Literal' && s.node.right.value; if (cmp && lit && isTest(s.node) && s.node.left.type === 'BinaryExpression' && /^={2,3}$/.test(s.node.left.operator)) extra = `\`${brief(s, s.node.right)}\` on its own always counts as true. Write \`${brief(s, s.node.left)} || ${brief(s, s.node.left.left)} ${s.node.left.operator} ${brief(s, s.node.right)}\`.`; else if (!cmp && (x === 0 || x === '' || x === false)) extra = `\`||\` passes over 0, '' and false as well. \`??\` passes over undefined and null only.`; }
      } else {
        b = h.k ? row(h.k) : null;
        if (s.type === 'RETURN' || s.type === 'THROW') {
          const l = b && siteOf(b).type === 'LOOP' && !b.v && siteOf(b).file === s.file && !inside(s.node, siteOf(b).node) ? b : null;
          for (let g = 0; b && g < 60 && /^(LOOP|EACH)$/.test(siteOf(b).type); g++) b = row(b.k); // after a loop that found nothing
          if (l && s.type === 'RETURN') { const x = ranOut(l, h, b, v); if (x) { told.add(h.site); return x; } }
        }
        const bs = b && siteOf(b);
        if (bs && bs.type === 'CATCH' && bs.file === s.file && s.type !== 'THROW' && inside(s.node, bs.node) && fnOf(s.node) === fnOf(bs.node)) {
          told.add(h.site);
          const e = b.v, f = fnName(fnOf(s.node));
          if (h.v === e) continue;
          const st = { kind: 'choice', id: b.id, hops: [], marks: [], when: when(b), settled: h.a < 0 || h.fixed || (h.a > 0 && row(h.a) && row(h.a).fixed), ...place(s, s.node) };
          st.title = `${s.type === 'RETURN' ? `${f ? `\`${f}()\`` : 'this function'} returned ${v}` : `this became ${v}`} in a \`catch\`, because of ${e instanceof Error ? (e.name === 'Error' ? `an error: ${e.message}` : `a ${e.name}: ${e.message}`).slice(0, 90) : show(e, 70)}`;
          st.next = b.a ? { id: b.a, ast: null, v: e } : null;
          return st;
        }
        if (!bs || bs.type !== 'BRANCH' || bs.file !== s.file || !/^(If|Switch)Statement$/.test(bs.node.type) || inside(s.node, bs.test)) continue;
        if (s.type === 'THROW') {
          title = `this error was thrown on purpose, because ${was(b)}`;
        } else if (s.type === 'RETURN') {
          if (h.a >= 0 && !(bs.node.type === 'IfStatement' && inside(s.node, bs.node))) continue;
          const f = fnName(fnOf(s.node));
          title = `${f ? `\`${f}()\`` : 'this function'} returned ${v}, because ${was(b)}`;
        } else {
          if (!inside(s.node, bs.node)) continue;
          // the assignment: the row itself, or the expression right of the sign
          let a = s.node;
          if (s.type !== 'DEF' && s.type !== 'SET') { while (a.parent && /^(Chain|Parenthesized|Await)Expression$/.test(a.parent.type)) a = a.parent; a = a.parent && a.parent.type === 'AssignmentExpression' && a.parent.right === a ? a.parent : null; }
          if (!a || a.type !== 'AssignmentExpression' || (a.operator !== '=' && s.type !== 'DEF' && s.type !== 'SET')) continue;
          title = `\`${brief(s, a.left, 30)}\` became ${v} here, because ${was(b)}`;
          if (bs.node.type === 'SwitchStatement') { // a `case` that ran on into the next
            const cs = bs.node.cases, at = cs.findIndex(c => inside(a, c)), hit = cs.findIndex(c => c.test && c.test.type === 'Literal' && c.test.value === b.v);
            if (hit >= 0 && hit < at && cs[hit].consequent.length) extra = `\`case ${brief(bs, cs[hit].test)}\` has no \`break\`, so it ran on into ${cs[at].test ? `\`case ${brief(bs, cs[at].test)}\`` : '`default`'}.`;
          }
        }
        whole = bs.node;
      }
      told.add(h.site);
      const st = conditionSteps({ id: b.id, kind: 'if' })[0];
      st.kind = 'choice';
      st.title = title;
      if (extra) st.note = extra;
      st.settled = s.type === 'THROW' || (h.a < 0 && /^(LIT|DECL|RETURN|SAME)$/.test(sites[-h.a].type));
      const around = statement(whole);
      st.from = around.start; st.to = around.end;
      if (s.type !== 'JOIN' && s.type !== 'RETURN' && s.type !== 'THROW') {
        // later turns of the same condition that left it alone
        const end = from && from.id > h.id ? from.id : trace.n;
        const no = [];
        let count = 0;
        for (const i of trace.last(x => x === b.site, 400)) { if (i <= b.id) break; if (i > end) continue; const q = row(i); if (!!q.v === !!b.v) continue; count++; no.unshift(testText(q)); if (no.length > 3) no.length = 3; }
        if (count) {
          const c = b.a ? trail(b.a).row : null, cn = c && !c.fixed ? siteOf(c).node : null;
          const texts = cn && /^[<>]=?$/.test(cn.operator || '') && typeof valueOf(c.a) === 'string' && typeof valueOf(c.b) === 'string';
          st.note = `After that it was ${b.v ? 'false' : 'true'} ${times(count)}: ${no.filter(Boolean).map(x => `\`${x}\``).join(', ')}.${texts ? ' Both sides are texts, so they are compared letter by letter, not as numbers.' : ''}`;
        }
      }
      return st;
    }
    return null;
  }
  // `while (lo < hi) { … if (found) return i; … } return -1`
  function ranOut(l, h, b, v) {
    const ls = siteOf(l), f = fnName(fnOf(siteOf(h).node));
    const st = conditionSteps({ id: l.id, kind: 'loop' })[0];
    st.kind = 'choice'; st.settled = h.a < 0;
    st.title = `${f ? `\`${f}()\`` : 'this function'} returned ${v} because the loop ended: \`${brief(ls, ls.test)}\` was false`;
    if (b && siteOf(b).type === 'BRANCH' && inside(siteOf(b).node, ls.node) && !b.v) {
      const rs = trace.last(x => x === b.site, 200).map(row).filter(q => q.id > callStart(h) && q.id < h.id);
      if (rs.length && rs.every(q => !q.v)) st.note = `Until then, \`${brief(siteOf(b), siteOf(b).test)}\` was false ${times(rs.length)}: ${rs.slice(0, 3).reverse().map(q => `\`${testText(q)}\``).join(', ')}.`;
    }
    return st;
  }
  function callStart(r) { for (let q = r, g = 0; q && g++ < 5000; q = row(q.k)) if (/^(CALL|NEW|FN|SUPER)$/.test(siteOf(q).type)) return q.id; return 0; }
  const isTest = n => { let m = n; while (m.parent && /^(Logical|Unary)Expression$/.test(m.parent.type)) m = m.parent; return !!m.parent && m.parent.test === m; };
  function hasReturn(n) { let y = false; if (n) walkAst(n, m => { if (/Function/.test(m.type)) return false; if (m.type === 'ReturnStatement' && m.argument) y = true; return !y; }); return y; }
  function testText(r) { return timed(r.id, () => testText1(r)); }
  function testText1(r) { // a condition with its values put in
    const s = siteOf(r), t = r.a ? trail(r.a).row : null;
    if (!t || t.fixed || siteOf(t).file !== s.file || !inside(siteOf(t).node, s.test)) return show(r.a ? valueOf(r.a) : r.v);
    return sub(s, s.test, leaves(t, [], s.test));
  }

  const pickable = (id, seen) => { const t = trail(id); return !!t.row && !seen.has(t.row.id); };

  // A variable that still has its first value, or a list that is still empty, although the program has lines that would
  // change it: say why they did not.
  function omitted(t, from, reader) {
    if (!t.row) return null;
    const ts = siteOf(t.row);
    let d = t.hops[t.hops.length - 1], lo, bind, nodes, kind = 'value', at = null;
    const empty = v => (Array.isArray(v) || ArrayBuffer.isView(v) ? v.length === 0 : v instanceof Map || v instanceof Set ? v.size === 0 : false);
    if (t.row.fixed && ts.type === 'DECL' && ts.bind) { // `let x;`
      bind = ts.bind;
      const near = d || from;
      if (!near || near.fixed) return null;
      lo = started(near, ts.node);
      if (!lo) return null;
    } else if (t.row.fixed && d && siteOf(d).type === 'DECL') { bind = siteOf(d).bind; lo = d.id; } else if (/^(ARR|OBJ|NEWRES)$/.test(ts.type) && empty(t.row.v)) {
      const p = ts.node.parent;
      if (!p || p.type !== 'VariableDeclarator' || p.id.type !== 'Identifier' || !p.id.binding) return null;
      bind = p.id.binding; lo = t.row.id; kind = 'list';
    } else return null;
    const s = ts, f = s.file;
    if (f.lib) return null;
    if (kind === 'list') nodes = bind.fillNodes || (bind.fillNodes = filling(f, bind)); else nodes = bind && bind.writeNodes;
    if (!nodes || !nodes.length) return null;
    // when was it read?
    const by = t.hops[t.hops.length - (d && d.id === lo ? 2 : 1)], end = [by, from, reader].find(q => q && q.id > lo)?.id || trace.n;
    void at;
    let found = null, later = null, never = null;
    for (const w of nodes) {
      let a = w;
      if (kind === 'value') while (a.parent && !/^(Assignment|Update)Expression$/.test(a.type)) a = a.parent;
      if (!a.parent) continue;
      const mine = sitesIn(f, a.start, a.end, q => q.node === a || /^(BIN|UPDATE|DEF|TAKE|CALL|SET)$/.test(q.type));
      const [last] = trace.last(x => mine.includes(x), 1);
      if (last > lo && last < end) return null; // it did change
      if (last >= end && !later) later = { a, id: last };
      const fa = fnOf(a);
      if (!last && fa && fa !== fnOf(ts.node) && !rt.entered[fa.fsid] && !never) never = { a, f: fa };
      if (found) continue;
      // the nearest condition around it that was looked at and turned out the other way
      for (let n = a; n.parent && !/Function/.test(n.type); n = n.parent) {
        const p = n.parent;
        let site = 0, want = true, test = null;
        if (p.type === 'IfStatement' && n !== p.test) { site = sitesIn(f, p.start, p.end, q => q.type === 'BRANCH' && q.node === p)[0]; want = n === p.consequent; test = p.test; } else if (/^(For|While)Statement$/.test(p.type) && n === p.body) { site = sitesIn(f, p.start, p.end, q => q.type === 'LOOP' && q.node === p)[0]; test = p.test; } else if (p.type === 'LogicalExpression' && n === p.right) { site = sitesIn(f, p.start, p.end, q => q.type === 'BRANCH' && q.node === p)[0]; want = p.operator === '&&'; test = p.left; }
        if (/^For(In|Of)Statement$/.test(p.type) && n === p.body) {
          const e = sitesIn(f, p.start, p.end, q => q.type === 'EACH' && q.node === p)[0];
          const rows = trace.last(x => x === e, 50).filter(i => i > lo && i < end).map(row);
          if (rows.length && rows.every(q => q.b === 0)) { found = { a, each: p, id: rows[0].id }; break; }
        }
        if (!site) continue;
        const no = trace.last(x => x === site, 400).filter(i => i > lo && i < end && !!valueOf(i) !== want);
        if (!no.length) continue;
        found = { a, test, id: no[0], n: no.length, want };
        break;
      }
    }
    if (!found && (later || never) && from && !from.fixed) {
      const { a } = later || never, ln = lineOf(f, a.start), was = kind === 'list' ? 'empty' : show(t.row.v);
      const g = later ? fnOf(a) : never.f, name = fnName(g), by = g && g.parent && g.parent.type === 'CallExpression' && g.parent.arguments.includes(g) ? calledName(g.parent) : '';
      if (later && !(g && (g.async || by))) return null;
      const title = `\`${bind.name}\` was still ${was}: line ${ln} ${later ? 'changed it only afterwards' : `would have changed it, but ${name ? `\`${name}()\`` : 'that function'} was never called`}`;
      const note = !later ? null : by && by !== 'forEach' ? `The function given to \`${by}\` runs later than the lines that follow it.` : by ? '`forEach` does not wait for an async function; `for (const … of …)` with `await` inside does.' : `${name ? `\`${name}\`` : 'The function'} is async, and nothing waited for it.`;
      return { ...(note ? { note } : {}), kind: 'omitted', id: later ? later.id : t.row.id, title, hops: [], marks: [], next: null, when: later ? when(row(later.id)) : null, ...place({ file: f }, a), settled: true };
    }
    if (!found) return null;
    const r = row(found.id), line = lineOf(f, found.a.start);
    const still = kind === 'list' ? `\`${bind.name}\` was still empty: line ${line} would have filled it, but` : `\`${bind.name}\` was still ${show(t.row.v)}: line ${line} would have changed it, but`;
    if (found.each) {
      const x = found.each.right, v = valueOf(r.a);
      const m = { start: x.start, end: x.end, ast: x, id: r.a, v, text: showAt(v, r.id, 24), odd: false };
      return { kind: 'omitted', id: r.id, title: `${still} there was nothing in \`${brief(siteOf(r), x)}\` to go through`, hops: [], marks: [m], next: m, when: when(r), ...place(siteOf(r), x), settled: true };
    }
    const c = timed(r.id, () => testMarks(r)), note = conditionNote(r);
    return { ...(note ? { note } : {}), kind: 'omitted', id: r.id, title: `${still} \`${brief(siteOf(r), found.test)}\` was ${found.want ? 'false' : 'true'}${found.n > 1 ? ` ${times(found.n)}` : ''}`, hops: [], marks: c.marks, next: c.next, when: when(r), ...place(siteOf(r), found.test), settled: true };
  }
  // When did the run of the function around `node` begin that row r belongs to?
  function started(r, node) {
    const f = fnOf(node);
    for (let q = r, g = 0; q && g++ < 5000; q = row(q.k)) {
      const s = siteOf(q);
      if (/^(CALL|NEW|FN|SUPER)$/.test(s.type) || !q.k) { if (!f || g === 1 || fnOf(s.node) !== f) return q.id; }
    }
    return 0;
  }
  // The places that put something into a list, map or set
  const FILL = new Set(['push', 'unshift', 'splice', 'set', 'add', 'append']);
  function filling(f, bind) {
    const out = [];
    walkAst(f.ast, n => {
      if (n.type === 'MemberExpression' && n.object.type === 'Identifier' && n.object.binding === bind) {
        if (n.parent.type === 'CallExpression' && n.parent.callee === n && !n.computed && FILL.has(n.property.name)) out.push(n.parent);
        else if (n.parent.type === 'AssignmentExpression' && n.parent.left === n) out.push(n.parent);
      }
      return true;
    });
    return out;
  }

  function make(t, label) {
    const st = make0(t, label);
    const bad = t.row && rt.badCompare && rt.badCompare.get(t.row.id);
    if (bad) { st.next = { id: bad, v: valueOf(bad), ast: null }; st.note = `The function given to \`sort()\` answered ${show(valueOf(bad))}. It has to answer with a number.`; }
    if (st && !st.note) { const n = (t.row && hint(t.row, st)) || onTheWay(t, st); if (n) st.note = n; }
    return st;
  }

  // Well-known traps, named when somebody has just stepped into one.
  function hint(r, st) {
    const s = siteOf(r), n = s.node, v = r.v;
    const num = x => typeof x === 'string' && x.trim() !== '' && Number.isFinite(+x), whole = x => typeof x === 'string' && /^\s*-?(0|[1-9]\d*)(\.\d+)?\s*$/.test(x) && x.trim() !== '0';
    if (s.type === 'BIN' && /^\+=?$/.test(n.operator) && typeof v === 'string') {
      const a = valueOf(r.a), b = valueOf(r.b);
      if ((typeof a === 'number' && whole(b)) || (whole(a) && typeof b === 'number')) return `\`+\` joins texts: ${show(a)} + ${show(b)} is ${show(v)}, not ${+a + +b}.`;
      if (isObj(a) && ctorName(a) === 'Promise' || isObj(b) && ctorName(b) === 'Promise') return 'That is a promise. It needs an `await`.';
    }
    if (s.type === 'BIN' && /^[<>]=?$/.test(n.operator) && num(valueOf(r.a)) && num(valueOf(r.b))) return 'Both sides are texts, so they are compared letter by letter, not as numbers.';
    if (s.type === 'BIN' && n.operator === '%' && v < 0) return 'In JavaScript, `%` keeps the sign of the left side.';
    if (s.type === 'BIN' && typeof v === 'number' && Number.isInteger(v) && Math.abs(v) > Number.MAX_SAFE_INTEGER) return 'Numbers this large are no longer exact.';
    if (s.type === 'TPL' && r.x.some(i => i && isObj(valueOf(i)) && ctorName(valueOf(i)) === 'Promise')) return 'One of these is a promise. It needs an `await`.';
    if (s.type === 'FNEND' && n.type === 'ArrowFunctionExpression' && n.body.type === 'BlockStatement' && n.body.body.length === 1 && n.body.body[0].type === 'ExpressionStatement') return 'An arrow function with braces needs a `return`.';
    if (s.type === 'FNEND' && n.type === 'ArrowFunctionExpression' && n.body.type === 'BlockStatement' && n.body.body.some(x => x.type === 'LabeledStatement')) return 'These braces are a function body, not an object. An object needs parentheses around it: `({ … })`.';
    if (s.type === 'RES' && n.callee) {
      const c = n.callee.type === 'Identifier' ? n.callee.name : n.callee.type === 'MemberExpression' ? n.callee.property.name : '';
      const first = r.x[1] ? valueOf(r.x[1]) : undefined;
      if (v !== v && /^(parseFloat|parseInt|Number)$/.test(c) && typeof first === 'string') return first.trim() === '' ? 'There is no number in an empty text.' : c === 'Number' ? `${show(first)} is not a number as a whole.` : `${show(first)} does not start with a number.`;
      if (c === 'map' && Array.isArray(v) && v.some(x => x !== x) && n.arguments[0] && n.arguments[0].type === 'Identifier' && n.arguments[0].name === 'parseInt') return '`map` also hands over the position, and `parseInt` takes its second argument for the base to count in. `Number` or `x => parseInt(x)` would do.';
      if (c === 'filter' && Array.isArray(v) && !v.length && r.x[0] && (valueOf(r.x[0]) || []).length) { const k = valueOf(r.x[0]).length; return k === 1 ? 'The one item there was did not pass.' : `None of the ${k} items passed.`; }
      if (/^(find|findLast|findIndex|findLastIndex|some)$/.test(c) && (v === undefined || v === -1 || v === false) && n.callee.type === 'MemberExpression' && Array.isArray(valueOf(r.x[0]))) {
        const k = (past.before(valueOf(r.x[0]), r.id) || valueOf(r.x[0])).length, q = r.x.length > 1 + n.arguments.length ? trail(r.x[r.x.length - 1]).row : null;
        if (!k) return 'There was nothing in the list.';
        const last = q && !q.fixed && siteOf(q).type === 'BIN' ? sub(siteOf(q), siteOf(q).node, leaves(q)) : '', near = last ? almost(valueOf(q.a), valueOf(q.b)) : '';
        return `None of the ${k === 1 ? 'items (there was one)' : `${k} items`} passed${last ? `; the last test was \`${last}\`` : ''}.${near ? ' ' + near : ''}`;
      }
      if (v === undefined && c === 'forEach') return '`forEach` never returns anything; `map` does.';
    }
    if (s.type === 'BIN' && /^[!=]==?$/.test(n.operator) && v === n.operator.startsWith('!')) return almost(valueOf(r.a), valueOf(r.b)) || null;
    if (s.type === 'RES' && n.callee && n.callee.type === 'MemberExpression' && !n.callee.computed) {
      const m = n.callee.property.name, o = r.x[0] ? valueOf(r.x[0]) : undefined, x = r.x[1] ? valueOf(r.x[1]) : undefined;
      if (typeof o === 'string' && typeof x === 'string' && x && (v === false || v === -1) && /^(startsWith|endsWith|includes|indexOf|lastIndexOf)$/.test(m) && o.toLowerCase()[m](x.toLowerCase()) !== v) return 'It would fit if capital letters did not count.';
      if (o instanceof RegExp && m === 'test' && v === false && (o.global || o.sticky) && typeof x === 'string' && new RegExp(o.source, o.flags.replace(/[gy]/g, '')).test(x)) return `The pattern does fit. But it has the flag \`${o.global ? 'g' : 'y'}\`, so \`test\` goes on from where the last match ended instead of starting over.`;
      if (o instanceof Date && m === 'toISOString' && typeof v === 'string') { const p = q => String(q).padStart(2, '0'), l = `${o.getFullYear()}-${p(o.getMonth() + 1)}-${p(o.getDate())}`; if (!v.startsWith(l)) return `\`toISOString\` writes the time in UTC. Here it was ${l} ${p(o.getHours())}:${p(o.getMinutes())}.`; }
      if (v === null && (m === 'match' || m === 'exec')) return `\`${m}\` gives null when nothing in the text fits.`;
      if ((o instanceof Map || o instanceof Set) && (m === 'get' || m === 'has') && !v) {
        const g = shadows.get(o), out = g && g.gone && g.gone.get(x);
        if (out && out < r.id && row(out)) return `It was taken out on line ${lineOf(siteOf(row(out)).file, siteOf(row(out)).node.start)}.`;
        const ks = [...(past.before(o, r.id) || o).keys()], near = ks.find(k => almost(k, x));
        return `It has ${ks.length ? ks.slice(0, 6).map(k => show(k, 24)).join(', ') + (ks.length > 6 ? ` and ${ks.length - 6} more` : '') : 'nothing in it'}.${near !== undefined ? ' ' + almost(near, x) : ''}`;
      }
      if (Array.isArray(o) && (v === false || v === -1) && /^(includes|indexOf)$/.test(m)) { const near = o.find(k => almost(k, x)); if (near !== undefined) return almost(near, x); }
    }
    if (s.type === 'DECL' && r.fixed && n.init && s.bind && !s.bind.writes && n.parent && n.parent.kind === 'let') {
      const other = twin(s);
      if (other) return `Line ${other} changes another variable called \`${s.name}\`, not this one.`;
    }
    void st;
    return null;
  }
  // Traps that a value met on its way here rather than where it was made.
  function onTheWay(t, st) {
    const r = t.row;
    if (!r) return null;
    const n = siteOf(r).node, p = n.parent;
    if (r.fixed && p && p.type === 'AssignmentExpression' && p.operator === '=' && p.right === n && /^(If|While|DoWhile|For)Statement$|^ConditionalExpression$/.test(p.parent.type) && p.parent.test === p) return `This \`=\` puts a new value into \`${brief(siteOf(r), p.left)}\`. To compare, use \`===\`.`;
    // `var i` in a loop, used by a function that runs later
    if (siteOf(r).type === 'UPDATE' && p && p.type === 'ForStatement' && p.update === n && n.argument.type === 'Identifier' && n.argument.binding && n.argument.binding.kind === 'var' && t.from) {
      const f = fnOf(siteOf(t.from).node);
      const inBody = m => { let y = false; walkAst(p.body, q => { if (/Function/.test(q.type)) walkAst(q, z => { if (z.type === 'Identifier' && z.binding === n.argument.binding) y = true; return !y; }); return !y; }); return y || m; };
      if (f !== fnOf(p) || inBody(false)) return `\`var\` makes one \`${n.argument.name}\` for the whole loop, and the functions made in it all see its last value. \`let\` would give every round its own.`;
    }
    // an object used as the name of a property
    const asKey = h => { const s = siteOf(h); return s.type === 'GET' && s.node.computed && h.c > 0 && isObj(valueOf(h.c)) && !Array.isArray(valueOf(h.c)) && String(safeText(valueOf(h.c))) === '[object Object]' ? s : null; };
    for (const h of [...t.hops, ...(r.fixed ? [] : leaves(r).map(l => row(l.id)).filter(Boolean).flatMap(q => [q, ...trail(q.id, 3).hops]))]) {
      const s = !h.fixed && asKey(h);
      if (s) return `\`${brief(s, s.node.property)}\` is an object. As the name of a property it becomes the text '[object Object]', the same for every object. A \`Map\` can tell them apart.`;
    }
    // `{ ...user, ...defaults }`
    for (const h of t.hops) {
      const s = siteOf(h);
      if (s.type !== 'GET' || !h.b || !isObj(valueOf(h.b))) continue;
      const sh = shadows.get(valueOf(h.b)), o = sh && sh.origin ? row(sh.origin) : null;
      if (!o || siteOf(o).type !== 'OBJ' || !o.x.length) return null;
      const key = s.node.computed ? valueOf(h.c) : s.node.property.name, os = siteOf(o);
      const had = [];
      let j = 0;
      for (const q of os.node.properties) {
        if (q.type === 'SpreadElement') { const v = valueOf(o.x[j++]); if (isObj(v) && Object.prototype.hasOwnProperty.call(v, key)) had.push({ text: brief(os, q.argument, 30), v: Object.getOwnPropertyDescriptor(v, key).value, spread: true }); } else if (!q.computed && String(q.key.name ?? q.key.value) === String(key)) had.push({ text: String(key), v: undefined });
      }
      const last = had[had.length - 1];
      if (had.length < 2 || !last.spread || !Object.is(last.v, h.v)) return null;
      const lost = had[had.length - 2];
      return `On line ${lineOf(os.file, os.node.start)}, \`...${last.text}\` comes after ${lost.spread ? `\`...${lost.text}\`` : `\`${lost.text}\``}, so its \`${String(key)}\` wins${lost.spread ? ` over ${show(lost.v, 24)}` : ''}${last.v === undefined ? ', although it is undefined' : ''}.`;
    }
    void st;
    return null;
  }
  const safeText = v => { try { return v[Symbol.toPrimitive] || Object.getPrototypeOf(v) !== Object.prototype && v.toString !== Object.prototype.toString ? '' : '[object Object]'; } catch { return ''; } };
  // Another variable of the same name, declared further in, that does get changed
  function twin(s) {
    let line = 0;
    walkAst(s.file.ast, m => {
      if (line) return false;
      if (m.type === 'Identifier' && m.name === s.name && m.binding && m.binding !== s.bind && m.binding.writes && m.binding.writeNodes[0]) line = lineOf(s.file, m.binding.writeNodes[0].start);
      return true;
    });
    return line;
  }

  function make0(t, label) {
    const r = t.row, near = r && !r.fixed ? r : t.last && !t.last.fixed ? t.last : t.from;
    return timed(near && !near.fixed ? near.id : 0, () => make1(t, label));
  }
  function make1(t, label) {
    const r = t.row;
    if (!r) {
      const l = t.last;
      return l ? { kind: 'lost', id: l.id, title: 'Before that, this value was made too long ago; its history has been let go.', ...place(siteOf(l), siteOf(l).node), marks: [], hops: hopList(t.hops) } : null;
    }
    const s = siteOf(r), n = s.node;
    const st = { id: r.id, site: r.site, value: r.v, hops: hopList(t.hops), marks: [], next: null, label, when: r.fixed ? whenFixed(r, t.last) : when(r) };
    const into = target(t, r); // the name or property the value went into
    st.into = into;
    const say = (kind, title, ast = n) => { st.kind = kind; st.title = title; Object.assign(st, place(s, ast)); return st; };
    const V = show(r.v);
    const mark = (ast, id, v, extra) => { st.marks.push({ start: ast.start, end: ast.end, ast, id, v, text: show(v, 24), odd: oddness(v) > 0, ...extra }); };

    switch (s.type) {
      case 'LIT':
        mark(n, 0, r.v, { literal: true });
        return say('literal', t.hops.length || label ? `${V} is written here` : `${V} is written in the program`);
      case 'DECL':
        if (r.fixed && n.init) { mark(n.init, 0, r.v, { literal: true }); return say('literal', `\`${s.name}\` is ${V}, written here`); }
        if (r.fixed) return say('empty', `\`${s.name}\` was declared here and had not been given a value yet`);
        return say('made', `\`${s.name}\` became ${V}`);
      case 'PARAM':
        if (r.fixed) {
          // the mistake is where the function was called
          const f = fnOf(n), c = t.last && !t.last.fixed ? t.last : t.from;
          const call = c && callOf(c, f);
          if (call) { const cs = siteOf(call); say('empty', `nothing was passed for \`${s.name || brief(s, n)}\` here`, cs.node); Object.assign(st, place(cs, cs.node)); st.when = when(call); return st; }
          return say('empty', `nothing was passed for \`${s.name || brief(s, n)}\``);
        }
        if (r.b && siteOf(row(r.b) || r).type !== 'FN') {
          st.nav = true; st.next = { id: r.b, ast: null, v: valueOf(r.b) }; mark(n, 0, r.v);
          return say('made', `\`${s.name || brief(s, n)}\` was ${V}, one of the items of ${show(valueOf(r.b))}`);
        }
        return say('given', `\`${s.name || brief(s, n)}\` was ${V}, handed over by ${caller(r)}`);
      case 'FNEND': {
        const body = n.body.type === 'BlockStatement' ? n.body.body : [], end = body[body.length - 1];
        const who = fnName(n) ? `\`${fnName(n)}()\`` : 'this function';
        if (end && end.type === 'ExpressionStatement' && end.directive === undefined) return say('empty', `${who} ended without returning anything: its last line has no \`return\``, end);
        return say('empty', `${who} ended without returning anything`);
      }
      case 'RETURN': return say('empty', `this \`return\` has no value`);
      case 'FN': return say('function', fnName(n) ? `the function \`${fnName(n)}\` is written here` : 'this function is written here');
      case 'CLASS': return say('function', n.id ? `the class \`${n.id.name}\` is written here` : 'this class is written here');
      case 'GLOBAL': return say('outside', `\`${s.name}\` belongs to JavaScript or the page, not to this program`);
      case 'FIELD': return say('empty', `the field \`${brief(s, n.key)}\` starts without a value`);
      case 'ARR': case 'OBJ': {
        const bad = strangePart(r.v);
        if (bad) { st.next = { id: bad.id, v: bad.v, ast: null }; return say('object', `${into && !into.fn ? `\`${into.name}\`` : 'this'} was made here: ${V}, and ${bad.path} is ${show(bad.v)}`); }
        const name = into && !into.fn ? `\`${into.name}\`` : '';
        if (!(n.elements || n.properties || [0]).length) return say('object', `${name || (Array.isArray(r.v) ? 'this list' : 'this object')} was made here, still empty`);
        return say('object', name ? `${name} was made here: ${V}` : `${V} was made here`);
      }
      case 'NEW': case 'NEWRES': {
        const ls = leaves(r);
        if (r.v instanceof Date && isNaN(r.v) && typeof (ls[0] || {}).v === 'string') st.note = `JavaScript cannot read ${show(ls[0].v)} as a date. It expects year-month-day, as in '2026-12-25'.`;
        for (const l of ls) mark(l.ast, l.id, l.v, { literal: l.literal, role: l.role });
        const own = rt.fnInfo.has(r.v && r.v.constructor);
        const x = suspect(ls, r.v, r);
        if (x && (!own || oddness(x.v))) st.next = x;
        const sh = isObj(r.v) ? shadows.get(r.v) : null;
        const ch = sh && sh.touch > r.id && r.v instanceof Date ? row(sh.touch) : null;
        if (ch) { st.next = { id: ch.id, v: ch.v, ast: null }; st.more = [{ text: `and changed later, on line ${lineOf(siteOf(ch).file, siteOf(ch).node.start)}`, id: ch.id }]; }
        return say('object', `${V} was made here`);
      }
      case 'GET': case 'TAKE': case 'ITEM': return missing(st, r, s, n, say, mark);
      case 'UPDATE': case 'BIN': case 'UN': case 'TPL': case 'NATIVE': case 'RES': case 'JOIN': break;
      case 'BRANCH': case 'LOOP': break;
      case 'OPT': return optional(st, r, s, n, say, mark);
      case 'ARGS': return say('object', `these are the arguments of the call`);
      case 'SAME': return say('made', `\`${n.name}\` was taken from the same place a moment earlier`);
      case 'IMPORT': return say('outside', `\`${n.name}\` comes from another file that is not being watched`);
      default:
        return say('made', `${V} appeared here`);
    }

    // worked out here
    let run = accumulate(r, s);
    if (run && oddness(r.v) && !oddness(run.parts[1].v)) run = null; // it went wrong right here
    const ls = leaves(r);
    for (const l of ls) if (l.known) mark(l.ast, l.id, l.v, { literal: l.literal, role: l.role });
    const nx = suspect(ls, r.v, r);
    st.next = nx;
    st.formula = formula(r, s, ls);
    if (st.formula === brief(s, exprOf(r), 200) && ls.some(l => !l.literal && isObj(l.v))) st.formula = null;
    if (run) return summed(st, r, s, n, run, say);
    if (s.type === 'RES' && r.a && handsOut(r)) {
      const gen = isObj(r.v) && ctorName(r.v) !== 'Promise';
      st.marks = []; st.next = null;
      st.note = gen ? 'A generator does nothing until something takes values out of it.' : 'To get at what it promises, use `await`.';
      return say('made', `\`${brief(s, n)}\` gave ${gen ? 'a generator' : `a promise, because \`${brief(s, n.callee || n, 30)}\` is an async function`}`);
    }
    if (s.type === 'NATIVE' || s.type === 'RES') return nativeCall(st, r, s, n, say, ls);
    const name = into ? into.name : null;
    const f = st.formula && st.formula !== V && !(s.type === 'TPL') ? `: ${st.formula}` : '';
    if (typeof r.v === 'string' && /^\+=$/.test(n.operator || '') && r.v.length > 40) return say('made', `\`${name}\` became ${tail(r.v)}`);
    if (s.type === 'TPL') return say('made', name && !into.fn ? `\`${name}\` was put together here` : `this text was put together here`);
    return say('made', `${name ? `\`${name}\` ${into.fn ? 'gave' : 'became'} ${V}` : `\`${brief(s, exprOf(r))}\` came to ${V}`}${f}`);
  }

  // The call that started the run of function f in which row c was written
  function callOf(c, f) {
    for (let q = c.fixed ? null : c, g = 0; q && g++ < 5000; q = row(q.k)) {
      const s = siteOf(q);
      if (s.type === 'SUPER' && f && f.parent && f.parent.kind === 'constructor' && fnOf(s.node) !== f) return q;
      if (!/^(CALL|NEW)$/.test(s.type)) continue;
      const callee = q.a ? siteOf(row(q.a) || q).node : null;
      if (callee === f || !callee || fnOf(siteOf(c).node) === f) return q;
      return null;
    }
    return null;
  }
  function place(s, ast) {
    const stm = statement(ast);
    return { file: s.file, start: ast.start, end: ast.end, line: lineOf(s.file, ast.start), from: stm.start, to: stm.end };
  }
  function caller(r) {
    const e = row(r.b);
    if (!e) return 'JavaScript itself';
    const by = e.a ? row(e.a) : null;
    if (by) { const bs = siteOf(by); return `\`${brief(bs, bs.node.callee || bs.node.left || bs.node, 30)}\` (line ${lineOf(bs.file, bs.node.start)})`; }
    return 'JavaScript itself';
  }
  function hopList(hops) {
    const out = [];
    for (const h of hops) {
      let s = siteOf(h), n = s.node;
      if (s.file.lib || s.type === 'JOIN' || s.type === 'ITEM' || s.type === 'CATCH' || s.type === 'GET' || s.type === 'RETURN') continue;
      if (s.type === 'PARAM') { // the call that passed it
        const c = row(h.k), cs = c && siteOf(c);
        if (!cs || !/^(CALL|NEW)$/.test(cs.type)) continue;
        s = cs; n = cs.node;
      } else if (s.type === 'RES') continue;
      else if (s.type === 'PROP') n = n.parent;
      else if (s.type === 'DECL' && n.init) n = n.parent && n.parent.declarations && n.parent.declarations.length === 1 ? n.parent : n;
      const line = lineOf(s.file, n.start);
      const q = out[out.length - 1];
      if (q && q.file === s.file && q.line === line) continue;
      out.push({ id: h.id, file: s.file, line, start: n.start, end: n.end, text: brief(s, n, 60) });
    }
    return out;
  }

  // Did the value go straight into a variable or property?
  function target(t, r) {
    const s = siteOf(r);
    let e = s.node;
    const up = m => (m.parent && (m.parent.type === 'ChainExpression' || m.parent.type === 'ParenthesizedExpression' || m.parent.type === 'AwaitExpression') ? up(m.parent) : m);
    if (s.type === 'BIN' && e.type === 'AssignmentExpression') return { name: brief(s, e.left), ast: e.left };
    if (s.type === 'UPDATE') return { name: brief(s, e.argument), ast: e.argument };
    if (s.type === 'DECL') return { name: s.name };
    e = up(e);
    const p = e.parent;
    if (!p) return null;
    if (p.type === 'VariableDeclarator' && p.init === e && p.id.type === 'Identifier') return { name: p.id.name, ast: p.id };
    if (p.type === 'AssignmentExpression' && p.right === e && p.operator === '=' && !p.left.type.endsWith('Pattern')) return { name: brief(s, p.left), ast: p.left };
    if (p.type === 'Property' && p.value === e && !p.computed) return { name: brief(s, p.key), ast: p.key };
    if (p.type === 'ReturnStatement' || (p.type === 'ArrowFunctionExpression' && p.body === e)) { const f = fnName(fnOf(e)); return f ? { name: `${f}()`, fn: true } : null; }
    return null;
  }

  // The expression with the values put in: `40 * undefined`
  function formula(r, s, ls) {
    let n = exprOf(r);
    let src;
    const reps = [];
    if (s.type === 'BIN' && n.type === 'AssignmentExpression') {
      const op = n.operator.slice(0, -1);
      const l = ls.find(x => x.ast === n.left);
      return `${l && l.known ? show(l.v, 20) : brief(s, n.left)} ${op} ${wrap(sub(s, n.right, ls), n.right)}`;
    }
    if (s.type === 'UPDATE') { const l = ls[0]; return l && l.known ? `${show(l.v, 20)} ${n.operator[0]} 1` : null; }
    src = sub(s, n, ls);
    void reps;
    return src.length > 90 ? null : src;
  }
  const wrap = (t, n) => (/^(Binary|Logical|Conditional|Assignment)/.test(n.type) && !/^(Binary)/.test(n.type) ? `(${t})` : t);
  function sub(s, n, ls) {
    const src = s.file.src;
    let out = '', p = n.start;
    for (const l of ls.filter(x => x.known && inside(x.ast, n) && (x.role !== 'object' || !isObj(x.v))).sort((a, b) => a.ast.start - b.ast.start)) {
      if (l.ast.start < p) continue;
      out += src.slice(p, l.ast.start) + show(l.v, 20);
      p = l.ast.end;
    }
    return (out + src.slice(p, n.end)).replace(/\s+/g, ' ');
  }

  // `x += …` again and again: one step for the whole run
  function accumulate(r, s) {
    if (s.type !== 'BIN' && s.type !== 'UPDATE') return null;
    const n = s.node;
    let side = null;
    if (s.type === 'UPDATE') side = 'a';
    else if (n.type === 'AssignmentExpression') side = 'a';
    else {
      // `total = total + x`, or the first parameter of a reduce: one side is the same sum, a round earlier
      const back = (id, ast) => { if (!/^(Identifier|MemberExpression)$/.test(ast.type)) return false; const t = trail(id); return !!t.row && t.row.site === r.site; };
      if (back(r.a, n.left)) side = 'a'; else if (back(r.b, n.right)) side = 'b'; else return null;
    }
    const parts = [r];
    let cur = r, base = r[side];
    for (let g = 0; g < 200000; g++) {
      const t = trail(cur[side]);
      base = cur[side];
      if (!t.row || t.row.site !== r.site) break;
      cur = t.row;
      parts.push(cur);
    }
    return parts.length > 1 ? { parts, side, base } : null;
  }
  function summed(st, r, s, n, run, say) {
    const other = run.side === 'a' ? 'b' : 'a';
    const name = st.into ? `\`${st.into.name}\`` : n.type === 'BinaryExpression' ? (n.operator === '+' ? 'the sum' : 'the result') : `\`${brief(s, n.left || n.argument)}\``;
    const bad = r.v;
    // for a value that went wrong, find the round in which it did
    if (oddness(bad)) {
      const first = run.parts.findIndex((p, i) => { const q = run.parts[i + 1]; return !q || !oddness(q.v) || (q.v === q.v) !== (bad === bad); });
      const p = run.parts[first < 0 ? run.parts.length - 1 : first];
      if (p.id !== r.id) {
        const m = make0({ row: p, hops: [], last: p }, null);
        if (m) {
          m.hops = st.hops;
          m.rounds = run.parts.length - run.parts.indexOf(p);
          m.title = m.title.replace(' became ', ' first became ');
          m.after = run.parts.indexOf(p);
          return m;
        }
      }
    }
    if (s.type === 'UPDATE') {
      st.count = run.parts.length;
      const b = row(run.base);
      st.next = null;
      st.marks = [];
      const t = b ? trail(run.base) : null;
      if (b) st.more = [{ text: `started at ${show(b.v)}`, id: run.base }];
      void t;
      return say('count', `${name} was counted ${n.operator === '++' ? 'up' : 'down'} ${times(run.parts.length)} to ${show(r.v)}`);
    }
    const pieces = run.parts.slice(0, 400).map(p => ({ id: p[other], v: valueOf(p[other]), row: p.id })).reverse();
    st.pieces = pieces;
    st.count = run.parts.length;
    const nums = pieces.filter(p => typeof p.v === 'number');
    let next = null;
    if (nums.length === pieces.length) next = nums.reduce((a, b) => (Math.abs(b.v) >= Math.abs(a.v) ? b : a)); // of equal ones the last, which is the one shown
    st.next = next ? { id: next.id, v: next.v, ast: run.side === 'a' ? n.right : n.left } : st.next;
    // numbers stuck to a text: the text is the surprise
    if (typeof r.v === 'string' && next && typeof valueOf(run.base) === 'string') st.next = { id: run.base, v: valueOf(run.base), ast: null };
    const b = row(run.base);
    const op = (n.operator || '+').replace('=', '');
    const list = pieces.length <= 6 ? pieces.map(p => show(p.v, 16)).join(` ${op} `) : `${pieces.slice(0, 3).map(p => show(p.v, 16)).join(` ${op} `)} ${op} … ${op} ${show(pieces[pieces.length - 1].v, 16)}`;
    st.formula = `${b ? show(b.v, 16) + ` ${op} ` : ''}${list}`;
    return say('sum', `${name} reached ${tail(r.v)} in ${run.parts.length} steps: ${st.formula}`);
  }
  // a long text that something was added to: the end is what changed
  const tail = v => (typeof v === 'string' && v.length > 40 ? '\'…' + quote(v.slice(-38)).slice(1) : show(v));
  const times = n => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

  // Something undefined or NaN inside a list or object that otherwise looks fine
  function strangePart(o) {
    if (!isObj(o)) return null;
    const ks = Object.keys(o);
    if (ks.length > 2000) return null;
    const was = then(o);
    for (const k of ks) {
      const d = Object.getOwnPropertyDescriptor(o, k);
      if (!d || !('value' in d) || !(d.value === undefined || d.value !== d.value)) continue;
      if (was && !Object.is(was[k], d.value)) continue; // it only became so later
      const id = rt.lookup(o, Array.isArray(o) ? +k : k, d.value);
      if (id && !(id < 0 && siteOf(row(id)).type === 'LIT')) return { id, v: d.value, path: Array.isArray(o) ? `[${k}]` : `\`${k}\`` };
    }
    return null;
  }
  const calledName = n => (n.callee ? (n.callee.type === 'MemberExpression' && !n.callee.computed ? n.callee.property.name : n.callee.name) : '');
  // Where the world comes in: files, the network, chance, people
  const SOURCES = new Set(['readFileSync', 'readFile', 'readSync', 'readdirSync', 'statSync', 'fetch', 'json', 'text', 'arrayBuffer', 'prompt', 'confirm', 'question', 'getItem', 'random', 'now', 'execSync', 'spawnSync', 'randomUUID', 'randomInt', 'getRandomValues']);
  function nativeCall(st, r, s, n, say, ls) {
    // what a function passed along answered, if that went wrong
    const known = 1 + (n.arguments || []).length, back = r.b <= 0 && r.x.length > known ? r.x[r.x.length - 1] : 0;
    if (back && oddness(valueOf(back)) > 2 && (oddness(r.v) || strangePart(r.v))) st.next = { id: back, v: valueOf(back), ast: null };
    else if (isObj(r.v)) { const bad = strangePart(r.v); if (bad) st.next = { id: bad.id, v: bad.v, ast: null }; }
    if ((n.arguments || []).some(a => a.type === 'SpreadElement') && r.b <= 0) {
      const xs = r.x.slice(1), i = oddness(r.v) ? xs.findIndex(q => q && oddness(valueOf(q)) > 2) : -1;
      if (i >= 0) { st.next = { id: xs[i], v: valueOf(xs[i]), ast: null }; st.note = `Value ${i + 1} of the ${xs.length} it got was ${show(valueOf(xs[i]))}.`; }
      if (!xs.length && Math.abs(r.v) === Infinity) st.note = `It got no values at all: \`${brief(s, n.callee)}\` of nothing is ${show(r.v)}.`;
    }
    const V = show(r.v);
    const f = brief(s, n.callee || n.tag || n, 40);
    const fn = calledName(n);
    const name = st.into ? `\`${st.into.name}\` ${st.into.fn ? 'gave' : 'became'} ${V}` : `\`${brief(s, n)}\` gave ${V}`;
    if (SOURCES.has(fn)) { st.next = null; return say('outside', `${name}, from outside the program${st.into ? `: \`${brief(s, n)}\`` : ''}`); }
    if (!ls.length && !(n.arguments || []).length) { st.next = null; return say('outside', `${name}, from \`${f}()\``); }
    return say('made', st.into ? `${name}: ${st.formula || f + '(…)'}` : name);
  }

  function optional(st, r, s, n, say, mark) {
    const o = n.type === 'CallExpression' ? n.callee : n.object;
    mark(o, r.a, r.a ? valueOf(r.a) : undefined);
    st.next = { id: r.a, ast: o, v: r.a ? valueOf(r.a) : undefined };
    return say('made', `\`?.\` stopped here, because \`${brief(s, o)}\` was ${show(r.a ? valueOf(r.a) : undefined)}`);
  }

  // A property that has no known source: it is missing, or belongs to something made elsewhere.
  function missing(st, r, s, n, say, mark) {
    const isItem = s.type === 'ITEM';
    const objId = r.b, live = objId ? valueOf(objId) : undefined, was = then(live), vague = was === null && live !== null, o = vague ? live : was;
    const objAst = isItem ? n.right : s.type === 'GET' ? n.object : null;
    let key;
    if (isItem) key = '';
    else if (s.type === 'TAKE') key = s.of !== undefined ? String(s.of).replace(/^"|"$/g, '') : '';
    else key = n.computed ? valueOf(r.c) : n.property.type === 'PrivateIdentifier' ? '#' + n.property.name : n.property.name;
    const objText = objAst ? `\`${brief(s, objAst, 40)}\`` : Array.isArray(o) ? 'the list' : 'the object', objBare = objAst ? brief(s, objAst, 40) : 'it';
    if (objAst) mark(objAst, objId, live);
    if (s.type === 'GET' && n.computed) mark(n.property, r.c, key);
    st.next = objId ? { id: objId, ast: objAst, v: live } : null;
    st.onObject = true;
    if (vague && isObj(live)) st.note = `${objText[0].toUpperCase() + objText.slice(1)} has changed since; this is how it was in the end.`;
    const sh = isObj(live) ? shadows.get(live) : null;
    if (r.v === undefined && !isItem) {
      if (sh && sh.gone && sh.gone.get(key) < r.id) { st.next = { id: 0 }; const g = row(sh.gone.get(key)); if (g) Object.assign(st, { more: [{ text: `deleted on line ${lineOf(siteOf(g).file, siteOf(g).node.start)}`, id: g.id }] }); return say('missing', `${objText} no longer has \`${String(key)}\`: it was deleted`); }
      if (Array.isArray(o) || typeof o === 'string' || ArrayBuffer.isView(o)) {
        if (typeof key === 'number' || /^-?\d+$/.test(String(key))) {
          if (+key >= 0 && +key < o.length) return say('missing', key in Object(o) ? `\`${objBare}[${String(key)}]\` was undefined` : `\`${objBare}[${String(key)}]\` was never filled`);
          if (s.type === 'GET' && n.computed) { st.next = pickKey(r, objId, objAst, o, n); if (st.next.id !== objId) st.onObject = false; }
          const past = +key === o.length && s.type === 'GET' && n.computed ? oneTooFar(n) : null;
          if (past) st.note = `\`${brief(s, past)}\` lets \`${n.property.name}\` go one past the last; \`<\` would stop in time.`;
          const w = typeof o === 'string' ? 'characters' : 'elements';
          return say('missing', o.length ? `${objText} has no element ${String(key)}: it has ${o.length === 1 ? `only one ${w.slice(0, -1)}, 0` : `${o.length} ${w}, 0 to ${o.length - 1}`}` : `${objText} has no element ${String(key)}: it is empty`);
        }
        if (key !== key || key === undefined) { st.onObject = false; st.next = { id: r.c, ast: n.property, v: key }; return say('missing', `\`${objBare}[${show(key)}]\` is undefined, because the position is ${show(key)}`); }
        const near = closest(String(key), Object.getOwnPropertyNames(Object.getPrototypeOf(Object(o))));
        return say('missing', `${typeof o === 'string' ? 'a text' : 'an array'} has no \`${String(key)}\`${near ? `. Did you mean \`${near}\`?` : ''}`);
      }
      if (o && typeof process !== 'undefined' && live === process.env) { st.next = { id: 0 }; return say('missing', `the environment variable \`${String(key)}\` is not set`); }
      if (s.type === 'GET' && n.computed && (key === undefined || key === null || key !== key)) {
        st.onObject = false; st.next = { id: r.c, ast: n.property, v: key };
        return say('missing', `\`${brief(s, n.property, 40)}\` was ${show(key)}, and ${objText} has nothing of that name`);
      }
      if (isObj(o)) {
        const has = keys(o);
        const near = closest(String(key), has);
        st.near = near;
        st.keys = has.slice(0, 12);
        const what = typeof o === 'function' ? 'function' : ctorName(o) && ctorName(o) !== 'Object' ? ctorName(o) : 'object';
        if (Object.prototype.hasOwnProperty.call(o, key)) return say('empty', `\`${objBare}${member(key)}\` had no value`);
        const list = typeof o === 'function' && !has.length ? '' : has.length ? `It has ${has.slice(0, 8).map(k => `\`${k}\``).join(', ')}${has.length > 8 ? ` and ${has.length - 8} more` : ''}.` : 'It is empty.';
        return say('missing', `this ${what} has no \`${String(key)}\`.${list ? ' ' + list : ''}${near ? ` Did you mean \`${near}\`?` : ''}`);
      }
    }
    if (typeof o === 'string') {
      const what = key === 'length' ? `the length of ${show(o, 24)} is ${show(r.v)}` : `${show(r.v)} is character ${String(key)} of ${show(o, 24)}`;
      return say('made', what);
    }
    if (key === 'length' && isObj(o)) {
      if (sh && sh.len) { const l = row(sh.len); if (l) st.more = [{ text: `last changed on line ${lineOf(siteOf(l).file, siteOf(l).node.start)}`, id: sh.len }]; }
      if (sh && sh.len > r.id && Array.isArray(o)) {
        const l = row(sh.len), ls = l && siteOf(l), g = l && fnOf(ls.node);
        if (l) { st.more = null; st.note = `Line ${lineOf(ls.file, ls.node.start)} changed that only afterwards.${g && g.async && g.parent && g.parent.type === 'CallExpression' && calledName(g.parent) === 'forEach' ? ' `forEach` does not wait for an async function; `for (const … of …)` with `await` inside does.' : ''}`; }
      }
      return say('made', `${objText} had ${show(r.v)} element${r.v === 1 ? '' : 's'}`);
    }
    st.nav = true;
    if (isItem && n.type === 'ForInStatement') { if (Array.isArray(o)) st.note = '`for…in` goes through the positions, as texts. `for…of` goes through the items.'; return say('made', `${show(r.v)} is ${Array.isArray(o) ? 'a position in' : 'the name of a property of'} ${objText}`); }
    if (isItem) return say('made', `${show(r.v)} is one of the items of ${objText}`);
    if (s.type === 'TAKE') { mark(n, 0, r.v); return say('made', `${n.type === 'Identifier' ? `\`${n.name}\`` : 'this part'} was ${show(r.v)}`); }
    return say('made', `\`${objBare}${member(key)}\` was ${show(r.v)}`);
  }
  const member = key => (typeof key === 'string' && /^[A-Za-z_$][\w$]*$/.test(key) ? '.' + key : `[${showNow(key)}]`);
  // `for (let i = 0; i <= list.length; i++)`
  function oneTooFar(n) {
    if (n.property.type !== 'Identifier' || !n.property.binding) return null;
    for (let p = n.parent; p && !/Function/.test(p.type); p = p.parent) {
      const t = p.type === 'ForStatement' ? p.test : null;
      if (t && t.type === 'BinaryExpression' && t.operator === '<=' && t.left.type === 'Identifier' && t.left.binding === n.property.binding && t.right.type === 'MemberExpression' && t.right.property.name === 'length') return t;
    }
    return null;
  }
  function pickKey(r, objId, objAst, o, n) {
    // an index just past the end usually means the index is wrong; one far inside a short array that the array is
    const k = valueOf(r.c), kr = row(r.c);
    if (kr && !kr.fixed && !(o.length === 0)) return { id: r.c, ast: n.property, v: k };
    return { id: objId, ast: objAst, v: o };
  }
  function keys(o) {
    const out = [];
    try { for (const k of Object.keys(o)) out.push(k); } catch { /* a proxy may refuse */ }
    if (typeof o !== 'function' && !Array.isArray(o)) { for (let p = Object.getPrototypeOf(o), g = 0; p && g++ < 8 && rt.fnInfo.has(p.constructor); p = Object.getPrototypeOf(p)) for (const k of Object.getOwnPropertyNames(p)) if (k !== 'constructor' && !out.includes(k)) out.push(k); }
    if (!out.length && typeof o === 'object' && Object.getPrototypeOf(o) === Object.prototype) { try { for (const k of Object.getOwnPropertyNames(o)) out.push(k); } catch { /* same */ } }
    if (!out.length && typeof o !== 'function') { try { const p = Object.getPrototypeOf(o); if (p && p !== Object.prototype) for (const k of Object.getOwnPropertyNames(p)) if (k !== 'constructor') out.push(k); } catch { /* same */ } }
    return out;
  }

  function closest(k, names) {
    let best = null, bd = Infinity;
    if (/^\d+$/.test(k)) return null;
    names = names.filter(n => n.toLowerCase() === k.toLowerCase() || (n.length > 2 && k.length > 2 && !/^\d+$/.test(n) && (n.length > 4 || k.length > 4 || (n[0].toLowerCase() === k[0].toLowerCase() && (n.length !== 3 || k.length !== 3 || names.length < 3 || [...n].sort().join() === [...k].sort().join())))));
    for (const n of names) {
      if (n === k) continue;
      const d = n.toLowerCase() === k.toLowerCase() ? 0.5 : distance(k.toLowerCase(), n.toLowerCase());
      if (d < bd) { bd = d; best = n; }
    }
    if (bd <= Math.max(1, Math.floor(k.length / 3))) return best;
    // `percent` for `percentage`
    return names.find(n => n !== k && Math.min(n.length, k.length) > 2 && (n.toLowerCase().startsWith(k.toLowerCase()) || k.toLowerCase().startsWith(n.toLowerCase()))) || null;
  }

  // ---- lines of code -----------------------------------------------------------------------------------------------

  function walkAst(n, f) {
    if (f(n) === false) return;
    for (const key in n) {
      if (key === 'parent' || key === 'scope' || key === 'binding' || key === 'loc' || key === 'comments') continue;
      const v = n[key];
      if (Array.isArray(v)) { for (const x of v) if (x && typeof x.type === 'string') walkAst(x, f); } else if (v && typeof v.type === 'string') walkAst(v, f);
    }
  }
  function statementsOn(file, line) {
    const out = [];
    walkAst(file.ast, n => {
      if (n.loc && (n.loc.end.line < line || n.loc.start.line > line)) return false;
      if (n.loc && n.loc.start.line === line && /Statement$|Declaration$/.test(n.type) && n.type !== 'BlockStatement') out.push(n);
      return true;
    });
    return out;
  }
  const sitesIn = (file, a, b, f) => { const out = []; for (let i = file.firstSite; i < file.lastSite; i++) { const s = sites[i]; if (s.node && s.node.start >= a && s.node.end <= b && (!f || f(s))) out.push(i); } return out; };
  const RAN = new Set(['BIN', 'UN', 'UPDATE', 'TPL', 'GET', 'SET', 'CALL', 'RES', 'NEW', 'JOIN', 'BRANCH', 'LOOP', 'EACH', 'RETURN', 'THROW', 'DEF', 'DECL', 'GLOBAL', 'OBJ', 'ARR', 'AWAIT', 'NATIVE']);

  // Has any part of this statement been carried out? null when it leaves no trace of its own.
  function ran(file, n) {
    // `const width = 400` is not written down when it happens, so it cannot count as missing
    const silent = s => s.type === 'DECL' && s.bind && (!s.node.init || (!s.bind.writes && s.node.init)) && (!s.node.init || s.node.init.type === 'Literal' || s.node.init.type === 'TemplateLiteral' || s.node.init.type === 'UnaryExpression');
    const mine = sitesIn(file, n.start, n.end, s => RAN.has(s.type) && !silent(s) && fnOf(s.node) === fnOf(n));
    if (!mine.length) return null;
    return mine.some(i => trace.hits[i] > 0);
  }

  /** What a line did: the last values of its expressions. `name` narrows it to one expression. */
  function valuesAt(file, line, name) {
    const ls = lineRange(file, line);
    const want = new Set();
    for (let i = file.firstSite; i < file.lastSite; i++) {
      const s = sites[i];
      if (!s.node || !RAN.has(s.type) || s.type === 'CALL' || s.type === 'NEW' || s.type === 'BRANCH' || s.type === 'LOOP' || s.type === 'EACH') continue;
      const e = exprOf({ site: i });
      const near = s.node.start >= ls[0] && s.node.start < ls[1];
      if (!near) continue;
      if (name) {
        const t = targetName(s);
        if (brief(s, e, 200) !== name && t !== name && s.name !== name) continue;
      }
      want.add(i);
    }
    if (!want.size) return [];
    if (!name) { // the outermost expressions only
      for (const i of want) for (const j of want) if (i !== j && sites[i].node !== sites[j].node && inside(sites[j].node, sites[i].node) && !/^(OBJ|ARR)$/.test(sites[i].type)) want.delete(j);
    }
    return trace.last(s => want.has(s), 200);
  }
  function targetName(s) {
    const t = target({ hops: [] }, { site: sites.indexOf(s) });
    return t ? t.name : null;
  }
  function lineRange(file, line) { lineOf(file, 0); const a = file.lines[line - 1]; return [a, line < file.lines.length ? file.lines[line] : file.src.length + 1]; }

  // Statements that write nothing down (`continue`, `const limit = 3`, a function's first line): did they run, and how
  // often? { n, by } where `by` is the entry that let them run; undefined when it cannot be told.
  function passed(file, n) {
    const p = n.parent;
    if (!p || p.type === 'Program') return { n: 1 };
    const list = p.type === 'BlockStatement' || p.type === 'SwitchCase' || p.type === 'StaticBlock' ? p.body || p.consequent : null;
    if (list) {
      const i = list.indexOf(n);
      for (let j = i - 1; j >= 0; j--) { // something before it may have jumped away
        let jumps = false;
        walkAst(list[j], m => { if (/Function/.test(m.type)) return false; if (/^(Return|Throw|Break|Continue)Statement$/.test(m.type)) jumps = true; return !jumps; });
        if (jumps || ran(file, list[j]) === false) { const later = list.slice(i + 1).some(q => ran(file, q)); return later ? { n: 0 } : undefined; }
      }
      if (p.type !== 'SwitchCase') return passed(file, p);
      const b = sitesIn(file, p.parent.start, p.parent.end, q => q.type === 'BRANCH' && q.node === p.parent)[0];
      const rs = trace.last(x => x === b, 5000).map(row).filter(q => p.test && p.test.type === 'Literal' && q.v === p.test.value);
      return rs.length ? { n: rs.length, by: rs[0] } : undefined;
    }
    if (p.type === 'IfStatement' && n !== p.test) {
      const b = sitesIn(file, p.start, p.end, q => q.type === 'BRANCH' && q.node === p)[0];
      const rs = trace.last(x => x === b, 5000).map(row).filter(q => !!q.v === (n === p.consequent));
      return rs.length ? { n: rs.length, by: rs[0] } : undefined;
    }
    if (/^(For|While|DoWhile)/.test(p.type) && n === p.body) {
      const b = sitesIn(file, p.start, p.end, q => (q.type === 'LOOP' || q.type === 'EACH') && q.node === p)[0];
      const rs = trace.last(x => x === b, 5000).map(row).filter(q => q.v && (siteOf(q).type === 'LOOP' || q.b > 0));
      return rs.length ? { n: rs.length } : undefined;
    }
    if (/Function/.test(p.type)) return rt.entered[p.fsid] ? { n: rt.entered[p.fsid] } : undefined;
    if (p.type === 'TryStatement' && n === p.block) return passed(file, p);
    if (/^(LabeledStatement|ExportNamedDeclaration)$/.test(p.type)) return passed(file, p);
    return undefined;
  }

  /**
   * Why has this line never run? A list of steps; null if it has run, undefined if there is nothing on it. For lines that
   * did run but have no value to show: { title, steps }.
   */
  function whyNot(file, line) {
    let n = statementsOn(file, line)[0];
    if (!n) return undefined;
    const range = lineRange(file, line), decl = /^Export(Named|Default)Declaration$/.test(n.type) ? n.declaration || n : n;
    if (n.type === 'ImportDeclaration' || (/^Export/.test(n.type) && !n.declaration)) return { title: `Line ${line} only connects this file with others.`, steps: [] };
    if (decl.type === 'ClassDeclaration' && decl.start >= range[0]) return { title: `The class \`${decl.id ? decl.id.name : 'default'}\` starts on line ${line}.`, steps: [] };
    if (decl.type === 'FunctionDeclaration' && decl.start >= range[0]) {
      const times_ = rt.entered[decl.fsid] || 0, name = decl.id ? `\`${decl.id.name}()\`` : 'This function';
      const [last] = times_ ? trace.last(x => /^(CALL|NEW)$/.test(sites[x].type) && calls(x, decl), 1) : [];
      const c = last ? row(last) : null;
      return { title: `${name} starts on line ${line}. It was ${times_ ? `called ${times(times_)}` : 'never called'}.`, steps: c ? [{ kind: 'call', title: times_ > 1 ? 'the last call was here' : 'it was called here', hops: [], marks: [], when: when(c), ...place(siteOf(c), siteOf(c).node) }] : [] };
    }
    const did = ran(file, n);
    if (did) return null;
    if (did === null) {
      const p = passed(file, n);
      if (p && p.n) return { title: `Line ${line} ran${p.n > 1 ? ` ${times(p.n)}` : ''}.`, steps: p.by ? conditionSteps({ id: p.by.id, kind: siteOf(p.by).isSwitch ? 'switch' : 'if' }) : [] };
      if (p === undefined && n.type !== 'EmptyStatement') { const q = blocked(file, n, line); return q || { title: `It cannot be told whether line ${line} ran; it leaves no trace of its own.`, steps: [] }; }
    }
    return blocked(file, n, line) || [{ kind: 'not', title: `line ${line} never ran`, hops: [], marks: [], when: null, ...place({ file }, n) }];
  }
  const calls = (x, f) => { const c = sites[x].node.callee; return !!c && c.type === 'Identifier' && !!f.id && c.binding === f.id.binding; };
  function blocked(file, n, line) {
    const one = (ast, title, extra) => ({ kind: 'not', title, hops: [], marks: [], when: null, ...place({ file }, ast), ...extra });
    for (let guard = 0; n && guard < 100; guard++) {
      const p = n.parent;
      if (!p) break;
      if (p.type === 'BlockStatement' || p.type === 'Program' || p.type === 'SwitchCase' || p.type === 'StaticBlock') {
        // did something before it in the same block jump away?
        const list = p.body || p.consequent;
        const i = list.indexOf(n);
        for (let j = i - 1; j >= 0; j--) {
          if (!ran(file, list[j])) continue;
          const jump = sitesIn(file, list[j].start, list[j].end, s => (s.type === 'RETURN' || s.type === 'THROW') && fnOf(s.node) === fnOf(n)).find(x => trace.hits[x] > 0);
          if (jump) return [one(sites[jump].node, `line ${line} was never reached: ${sites[jump].type === 'RETURN' ? 'the function had already returned here' : 'an error was thrown here'}`), ...because(jump)];
          break;
        }
      }
      if (p.type === 'IfStatement' && n !== p.test) {
        const b = sitesIn(file, p.start, p.end, s => s.type === 'BRANCH' && s.node === p)[0];
        if (trace.hits[b] > 0) { const st = testStory(b, p, n === p.alternate, line, one); if (st) return st; }
      }
      if (/^(For|While|DoWhile)/.test(p.type) && n === p.body) {
        const b = sitesIn(file, p.start, p.end, s => (s.type === 'LOOP' || s.type === 'EACH') && s.node === p)[0];
        if (trace.hits[b] > 0 && sites[b].type === 'LOOP') { const st = testStory(b, p, false, line, one); if (st) return st; }
        if (p.right && ran(file, p.parent.type === 'Program' ? p : p)) return [one(p.right, `line ${line} never ran: there was nothing in \`${brief({ file }, p.right)}\` to go through`)];
      }
      if (p.type === 'CatchClause') return [one(p, `line ${line} never ran: nothing went wrong in the \`try\``)];
      if (p.type === 'SwitchCase') {
        const w = p.parent, b = sitesIn(file, w.start, w.end, q => q.type === 'BRANCH' && q.node === w)[0];
        const rs = trace.last(x => x === b, 200).map(row);
        if (rs.length && p.test && p.test.type === 'Literal' && !rs.some(q => q.v === p.test.value)) {
          const c = timed(rs[0].id, () => testMarks(rs[0]));
          const st = one(w.discriminant, `line ${line} never ran: \`${brief({ file }, w.discriminant)}\` was never ${showNow(p.test.value)}, but ${[...new Set(rs.map(q => showNow(q.v)))].slice(0, 5).join(', ')}`);
          st.marks = c.marks; st.next = c.next;
          return [st, ...(c.next ? story(c.next.id) : [])];
        }
      }
      if (/Function/.test(p.type)) {
        if (!rt.entered[p.fsid]) return [one(p, `line ${line} never ran: ${fnName(p) ? `${fnName(p)}()` : 'this function'} was never called`)];
        break;
      }
      n = p;
    }
    return null;
  }
  function because(site) {
    const [id] = trace.last(s => s === site, 1);
    const r = id ? row(id) : null;
    const f = r ? frames(r.k, 1)[0] : null;
    return f && f.kind === 'if' ? conditionSteps(f) : [];
  }
  const outcome = q => (siteOf(q).isSwitch || typeof q.v !== 'boolean' ? show(q.v) : String(q.v));
  function testStory(site, p, wantFalse, line, one) {
    const all = trace.last(s => s === site, 5000);
    if (all.some(i => !!valueOf(i) !== wantFalse)) return null; // it did go that way at least once; something else was in the way
    const times_ = trace.hits[site];
    const test = sites[site].test;
    const last = row(all[0]);
    const st = one(test, `line ${line} never ran: \`${brief(sites[site], test)}\` was ${wantFalse ? 'true' : 'false'} ${times_ === 1 ? 'the one time' : times_ === 2 ? 'both times' : `all ${times_} times`} it was tested`);
    const c = timed(last.id, () => testMarks(last)), note = conditionNote(last);
    st.marks = c.marks;
    st.next = c.next;
    if (note) st.note = note;
    return [st, ...(c.next ? story(c.next.id) : [])];
  }
  function testMarks(r) {
    const s = siteOf(r);
    const t = r.a ? trail(r.a) : null;
    if (!t || !t.row) return { marks: [], next: null };
    if (t.row.fixed || !inside(siteOf(t.row).node, s.test) || siteOf(t.row).file !== s.file) {
      const v = valueOf(r.a);
      const m = { start: s.test.start, end: s.test.end, ast: s.test, id: r.a, v, text: show(v, 24), odd: false };
      return { marks: [m], next: m };
    }
    const ls = leaves(t.row, [], s.test).filter(l => l.known);
    const marks = ls.map(l => ({ start: l.ast.start, end: l.ast.end, ast: l.ast, id: l.id, v: l.v, text: show(l.v, 24), odd: oddness(l.v) > 0, literal: l.literal }));
    return { marks, next: suspect(ls, t.row.v, t.row) };
  }
  // A condition that let the program through, as a step.
  function conditionNote(r) { // a condition that nearly went the other way
    const v = r.a ? valueOf(r.a) : undefined;
    if (isObj(v) && ctorName(v) === 'Promise') return 'A promise always counts as true, whatever it brings. It needs an `await`.';
    const t = r.a > 0 ? trail(r.a).row : null;
    return t && !t.fixed && inside(siteOf(t).node, siteOf(r).test) ? hint(t, {}) : null;
  }
  function conditionSteps(f) { return timed(f.id, () => conditionSteps1(f)); }
  function conditionSteps1(f) {
    const r = row(f.id), s = siteOf(r);
    const c = testMarks(r);
    const what = f.kind === 'switch' ? `\`${brief(s, s.test)}\` was ${show(r.v)}` : `\`${brief(s, s.test)}\` was ${r.v ? 'true' : 'false'}`;
    const note = conditionNote(r);
    return [{ kind: 'condition', id: r.id, title: what, hops: [], marks: c.marks, next: c.next, when: when(r), ...place(s, s.test), ...(note ? { note } : {}) }];
  }

  // ---- errors ------------------------------------------------------------------------------------------------------

  /** The story of an error: what was thrown, and the history of the value that caused it. */
  function errorStory(id, opts = {}) { return timed(id, () => errorStory1(id, opts)); }
  function errorStory1(id, opts) {
    const f = faults.get(id);
    const r = row(id);
    if (!f && r && !r.fixed && siteOf(r).type === 'LOOP') { // stopped from outside, in a loop that did not end
      const [st] = conditionSteps({ id, kind: 'loop' });
      st.title = `after ${r.b.toLocaleString('en')} rounds, \`${brief(siteOf(r), siteOf(r).test || siteOf(r).node, 40)}\` was still true`;
      const loop = siteOf(r).node, names = new Map();
      let simple = !!loop.test;
      if (simple) walkAst(loop.test, m => { if (/^(Call|Member|Update|Assignment|New|Await)Expression$/.test(m.type)) simple = false; else if (m.type === 'Identifier') { if (m.binding) names.set(m.name, m.binding); else simple = false; } return simple; });
      if (simple && names.size && [...names.values()].every(b => !(b.writeNodes || []).some(w => inside(w, loop)))) st.note = `Nothing in the loop changes ${[...names.keys()].map(k => `\`${k}\``).join(' or ')}.`;
      return [st, ...(st.next && !st.next.literal ? story(st.next.id, { ...opts, max: 5 }) : [])];
    }
    if (!f || !r) {
      const steps = story(id, opts);
      return steps;
    }
    const s = sites[f.what === 'native' ? f.s : f.s], n = s.node;
    const st = { id, site: f.s, value: r.v, hops: [], marks: [], when: when(r), kind: 'error', error: true };
    let ast = n, objAst = null, title;
    if (f.what === 'op') {
      title = `\`${brief(s, n)}\` could not be worked out`;
      for (const [a, id] of [[n.left, r.x[0]], [n.right, r.x[1]]]) if (a && id) { const v = valueOf(id); st.marks.push({ start: a.start, end: a.end, ast: a, id, v, text: show(v, 24), odd: a === n.right }); }
      f.id = r.x[1];
    } else if (f.what === 'iterate' || f.what === 'take') {
      objAst = s.of || (s.type === 'PARAM' || s.name ? null : n.right || (n.parent && (n.parent.init || n.parent.right))) || null;
      const v = f.id ? valueOf(f.id) : undefined;
      const loop = s.round && n.parent && (n.parent.right || (n.parent.parent && n.parent.parent.parent && n.parent.parent.parent.right));
      const names = n.type === 'ObjectPattern' && n.properties.length ? n.properties.slice(0, 3).map(p => '`' + (p.type === 'RestElement' ? brief(s, p.argument) : brief(s, p.key)) + '`').join(', ') : '';
      const what = loop ? `This item of \`${brief(s, loop)}\`` : 'What was handed over here';
      title = `${s.name ? `\`${s.name}\`` : objAst ? `\`${brief(s, objAst)}\`` : what} was ${show(v)}${f.what === 'iterate' && v !== null && v !== undefined ? ', which cannot be gone through one by one' : f.what === 'take' && names ? `, so ${names} cannot be taken out of it` : ''}`;
      if (objAst) st.marks.push({ start: objAst.start, end: objAst.end, ast: objAst, id: f.id, v, text: show(v), odd: true });
    } else if (f.what === 'get' || f.what === 'set') {
      const m = n.type === 'AssignmentExpression' ? n.left : n.type === 'UpdateExpression' ? n.argument : n;
      objAst = m.object || null;
      const v = f.id ? valueOf(f.id) : undefined;
      title = `${objAst ? `\`${brief(s, objAst)}\`` : 'the object'} was ${show(v)}`;
      if (objAst) st.marks.push({ start: objAst.start, end: objAst.end, ast: objAst, id: f.id, v, text: show(v), odd: true });
      ast = m;
    } else if (f.what === 'call') {
      objAst = n.callee || n;
      const v = f.id ? valueOf(f.id) : undefined;
      title = `\`${brief(s, objAst)}\` was ${show(v)}, not a function`;
      st.marks.push({ start: objAst.start, end: objAst.end, ast: objAst, id: f.id, v, text: show(v), odd: true });
      if (objAst.type === 'MemberExpression') {
        const g = row(f.id);
        if (g && g.b) { const o = valueOf(g.b); st.marks.push({ start: objAst.object.start, end: objAst.object.end, ast: objAst.object, id: g.b, v: o, text: show(o, 24) }); st.marks.shift(); if (!isObj(o)) title = `\`${brief(s, objAst.object)}\` was ${show(o)}, ${kindOf(o)}, which has no \`${brief({ file: s.file }, objAst.property)}()\``; }
      }
    } else {
      const e0 = r.v;
      const flat = v => !isObj(v);
      title = e0 && e0.code === 'ERR_ASSERTION' && 'actual' in e0 && flat(e0.actual) && flat(e0.expected) && (n.arguments || []).length > 1 ? `\`${brief(s, n.callee || n)}\` got ${show(e0.actual)} and wanted ${show(e0.expected)}` : `\`${brief(s, n.callee || n)}\` threw the error`;
      const args = n.arguments || [];
      args.forEach((a, i) => { const q = r.x[i + 1]; if (q && a.type !== 'SpreadElement') st.marks.push({ start: a.start, end: a.end, ast: a, id: q, v: valueOf(q), text: show(valueOf(q), 24), odd: oddness(valueOf(q)) > 0, literal: q < 0 }); });
      const e = r.v;
      if (e && e.code === 'ERR_ASSERTION' && typeof e.actual === 'string' && typeof e.expected === 'string') f.at = firstLetter(e.actual, e.expected);
      if (e && e.code === 'ERR_ASSERTION' && isObj(e.actual) && isObj(e.expected)) {
        const d = firstDifference(e.actual, e.expected);
        if (d && d.id) { title = `\`${brief(s, n.callee || n)}\` found a difference at ${d.path}: ${show(d.a)} instead of ${show(d.b)}`; f.id = d.id; if (typeof d.a === 'string' && typeof d.b === 'string') f.at = firstLetter(d.a, d.b); if (d.moved && rt.badCompare && rt.badCompare.has(d.moved)) f.id = d.moved; }
      }
      if (e instanceof SyntaxError && calledName(n) === 'parse' && typeof valueOf(r.x[1]) === 'string') { // JSON.parse says where
        const text = valueOf(r.x[1]), p = /at position (\d+)/.exec(e.message);
        f.id = r.x[1]; f.at = Math.min(p ? +p[1] : text.length - 1, text.length - 1);
        if (f.at >= 0) st.note = `It stopped at ${show(text[f.at])}, after ${show(text.slice(Math.max(0, f.at - 24), f.at), 30)}.`;
        else { f.at = undefined; st.note = 'The text is empty.'; }
      }
      const on = n.callee && n.callee.type === 'MemberExpression' && r.x[0] ? valueOf(r.x[0]) : undefined;
      if (/^reduce(Right)?$/.test(calledName(n)) && Array.isArray(on) && !on.length) {
        const a = n.callee.object;
        st.marks = [{ start: a.start, end: a.end, ast: a, id: r.x[0], v: on, text: '[]', odd: true }];
        title = `\`${brief(s, a)}\` was empty, and \`${calledName(n)}\` had nothing to begin with`;
        st.note = 'A second argument says what the result is when there is nothing: `reduce(…, 0)`.';
      }
      const m = (e && e.code === 'ERR_ASSERTION' && st.marks.find(x => !x.literal)) || st.marks.find(x => x.odd) || st.marks.find(x => !x.literal);
      f.id = f.id || (m ? m.id : 0);
      objAst = m ? m.ast : null;
    }
    Object.assign(st, place(s, ast), { title });
    const rest = f.id ? story(f.id, { ...opts, consumer: r, ...(f.at !== undefined ? { at: f.at } : {}) }) : [];
    st.followed = f.id;
    // `x.match(…)` was null; `x.match(…)` gave null
    if (f.what === 'call' && rest[0] && rest[0].kind === 'missing' && !/Did you mean|deleted/.test(rest[0].title) && / which has no /.test(title)) rest.shift();
    if (objAst && rest[0] && rest[0].kind === 'made' && rest[0].file === s.file && rest[0].start === objAst.start && rest[0].end === objAst.end && rest.length > 1) { const d = rest.shift(); if (!st.note) st.note = d.note; st.followed = rest[0].id; }
    if (objAst && objAst.type === 'ThisExpression' && f.what !== 'call' && !st.note) {
      const fn = fnOf(n), called = fnName(fn);
      if (fn && fn.type === 'FunctionExpression' && fn.parent && fn.parent.type === 'CallExpression') st.note = 'A `function` has a `this` of its own. An arrow function would have kept the one around it.';
      else if (fn) st.note = `${called ? `\`${called}\`` : 'The function'} was not called as \`object.${called || 'method'}()\`, so it has no \`this\`. Handing over a method takes it away from its object.`;
    }
    const all = [st, ...rest];
    // when the value itself is a dead end, what matters is why this line ran with it
    const last = all[all.length - 1];
    if (last) {
      const c = frames(r.k, 3).find(x => x.kind === 'if');
      const cs = c && siteOf(row(c.id));
      if (cs && cs.file === s.file && fnOf(cs.node) === fnOf(n) && !all.some(x => x.file === cs.file && x.start === cs.test.start)) {
        const q = conditionSteps(c)[0];
        q.title = `line ${lineOf(s.file, ast.start)} ran because \`${brief(cs, cs.test)}\` was ${outcome(row(c.id))}`;
        all.push(q);
      }
    }
    return all;
  }

  // Two values that are not equal, but nearly: worth pointing out.
  function almost(a, b) {
    if (a === b) return '';
    if (typeof a === 'string' && typeof b === 'string') {
      if (a.trim() === b.trim()) return `${show(a)} and ${show(b)} differ only in the spaces around them.`;
      if (a.toLowerCase() === b.toLowerCase()) return `${show(a)} and ${show(b)} differ only in capital letters.`;
      if (a.normalize('NFKC') === b.normalize('NFKC')) return 'The two look the same, but are written with different characters.';
      return '';
    }
    if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b)) ? `The two differ by ${+Math.abs(a - b).toPrecision(2)}: numbers with a decimal point are rounded a little.` : '';
    if (!isObj(a) && !isObj(b) && a !== null && b !== null && a !== undefined && b !== undefined && String(a) === String(b)) return `${show(a)} is ${kindOf(a)} and ${show(b)} is ${kindOf(b)}; those are never the same.`;
    if (isObj(a) && isObj(b) && ctorName(a) === ctorName(b) && show(a, 200) === show(b, 200)) return 'The two look alike, but they are two different objects, and `===` asks whether they are one and the same.';
    return '';
  }
  const kindOf = v => ({ string: 'a text', number: 'a number', bigint: 'a big integer', boolean: 'a yes or no', symbol: 'a symbol' })[typeof v] || `${typeof v}`;

  const firstLetter = (a, b) => { let i = 0; while (i < a.length - 1 && a[i] === b[i]) i++; return i; };
  // Where do two structures part, and which row put the first one's value there?
  function firstDifference(a, b, path = '', depth = 0) {
    if (depth > 8) return null;
    const moved = Array.isArray(a) && shadows.get(a) && shadows.get(a).moved;
    const ks = [...new Set([...Object.keys(a), ...Object.keys(b)])];
    for (const k of ks) {
      const x = a[k], y = b[k];
      if (Object.is(x, y)) continue;
      const p = Array.isArray(a) ? `${path}[${k}]` : `${path}.${k}`;
      if (isObj(x) && isObj(y)) { const d = firstDifference(x, y, p, depth + 1); if (d) return { ...d, moved: d.moved || moved }; continue; }
      return { path: `\`${p}\``, a: x, b: y, moved, id: rt.lookup(a, Array.isArray(a) && /^\d+$/.test(k) ? +k : k, x) || (shadows.get(a) || {}).origin || 0 };
    }
    return null;
  }

  // ---- everything, for highlighting --------------------------------------------------------------------------------

  // All rows that `id` was made from. With `control`, also everything that decided whether it would be made.
  function slice(ids, { control = false, max = 400000 } = {}) {
    const seen = new Set();
    const stack = Array.isArray(ids) ? ids.slice() : [ids];
    while (stack.length && seen.size < max) {
      const id = stack.pop();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      if (id < 0) continue;
      const r = trace.row(id);
      if (!r) continue;
      const t = sites[r.site].type;
      if (r.a) stack.push(r.a);
      if (r.b && t !== 'LOOP' && t !== 'EACH') stack.push(r.b);
      if (t === 'SET') { if (r.x.length) stack.push(r.x[0]); } else if (r.x.length) stack.push(...r.x.filter(i => i)); else if (r.c) stack.push(r.c);
      if (control && r.k) stack.push(r.k);
    }
    return seen;
  }

  // Everything that a place in the source has influenced: one walk over the table, front to back.
  function influence(isSource, { control = false } = {}) {
    const marks = new Uint8Array(trace.n);
    const hot = i => (i > 0 ? marks[i] : i < 0 ? isSource(-i) : 0);
    trace.scan((id, site, k, a, b, c, ch) => {
      const t = sites[site].type;
      let m = isSource(site) || hot(a) || (t !== 'LOOP' && t !== 'EACH' && hot(b)) || (control && hot(k));
      if (!m && c !== 0 && t !== 'SET') {
        if (t === 'CALL' || t === 'NEW' || t === 'TPL' || t === 'NATIVE' || t === 'SUPER' || t === 'OBJ' || ((t === 'RES' || t === 'NEWRES') && b <= 0)) {
          if (ch) { const X = ch.X, n = X[c]; for (let i = c + 1; i <= c + n && !m; i++) m = hot(X[i]); }
        } else if (c > 0 || c < 0) m = hot(c);
      }
      if (m) marks[id] = 1;
    });
    return marks;
  }

  return { showAt, ownSteps, valuesAt, whyNot, conditionSteps, statementsOn, ran, walkAst, make, place, row, inputs, trail, leaves, story, errorStory, slice, influence, frames, when, statement, lineOf, brief, fnOf, fnName, siteOf, suspect, oddness, closest, quote };
}

export function distance(a, b) {
  let p = Array.from({ length: b.length + 1 }, (_, i) => i), pp = null;
  for (let i = 1; i <= a.length; i++) {
    const q = [i];
    for (let j = 1; j <= b.length; j++) {
      q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (pp && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) q[j] = Math.min(q[j], pp[j - 2] + 1); // two letters swapped
    }
    pp = p;
    p = q;
  }
  return p[b.length];
}
