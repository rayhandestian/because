// How a story looks on a page: sentences on a line of chalk, each with its piece of code and the values under it.

const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
export const ticks = s => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');
const ENDS = new Set(['literal', 'object', 'outside', 'empty', 'function', 'lost']);

const linesOf = new Map();
export function layout(text) {
  let l = linesOf.get(text);
  if (l) return l;
  const starts = [0];
  for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) starts.push(i + 1);
  l = {
    starts,
    lineOf(pos) { let lo = 0, hi = starts.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (starts[m] <= pos) lo = m; else hi = m - 1; } return lo; },
    lineText: n => text.slice(starts[n], n + 1 < starts.length ? starts[n + 1] - 1 : text.length),
  };
  if (linesOf.size > 60) linesOf.clear();
  linesOf.set(text, l);
  return l;
}

/**
 * One step as a list item.
 * @param story all steps, @param i which one
 * @param o { doc, source(file) -> text, columns, follow(i, id), enter(step, element), leave(), names: show file names }
 */
export function stepView(story, i, o) {
  const s = story[i], prev = story[i - 1], doc = o.doc;
  const el = (tag, cls, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const li = el('li', `stepx${ENDS.has(s.kind) && i === story.length - 1 ? ' end' : ''}${/^(missing|error|not|omitted)$/.test(s.kind) ? ' wrong' : ''}`);
  const h = el('h3'); h.innerHTML = ticks(s.title); li.append(h);
  if (s.file !== null) {
    li.append(el('p', 'where', `${o.names ? s.name.split('/').pop() + ', ' : ''}line ${s.line}${s.when ? ', ' + s.when : ''}`));
    const again = prev && prev.from === s.from && prev.to === s.to && prev.file === s.file && s.marks.every(m => m.literal || prev.marks.some(q => q.start === m.start));
    if (!again) li.append(excerpt(s, i, o, el));
    if (o.enter) { li.addEventListener('pointerenter', () => o.enter(s, li)); li.addEventListener('pointerleave', () => o.leave()); }
  }
  if (s.way && s.way.length) {
    const p = el('p', 'way', 'by way of ');
    s.way.forEach((w, k) => { if (k) p.append(', '); const c = el('code', '', w.text); c.title = `line ${w.line}`; p.append(c); });
    li.append(p);
  }
  if (s.pieces && s.pieces.length > 1) {
    const p = el('div', 'pieces');
    p.append(...s.pieces.map(q => { const b = el('button', '', q.text); b.type = 'button'; b.onclick = () => o.follow(i, q.id); return b; }));
    li.append(p);
  }
  if (s.note) { const n = el('p', 'note'); n.innerHTML = ticks(s.note); li.append(n); }
  if (s.more) for (const m of s.more) li.append(el('p', 'where', m.text));
  return li;
}

// A line of code with the values it worked with written underneath.
function excerpt(s, i, o, el) {
  const { starts, lineOf, lineText } = layout(o.source(s.file));
  const marks = s.marks.filter(m => !m.literal || s.marks.length === 1);
  const list = marks.length ? marks : [{ start: s.start, end: s.end, text: '', none: true }];
  const rows = [...new Set([lineOf(s.start), ...list.map(m => lineOf(m.start))])].sort((a, b) => a - b).slice(0, 4);
  const box = el('div', 'ex');
  const cut = Math.min(...rows.map(l => /^\s*/.exec(lineText(l))[0].length));
  const wide = Math.max(28, o.columns());
  for (const l of rows) {
    const raw = lineText(l);
    const here = list.filter(m => lineOf(m.start) === l).map(m => ({ ...m, a: m.start - starts[l], b: Math.min(raw.length, Math.max(m.start - starts[l] + 1, m.end - starts[l])) })).sort((p, q) => p.a - q.a || q.b - p.b);
    let from = cut;
    const first = here.length ? here[0].a : cut, lastEnd = here.length ? Math.max(...here.map(m => Math.max(m.a + m.text.length, Math.min(m.b, m.a + 30)))) : raw.length;
    if (raw.length - cut > wide) {
      from = Math.max(cut, Math.min(first - 10, raw.length - wide));
      if (lastEnd > from + wide) from = Math.max(cut, Math.min(first - 2, lastEnd - wide));
    }
    let shown = raw.slice(from, from + wide);
    if (from > cut) shown = '…' + shown.slice(1);
    if (from + wide < raw.length) shown = shown.slice(0, -1) + '…';
    const line = el('div', 'src');
    // the innermost marks get the underline; an outer one keeps its value
    const under = new Array(shown.length).fill(null);
    for (const m of here) for (let c = m.a; c < m.b; c++) if (c - from >= 0 && c - from < shown.length) under[c - from] = m;
    let c = 0;
    while (c < shown.length) { let e = c; while (e < shown.length && under[e] === under[c]) e++; const t = shown.slice(c, e); if (under[c]) { const u = el('u', '', t); u.className = under[c].odd ? 'odd' : under[c].none ? 'plain' : ''; line.append(u); } else line.append(t); c = e; }
    box.append(line);
    let left = here.filter(m => m.text);
    while (left.length) {
      const row = [], rest = [];
      for (let j = left.length - 1; j >= 0; j--) { const m = left[j]; const nx = row.length ? row[0].a : Infinity; const len = m.text.length + (m.color ? 2 : 0); if (m.a + len + 1 < nx || !row.length) row.unshift(m); else rest.unshift(m); }
      const v = el('div', 'vals');
      for (const m of row) {
        const b = el('button'); b.type = 'button';
        const col = Math.max(0, Math.min(m.a - from, wide - m.text.length));
        b.style.left = `${col}ch`;
        if (m.color) { const sw = el('i'); sw.style.background = m.color; b.append(sw); }
        b.append(m.text);
        b.className = `${m.odd ? 'odd ' : ''}${s.followed === m.id && m.id ? 'on' : ''}`;
        if (m.id) { b.title = 'Where did this come from?'; b.onclick = () => o.follow(i, m.id); } else b.disabled = true;
        v.append(b);
      }
      box.append(v);
      left = rest;
    }
  }
  return box;
}
