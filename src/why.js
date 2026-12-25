// From a value back to its causes.
//
// The history knows everything that went into a value, which is usually thousands of things. A person wants the few that
// matter, in order, each with the line of code and the values it worked with. That is what `story` puts together.

import { show, quote, ctorName } from './show.js';
import { charOrigin } from './chars.js';

export function createWhy(rt) {
  const { sites, trace, shadows, valueOf, faults } = rt;

  function row(id) {
    if (id < 0) return { id, site: -id, k: 0, a: 0, b: 0, c: 0, v: valueOf(id), x: [], fixed: true };
    return id > 0 ? trace.row(id) : null;
  }
  const siteOf = r => sites[r.site];
  const isObj = v => (typeof v === 'object' && v !== null) || typeof v === 'function';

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
      case 'DECL': case 'DEF': case 'SET': case 'PUT': case 'FIELD': case 'PROP': case 'JOIN': case 'RETURN': case 'THROW': case 'CATCH':
      case 'IMPORT': case 'GLOBAL': case 'ITEM': case 'TAKE': case 'GET': case 'AWAIT': case 'PARAM': return r.a;
      case 'YIELD': return r.a;
      case 'RES': return r.a;
      default: return 0;
    }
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
      out.push({ ast: i.ast, id: i.id, v, known: !!c, role: i.role, literal: !!c && c.fixed && siteOf(c).type === 'LIT' && inside(siteOf(c).node, i.ast) });
    }
    return out;
  }
  function isLeaf(c) { // rows that are looked up rather than worked out
    const t = siteOf(c).type;
    if (t === 'RES') return c.b > 0;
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
    const live = open.filter(l => { const t = trail(l.id); return t.row && !t.row.fixed; });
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

  // ---- the story ---------------------------------------------------------------------------------------------------

  /** A list of steps from the value back to its cause. */
  function story(id, opts) {
    const steps = tellStory(id, opts);
    for (let i = 1; i < steps.length; i++) if (steps[i - 1].kind === 'missing' && (steps[i].kind === 'object' || steps[i].kind === 'literal')) steps[i].title = 'it was made here';
    return steps;
  }
  function tellStory(id, { max = 12, follow = [], at } = {}) {
    const steps = [];
    const seen = new Set(), told = new Set();
    let cur = id, label = null, ch = at, choices = 0;
    for (let q = 0; q < max; q++) {
      let r0 = row(cur);
      if (!r0) { steps.push({ kind: 'lost', title: 'This happened too long ago; its history has been let go.' }); break; }
      // a single character of a text has a history of its own
      if (ch !== undefined && typeof r0.v === 'string') {
        const o = charOrigin(rt, { row, inputs, trail, sites }, cur, ch, true);
        if (o && o.id !== cur) { cur = o.id; ch = o.at; r0 = row(cur); if (!r0) continue; }
      }
      const t = trail(cur);
      const o = follow[q] === undefined ? orderOf(t, told) : null;
      if (o) { steps.push(o); told.add(o.id); }
      // a value that was only stored under a condition: the condition is part of the reason
      if (follow[q] === undefined && choices < 2) { const c = choiceOf(t, r0, told); if (c) { choices++; steps.push(c); } }
      const step = make(t, label);
      const pick = follow[q];
      if (!step) break;
      if (seen.has(step.id)) break;
      seen.add(step.id);
      // reaching into data made in one go (say, by JSON.parse): one step for the whole way down
      const before = steps[steps.length - 1];
      if (!(step.nav && before && before.nav && pick === undefined)) steps.push(step); else before.followed = step.id;
      let next = null;
      if (pick !== undefined) next = step.marks.find(m => m.id === pick) || { id: pick, ast: null };
      else next = step.next;
      if (!next || !next.id) break;
      step.followed = next.id;
      label = next.ast ? { text: brief(siteOf(t.row || r0), next.ast), v: next.v } : null;
      cur = next.id;
      ch = undefined;
    }
    return steps;
  }

  // An element is where it is because something reordered the array.
  function orderOf(t, told) {
    for (const h of t.hops) {
      const s = siteOf(h);
      if ((s.type !== 'GET' && s.type !== 'ITEM') || !h.b) continue;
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
      const what = s.type === 'GET' ? `\`${brief(s, s.node, 30)}\`` : 'this item';
      st.title = `${what} is ${show(h.v)} because \`${name}()\` put ${show(o, 60)} in this order`;
      st.marks.push({ start: c.object.start, end: c.object.end, ast: c.object, id: m.x[0], v: o, text: show(o, 60) });
      if (name !== 'reverse' && !(ms.node.arguments || []).length && o.some(x => typeof x === 'number' || /^\s*-?\d/.test(String(x)))) st.note = 'Without a function to compare with, `sort()` compares texts: "10" comes before "9".';
      return st;
    }
    return null;
  }

  // `if (x > most) most = x`: when the value came through such a line, show the condition with its values, and say how
  // the same condition turned out afterwards.
  function choiceOf(t, from, told) {
    for (const h of t.row ? [...t.hops, t.row] : t.hops) {
      const s = siteOf(h);
      if (told.has(h.site)) continue;
      const v = show(h.v);
      let b = null, title = null, whole = null;
      const was = q => `\`${brief(siteOf(q), siteOf(q).test)}\` was ${siteOf(q).isSwitch ? show(q.v) : q.v ? 'true' : 'false'}`;
      if (s.type === 'JOIN') { // `late ? 'red' : 'green'`: worth telling when the outcome itself is simply written there
        if (h.a >= 0 || !h.b) continue;
        b = row(h.b);
        if (!b || siteOf(b).type !== 'BRANCH') continue;
        title = `this is ${v}, because ${was(b)}`;
        whole = s.node;
      } else {
        b = h.k ? row(h.k) : null;
        const bs = b && siteOf(b);
        if (!bs || bs.type !== 'BRANCH' || bs.file !== s.file || !/^(If|Switch)Statement$/.test(bs.node.type) || inside(s.node, bs.test)) continue;
        if (s.type === 'RETURN') {
          if (h.a >= 0) continue;
          const f = fnName(fnOf(s.node));
          title = `${f ? `\`${f}()\`` : 'this function'} returned ${v}, because ${was(b)}`;
        } else {
          if (!inside(s.node, bs.node)) continue;
          // the assignment: the row itself, or the expression right of the sign
          let a = s.node;
          if (s.type !== 'DEF' && s.type !== 'SET') { while (a.parent && /^(Chain|Parenthesized|Await)Expression$/.test(a.parent.type)) a = a.parent; a = a.parent && a.parent.type === 'AssignmentExpression' && a.parent.right === a ? a.parent : null; }
          if (!a || a.type !== 'AssignmentExpression' || (a.operator !== '=' && s.type === 'BIN')) continue;
          title = `\`${brief(s, a.left, 30)}\` became ${v} here, because ${was(b)}`;
        }
        whole = bs.node;
      }
      told.add(h.site);
      const st = conditionSteps({ id: b.id, kind: 'if' })[0];
      st.kind = 'choice';
      st.title = title;
      const around = statement(whole);
      st.from = around.start; st.to = around.end;
      if (s.type === 'DEF' || (s.type !== 'JOIN' && s.type !== 'RETURN')) {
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
  function testText(r) { // a condition with its values put in
    const s = siteOf(r), t = r.a ? trail(r.a).row : null;
    if (!t || t.fixed || siteOf(t).file !== s.file || !inside(siteOf(t).node, s.test)) return show(r.a ? valueOf(r.a) : r.v);
    return sub(s, s.test, leaves(t, [], s.test));
  }

  function make(t, label) {
    const st = make0(t, label);
    if (st && !st.note) { const n = t.row && hint(t.row, st); if (n) st.note = n; }
    return st;
  }

  // Well-known traps, named when somebody has just stepped into one.
  function hint(r, st) {
    const s = siteOf(r), n = s.node, v = r.v;
    const num = x => typeof x === 'string' && x.trim() !== '' && Number.isFinite(+x);
    if (s.type === 'BIN' && /^\+=?$/.test(n.operator) && typeof v === 'string') {
      const a = valueOf(r.a), b = valueOf(r.b);
      if ((typeof a === 'number' && num(b)) || (num(a) && typeof b === 'number')) return `\`+\` joins texts: ${show(a)} + ${show(b)} is ${show(v)}, not ${+a + +b}.`;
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
      if (v === undefined && c === 'forEach') return '`forEach` never returns anything; `map` does.';
    }
    void st;
    return null;
  }

  function make0(t, label) {
    const r = t.row;
    if (!r) {
      const l = t.last;
      return l ? { kind: 'lost', id: l.id, title: 'Before that, this value was made too long ago; its history has been let go.', ...place(siteOf(l), siteOf(l).node), marks: [], hops: hopList(t.hops) } : null;
    }
    const s = siteOf(r), n = s.node;
    const st = { id: r.id, site: r.site, value: r.v, hops: hopList(t.hops), marks: [], next: null, label, when: r.fixed ? (t.last ? when(t.last) : null) : when(r) };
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
        if (r.fixed) return say('empty', `nothing was passed for \`${s.name || brief(s, n)}\``);
        if (r.b && siteOf(row(r.b) || r).type !== 'FN') {
          st.nav = true; st.next = { id: r.b, ast: null, v: valueOf(r.b) }; mark(n, 0, r.v);
          return say('made', `\`${s.name || brief(s, n)}\` was ${V}, one of the items of ${show(valueOf(r.b))}`);
        }
        return say('given', `\`${s.name || brief(s, n)}\` was ${V}, handed over by ${caller(r)}`);
      case 'FNEND': return say('empty', `${fnName(n) ? `\`${fnName(n)}()\`` : 'this function'} ended without returning anything`);
      case 'RETURN': return say('empty', `this \`return\` has no value`);
      case 'FN': return say('function', fnName(n) ? `the function \`${fnName(n)}\` is written here` : 'this function is written here');
      case 'CLASS': return say('function', n.id ? `the class \`${n.id.name}\` is written here` : 'this class is written here');
      case 'GLOBAL': return say('outside', `\`${s.name}\` belongs to JavaScript or the page, not to this program`);
      case 'FIELD': return say('empty', `the field \`${brief(s, n.key)}\` starts without a value`);
      case 'OBJ': case 'ARR': return say('object', into && !into.fn ? `\`${into.name}\` was made here: ${V}` : `${V} was made here`);
      case 'NEWRES': {
        const c = row(r.b);
        for (const l of leaves(r)) if (!l.literal) mark(l.ast, l.id, l.v);
        void c;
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
    if (run) return summed(st, r, s, n, run, say);
    if (s.type === 'NATIVE' || s.type === 'RES') return nativeCall(st, r, s, n, say, ls);
    const name = into ? into.name : null;
    const f = st.formula && st.formula !== V && !(s.type === 'TPL') ? `: ${st.formula}` : '';
    if (s.type === 'TPL') return say('made', name && !into.fn ? `\`${name}\` was put together here` : `this text was put together here`);
    return say('made', `${name ? `\`${name}\` ${into.fn ? 'gave' : 'became'} ${V}` : `\`${brief(s, exprOf(r))}\` came to ${V}`}${f}`);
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
    return hops.filter(h => !['JOIN', 'ITEM', 'CATCH'].includes(siteOf(h).type)).map(h => ({ id: h.id, type: siteOf(h).type, file: siteOf(h).file, line: lineOf(siteOf(h).file, siteOf(h).node.start), text: brief(siteOf(h), siteOf(h).node, 60) }));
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
    const name = st.into ? st.into.name : brief(s, n.left || n.argument);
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
      return say('count', `\`${name}\` was counted ${n.operator === '++' ? 'up' : 'down'} ${times(run.parts.length)} to ${show(r.v)}`);
    }
    const pieces = run.parts.slice(0, 400).map(p => ({ id: p[other], v: valueOf(p[other]), row: p.id })).reverse();
    st.pieces = pieces;
    st.count = run.parts.length;
    const nums = pieces.filter(p => typeof p.v === 'number');
    let next = null;
    if (nums.length === pieces.length) next = nums.reduce((a, b) => (Math.abs(b.v) > Math.abs(a.v) ? b : a));
    st.next = next ? { id: next.id, v: next.v, ast: run.side === 'a' ? n.right : n.left } : st.next;
    const b = row(run.base);
    const op = (n.operator || '+').replace('=', '');
    const list = pieces.length <= 6 ? pieces.map(p => show(p.v, 16)).join(` ${op} `) : `${pieces.slice(0, 3).map(p => show(p.v, 16)).join(` ${op} `)} ${op} … ${op} ${show(pieces[pieces.length - 1].v, 16)}`;
    st.formula = `${b ? show(b.v, 16) + ` ${op} ` : ''}${list}`;
    return say('sum', `\`${name}\` reached ${show(r.v)} in ${run.parts.length} steps: ${st.formula}`);
  }
  const times = n => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

  function nativeCall(st, r, s, n, say, ls) {
    const V = show(r.v);
    const f = brief(s, n.callee || n.tag || n, 40);
    const args = ls.filter(l => !l.literal);
    const name = st.into ? `\`${st.into.name}\` ${st.into.fn ? 'gave' : 'became'} ${V}` : `\`${brief(s, n)}\` gave ${V}`;
    if (!ls.length && !(n.arguments || []).length) { st.next = null; return say('outside', `${name}, from \`${f}()\``); }
    void args;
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
    const objId = r.b, o = objId ? valueOf(objId) : undefined;
    const objAst = isItem ? n.right : s.type === 'GET' ? n.object : null;
    let key;
    if (isItem) key = '';
    else if (s.type === 'TAKE') key = s.of !== undefined ? String(s.of).replace(/^"|"$/g, '') : '';
    else key = n.computed ? valueOf(r.c) : n.property.type === 'PrivateIdentifier' ? '#' + n.property.name : n.property.name;
    const objText = objAst ? `\`${brief(s, objAst, 40)}\`` : 'the object', objBare = objAst ? brief(s, objAst, 40) : 'it';
    if (objAst) mark(objAst, objId, o);
    if (s.type === 'GET' && n.computed) mark(n.property, r.c, key);
    st.next = objId ? { id: objId, ast: objAst, v: o } : null;
    const sh = isObj(o) ? shadows.get(o) : null;
    if (r.v === undefined && !isItem) {
      if (sh && sh.gone && sh.gone.has(key)) { st.next = { id: 0 }; const g = row(sh.gone.get(key)); if (g) Object.assign(st, { more: [{ text: `deleted on line ${lineOf(siteOf(g).file, siteOf(g).node.start)}`, id: g.id }] }); return say('missing', `${objText} no longer has \`${String(key)}\`: it was deleted`); }
      if (Array.isArray(o) || typeof o === 'string' || ArrayBuffer.isView(o)) {
        if (typeof key === 'number' || /^-?\d+$/.test(String(key))) {
          if (s.type === 'GET' && n.computed) st.next = pickKey(r, objId, objAst, o, n);
          const w = typeof o === 'string' ? 'characters' : 'elements';
          return say('missing', o.length ? `${objText} has no element ${String(key)}: it has ${o.length} ${w}, 0 to ${o.length - 1}` : `${objText} has no element ${String(key)}: it is empty`);
        }
        if (key !== key || key === undefined) { st.next = { id: r.c, ast: n.property, v: key }; return say('missing', `\`${objBare}[${show(key)}]\` is undefined, because the position is ${show(key)}`); }
        const near = closest(String(key), Object.getOwnPropertyNames(Object.getPrototypeOf(Object(o))));
        return say('missing', `${typeof o === 'string' ? 'a text' : 'an array'} has no \`${String(key)}\`${near ? `. Did you mean \`${near}\`?` : ''}`);
      }
      if (isObj(o)) {
        const has = keys(o);
        const near = closest(String(key), has);
        st.near = near;
        st.keys = has.slice(0, 12);
        const what = typeof o === 'function' ? 'function' : ctorName(o) && ctorName(o) !== 'Object' ? ctorName(o) : 'object';
        if (Object.prototype.hasOwnProperty.call(o, key)) return say('empty', `\`${objBare}.${String(key)}\` had no value`);
        const list = has.length ? `It has ${has.slice(0, 8).map(k => `\`${k}\``).join(', ')}${has.length > 8 ? ` and ${has.length - 8} more` : ''}.` : 'It is empty.';
        return say('missing', `this ${what} has no \`${String(key)}\`. ${list}${near ? ` Did you mean \`${near}\`?` : ''}`);
      }
    }
    if (typeof o === 'string') {
      const what = key === 'length' ? `the length of ${show(o, 24)} is ${show(r.v)}` : `${show(r.v)} is character ${String(key)} of ${show(o, 24)}`;
      return say('made', what);
    }
    if (key === 'length' && isObj(o)) {
      if (sh && sh.len) { const l = row(sh.len); if (l) st.more = [{ text: `last changed on line ${lineOf(siteOf(l).file, siteOf(l).node.start)}`, id: sh.len }]; }
      return say('made', `${objText} had ${show(r.v)} elements`);
    }
    st.nav = true;
    if (isItem) return say('made', `${show(r.v)} is one of the items of ${objText}`);
    if (s.type === 'TAKE') { mark(n, 0, r.v); return say('made', `${n.type === 'Identifier' ? `\`${n.name}\`` : 'this part'} was ${show(r.v)}`); }
    return say('made', `\`${objBare}${typeof key === 'string' && /^[\w$]+$/.test(key) ? '.' + key : `[${show(key)}]`}\` was ${show(r.v)}`);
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
    if (!out.length) { try { const p = Object.getPrototypeOf(o); if (p && p !== Object.prototype) for (const k of Object.getOwnPropertyNames(p)) if (k !== 'constructor') out.push(k); } catch { /* same */ } }
    return out;
  }

  function closest(k, names) {
    let best = null, bd = Infinity;
    for (const n of names) {
      if (n === k) continue;
      const d = n.toLowerCase() === k.toLowerCase() ? 0.5 : distance(k.toLowerCase(), n.toLowerCase());
      if (d < bd) { bd = d; best = n; }
    }
    return bd <= Math.max(1, Math.floor(k.length / 3)) ? best : null;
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
    const mine = sitesIn(file, n.start, n.end, s => RAN.has(s.type) && fnOf(s.node) === fnOf(n));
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

  /** Why has this line never run? A list of steps, or null if it has. */
  function whyNot(file, line) {
    let n = statementsOn(file, line)[0];
    if (!n) return undefined;
    if (ran(file, n)) return null;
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
        if (trace.hits[b] > 0) return testStory(b, p, n === p.alternate, line, one);
      }
      if (/^(For|While|DoWhile)/.test(p.type) && n === p.body) {
        const b = sitesIn(file, p.start, p.end, s => (s.type === 'LOOP' || s.type === 'EACH') && s.node === p)[0];
        if (trace.hits[b] > 0 && sites[b].type === 'LOOP') return testStory(b, p, false, line, one);
        if (p.right && ran(file, p.parent.type === 'Program' ? p : p)) return [one(p.right, `line ${line} never ran: there was nothing in \`${brief({ file }, p.right)}\` to go through`)];
      }
      if (p.type === 'CatchClause') return [one(p, `line ${line} never ran: nothing went wrong in the \`try\``)];
      if (p.type === 'SwitchStatement') break;
      if (/Function/.test(p.type)) {
        if (!rt.entered[p.fsid]) return [one(p, `line ${line} never ran: ${fnName(p) ? `${fnName(p)}()` : 'this function'} was never called`)];
        break;
      }
      n = p;
    }
    return [one(statementsOn(file, line)[0], `line ${line} never ran`)];
  }
  function because(site) {
    const [id] = trace.last(s => s === site, 1);
    const r = id ? row(id) : null;
    const f = r ? frames(r.k, 1)[0] : null;
    return f && f.kind === 'if' ? conditionSteps(f) : [];
  }
  function testStory(site, p, wantFalse, line, one) {
    const all = trace.last(s => s === site, 1000);
    const times_ = trace.hits[site];
    const test = sites[site].test;
    const last = row(all[0]);
    const st = one(test, `line ${line} never ran: \`${brief(sites[site], test)}\` was ${wantFalse ? 'true' : 'false'} ${times_ === 1 ? 'the one time' : `all ${times_} times`} it was tested`);
    const c = testMarks(last);
    st.marks = c.marks;
    st.next = c.next;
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
  function conditionSteps(f) {
    const r = row(f.id), s = siteOf(r);
    const c = testMarks(r);
    const what = f.kind === 'switch' ? `\`${brief(s, s.test)}\` was ${show(r.v)}` : `\`${brief(s, s.test)}\` was ${r.v ? 'true' : 'false'}`;
    return [{ kind: 'condition', id: r.id, title: what, hops: [], marks: c.marks, next: c.next, when: when(r), ...place(s, s.test) }];
  }

  // ---- errors ------------------------------------------------------------------------------------------------------

  /** The story of an error: what was thrown, and the history of the value that caused it. */
  function errorStory(id, opts = {}) {
    const f = faults.get(id);
    const r = row(id);
    if (!f || !r) {
      const steps = story(id, opts);
      return steps;
    }
    const s = sites[f.what === 'native' ? f.s : f.s], n = s.node;
    const st = { id, site: f.s, value: r.v, hops: [], marks: [], when: when(r), kind: 'error', error: true };
    let ast = n, objAst = null, title;
    if (f.what === 'get' || f.what === 'set') {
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
        if (g && g.b) { const o = valueOf(g.b); st.marks.push({ start: objAst.object.start, end: objAst.object.end, ast: objAst.object, id: g.b, v: o, text: show(o, 24) }); st.marks.shift(); if (!isObj(o)) title = `\`${brief(s, objAst.object)}\` was ${show(o)}, ${/^[aeiou]/.test(typeof o) ? 'an' : 'a'} ${typeof o}, which has no \`${brief({ file: s.file }, objAst.property)}()\``; }
      }
    } else {
      title = `\`${brief(s, n.callee || n)}\` threw the error`;
      const args = n.arguments || [];
      args.forEach((a, i) => { const q = r.x[i + 1]; if (q && a.type !== 'SpreadElement') st.marks.push({ start: a.start, end: a.end, ast: a, id: q, v: valueOf(q), text: show(valueOf(q), 24), odd: oddness(valueOf(q)) > 0, literal: q < 0 }); });
      const e = r.v;
      if (e && e.code === 'ERR_ASSERTION' && isObj(e.actual) && isObj(e.expected)) {
        const d = firstDifference(e.actual, e.expected);
        if (d && d.id) { title = `\`${brief(s, n.callee || n)}\` found a difference at ${d.path}: ${show(d.a)} instead of ${show(d.b)}`; f.id = d.id; }
      }
      const m = st.marks.find(x => x.odd) || st.marks.find(x => !x.literal);
      f.id = f.id || (m ? m.id : 0);
      objAst = m ? m.ast : null;
    }
    Object.assign(st, place(s, ast), { title });
    const rest = f.id ? story(f.id, opts) : [];
    st.followed = f.id;
    return [st, ...rest];
  }

  // Where do two structures part, and which row put the first one's value there?
  function firstDifference(a, b, path = '', depth = 0) {
    if (depth > 8) return null;
    const ks = [...new Set([...Object.keys(a), ...Object.keys(b)])];
    for (const k of ks) {
      const x = a[k], y = b[k];
      if (Object.is(x, y)) continue;
      const p = Array.isArray(a) ? `${path}[${k}]` : `${path}.${k}`;
      if (isObj(x) && isObj(y)) { const d = firstDifference(x, y, p, depth + 1); if (d) return d; continue; }
      return { path: `\`${p}\``, a: x, b: y, id: rt.lookup(a, Array.isArray(a) ? +k : k, x) || (shadows.get(a) || {}).origin || 0 };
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
        if (t === 'CALL' || t === 'NEW' || t === 'TPL' || t === 'NATIVE' || t === 'SUPER' || ((t === 'RES' || t === 'NEWRES') && b <= 0)) {
          if (ch) { const X = ch.X, n = X[c]; for (let i = c + 1; i <= c + n && !m; i++) m = hot(X[i]); }
        } else if (c > 0 || c < 0) m = hot(c);
      }
      if (m) marks[id] = 1;
    });
    return marks;
  }

  return { valuesAt, whyNot, conditionSteps, statementsOn, ran, walkAst, make, place, row, inputs, trail, leaves, story, errorStory, slice, influence, frames, when, statement, lineOf, brief, fnOf, fnName, siteOf, suspect, oddness, closest, quote };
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
