// Every pixel of a canvas remembers which call painted it.
//
// The canvas itself forgets: after `fill()` there are only colours. So we keep the list of calls that were made on each
// drawing context, with the rows of their arguments. To find out who painted a pixel, the calls are made again, last
// one first, on a canvas three pixels wide that looks only at that spot.

const STYLES = ['fillStyle', 'strokeStyle', 'lineWidth', 'lineCap', 'lineJoin', 'miterLimit', 'lineDashOffset', 'font', 'textAlign', 'textBaseline', 'direction',
  'globalAlpha', 'globalCompositeOperation', 'shadowBlur', 'shadowColor', 'shadowOffsetX', 'shadowOffsetY', 'filter', 'imageSmoothingEnabled', 'letterSpacing', 'wordSpacing', 'fontKerning', 'fontStretch', 'fontVariantCaps', 'textRendering', 'imageSmoothingQuality'];
const DEFAULTS = { fillStyle: '#000000', strokeStyle: '#000000', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', miterLimit: 10, lineDashOffset: 0, font: '10px sans-serif', textAlign: 'start', textBaseline: 'alphabetic', globalAlpha: 1, globalCompositeOperation: 'source-over', shadowBlur: 0, shadowColor: 'rgba(0, 0, 0, 0)', shadowOffsetX: 0, shadowOffsetY: 0 };
const isStyle = new Set(STYLES);
const PATH = new Set(['moveTo', 'lineTo', 'arc', 'arcTo', 'ellipse', 'rect', 'roundRect', 'bezierCurveTo', 'quadraticCurveTo', 'closePath']);
const DRAW = new Set(['fill', 'stroke', 'fillRect', 'strokeRect', 'clearRect', 'fillText', 'strokeText', 'drawImage', 'putImageData']);
const MOVE = new Set(['translate', 'rotate', 'scale', 'transform', 'setTransform', 'resetTransform']);

const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const at = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

// What the context would have to be set to at some moment. Never changed in place, so moments can share parts.
class State {
  constructor() { this.styles = {}; this.ids = {}; this.dash = null; this.m = [1, 0, 0, 1, 0, 0]; this.mi = null; this.path = null; this.clips = null; this.stack = null; }
  copy() { return Object.assign(Object.create(State.prototype), this); }
  // Linked lists, newest first: cheap to extend and to share.
  after(op) {
    const f = op.f, a = op.args;
    if (op.set) { const s = this.copy(); s.styles = { ...this.styles, [f]: op.v }; s.ids = { ...this.ids, [f]: op.id }; return s; }
    if (PATH.has(f)) { const s = this.copy(); s.path = { op, m: this.m, mi: this.mi, prev: this.path }; return s; }
    if (MOVE.has(f)) {
      const s = this.copy();
      let n = this.m;
      if (f === 'translate') n = mul(n, [1, 0, 0, 1, +a[0], +a[1]]);
      else if (f === 'scale') n = mul(n, [+a[0], 0, 0, +a[1], 0, 0]);
      else if (f === 'rotate') { const c = Math.cos(a[0]), d = Math.sin(a[0]); n = mul(n, [c, d, -d, c, 0, 0]); } else if (f === 'transform') n = mul(n, a.map(Number));
      else if (f === 'resetTransform') n = [1, 0, 0, 1, 0, 0];
      else if (f === 'setTransform') { const t = a.length >= 6 ? a : a[0] ? [a[0].a ?? 1, a[0].b ?? 0, a[0].c ?? 0, a[0].d ?? 1, a[0].e ?? 0, a[0].f ?? 0] : [1, 0, 0, 1, 0, 0]; n = t.map(Number); }
      s.m = n.every(Number.isFinite) ? n : this.m;
      s.mi = f === 'setTransform' || f === 'resetTransform' ? (f === 'resetTransform' ? null : { op, prev: null }) : { op, prev: this.mi };
      return s;
    }
    switch (f) {
      case 'beginPath': { const s = this.copy(); s.path = null; return s; }
      case 'save': { const s = this.copy(); s.stack = { state: this, prev: this.stack }; return s; }
      case 'restore': { if (!this.stack) return this; const s = this.stack.state.copy(); s.stack = this.stack.prev; s.path = this.path; return s; }
      case 'clip': { const s = this.copy(); s.clips = { op, path: this.path, m: this.m, prev: this.clips }; return s; }
      case 'setLineDash': { const s = this.copy(); s.dash = op; return s; }
      case 'reset': return new State();
      default: return this;
    }
  }
}
const items = l => { const out = []; for (let p = l; p; p = p.prev) out.push(p); return out.reverse(); };

export function installCanvas(rt, win) {
  const { host } = rt;
  const C2D = win.CanvasRenderingContext2D, OC2D = win.OffscreenCanvasRenderingContext2D, CG = win.CanvasGradient;
  if (!C2D) return null;
  const proto = C2D.prototype;
  const logs = new Map(); // canvas -> log
  const real = { getImageData: proto.getImageData, measureText: proto.measureText };
  let tick = 0;
  const LIMIT = 500000;

  const is2d = o => o instanceof C2D || (OC2D && o instanceof OC2D);
  const wasClassify = host.classify;
  host.classify = o => (is2d(o) ? 'canvas' : CG && o instanceof CG ? 'gradient' : wasClassify ? wasClassify(o) : null);

  function logOf(ctx) {
    let l = logs.get(ctx.canvas);
    if (!l) { l = { ctx, canvas: ctx.canvas, segs: [], total: 0, state: new State() }; logs.set(ctx.canvas, l); newSegment(l); }
    return l;
  }
  function newSegment(l) {
    l.seg = { base: l.state, ops: [], ticks: [], w: l.canvas.width, h: l.canvas.height, from: tick };
    l.segs.push(l.seg);
    while (l.total > LIMIT && l.segs.length > 1) { const old = l.segs.shift(); l.total -= old.ops.length; }
  }
  // Is everything that was painted before now covered?
  function covers(l, op) {
    if (op.f !== 'clearRect' && op.f !== 'fillRect') return false;
    const [x, y, w, h] = op.args.map(Number), c = l.canvas;
    if (![x, y, w, h].every(Number.isFinite)) return false; // it paints nothing at all
    const st = l.state;
    if (st.clips) return false;
    const m = st.m;
    if (m[1] || m[2]) return false;
    const [x0, y0] = at(m, x, y), [x1, y1] = at(m, x + w, y + h);
    if (Math.min(x0, x1) > 0 || Math.min(y0, y1) > 0 || Math.max(x0, x1) < c.width || Math.max(y0, y1) < c.height) return false;
    if (op.f === 'clearRect') return true;
    const s = st.styles;
    if ((s.globalAlpha ?? 1) !== 1 || (s.globalCompositeOperation ?? 'source-over') !== 'source-over' || (s.filter && s.filter !== 'none')) return false;
    const f = l.ctx.fillStyle; // as the browser understood it
    if (typeof f === 'string') return f[0] === '#' && f.length === 7;
    const sh = rt.shadows.get(f);
    return !!sh && sh.kind === 'gradient' && !!sh.stops && sh.stops.every(id => solid(argOf(id, 1)));
  }
  const argOf = (id, i) => { const r = rt.trace.row(id); return r && r.x[i + 1] ? rt.valueOf(r.x[i + 1]) : undefined; };
  const solids = new Map();
  function solid(c) { // is this colour opaque?
    if (typeof c !== 'string') return false;
    if (!solids.has(c)) { const p = scratch(1, 1); p.fillStyle = '#123456'; p.fillStyle = c; solids.set(c, /^#.{6}$/.test(p.fillStyle)); if (solids.size > 5000) solids.clear(); }
    return solids.get(c);
  }
  function add(l, op) {
    if (DRAW.has(op.f) && covers(l, op)) newSegment(l);
    const seg = l.seg;
    if (seg.ticks.length === 0 || seg.ticks[seg.ticks.length - 1].tick !== tick) seg.ticks.push({ tick, at: seg.ops.length });
    seg.ops.push(op);
    l.total++;
    if (!DRAW.has(op.f)) l.state = l.state.after(op);
    if (l.total > LIMIT * 1.5) { // one endless painting: give up its beginning
      const cut = seg.ops.splice(0, LIMIT / 2);
      let s = seg.base; for (const o of cut) s = s.after(o);
      seg.base = s; seg.lost = true; seg.ticks = seg.ticks.map(t => ({ ...t, at: Math.max(0, t.at - cut.length) }));
      l.total -= cut.length;
    }
  }

  const wasStored = host.stored;
  host.stored = (sh, o, k, v, id) => {
    if (sh.kind === 'canvas') { if (isStyle.has(k)) add(logOf(o), { f: k, set: true, v, id, args: [], ids: [] }); return; }
    if (sh.kind === 'element' && (k === 'width' || k === 'height') && logs.has(o)) { const l = logs.get(o); l.state = new State(); newSegment(l); }
    wasStored(sh, o, k, v, id);
  };
  const wasCalled = host.called;
  host.called = (sh, f, o, args, ids, id, r) => {
    if (sh.kind === 'canvas') {
      const name = f.name;
      if (name === 'putImageData' && args[0]) { // the pixels may change after this, so take their ids along now
        const px = rt.shadows.get(args[0].data);
        add(logOf(o), { f: name, args, ids, id, px: px && px.ids.length ? px.ids.slice() : null, img: new win.ImageData(new Uint8ClampedArray(args[0].data), args[0].width, args[0].height) });
        return;
      }
      if (PATH.has(name) || DRAW.has(name) || MOVE.has(name) || name === 'beginPath' || name === 'save' || name === 'restore' || name === 'clip' || name === 'setLineDash' || name === 'reset') {
        const op = { f: name, args, ids, id };
        if (name === 'drawImage' && logs.has(args[0])) { const src = logs.get(args[0]); op.src = { log: src, seg: src.seg, n: src.seg.ops.length }; }
        if (name === 'setLineDash') op.args = [Array.from(args[0] || [])];
        add(logOf(o), op);
      }
      return;
    }
    if (sh.kind === 'gradient') { (sh.stops || (sh.stops = [])).push(id); return; }
    if (wasCalled) wasCalled(sh, f, o, args, ids, id, r);
  };

  // ---- doing it again ----------------------------------------------------------------------------------------------

  function setUp(c, s, view, plain) {
    for (const k in DEFAULTS) c[k] = DEFAULTS[k];
    for (const k in s.styles) { try { c[k] = s.styles[k]; } catch { /* as before */ } }
    if (s.dash) c.setLineDash(s.dash.args[0]); else c.setLineDash([]);
    if (plain) { c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.shadowColor = 'rgba(0,0,0,0)'; c.filter = 'none'; c.fillStyle = plain; c.strokeStyle = plain; }
    for (const q of items(s.clips)) {
      if (q.op.args[0] && typeof q.op.args[0] === 'object') { c.setTransform(...mul(view, q.m)); c.clip(...q.op.args); } else { trace(c, q.path, view); c.setTransform(...mul(view, q.m)); c.clip(...q.op.args); }
    }
    c.setTransform(...mul(view, s.m));
  }
  function trace(c, path, view) {
    c.beginPath();
    for (const p of items(path)) { c.setTransform(...mul(view, p.m)); proto[p.op.f].apply(c, p.op.args); }
  }
  // One drawing call, seen through `view`.
  function redo(c, op, s, view, plain) {
    c.save();
    try {
      const own = (op.f === 'fill' || op.f === 'stroke') && !(op.args[0] && typeof op.args[0] === 'object');
      setUp(c, s, view, plain);
      if (own) { trace(c, s.path, view); c.setTransform(...mul(view, s.m)); }
      if (op.f === 'putImageData') {
        c.setTransform(...view); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.imageSmoothingEnabled = false;
        const t = scratch(op.img.width, op.img.height); t.putImageData(op.img, 0, 0);
        if (plain) { c.fillStyle = plain; c.fillRect(+op.args[1], +op.args[2], op.img.width, op.img.height); } else c.drawImage(t.canvas, +op.args[1], +op.args[2]);
      } else if (op.f === 'drawImage' && op.src) {
        const t = picture(op.src.log, op.src.seg, op.src.n);
        proto.drawImage.call(c, t, ...op.args.slice(1));
        if (plain) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillRect(0, 0, c.canvas.width, c.canvas.height); }
      } else proto[op.f].apply(c, op.args);
    } catch { /* it did not work the first time either */ }
    c.restore();
  }
  function scratch(w, h) { const e = win.document.createElement('canvas'); e.width = w; e.height = h; return e.getContext('2d', { willReadFrequently: true }); }
  function picture(l, seg, n) { const c = scratch(seg.w, seg.h); paint(c, seg, n); return c.canvas; }
  // Paint the first n operations of a segment.
  function paint(c, seg, n) {
    let s = seg.base;
    for (let i = 0; i < n && i < seg.ops.length; i++) { const op = seg.ops[i]; if (DRAW.has(op.f)) redo(c, op, s, [1, 0, 0, 1, 0, 0]); else s = s.after(op); }
  }

  // The state each drawing call was made in; worked out once per segment, when somebody asks.
  function states(seg) {
    if (seg.states && seg.statesFor === seg.ops.length) return seg.states;
    const out = new Array(seg.ops.length);
    let s = seg.base;
    seg.ops.forEach((op, i) => { if (DRAW.has(op.f)) out[i] = s; else s = s.after(op); });
    seg.states = out; seg.statesFor = seg.ops.length;
    return out;
  }

  // A box around what a call paints, or null when that is hard to tell.
  function box(op, s) {
    let pts = [];
    const a = op.args.map(Number);
    const put = (m, x, y) => pts.push(at(m, x, y));
    const rect = (m, x, y, w, h) => { put(m, x, y); put(m, x + w, y); put(m, x, y + h); put(m, x + w, y + h); };
    let grow = 2;
    const sc = Math.max(Math.hypot(s.m[0], s.m[1]), Math.hypot(s.m[2], s.m[3]));
    if (s.styles.shadowBlur || s.styles.shadowOffsetX || s.styles.shadowOffsetY) return null;
    if (op.f === 'fillRect' || op.f === 'clearRect') rect(s.m, ...a);
    else if (op.f === 'strokeRect') { rect(s.m, ...a); grow += (s.styles.lineWidth ?? 1) * sc; } else if ((op.f === 'fill' || op.f === 'stroke') && !(op.args[0] && typeof op.args[0] === 'object')) {
      if (op.f === 'stroke') grow += (s.styles.lineWidth ?? 1) * sc * (s.styles.lineJoin === 'round' || s.styles.lineJoin === 'bevel' ? 1 : 3);
      for (let p = s.path; p; p = p.prev) {
        const b = p.op.args.map(Number), m = p.m;
        switch (p.op.f) {
          case 'moveTo': case 'lineTo': put(m, b[0], b[1]); break;
          case 'arc': rect(m, b[0] - b[2], b[1] - b[2], b[2] * 2, b[2] * 2); break;
          case 'ellipse': { const q = Math.max(b[2], b[3]); rect(m, b[0] - q, b[1] - q, q * 2, q * 2); break; }
          case 'rect': case 'roundRect': rect(m, b[0], b[1], b[2], b[3]); break;
          case 'bezierCurveTo': put(m, b[0], b[1]); put(m, b[2], b[3]); put(m, b[4], b[5]); break;
          case 'quadraticCurveTo': put(m, b[0], b[1]); put(m, b[2], b[3]); break;
          case 'arcTo': return null;
        }
      }
    } else if (op.f === 'putImageData') { pts = [[a[1], a[2]], [a[1] + op.img.width, a[2] + op.img.height]]; } else return null;
    if (!pts.length) return { x0: 0, y0: 0, x1: -1, y1: -1 };
    if (pts.some(p => !Number.isFinite(p[0]) || !Number.isFinite(p[1]))) return null;
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    return { x0: Math.min(...xs) - grow, y0: Math.min(...ys) - grow, x1: Math.max(...xs) + grow, y1: Math.max(...ys) + grow };
  }

  let probe = null;
  /** Who painted this pixel? Returns the calls that show there, the topmost first. */
  function hit(l, seg, n, x, y, max = 4) {
    const st = states(seg);
    const found = [];
    probe = probe || scratch(3, 3);
    const c = probe;
    x = Math.floor(x); y = Math.floor(y);
    let cover = 0;
    for (let i = Math.min(n, seg.ops.length) - 1; i >= 0 && found.length < max && cover < 0.98; i--) {
      const op = seg.ops[i], s = st[i];
      if (!s) continue;
      if (op.box === undefined) op.box = box(op, s);
      const b = op.box;
      if (b && (x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1)) continue;
      if (op.f === 'clearRect') { found.push({ i, op, s, erased: true }); break; }
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, 3, 3);
      const mode = s.styles.globalCompositeOperation;
      redo(c, op, mode && mode !== 'source-over' ? Object.assign(s.copy(), { styles: { ...s.styles, globalCompositeOperation: 'source-over' } }) : s, [1, 0, 0, 1, 1 - x, 1 - y]);
      const d = real.getImageData.call(c, 0, 0, 3, 3).data;
      let alpha = d[19] / 255;
      if (/Text$/.test(op.f) && alpha < 0.98 && inText(op, s, x, y)) { // between the letters counts as the text
        if (alpha < 0.5) { found.push({ i, op, s, alpha: 1, color: null }); cover = 1; continue; }
        alpha = 1;
      }
      if (alpha < 0.04) continue;
      found.push({ i, op, s, alpha, color: [d[16], d[17], d[18]] });
      cover += (1 - cover) * alpha;
    }
    return found.map(h => describe(l, seg, h, x, y));
  }

  // The rows behind one drawing call, sorted by the question they answer.
  function describe(l, seg, h, x, y) {
    const { op, s } = h;
    const stroke = op.f === 'stroke' || op.f === 'strokeRect' || op.f === 'strokeText';
    const out = { ...h, name: op.f, row: op.id, color: h.color, ids: { color: [], place: [], text: [], size: [] } };
    const styleId = s.ids[stroke ? 'strokeStyle' : 'fillStyle'];
    if (op.f !== 'drawImage' && op.f !== 'putImageData' && op.f !== 'clearRect') {
      if (styleId) out.ids.color.push(styleId);
      const v = s.styles[stroke ? 'strokeStyle' : 'fillStyle'];
      const sh = v && typeof v === 'object' ? rt.shadows.get(v) : null;
      if (sh && sh.stops) out.ids.color.push(...sh.stops);
    }
    if (s.ids.globalAlpha) out.ids.color.push(s.ids.globalAlpha);
    for (const q of items(s.mi)) out.ids.place.push(q.op.id);
    if (op.f === 'fill' || op.f === 'stroke') for (const p of items(s.path)) out.ids.place.push(p.op.id);
    if (op.f === 'stroke' && s.ids.lineWidth) out.ids.size.push(s.ids.lineWidth);
    if (/Rect$/.test(op.f)) out.ids.place.push(...op.ids.slice(0, 4));
    if (/Text$/.test(op.f)) {
      out.ids.text.push(op.ids[0]);
      out.ids.place.push(op.ids[1], op.ids[2]);
      if (s.ids.font) out.ids.size.push(s.ids.font);
      out.char = charAt(op, s, x, y);
      out.text = String(op.args[0]);
    }
    if (op.f === 'putImageData') {
      const px = Math.floor(x - op.args[1]), py = Math.floor(y - op.args[2]), k = (py * op.img.width + px) * 4;
      if (op.px) out.ids.color.push(...[op.px[k], op.px[k + 1], op.px[k + 2]].filter(Boolean));
      out.ids.place.push(op.ids[1], op.ids[2]);
    }
    if (op.f === 'drawImage') {
      out.ids.place.push(...op.ids.slice(1));
      if (op.src) { // look through, at the canvas that was copied
        const m = invert(s.m), p = m && at(m, x + 0.5, y + 0.5), a = op.args.slice(1).map(Number), w = op.src.seg.w, hh = op.src.seg.h;
        if (p) {
          let u, v;
          if (a.length <= 2) { u = p[0] - a[0]; v = p[1] - a[1]; } else if (a.length <= 4) { u = ((p[0] - a[0]) / a[2]) * w; v = ((p[1] - a[1]) / a[3]) * hh; } else { u = a[0] + ((p[0] - a[4]) / a[6]) * a[2]; v = a[1] + ((p[1] - a[5]) / a[7]) * a[3]; }
          out.through = hit(op.src.log, op.src.seg, op.src.n, u, v, 2);
        }
      }
    }
    for (const k in out.ids) out.ids[k] = out.ids[k].filter(i => i);
    return out;
  }
  function invert(m) { const d = m[0] * m[3] - m[1] * m[2]; if (!d) return null; return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d]; }
  function inText(op, s, x, y) {
    const m = invert(s.m);
    if (!m) return false;
    if (!op.metrics) {
      const c = probe;
      c.save(); setUp(c, s, [1, 0, 0, 1, 0, 0]);
      const t = real.measureText.call(c, String(op.args[0]));
      op.metrics = { l: -t.actualBoundingBoxLeft, r: t.actualBoundingBoxRight, a: t.actualBoundingBoxAscent, d: t.actualBoundingBoxDescent };
      c.restore();
    }
    const [px, py] = at(m, x + 0.5, y + 0.5), q = op.metrics, X = px - op.args[1], Y = py - op.args[2];
    return X >= q.l - 1 && X <= q.r + 1 && Y >= -q.a - 2 && Y <= q.d + 2;
  }
  function charAt(op, s, x, y) {
    const c = probe, t = String(op.args[0]), m = invert(s.m);
    if (!m) return 0;
    const [px] = at(m, x + 0.5, y + 0.5);
    c.save(); setUp(c, s, [1, 0, 0, 1, 0, 0]);
    const w = k => real.measureText.call(c, t.slice(0, k)).width;
    const all = w(t.length), al = c.textAlign;
    c.restore();
    c.save(); setUp(c, s, [1, 0, 0, 1, 0, 0]);
    let left = +op.args[1];
    if (al === 'center') left -= all / 2; else if (al === 'right' || al === 'end') left -= all;
    const max = op.args[3], f = max !== undefined && all > max ? max / all : 1;
    let k = 0;
    while (k < t.length - 1 && left + w(k + 1) * f < px) k++;
    c.restore();
    return k;
  }

  return {
    logs, hit, paint, redo, states, DRAW,
    nextTick() { tick++; }, get tick() { return tick; },
    /** Paint the outline of a call's shape on another canvas of the same size. */
    outline(c, op, s, color, width = 2) {
      const w = c.canvas.width, h = c.canvas.height;
      const t = scratch(w, h);
      const kx = w / op_w(s, c), ky = h / op_h(s, c);
      redo(t, op, s, [kx, 0, 0, ky, 0, 0], color);
      const o = scratch(w, h);
      for (let i = 0; i < 12; i++) { const r = (i / 12) * Math.PI * 2; o.drawImage(t.canvas, Math.cos(r) * width, Math.sin(r) * width); }
      o.globalCompositeOperation = 'destination-out';
      o.drawImage(t.canvas, 0, 0);
      c.drawImage(o.canvas, 0, 0);
    },
    silhouette(c, op, s, color, k = 1) { redo(c, op, s, [k, 0, 0, k, 0, 0], color); },
  };
  function op_w(s, c) { return c.sourceWidth || c.canvas.width; }
  function op_h(s, c) { return c.sourceHeight || c.canvas.height; }
}
