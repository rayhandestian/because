// A story as text for a terminal: each step is a sentence, a place, and the line of code with its values underneath.

export function tell(steps, { color = false, name = f => f.name, indent = '  ', lines: maxLines = 4 } = {}) {
  const c = color ? { dim: s => `\x1b[2m${s}\x1b[22m`, bold: s => `\x1b[1m${s}\x1b[22m`, odd: s => `\x1b[31m${s}\x1b[39m`, val: s => `\x1b[36m${s}\x1b[39m` } : { dim: s => s, bold: s => s, odd: s => s, val: s => s };
  const out = [];
  let prev = null;
  for (const st of steps) {
    const title = sentence(st);
    out.push(...wrap(title, 96).map(l => indent + c.bold(l)));
    if (st.file) {
      const again = prev && prev.file === st.file && prev.from === st.from && prev.to === st.to && st.marks.every(m => prev.marks.some(p => p.start === m.start) || !m.odd);
      out.push(indent + c.dim(`${name(st.file)}:${st.line}${whenText(st, prev)}`));
      if (!again) for (const l of excerpt(st, c, maxLines)) out.push(indent + '  ' + l);
      const via = way(st, prev, again);
      if (via.length) out.push(...wrap(`by way of ${via.map(h => `${name(h.file)}:${h.line} \`${h.text}\``).join(', ')}`, 96).map(l => indent + '  ' + c.dim(l)));
      if (st.note) out.push(...wrap(st.note, 92).map((l, i) => indent + '  ' + (i ? '   ' : '→  ') + l));
      if (st.more) for (const m of st.more) out.push(indent + c.dim(`(${m.text})`));
    }
    out.push('');
    prev = st;
  }
  while (out[out.length - 1] === '') out.pop();
  return out.join('\n');
}

// The places a value passed through on its way here, leaving out lines that are shown anyway.
export function way(st, prev, again) {
  const hops = (st.hops || []).filter(h => !(h.file === st.file && h.line === st.line && !again) && !(prev && prev.file === h.file && prev.line === h.line));
  return hops.length > 4 ? [...hops.slice(0, 2), ...hops.slice(-2)] : hops;
}
export function sentence(st) {
  return st.title.replace(/^(this|the|it|an|a|line|nothing|these|there)\b/, w => w[0].toUpperCase() + w.slice(1));
}
export function whenText(st, prev) {
  if (!st.when) return '';
  const { fn, rounds } = st.when;
  const bits = [];
  if (fn) bits.push(`in ${/^new /.test(fn) ? fn : fn + '()'}`);
  if (rounds.length) bits.push(`round ${rounds[0].round} of the loop on line ${rounds[0].line}`);
  void prev;
  return bits.length ? ', ' + bits.join(', ') : '';
}

function excerpt(st, c, maxLines) {
  const { file } = st, src = file.src;
  const marks = st.marks.length ? st.marks.filter(m => !m.literal || st.marks.length === 1).slice() : [{ start: st.start, end: st.end, text: '' }];
  if (!marks.length) marks.push({ start: st.start, end: st.end, text: '' });
  const starts = file.lines;
  const lineAt = pos => { let lo = 0, hi = starts.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (starts[m] <= pos) lo = m; else hi = m - 1; } return lo; };
  const need = new Set([lineAt(st.start)]);
  for (const m of marks) need.add(lineAt(m.start));
  const rows = [...need].sort((a, b) => a - b).slice(0, maxLines);
  const w = String(rows[rows.length - 1] + 1).length;
  const lineText = i => src.slice(starts[i], i + 1 < starts.length ? starts[i + 1] : src.length).replace(/[\r\n]+$/, '');
  const cut = Math.min(...rows.map(i => /^\s*/.exec(lineText(i))[0].replace(/\t/g, '  ').length));
  const out = [];
  let last = null;
  for (const i of rows) {
    if (last !== null && i > last + 1) out.push(c.dim(`${' '.repeat(w)} ┆`));
    last = i;
    const raw = lineText(i);
    // tabs would move everything that is written underneath
    const col = pos => raw.slice(0, pos - starts[i]).replace(/\t/g, '  ').length - cut;
    let text = raw.replace(/\t/g, '  ').slice(cut);
    const here = marks.filter(m => lineAt(m.start) === i).map(m => ({ ...m, a: col(m.start), b: Math.max(col(m.start) + 1, lineAt(m.end) === i ? col(m.end) : text.length) })).sort((p, q) => p.a - q.a || q.b - p.b);
    let shift = 0;
    if (text.length > 110) { // long lines: keep the part with the marks
      const first = here.length ? here[0].a : 0;
      if (first > 60) { shift = first - 20; text = '…' + text.slice(shift + 1); }
      if (text.length > 110) text = text.slice(0, 109) + '…';
    }
    out.push(`${c.dim(String(i + 1).padStart(w) + ' │')} ${text}`);
    const pad = `${' '.repeat(w)} ${c.dim('│')} `;
    const tops = here.filter((m, j) => !here.some((q, z) => z !== j && q.a <= m.a && q.b >= m.b && (q.b - q.a) > (m.b - m.a)) || m.odd);
    if (!tops.length) continue;
    let line = '', at = 0;
    for (const m of tops) {
      const a = m.a - shift, b = Math.min(m.b - shift, text.length);
      if (a < at || a >= text.length) continue;
      line += ' '.repeat(a - at) + (m.odd ? c.odd : c.val)('─'.repeat(Math.max(1, b - a)));
      at = Math.max(a + 1, b);
    }
    out.push(pad + line);
    // values: as many on one row as fit, the rest below with a stalk
    let left = tops.filter(m => m.text !== '' && m.a - shift < text.length);
    while (left.length) {
      const row = [];
      const rest = [];
      for (let j = left.length - 1; j >= 0; j--) {
        const m = left[j];
        const next = row.length ? row[0].a : Infinity;
        if (m.a + m.text.length + 1 < next || !row.length) row.unshift(m); else { rest.unshift(m); row.unshift({ a: m.a, text: '│', stalk: true }); }
      }
      let l = '', p = 0;
      for (const m of row) { const a = m.a - shift; if (a < p) continue; l += ' '.repeat(a - p) + (m.stalk ? c.dim(m.text) : (m.odd ? c.odd : c.val)(m.text)); p = a + m.text.length; }
      out.push(pad + l);
      left = rest;
    }
  }
  return out;
}

function wrap(text, width) {
  const out = [];
  let line = '';
  for (const w of text.split(' ')) { if (line && line.length + w.length + 1 > width) { out.push(line); line = w; } else line = line ? line + ' ' + w : w; }
  out.push(line);
  return out;
}
