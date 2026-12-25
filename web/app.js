// The page around the program: the code on the left, what it made on the right, and chalk lines between them.

import { programs } from './programs.js';
import { stepView, ticks } from '../src/web/story-view.js';

const $ = id => document.getElementById(id);
const code = $('code'), base = $('base'), lit = $('lit'), edit = $('edit'), gutter = $('gutter'), stage = $('stage'), status = $('status');
const LH = 21, TOP = 12, LEFT = 58;
let cw = 8.7; // width of a character

let program = null; // the example that is shown
let text = ''; // the code as it is now
let starts = [0];
let frame = null, calls = new Map(), callNo = 0, runNo = 0;
let main = 0; // the number of the file that is shown; libraries may come before it
let playing = true, using = false, asked = null, story = [];

// ---- talking to the frame ----------------------------------------------------------------------------------------------

function call(m, ...a) {
  if (!frame) return Promise.resolve(null);
  const id = ++callNo;
  frame.contentWindow.postMessage({ call: id, m, a }, '*');
  return new Promise((yes, no) => calls.set(id, { yes, no }));
}
addEventListener('message', e => {
  if (!frame || e.source !== frame.contentWindow) return;
  const d = e.data;
  if (d.ret !== undefined) { const c = calls.get(d.ret); calls.delete(d.ret); if (d.error) { console.error(d.error); c.no(new Error(d.error)); } else c.yes(d.v); return; }
  const f = events[d.ev];
  if (f) f(d);
});

const CANVAS_STYLE = 'html{background:#fdfcf8}body{margin:0}canvas{display:block;max-width:100%;height:auto;width:100%}'; // a page brings its own
const FRAME_STYLE = `.because-console{font:16px/1.6 'Rec Code',ui-monospace,Menlo,Consolas,monospace;color:#23302d;background:#fdfcf8;padding:20px 26px;white-space:pre-wrap;overflow-wrap:anywhere;font-variant-ligatures:none;max-height:460px;overflow:auto}
canvas~.because-console{border-top:1px solid #ddd8ca;max-height:150px;padding:10px 20px;font-size:14px}
.because-line{min-height:1.6em}.because-line .odd{color:#c92a2a}.because-line.crash{color:#c92a2a;font-weight:700}.because-line.warn{color:#935d00}.because-line.error{color:#c92a2a}
.because-lit{background:#ffe89a}`;

// The runtime goes into the frame as text. As a file it would belong to another origin than the closed-off frame, and the
// browser would hide every error that passes through it.
let library = null;
const runtime = () => library || (library = fetch('because.js').then(r => r.text()).then(t => t.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--')));

// What was pasted into "Your program": a page, a drawing, or something that only prints?
const kindOf = t => (/^\s*</.test(t) ? 'html' : /\bcanvas\b|getContext/.test(t) ? 'canvas' : /\bdocument\b/.test(t) ? 'page' : 'text');
function explain(bad, src) {
  if (/^\s*(import|export)\b/m.test(src) && /'import'|'export'|import\.meta/.test(bad.message)) return 'This page runs plain scripts, without `import` and `export`. The command line tool runs modules.';
  if (/:\s*(string|number|boolean|any|void)\b|^\s*(interface|enum)\s+\w+|^\s*type\s+\w+\s*=/m.test(src)) return `${bad.message}, line ${bad.line}. This looks like TypeScript, which only the command line tool can run.`;
  return `${bad.message}${bad.line ? `, line ${bad.line}` : ''}`;
}

async function start() {
  const mine = ++runNo;
  const src = text;
  if (program.id === 'yours') program = { ...program, kind: kindOf(src) };
  const lib = await runtime();
  if (mine !== runNo) return;
  const f = document.createElement('iframe');
  f.setAttribute('sandbox', 'allow-scripts');
  f.title = 'What the program made';
  const here = new URL('.', location.href).href;
  f.srcdoc = `<!doctype html><meta charset="utf-8"><style>@font-face{font-family:'Rec Code';src:url(${here}fonts/recursive-code.woff2) format('woff2');font-weight:300 800}${program.kind === 'html' ? '' : CANVAS_STYLE}${FRAME_STYLE}</style><body><script>${lib}</script><script>document.querySelectorAll('script').forEach(s => s.remove()); Because.serveFrame(window)</script>`;
  const size = program.size || [640, 420];
  f.style.aspectRatio = program.kind === 'text' ? 'auto' : `${size[0]} / ${size[1]}`;
  if (program.kind === 'text') f.style.height = '420px'; else f.style.maxWidth = `calc(46vh * ${(size[0] / size[1]).toFixed(4)})`; // leave room for the answers
  const old = frame;
  if (old) { f.style.position = 'absolute'; f.style.visibility = 'hidden'; }
  const ready = new Promise(r => { f.onready = r; });
  pending.set(f, ready);
  const was = { frame: old, calls };
  // messages of the new frame count from now on
  stage.append(f);
  frame = f; calls = new Map();
  await ready;
  if (mine !== runNo) { f.remove(); return; }
  const slow = setTimeout(() => { if (mine === runNo) say('Still busy …'); }, 700);
  const r = await call('start', { code: src, kind: program.kind === 'html' ? 'html' : 'js', name: program.file, size, base: here });
  clearTimeout(slow);
  if (mine !== runNo) { f.remove(); return; }
  if (!r.ok) {
    f.remove(); frame = was.frame; calls = was.calls;
    say(explain(r.bad, src), true, r.bad.line);
    return;
  }
  main = r.main;
  if (old) old.remove();
  f.style.position = ''; f.style.visibility = '';
  playing = r.busy; using = false; asked = null; story = []; fresh = false;
  clearAnswer();
  say('');
  draw();
  if (!playing) { $('scrub').max = 1000; $('scrub').value = 1000; $('timelabel').textContent = 'Rewind'; }
  $('scrub').disabled = !r.canvas; $('step').disabled = !r.canvas || !r.busy;
  $('play').disabled = !r.busy;
  setTimeout(() => { if (mine === runNo) call('coverage', main).then(marksNever); }, r.busy ? 900 : 0);
}
const pending = new Map();

const events = {
  ready() { frame.onready(); },
  size({ h }) { if (program.kind === 'text') frame.style.height = `${h}px`; },
  held() { playing = false; draw(); },
  hover(d) { at = d; if (!d.light) { unlight(); return; } light(d.light); threads(d, d.light); reveal(d.light, 260); },
  move(d) { at = { ...at, ...d }; if (last) threads(at, last); },
  leave(d) { playing = d.playing; draw(); if (asked) { light(asked.light); threads(null); } else unlight(); },
  drop() { asked = null; story = []; clearAnswer(); unlight(); },
  escape() { if (using) setUse(false); else call('drop'); },
  crash() { /* the frame shows it, below or instead of the picture */ },
  async pick(d) {
    if (!d.light.length) { const s = d.steps.find(x => x.file === main); if (s) d.light = [{ file: main, start: s.start, end: s.end, w: 1 }]; }
    asked = d; playing = false; draw();
    light(d.light); threads(d, d.light); reveal(d.light, 0);
    ask(d.questions, d.key, d.steps);
    // the answer should be in sight
    if ($('story').getBoundingClientRect().top + 150 > innerHeight) scrollTo({ top: scrollY + $('board').getBoundingClientRect().top - 10, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  },
};
let at = null;

// ---- the code ----------------------------------------------------------------------------------------------------------

const WORDS = /\b(?:async|await|break|case|catch|class|const|continue|default|delete|do|else|export|extends|finally|for|from|function|get|if|import|in|instanceof|let|new|of|return|set|static|super|switch|this|throw|try|typeof|var|void|while|with|yield|null|true|false|undefined|NaN)\b/;
const TOKEN = new RegExp(`(//[^\\n]*|/\\*[^]*?\\*/|<!--[^]*?-->)|('(?:[^'\\\\\\n]|\\\\[^])*'|"(?:[^"\\\\\\n]|\\\\[^])*"|\`(?:[^\`\\\\]|\\\\[^])*\`)|(\\b\\d[\\w.]*)|(${WORDS.source})`, 'g');
const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
function paintCode() {
  base.innerHTML = esc(text).length > 200000 ? esc(text) : (() => {
    let out = '', p = 0, m;
    TOKEN.lastIndex = 0;
    while ((m = TOKEN.exec(text))) { out += esc(text.slice(p, m.index)) + `<span class="${m[1] ? 'c' : m[2] ? 's' : m[3] ? 'n' : 'k'}">${esc(m[0])}</span>`; p = TOKEN.lastIndex; }
    return out + esc(text.slice(p));
  })() + '\n';
  starts = [0]; for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) starts.push(i + 1);
  gutter.innerHTML = starts.map((_, i) => `<button type="button" tabindex="-1" data-line="${i + 1}" title="What did line ${i + 1} do?">${i + 1}</button>`).join('');
}
function marksNever(ranges) {
  if (!ranges) return;
  gutter.querySelectorAll('.never').forEach(b => { b.className = ''; b.title = `What did line ${b.dataset.line} do?`; });
  for (const [a, b] of ranges) for (let l = lineOf(a); l <= lineOf(Math.max(a, b - 1)); l++) { const e = gutter.children[l], first = starts[l] + lineText(l).search(/\S/); if (e && lineText(l).trim() && first >= a && first < b) { e.className = 'never'; e.title = `Line ${l + 1} has not run. Why not?`; } }
}
const lineOf = pos => { let lo = 0, hi = starts.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (starts[m] <= pos) lo = m; else hi = m - 1; } return lo; };
function setText(t) { text = t; edit.value = t; paintCode(); unlight(); }

let last = null;
function light(spans) {
  last = spans;
  document.body.classList.add('asking');
  const frag = document.createDocumentFragment();
  const top = Math.max(...spans.map(s => s.w), 0);
  const lines = new Set();
  for (const s of spans) {
    if (s.file !== main || s.end <= s.start) continue;
    if (s.w >= top - 0.001) lines.add(lineOf(s.start));
    let a = s.start;
    for (let l = lineOf(a); a < s.end && l < starts.length; l++) {
      const b = Math.min(s.end, l + 1 < starts.length ? starts[l + 1] - 1 : text.length);
      if (b > a) {
        const e = document.createElement('span');
        e.textContent = text.slice(a, b);
        e.style.left = `${(a - starts[l]) * cw}px`; e.style.top = `${l * LH}px`;
        e.style.opacity = Math.max(0.3, Math.min(1, s.w ** 2.2)).toFixed(2);
        if (s.w > 0.9) e.className = 'bright';
        frag.append(e);
      }
      a = b + 1;
      if (l - lineOf(s.start) > 30) break;
    }
  }
  for (const l of lines) { const e = document.createElement('span'); e.className = 'line'; e.style.left = '-8px'; e.style.top = `${l * LH}px`; e.style.width = `${(lineText(l).length + 2) * cw}px`; frag.prepend(e); }
  lit.replaceChildren(frag);
}
const lineText = l => text.slice(starts[l], l + 1 < starts.length ? starts[l + 1] - 1 : text.length);
function unlight() { last = null; document.body.classList.remove('asking'); lit.replaceChildren(); threads(null); }

let revealTimer = 0;
function reveal(spans, wait) { // bring the brightest line into view
  clearTimeout(revealTimer);
  const s = spans.filter(x => x.file === main).sort((a, b) => b.w - a.w)[0];
  if (!s) return;
  const go = () => {
    const y = TOP + lineOf(s.start) * LH, h = code.clientHeight;
    if (y > code.scrollTop + 40 && y < code.scrollTop + h - 60) return;
    code.classList.add('glide');
    code.scrollTo({ top: Math.max(0, y - h * 0.4), left: 0 });
    let n = 0; const follow = () => { if (last && at) threads(asked && !hoveringStage ? null : at, last); if (n++ < 40) requestAnimationFrame(follow); else code.classList.remove('glide'); };
    follow();
  };
  if (wait) revealTimer = setTimeout(go, wait); else go();
}
let hoveringStage = false;
stage.addEventListener('pointerenter', () => { hoveringStage = true; });
stage.addEventListener('pointerleave', () => { hoveringStage = false; });

// ---- chalk lines -------------------------------------------------------------------------------------------------------

const gy = (y, low) => low - 12 + (y - low) * 0.3;
function threads(from, spans, origin) {
  const g = $('lines');
  if (!from && !origin) { g.replaceChildren(); return; }
  let x0, y0;
  if (origin) { x0 = origin.x; y0 = origin.y; } else { const r = frame.getBoundingClientRect(); const p = from.edge || from; x0 = r.left + p.x; y0 = r.top + p.y; }
  const box = code.getBoundingClientRect(), sheet = $('sheet').getBoundingClientRect();
  const ends = [];
  const used = new Set();
  for (const s of spans.filter(q => q.file === main).sort((a, b) => b.w - a.w)) {
    const l = lineOf(s.start);
    if (used.has(l)) continue;
    used.add(l);
    // from the end of the line, so that no thread runs across the code it is about
    const x = sheet.left + LEFT + lineText(l).trimEnd().length * cw + 6, y = sheet.top + TOP + l * LH + LH / 2;
    if (y < box.top + 4 || y > box.bottom - 4) continue;
    ends.push({ x: Math.min(x, box.right - 6), y, w: s.w });
    if (ends.length >= 5) break;
  }
  const NS = 'http://www.w3.org/2000/svg';
  const kids = [];
  ends.forEach((e, i) => {
    const p = document.createElementNS(NS, 'path');
    const narrow = matchMedia('(max-width: 900px)').matches;
    const d = (x0 - e.x) * 0.45, gx = box.right + 16, low = $('stage').getBoundingClientRect().bottom;
    // from below the picture, go up between the two columns, so that the text there stays readable
    const round = !origin && e.y > low && gy(e.y, low);
    p.setAttribute('d', narrow ? `M${x0} ${y0} C${x0} ${(y0 + e.y) / 2} ${e.x} ${(y0 + e.y) / 2} ${e.x} ${e.y}` : round ? `M${x0} ${y0} C${x0 - (x0 - gx) * 0.5} ${y0} ${gx} ${y0 + (round - y0) * 0.35} ${gx} ${round} S${Math.min(gx, e.x + (gx - e.x) * 0.9)} ${e.y} ${e.x} ${e.y}` : `M${x0} ${y0} C${x0 - d} ${y0} ${e.x + d} ${e.y} ${e.x} ${e.y}`);
    p.setAttribute('stroke-width', i === 0 ? 2.6 : 1.7);
    p.setAttribute('opacity', i === 0 ? 1 : (0.75 * e.w).toFixed(2));
    kids.push(p);
  });
  if (ends.length) { const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', x0); c.setAttribute('cy', y0); c.setAttribute('r', 4); kids.push(c); }
  g.replaceChildren(...kids);
}

// ---- pointing at the code ----------------------------------------------------------------------------------------------

let pointed = null, pointTimer = 0;
edit.addEventListener('pointermove', e => {
  if (e.buttons) return;
  const r = edit.getBoundingClientRect();
  const l = Math.floor((e.clientY - r.top) / LH), c = Math.floor((e.clientX - r.left) / cw);
  const pos = l >= 0 && l < starts.length && c >= 0 && c < lineText(l).length ? starts[l] + c : null;
  const word = pos === null || /\s/.test(text[pos]) ? null : pos;
  if (word === pointed) return;
  pointed = word;
  clearTimeout(pointTimer);
  pointTimer = setTimeout(async () => {
    if (pointed === null || document.activeElement === edit && typing) { call('unreach'); if (asked) light(asked.light); else unlight(); return; }
    const p = pointed;
    const re = await call('reach', main, p);
    if (p !== pointed) return;
    if (!re) { if (asked) light(asked.light); else unlight(); return; }
    light([{ file: main, start: re.node.start, end: re.node.end, w: 1 }]);
    threads(null);
    if (!asked) hint(reachText(re));
  }, 40);
});
edit.addEventListener('pointerleave', () => { pointed = null; clearTimeout(pointTimer); call('unreach'); if (asked) light(asked.light); else { unlight(); hint(); } });
function reachText(re) {
  const n = re.layers, what = [];
  if (n) what.push(`${n} ${n === 1 ? 'shape' : 'shapes'} in the picture`);
  if (re.prints) what.push(`${re.prints} printed ${re.prints === 1 ? 'line' : 'lines'}`);
  const c = text.slice(re.node.start, re.node.end).split('\n')[0].slice(0, 40);
  if (!what.length) return `\`${c}\` has not reached anything you can see.`;
  return re.how === 'inside' ? `\`${c}\` made ${what.join(' and ')}.` : `\`${c}\` had a part in ${what.join(' and ')}.`;
}

gutter.addEventListener('click', async e => {
  const b = e.target.closest('button');
  if (!b) return;
  const r = await call('line', main, +b.dataset.line);
  if (!r) return;
  asked = { light: spansOf(r.steps), questions: [], key: null };
  light(asked.light); threads(null);
  showStory(r.steps, r.title);
});

// ---- the answer --------------------------------------------------------------------------------------------------------

function hint(t) { $('hint').innerHTML = ticks(t || program.hint); $('hint').hidden = false; }
function clearAnswer() { $('questions').replaceChildren(); $('story').replaceChildren(); hint(); }
function ask(questions, key, steps) {
  $('hint').hidden = true;
  $('questions').replaceChildren(...questions.map(q => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = q.q; b.setAttribute('aria-pressed', q.key === key);
    b.onclick = async () => { ask(questions, q.key, await call('answer', q.key)); };
    return b;
  }));
  showStory(steps);
}
const spansOf = steps => { const s = steps[0]; return s && s.start !== undefined ? [{ file: s.file, start: s.start, end: Math.min(s.end, s.start + 200), w: 1 }] : []; };

function showStory(steps, title) {
  story = steps || [];
  $('hint').hidden = !title;
  if (title) { $('hint').textContent = title; $('questions').replaceChildren(); }
  $('story').replaceChildren(...story.map((_, i) => stepView(story, i, {
    doc: document, source: () => text, follow,
    columns: () => Math.floor(($('right').clientWidth - 26 - 24) / charWidth14()),
    enter: (s, li) => { light([{ file: s.file, start: s.start, end: s.end, w: 1 }, ...s.marks.map(m => ({ file: s.file, start: m.start, end: m.end, w: 0.95 }))]); reveal(last, 0); stepThread(li, s); },
    leave: () => { if (asked) light(asked.light); threads(null); },
  })));
}
function stepThread(li, s) {
  const r = li.getBoundingClientRect();
  requestAnimationFrame(() => threads(null, [{ file: s.file, start: s.start, end: s.end, w: 1 }], { x: r.left + 9, y: r.top + 14 }));
}
async function follow(i, id) {
  if (!id) return;
  const more = await call('story', id);
  story[i].followed = id;
  showStory([...story.slice(0, i + 1), ...more]);
}

let w14 = 0;
function charWidth14() { if (w14) return w14; const e = document.createElement('span'); e.style.cssText = 'font:14px var(--mono);position:absolute;visibility:hidden;white-space:pre'; e.textContent = 'x'.repeat(100); document.body.append(e); w14 = e.getBoundingClientRect().width / 100; e.remove(); return w14 || 8.4; }


// ---- controls ----------------------------------------------------------------------------------------------------------

function draw() {
  $('play').textContent = playing ? 'Pause' : 'Play';
  $('use').setAttribute('aria-pressed', using);
  $('use').textContent = using ? 'Back to asking' : 'Use the program';
  if (playing) { fresh = false; $('scrub').max = 1000; $('scrub').value = 1000; $('timelabel').textContent = 'Rewind'; }
}
$('play').onclick = () => { if (playing) { playing = false; call('pause'); showMoments(); } else { playing = true; asked = null; clearAnswer(); unlight(); call('play'); } draw(); };
$('step').onclick = async () => { playing = false; draw(); await call('step'); fresh = false; $('scrub').value = $('scrub').max; $('timelabel').textContent = 'Rewind'; showMoments(); };
$('use').onclick = () => setUse(!using);
function setUse(on) { using = on; asked = null; clearAnswer(); unlight(); call('mode', on ? 'use' : 'ask'); if (on) { playing = true; frame.focus(); hint(program.use || 'The pointer and the keys belong to the program now. Press Escape to ask again.'); } draw(); }
let how = 'pictures', fresh = false, fetching = null;
// How many pictures (or strokes) are there to go back to? The handle stays where it is, in proportion.
function showMoments() {
  if (fetching) return fetching;
  fetching = call('moments').then(m => {
    fetching = null;
    if (!m || !m.n) return;
    const share = +$('scrub').value / Math.max(1, +$('scrub').max);
    how = m.how; fresh = true;
    $('scrub').max = m.n - 1; $('scrub').value = Math.round(share * (m.n - 1));
  });
  return fetching;
}
$('scrub').addEventListener('input', async () => {
  if (!fresh) { playing = false; $('play').textContent = 'Play'; await call('pause'); await showMoments(); }
  const i = +$('scrub').value;
  asked = null; clearAnswer(); unlight();
  $('timelabel').textContent = `${how === 'strokes' ? 'stroke' : 'picture'} ${i + 1}`;
  call('seek', i);
});

function say(t, bad, line) {
  status.textContent = t; status.className = bad ? 'bad' : '';
  $('stage').classList.toggle('stale', !!bad); // the picture is still the one from before
  gutter.querySelectorAll('.bad').forEach(b => b.classList.remove('bad'));
  if (line) gutter.children[line - 1]?.classList.add('bad');
}

let typing = false, typeTimer = 0, wrote = false;
edit.addEventListener('input', () => {
  typing = true; wrote = true;
  text = edit.value;
  paintCode(); unlight();
  clearTimeout(typeTimer);
  typeTimer = setTimeout(() => { typing = false; program = { ...program, name: program.name }; save(); start(); }, 500);
});
edit.addEventListener('keydown', e => {
  // Tab writes spaces for somebody who is writing, and moves on for somebody who is only passing through
  if (e.key === 'Tab' && !e.shiftKey && wrote) { e.preventDefault(); document.execCommand('insertText', false, '  '); }
  if (e.key === 'Escape') edit.blur();
});
edit.addEventListener('focus', () => { typing = false; wrote = false; });
addEventListener('scroll', () => { if (last && at && hoveringStage) threads(at, last); else threads(null); }, { passive: true });
code.addEventListener('scroll', () => { if (last && at && hoveringStage) threads(at, last); });
addEventListener('resize', measure);
addEventListener('keydown', e => { if (e.key === 'Escape' && document.activeElement !== edit) { if (using) setUse(false); else call('drop'); } });

function measure() { const e = document.createElement('span'); e.textContent = 'x'.repeat(200); e.style.cssText = 'position:absolute;visibility:hidden'; base.append(e); cw = e.getBoundingClientRect().width / 200; e.remove(); }

// ---- which program? ----------------------------------------------------------------------------------------------------

async function pack(s) { const b = new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('deflate-raw'))); const u = new Uint8Array(await b.arrayBuffer()); let o = ''; for (const c of u) o += String.fromCharCode(c); return btoa(o).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
async function unpack(s) { const b = Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)); return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text(); }
async function save() {
  const same = programs.find(p => p.id === program.id && p.code === text);
  history.replaceState(null, '', same ? `#${program.id}` : `#${program.id}:${await pack(text)}`);
}
function tabs() {
  $('tabs').replaceChildren(...programs.map(p => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = p.name;
    if (p.id === program.id) b.setAttribute('aria-current', 'true');
    b.onclick = () => { show(p, p.code); history.replaceState(null, '', `#${p.id}`); };
    return b;
  }));
}
function show(p, src) { program = p; tabs(); setText(src); code.scrollTo(0, 0); hint(); $('questions').replaceChildren(); $('story').replaceChildren(); if (frame && p.kind !== 'text') { /* the old picture stays until the new one is ready */ } start(); }

document.querySelectorAll('.term').forEach(t => { t.innerHTML = window.TERMS?.[t.id] || t.innerHTML; });
async function fromAddress() {
  const [id, packed] = decodeURIComponent(location.hash.slice(1)).split(':');
  const chosen = programs.find(p => p.id === id) || programs[0];
  let src = chosen.code;
  if (packed) { try { src = await unpack(packed); } catch { /* a damaged link: show the original */ } }
  show(chosen, src);
}
await document.fonts.ready.catch(() => {});
try { await document.fonts.load('14px "Rec Code"'); } catch { /* the fallback will do */ }
await fromAddress();
addEventListener('hashchange', fromAddress); // a link opened in a page that is already open; our own changes do not get here
measure();
addEventListener('drop', async e => { e.preventDefault(); const f = e.dataTransfer?.files[0]; if (f) { const t = await f.text(); show({ ...programs.at(-1), kind: /\.html?$/i.test(f.name) ? 'html' : programs.at(-1).kind, file: f.name }, t); } });
addEventListener('dragover', e => e.preventDefault());
window.because = { call, get frame() { return frame; }, get story() { return story; } };
