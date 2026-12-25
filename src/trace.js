// The history: a long table of small rows, one for every value the program has made.
//
// A row says which place in the source made the value (site), which rows it was made from (a, b, c), which row explains
// why that code was running (k), and the value itself. Rows only ever point to earlier rows, so walking the table once
// from front to back answers "what did this influence?", and walking the pointers answers "what is this made of?".
//
// The table is cut into chunks. When there are too many the oldest are let go, except for the first few, which hold how
// the program was set up, and except for the last few rows of every site, which is where long-lived values come from.

const BITS = 15;
export const SIZE = 1 << BITS;
const MASK = SIZE - 1;

// Large lists and buffers are held by a handle, so that many entries can let go of them at once.
class Handle { constructor(v, size) { this.v = v; this.size = size; } }
/** What is left of a value that was let go to save memory. */
export class Gone { constructor(text) { this.text = text; } }

export class Trace {
  constructor({ maxChunks = 160, keepFirst = 6, keepPerSite = 6, maxWeight = 4e8 } = {}) {
    this.maxWeight = maxWeight;
    this.weight = 0;
    this.heavy = null; // object -> its handle, once there is something heavy
    this.queue = [];
    this.letGo = 0;
    this.maxChunks = maxChunks;
    this.keepFirst = keepFirst;
    this.keepPerSite = keepPerSite;
    this.chunks = [];
    this.dropFrom = keepFirst;
    this.saved = new Map();
    this.hits = new Int32Array(1024);
    this.droppedHits = new Int32Array(1024);
    this.n = 1; // row 0 means "unknown"
    this.pool = null;
    this.grow();
  }

  grow() {
    const live = this.chunks.length - (this.dropFrom - this.keepFirst);
    let c = null;
    if (live >= this.maxChunks) c = this.drop();
    if (!c) {
      c = {
        S: new Int32Array(SIZE), K: new Int32Array(SIZE), A: new Int32Array(SIZE), B: new Int32Array(SIZE), C: new Int32Array(SIZE),
        N: new Float64Array(SIZE), T: new Uint8Array(SIZE), R: null, X: null,
      };
    }
    c.R = [];
    c.X = [0];
    this.chunks.push(c);
    this.cur = c;
  }

  // `v` is new and takes about `size` bytes. When all of them together take too much, the oldest are let go.
  weigh(v, size, text) {
    if (this.heavy === null) this.heavy = new WeakMap();
    if (this.heavy.has(v)) return;
    const h = new Handle(v, size);
    h.text = text;
    this.heavy.set(v, h);
    this.queue.push(h);
    this.weight += size;
    while (this.weight > this.maxWeight && this.letGo < this.queue.length - 1) {
      const q = this.queue[this.letGo];
      this.queue[this.letGo++] = null;
      this.weight -= q.size;
      q.v = new Gone(q.text);
    }
    if (this.letGo > 10000) { this.queue.splice(0, this.letGo); this.letGo = 0; }
  }

  drop() {
    const i = this.dropFrom++;
    const c = this.chunks[i];
    if (!c) return null;
    for (let j = 0; j < SIZE; j++) {
      const s = c.S[j];
      const nth = this.droppedHits[s]++;
      if (this.hits[s] - nth <= this.keepPerSite) { const r = this.read(c, j, (i << BITS) + j); this.saved.set(r.id, { ...r, x: r.x }); }
    }
    this.chunks[i] = null;
    if (this.saved.size > 400000) {
      let extra = this.saved.size - 300000;
      for (const id of this.saved.keys()) { if (extra-- <= 0) break; this.saved.delete(id); }
    }
    c.T.fill(0);
    c.K.fill(0);
    return c;
  }

  sitesUpTo(n) {
    if (n < this.hits.length) return;
    const m = Math.max(n + 1, this.hits.length * 2);
    const h = new Int32Array(m); h.set(this.hits); this.hits = h;
    const d = new Int32Array(m); d.set(this.droppedHits); this.droppedHits = d;
  }

  // Row `id` as an object, or null if it has been let go.
  row(id) {
    if (id <= 0 || id >= this.n) return null;
    const c = this.chunks[id >> BITS];
    if (!c) return this.saved.get(id) || null;
    return this.read(c, id & MASK, id);
  }
  read(c, j, id) {
    const x = c.C[j];
    return {
      id, site: c.S[j], k: c.K[j], a: c.A[j], b: c.B[j], c: x,
      v: c.T[j] === 2 ? c.R[c.N[j]].v : c.T[j] ? c.R[c.N[j]] : c.N[j], // 2: held by a handle
      // rows that need more than three pointers keep a list
      get x() { const n = c.X && x > 0 && x < c.X.length ? c.X[x] : 0; return n ? c.X.slice(x + 1, x + 1 + n) : []; },
    };
  }
  value(id) {
    const c = this.chunks[id >> BITS];
    if (!c) { const r = this.saved.get(id); return r ? r.v : undefined; }
    const j = id & MASK;
    return c.T[j] === 2 ? c.R[c.N[j]].v : c.T[j] ? c.R[c.N[j]] : c.N[j];
  }
  // An object under construction is not known yet when its row is written.
  complete(id, v) {
    const c = this.chunks[id >> BITS], j = id & MASK;
    if (!c) return;
    const h = this.heavy !== null && typeof v === 'object' && v !== null ? this.heavy.get(v) : undefined;
    c.T[j] = h ? 2 : 1; c.N[j] = c.R.length; c.R.push(h || v);
  }
  site(id) {
    const c = this.chunks[id >> BITS];
    if (!c) { const r = this.saved.get(id); return r ? r.site : 0; }
    return c.S[id & MASK];
  }

  // The last `n` rows (newest first) that satisfy f(site, chunk, j)
  last(f, n = 1) {
    const out = [];
    for (let i = this.chunks.length - 1; i >= 0; i--) {
      const c = this.chunks[i];
      if (!c) continue;
      const base = i << BITS;
      for (let j = Math.min(SIZE, this.n - base) - 1; j >= (i ? 0 : 1); j--) if (f(c.S[j], c, j)) { out.push(base + j); if (out.length >= n) return out; }
    }
    if (out.length < n) for (const [id, r] of [...this.saved].reverse()) if (f(r.site, null, 0)) { out.push(id); if (out.length >= n) break; }
    return out;
  }

  // Visit rows in order: f(id, site, k, a, b, c, chunk). Saved rows of dropped chunks come first.
  scan(f, from = 1) {
    for (const [id, r] of this.saved) if (id >= from) f(id, r.site, r.k, r.a, r.b, r.c, null);
    for (let i = from >> BITS; i < this.chunks.length; i++) {
      const c = this.chunks[i];
      if (!c) continue;
      const base = i << BITS;
      const lo = i === from >> BITS ? from & MASK : 0;
      const hi = Math.min(SIZE, this.n - base);
      for (let j = lo; j < hi; j++) f(base + j, c.S[j], c.K[j], c.A[j], c.B[j], c.C[j], c);
    }
  }
}

export { BITS, MASK };
