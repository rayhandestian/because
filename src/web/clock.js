// Time that can be stopped. The program asks this clock instead of the browser's, so that while somebody is asking
// questions nothing moves, and afterwards the program does not notice that it was held.

export function installClock(win, { onError, onTick, startJob }) {
  const real = { raf: win.requestAnimationFrame.bind(win), now: win.performance.now.bind(win.performance), Date: win.Date, setTimeout: win.setTimeout.bind(win) };
  const t0 = real.Date.now();
  let now = 0, last = null, playing = true, seq = 1, frames = 0;
  let timers = new Map(), rafs = new Map();
  let budget = Infinity; // frames left to play, for single steps

  const run = (f, ...a) => { startJob(); try { f(...a); } catch (e) { onError(e); } startJob(); };
  const timer = (f, ms, args, every) => { const id = seq++; if (typeof f !== 'function') { const code = String(f); f = () => (0, win.eval)(code); } ms = Math.max(+ms || 0, every ? 4 : 0); timers.set(id, { f, at: now + ms, ms, args, every, id }); return id; };
  win.setTimeout = function setTimeout(f, ms, ...args) { return timer(f, ms, args, false); };
  win.setInterval = function setInterval(f, ms, ...args) { return timer(f, ms, args, true); };
  win.clearTimeout = function clearTimeout(id) { timers.delete(id); };
  win.clearInterval = function clearInterval(id) { timers.delete(id); };
  win.requestAnimationFrame = function requestAnimationFrame(f) { const id = seq++; rafs.set(id, f); return id; };
  win.cancelAnimationFrame = function cancelAnimationFrame(id) { rafs.delete(id); };
  win.performance.now = function now_() { return now; };
  Object.defineProperty(win.performance.now, 'name', { value: 'now' });
  const RD = real.Date;
  const D = new Proxy(RD, {
    construct: (T, a, N) => (a.length ? Reflect.construct(T, a, N) : Reflect.construct(T, [t0 + now], N)),
    apply: () => new RD(t0 + now).toString(),
    get: (T, k) => (k === 'now' ? dateNow : Reflect.get(T, k)),
  });
  function dateNow() { return Math.floor(t0 + now); }
  Object.defineProperty(dateNow, 'name', { value: 'now' });
  win.Date = D;

  function step(dt) {
    now += dt;
    let g = 0;
    for (;;) { // timers that are due, in order
      let next = null;
      for (const t of timers.values()) if (t.at <= now && (!next || t.at < next.at || (t.at === next.at && t.id < next.id))) next = t;
      if (!next || g++ > 10000) break;
      if (next.every) next.at = Math.max(next.at + next.ms, now - 1000); else timers.delete(next.id);
      run(next.f, ...next.args);
    }
    const list = rafs; rafs = new Map();
    for (const f of list.values()) run(f, now);
    frames++;
    onTick(list.size > 0 || g > 0);
  }
  let dead = false;
  function loop(ts) {
    if (dead) return;
    real.raf(loop);
    if (last === null) last = ts;
    const dt = Math.min(50, ts - last);
    last = ts;
    if (!playing || budget <= 0) return;
    if (budget !== Infinity) budget--;
    step(budget === Infinity ? dt : 1000 / 60);
  }
  real.raf(loop);
  return {
    pause() { playing = false; budget = Infinity; }, play() { playing = true; budget = Infinity; last = null; },
    get playing() { return playing; }, get now() { return now; }, get frames() { return frames; },
    /** Without waiting for the browser: advance by n frames at once (for tests and for pictures). */
    skip(n, dt = 1000 / 60) { for (let i = 0; i < n; i++) step(dt); },
    get busy() { return rafs.size > 0 || timers.size > 0; },
    stop() { dead = true; playing = false; timers = new Map(); rafs = new Map(); },
    real,
  };
}
