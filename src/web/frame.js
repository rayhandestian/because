// The lens: watches the pointer, works out what is under it, paints the highlights and collects the answers. It tells
// whoever is interested through `up`. In the playground that is the page around the frame, by message; the frame has no
// other access to that page (it is sandboxed), so a program that somebody shares can do no harm.

import { boot } from './host.js';

export function lens(win, up) {
  const doc = win.document;
  let h = null, mode = 'ask', foreign = () => false, moment = null, picked = null, held = false, hovering = false, lastKey = '';
  const real = { raf: win.requestAnimationFrame.bind(win), timeout: win.setTimeout.bind(win), clear: win.clearTimeout.bind(win), now: win.performance.now.bind(win.performance) };

  // ---- overlay -----------------------------------------------------------------------------------------------------

  const over = doc.createElement('canvas');
  over.setAttribute('data-because', '');
  over.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;z-index:2147483646;margin:0;padding:0;border:0;background:none';
  const octx = over.getContext('2d');
  const box = doc.createElement('div');
  box.setAttribute('data-because', '');
  box.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483646;display:none;border:2px solid #ffd75e;border-radius:3px;box-sizing:border-box;margin:0;padding:0;background:none';
  const wipe = () => { over.style.display = 'none'; box.style.display = 'none'; doc.querySelectorAll('.because-lit').forEach(e => e.classList.remove('because-lit')); };
  function cover(cv) { // lay the overlay over a canvas of the program
    const r = cv.getBoundingClientRect();
    if (!over.isConnected) doc.documentElement.append(over, box);
    if (over.width !== cv.width || over.height !== cv.height) { over.width = cv.width; over.height = cv.height; } else octx.clearRect(0, 0, over.width, over.height);
    Object.assign(over.style, { display: 'block', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    return r;
  }
  function showLayer(cv, l) {
    const r = cover(cv);
    if (l.op.f === 'fillRect' && l.op.args[2] * l.op.args[3] >= cv.width * cv.height * 0.95) return; // the background
    const k = cv.width / Math.max(1, r.width);
    h.canvas.outline(octx, l.op, l.s, '#12302b', 4 * k);
    h.canvas.outline(octx, l.op, l.s, '#ffd75e', 2.5 * k);
  }
  function showReach(re) {
    const byCanvas = new Map();
    for (const l of re.layers) { if (!byCanvas.has(l.canvas)) byCanvas.set(l.canvas, []); byCanvas.get(l.canvas).push(l); }
    const cv = [...byCanvas.keys()][0] || (h.canvas && [...h.canvas.logs.keys()][0]);
    if (cv) {
      cover(cv);
      octx.globalCompositeOperation = 'source-over';
      octx.fillStyle = 'rgba(14, 34, 30, 0.78)';
      octx.fillRect(0, 0, over.width, over.height);
      // cut the shapes that were influenced out of the veil
      const cut = doc.createElement('canvas'); cut.width = over.width; cut.height = over.height;
      const c = cut.getContext('2d');
      const big = l => l.op.f === 'fillRect' && l.op.args[2] * l.op.args[3] >= over.width * over.height * 0.95;
      const ls = byCanvas.get(cv) || [];
      const list = ls.some(l => !big(l)) ? ls.filter(l => !big(l)) : ls;
      for (const l of list.slice(-1500)) h.canvas.silhouette(c, l.op, l.s, '#fff');
      octx.globalCompositeOperation = 'destination-out';
      octx.drawImage(cut, 0, 0);
      octx.globalCompositeOperation = 'source-over';
    }
    for (const i of re.prints) { const e = lines[i]; if (e) e.classList.add('because-lit'); }
  }

  // ---- the console of the program ----------------------------------------------------------------------------------

  let out = null;
  const lines = [];
  function print(p) {
    if (!out) { out = doc.createElement('div'); out.className = 'because-console'; doc.body.append(out); }
    const e = doc.createElement('div');
    e.className = `because-line ${p.level}`;
    p.parts.forEach((x, i) => { const s = doc.createElement('span'); s.textContent = x.text; s.dataset.part = i; if (/^(NaN|undefined|null|Infinity|-Infinity)$/.test(x.text)) s.className = 'odd'; if (x.v) s.classList.add(x.v); e.append(s); });
    e.dataset.print = h.prints.indexOf(p);
    lines[h.prints.indexOf(p)] = e;
    out.append(e);
    if (out.children.length > 400) out.firstChild.remove();
    out.scrollTop = out.scrollHeight;
  }
  function printError(rec) {
    if (!out) { out = doc.createElement('div'); out.className = 'because-console'; doc.body.append(out); }
    const e = doc.createElement('div');
    e.className = 'because-line crash';
    e.textContent = rec.message;
    e.dataset.error = h.errors.indexOf(rec);
    out.append(e);
    out.scrollTop = out.scrollHeight;
  }

  // ---- what is under the pointer? ----------------------------------------------------------------------------------

  function under(x, y) {
    const e = doc.elementFromPoint(x, y);
    if (!e || (e.closest && e.closest('[data-because]'))) return null;
    const line = e.closest && e.closest('.because-line');
    if (line) {
      if (line.dataset.error !== undefined) { const rec = h.errors[+line.dataset.error]; return { kind: 'error', key: `e${line.dataset.error}`, id: rec.id, el: line }; }
      const p = h.prints[+line.dataset.print], span = e.dataset.part !== undefined ? e : line.lastChild;
      if (!p || !span) return null;
      let part = p.parts[+span.dataset.part], at;
      if (part && part.chars) { const k = caret(x, y, span); at = k === null ? 0 : Math.min(k, part.text.length - 1); }
      if (part && !part.id) part = p.parts.find(q => q.id);
      return part && part.id ? { kind: 'print', key: `p${line.dataset.print}:${span.dataset.part}:${at}`, print: p, part, at, el: span } : null;
    }
    if (h.canvas && e.nodeName === 'CANVAS' && h.canvas.logs.has(e)) {
      const r = e.getBoundingClientRect();
      const px = ((x - r.left - e.clientLeft) * e.width) / e.clientWidth, py = ((y - r.top - e.clientTop) * e.height) / e.clientHeight;
      const layers = h.layersAt(e, px, py, moment && moment.canvas === e ? moment : null);
      const l = layers[0];
      if (!l || l.erased) return null;
      return { kind: 'canvas', key: `c${l.op.id}:${l.char ?? ''}:${l.through ? l.through[0]?.op.id : ''}`, layer: l, canvas: e, el: e };
    }
    // a page: the text under the pointer, or the element
    const t = textAt(x, y, e);
    if (t) {
      const s = h.dom.textSource(t.node, t.at);
      if (s && s.id) return { kind: 'text', key: `t${s.id}:${s.at}`, source: s, node: t.node, at: t.at, el: e };
    }
    if (e === doc.body || e === doc.documentElement) return null;
    // beside the text, in a box that holds nothing else: the text is what people mean
    const only = !e.children.length && [...e.childNodes].filter(n => n.nodeType === 3 && n.data.trim());
    if (only && only.length === 1) {
      const s = h.dom.textSource(only[0]);
      if (s && s.id) return { kind: 'text', key: `t${s.id}:${s.at}`, source: s, node: only[0], el: e };
    }
    return { kind: 'element', key: `x${pathOf(e)}`, el: e };
  }
  const pathOf = e => { let p = ''; for (let q = e; q && q.parentNode; q = q.parentNode) p += [...q.parentNode.children].indexOf(q) + '.'; return p; };
  function caret(x, y, span) {
    const t = textAt(x, y, span);
    return t && span.contains(t.node) ? t.at : null;
  }
  function textAt(x, y, e) {
    let node, at;
    if (doc.caretPositionFromPoint) { const c = doc.caretPositionFromPoint(x, y); if (c) { node = c.offsetNode; at = c.offset; } } else if (doc.caretRangeFromPoint) { const c = doc.caretRangeFromPoint(x, y); if (c) { node = c.startContainer; at = c.startOffset; } }
    if (!node || node.nodeType !== 3 || !e.contains(node)) return null;
    // the caret goes to the nearest gap; we want the letter that is really under the pointer
    const r = doc.createRange();
    for (const k of [at, at - 1]) {
      if (k < 0 || k >= node.data.length) continue;
      r.setStart(node, k); r.setEnd(node, k + 1);
      for (const b of r.getClientRects()) if (x >= b.left - 1 && x <= b.right + 1 && y >= b.top - 2 && y <= b.bottom + 2) return { node, at: k };
    }
    return null;
  }

  function lightOf(t) {
    switch (t.kind) {
      case 'canvas': return h.lightLayer(t.layer);
      case 'print': { const o = t.at !== undefined ? h.charAt(t.part.id, t.at) : { id: t.part.id }; return h.light([t.print.row, { id: o.id, w: 0.99 }, { id: t.part.id, w: 0.95 }]); }
      case 'error': return h.light([t.id]);
      case 'text': { const o = h.charAt(t.source.id, t.source.at); return h.light([t.source.put, { id: o.id, w: 0.99 }, { id: t.source.id, w: 0.95 }]); }
      case 'element': { const p = h.dom.placed(t.el); return h.light([...(p ? [p.id] : []), ...h.dom.about(t.el).map(a => ({ id: a.id, w: 0.95 }))]); }
    }
    return [];
  }
  function labelOf(t) {
    switch (t.kind) {
      case 'canvas': { const l = t.layer.through && t.layer.through[0] ? t.layer.through[0] : t.layer; return { call: l.op.f, color: l.color ? `rgb(${l.color.join(',')})` : null, text: l.text }; }
      case 'print': return { call: 'printed' };
      case 'error': return { call: 'error' };
      default: return { call: `<${t.el.nodeName.toLowerCase()}>` };
    }
  }
  let edge = null; // where a line to this thing should end, so that it does not run across the text
  function showTarget(t) {
    wipe(); edge = null;
    if (t.kind === 'canvas') showLayer(t.canvas, t.layer);
    else {
      if (!box.isConnected) doc.documentElement.append(over, box);
      const r = t.kind === 'text' ? (() => { const g = doc.createRange(); g.selectNodeContents(t.node); return g.getBoundingClientRect(); })() : t.el.getBoundingClientRect();
      Object.assign(box.style, { display: 'block', left: `${r.left - 3}px`, top: `${r.top - 2}px`, width: `${r.width + 6}px`, height: `${r.height + 4}px` });
      edge = { x: Math.max(3, r.left - 3), y: Math.max(3, r.top) + r.height / 2 };
    }
  }

  function questionsFor(t) {
    if (t.kind === 'canvas') { const a = h.aboutLayer(t.layer); picked = { t, about: a }; return a.questions.map(q => ({ key: q.key, q: q.q })); }
    picked = { t };
    if (t.kind === 'print') return [{ key: 'value', q: 'Why did it print this?' }, { key: 'reason', q: 'Why did it print at all?' }];
    if (t.kind === 'error') return [{ key: 'value', q: 'Why did this go wrong?' }];
    const out = [];
    if (t.kind === 'text') out.push({ key: 'value', q: 'Why does it say this?' });
    const el = t.el;
    const ab = [];
    for (let q = el, d = 0; q && q !== doc.body && d < 3; q = q.parentElement, d++) for (const a of h.dom.about(q)) if (!ab.some(b => b.q === a.q)) ab.push(a);
    picked.style = ab.slice(0, 5);
    ab.slice(0, 5).forEach((a, i) => out.push({ key: `s${i}`, q: a.q }));
    picked.placed = h.dom.placed(el);
    if (picked.placed) out.push({ key: 'reason', q: 'Why is it there at all?' });
    return out;
  }
  function answer(key) {
    const { t, about } = picked;
    if (t.kind === 'canvas') return h.answer(about, key);
    if (t.kind === 'error') return h.errorStory(t.id);
    if (t.kind === 'print') {
      if (key === 'reason') { const r = h.why.row(t.print.row); return [...h.callStep(t.print.row, 'it was printed here'), ...h.reasons(r.k)]; }
      return [...h.callStep(t.print.row, 'it was printed here'), ...h.story(t.part.id, { at: t.at })];
    }
    if (key === 'value') return [...put(t.source.put, 'it was put on the page here'), ...h.story(t.source.id, { at: t.source.at })];
    if (key === 'reason') { const r = h.why.row(picked.placed.id); return [...put(picked.placed.id, 'it was put on the page here'), ...h.reasons(r.k)]; }
    const a = picked.style[+key.slice(1)];
    return a ? [...put(a.id, 'it was set here'), ...h.story(a.id)] : [];
  }
  const put = (id, title) => { const r = h.why.row(id); if (!r) return []; const s = h.why.siteOf(r); if (s.file.lib) return h.plain([h.libStep(s, title)]); return s.type === 'RES' ? h.callStep(id, title) : h.plain([{ kind: 'set', id, title, hops: [], marks: [], when: h.why.when(r), ...h.why.place(s, s.node) }]); };

  // ---- pointer -----------------------------------------------------------------------------------------------------

  let waiting = null;
  function onMove(e) {
    if (mode !== 'ask' || !h || foreign(e)) return;
    if (!hovering) { hovering = true; if (h.clock.playing) { held = true; h.clock.pause(); up({ ev: 'held', on: true }); } }
    const x = e.clientX, y = e.clientY;
    if (waiting) { waiting = { x, y }; return; }
    waiting = { x, y };
    real.raf(() => { const w = waiting; waiting = null; if (hovering) look(w.x, w.y); });
  }
  function look(x, y) {
    const t = under(x, y);
    if (!t) { if (lastKey !== '') { lastKey = ''; wipe(); up({ ev: 'hover', x, y, light: null }); } return; }
    if (t.key === lastKey) { up({ ev: 'move', x, y }); return; }
    lastKey = t.key;
    showTarget(t);
    up({ ev: 'hover', x, y, edge, light: lightOf(t), label: labelOf(t) });
  }
  function onLeave() {
    if (!hovering) return;
    hovering = false; lastKey = '';
    if (mode !== 'ask') return;
    if (!picked) wipe(); else showTarget(picked.t);
    if (held && !picked) { held = false; h.clock.play(); }
    up({ ev: 'leave', playing: h.clock.playing });
  }
  function onPick(e) {
    if (mode !== 'ask' || !h || !e.isTrusted || foreign(e)) return; // a program may click on its own buttons
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.type !== 'pointerdown') return;
    if (h.clock.playing) h.clock.pause();
    const t = under(e.clientX, e.clientY);
    if (!t) { drop(e.target && e.target.nodeName ? e.target.nodeName.toLowerCase() : ''); return; }
    lastKey = t.key;
    showTarget(t);
    const questions = questionsFor(t);
    // the text itself, or the first question there is
    const first = questions[0];
    up({ ev: 'pick', x: e.clientX, y: e.clientY, edge, label: labelOf(t), light: lightOf(t), questions, key: first && first.key, steps: first ? answer(first.key) : [] });
  }
  function drop(on) { picked = null; wipe(); up({ ev: 'drop', on: typeof on === 'string' ? on : '' }); }
  win.addEventListener('pointermove', onMove, true);
  doc.documentElement.addEventListener('pointerleave', onLeave, true);
  win.addEventListener('blur', () => { if (hovering) onLeave(); });
  for (const t of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'touchstart', 'touchend']) win.addEventListener(t, onPick, { capture: true, passive: false });
  for (const t of ['mousemove', 'mouseover', 'mouseenter', 'mouseout']) win.addEventListener(t, e => { if (mode === 'ask' && h && e.isTrusted && !foreign(e)) e.stopImmediatePropagation(); }, true);
  win.addEventListener('keydown', e => { if (e.key === 'Escape') up({ ev: 'escape' }); }, true);

  // ---- going back in time ------------------------------------------------------------------------------------------

  function mainLog() { if (!h || !h.canvas) return null; let best = null; for (const l of h.canvas.logs.values()) if (l.canvas.isConnected && (!best || l.total > best.total)) best = l; return best; }
  let momentsOf = null;
  function moments() {
    const l = mainLog();
    if (!l) return { n: 0 };
    const list = [];
    for (const seg of l.segs) seg.ticks.forEach((t, i) => { const n = i + 1 < seg.ticks.length ? seg.ticks[i + 1].at : seg.ops.length; if (n > 0) list.push({ canvas: l.canvas, log: l, seg, n }); });
    let how = 'pictures';
    if (list.length <= 2 && l.seg.ops.length > 3) { // a still picture: how it was painted
      list.length = 0; how = 'strokes';
      const seg = l.seg, st = h.canvas.states(seg);
      const at = []; for (let i = 0; i < seg.ops.length; i++) if (st[i]) at.push(i + 1);
      const step = Math.max(1, Math.floor(at.length / 600));
      for (let i = 0; i < at.length; i += step) list.push({ canvas: l.canvas, log: l, seg, n: at[i] });
      list.push({ canvas: l.canvas, log: l, seg, n: seg.ops.length });
    }
    momentsOf = list;
    return { n: list.length, how };
  }
  function seek(i) {
    if (i === null || !momentsOf || i >= momentsOf.length - 1) { // back to the present
      if (moment) { paintMoment(momentsOf[momentsOf.length - 1]); moment = null; }
      return;
    }
    moment = momentsOf[Math.max(0, i)];
    picked = null; lastKey = ''; wipe();
    paintMoment(moment);
  }
  function paintMoment(m) {
    const c = m.log.ctx;
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.shadowBlur = 0; c.clearRect(0, 0, m.canvas.width, m.canvas.height);
    c.restore();
    h.canvas.paint(c, m.seg, m.n);
  }

  // ---- calls from outside ------------------------------------------------------------------------------------------

  let base = doc.baseURI;
  const api = {
    async start({ code, kind = 'js', name = 'program.js', size = [640, 420], frames = 0, base: b }) {
      if (b) base = b;
      h = boot(win, { onPrint: print, onError: rec => { if (rec.syntax) return; printError(rec); up({ ev: 'crash', message: rec.message, index: h.errors.indexOf(rec) }); } });
      let ok = true, bad = null;
      const report = r => { ok = false; bad = { message: r.message, line: r.line, pos: r.pos }; };
      if (kind === 'html') await page(code, name, report);
      else {
        if (/\bcanvas\b|getContext/i.test(code) && !/createElement\(\s*['"]canvas/.test(code)) { const c = doc.createElement('canvas'); c.width = size[0]; c.height = size[1]; doc.body.append(c); }
        exec(code, { name }, report);
      }
      if (frames) h.clock.skip(frames);
      new win.ResizeObserver(() => up({ ev: 'size', h: Math.ceil(doc.body.getBoundingClientRect().height) })).observe(doc.body);
      const own = h.files.filter(f => !f.lib);
      return { ok, bad, main: own.length ? own[own.length - 1].id : 0, busy: h.clock.busy, canvas: !!doc.querySelector('canvas:not([data-because])'), prints: h.prints.length };
    },
    play() { if (moment) { seek(null); } picked = null; held = false; wipe(); h.clock.play(); },
    pause() { h.clock.pause(); held = false; },
    step() { if (moment) seek(null); picked = null; wipe(); h.clock.pause(); h.clock.skip(1); return moments(); },
    mode(m) { mode = m; wipe(); picked = null; if (m === 'use') { h.clock.play(); win.focus(); } },
    moments, seek,
    answer, drop,
    story: (id, at) => h.story(id, at === undefined ? {} : { at }),
    reach(file, pos) {
      const re = h.reach(file, pos, moment);
      wipe();
      if (!re) return null;
      showReach(re);
      return { node: re.node, how: re.how, layers: re.layers.length, prints: re.prints.length };
    },
    unreach() { wipe(); if (picked) showTarget(picked.t); },
    line(file, line) {
      const f = h.files[file];
      const ids = h.why.valuesAt(f, line);
      if (!ids.length) { const no = h.whyNot(file, line); if (no && no.title) return no; return no ? { title: `Why did line ${line} not run?`, steps: no } : { title: `Line ${line} made no value`, steps: [] }; }
      const r = h.why.row(ids[0]);
      const n = h.rt.trace.hits[r.site];
      return { title: `Line ${line} ran ${n === 1 ? 'once' : `${n} times`}`, steps: h.story(ids[0]) };
    },
    coverage: (file) => h.coverage(file),
    stats: () => ({ rows: h.rt.trace.n, frames: h.clock.frames }),
  };

  function exec(code, o, report) {
    let js;
    try { js = h.rewrite(code, o); } catch (e) { report({ message: `${e.name}: ${e.message.replace(/ \(\d+:\d+\)$/, '')}`, line: e.loc && e.loc.line, pos: e.pos }); return; }
    h.guard(); h.rt.startJob();
    const s = doc.createElement('script'); s.textContent = js; doc.head.append(s); s.remove();
    h.rt.startJob();
  }
  // A whole page: put its parts in place, and run its scripts the way we run programs.
  async function page(html, name, report) {
    const p = new win.DOMParser().parseFromString(html, 'text/html');
    const scripts = [];
    p.querySelectorAll('script').forEach(s => { scripts.push({ src: s.getAttribute('src'), text: s.textContent, type: s.type }); s.remove(); });
    for (const a of p.documentElement.attributes) doc.documentElement.setAttribute(a.name, a.value);
    for (const a of p.body.attributes) doc.body.setAttribute(a.name, a.value);
    doc.head.append(...[...p.head.childNodes].filter(n => n.nodeName !== 'META'));
    doc.body.prepend(...p.body.childNodes);
    let from = 0;
    for (const s of scripts) {
      if (s.type && !/javascript|module|^$/.test(s.type)) continue;
      if (s.src) { try { const t = await (await win.fetch(new URL(s.src, base).href)).text(); exec(t, { name: s.src, lib: true }, report); } catch { await new Promise(r => { const e = doc.createElement('script'); e.src = s.src; e.onload = e.onerror = r; doc.head.append(e); }); } continue; }
      const i = html.indexOf(s.text, from);
      from = i + s.text.length;
      // keep every character where it is in the page, so that lines and positions fit what the reader sees
      const blank = t => t.replace(/[^\n]/g, ' ');
      exec(blank(html.slice(0, i)) + s.text + blank(html.slice(i + s.text.length)), { name, shown: html }, report);
    }
    doc.dispatchEvent(new win.Event('DOMContentLoaded', { bubbles: true }));
    win.dispatchEvent(new win.Event('load'));
  }

  return {
    api,
    /** In a page that runs by itself: only watch. `isForeign` says which events are not the program's business. */
    watch(o, isForeign) { h = boot(win, o); foreign = isForeign; mode = 'use'; return h; },
  };
}

/** The playground's side: calls arrive as messages, and answers go back the same way. */
export function serveFrame(win) {
  const up = m => win.parent.postMessage(m, '*');
  const { api } = lens(win, up);
  win.addEventListener('message', async e => {
    const m = e.data;
    if (e.source !== win.parent || !m || m.call === undefined) return;
    e.stopImmediatePropagation();
    let v, error;
    try { v = await api[m.m](...(m.a || [])); } catch (x) { error = String((x && x.stack) || x); }
    up({ ret: m.call, v: v === undefined ? null : v, error });
  }, true);
  up({ ev: 'ready' });
}
