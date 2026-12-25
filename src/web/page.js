// Inside a real page, served by `because page.html`: hold Alt and click on anything, or press the button in the corner,
// and a panel tells where it came from.

import { lens } from './frame.js';
import { stepView, ticks } from './story-view.js';
import { instrument } from '../instrument.js';
import PANEL_STYLE from './panel.css';

const win = window, doc = document;
let host = null;
const realConsole = { log: console.log.bind(console), info: console.info.bind(console), warn: console.warn.bind(console), error: console.error.bind(console), debug: console.debug.bind(console) };
const L = lens(win, onEvent);
const h = L.watch({ clock: true, keepRaw: true, budgetMs: 20000, onPrint: p => { const f = realConsole[p.level] || realConsole.log; f(...(p.raw || p.parts.map(x => x.text))); }, onError: rec => { realConsole.error(rec.error || rec.message); failure(rec); } }, e => e.composedPath && e.composedPath().includes(host));

let root = null, asking = false, story = [], questions = [], w14 = 8.4;
const $ = id => root.getElementById(id);

function build() {
  if (host) return;
  host = doc.createElement('because-panel');
  host.setAttribute('data-because', '');
  root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>${PANEL_STYLE}</style><button id="ask" type="button">Ask why</button>
    <aside id="panel" hidden><div id="bar"><b>because</b><button id="play" type="button">Pause</button><button id="close" type="button">Close</button></div>
    <p id="hint"></p><div id="questions"></div><ol id="story"></ol></aside>`;
  doc.documentElement.append(host);
  $('ask').onclick = () => set(!asking);
  $('close').onclick = () => set(false);
  $('play').onclick = () => { if (h.clock.playing) L.api.pause(); else L.api.play(); draw(); };
  const m = doc.createElement('span'); m.style.cssText = 'font:13px ui-monospace,Menlo,Consolas,monospace;position:absolute;visibility:hidden;white-space:pre'; m.textContent = 'x'.repeat(100); root.append(m); w14 = m.getBoundingClientRect().width / 100 || 8; m.remove();
}
function set(on) {
  build();
  asking = on;
  L.api.mode(on ? 'ask' : 'use');
  $('panel').hidden = !on;
  $('ask').hidden = on;
  if (on) { story = []; questions = []; say('Point at something on the page and click.'); paint(); } else L.api.drop();
  draw();
}
function draw() { $('play').textContent = h.clock.playing ? 'Pause' : 'Play'; }
function say(t) { $('hint').innerHTML = ticks(t); $('hint').hidden = !t; }
function paint(key) {
  $('questions').replaceChildren(...questions.map(q => { const b = doc.createElement('button'); b.type = 'button'; b.textContent = q.q; b.setAttribute('aria-pressed', q.key === key); b.onclick = () => { story = L.api.answer(q.key); paint(q.key); }; return b; }));
  $('story').replaceChildren(...story.map((_, i) => stepView(story, i, {
    doc, names: true, source: f => h.files[f].shown, columns: () => Math.floor((($('panel').clientWidth || Math.min(520, win.innerWidth)) - 90) / w14), // it may not be on show yet
    follow: (k, id) => { story[k].followed = id; story = [...story.slice(0, k + 1), ...h.story(id)]; paint(key); },
  })));
}
function onEvent(d) {
  if (d.ev === 'pick') { questions = d.questions; story = d.steps; say(questions.length ? '' : 'The program did not make this; it is part of the page itself.'); paint(d.key); draw(); }
  if (d.ev === 'drop' && host) { questions = []; story = []; say(d.on === 'canvas' ? 'Nothing has been painted on this spot.' : d.on ? 'The program did not make this; it is part of the page itself.' : 'Point at something on the page and click.'); paint(); }
  if (d.ev === 'held' || d.ev === 'leave') draw();
  if (d.ev === 'escape' && asking) set(false);
}
function failure(rec) {
  if (!rec.id) return;
  build();
  $('ask').textContent = 'Something went wrong. Ask why';
  $('ask').className = 'bad';
  $('ask').onclick = () => { set(true); $('ask').textContent = 'Ask why'; $('ask').className = ''; $('ask').onclick = () => set(!asking); questions = []; story = h.errorStory(rec.id); say(rec.message); paint(); };
}
win.addEventListener('keydown', e => { if (e.key === 'Alt' && !asking && !e.repeat) { build(); held = true; L.api.mode('ask'); } }, true);
win.addEventListener('keyup', e => { if (e.key === 'Alt' && held) { held = false; if (!asking) { if (story.length) { asking = true; $('panel').hidden = false; $('ask').hidden = true; draw(); } else L.api.mode('use'); } } }, true);
let held = false;

function exec(js) { const s = doc.createElement('script'); s.textContent = js; (doc.head || doc.documentElement).append(s); s.remove(); }
win.__because = {
  h,
  /** A classic script, or one written in the page. `src` has the length of the whole file; what is not script is blank. */
  classic(src, name, shown) {
    let js;
    try { js = h.rewrite(src, { name, url: new URL(name, doc.baseURI).href, shown }); } catch (e) { realConsole.warn(`because: could not follow ${name}: ${e.message}`); js = src; }
    exec(js);
  },
  /** A module has been rewritten by the server; do the same here, to know its places. */
  adopt(base, src, name, url) {
    const file = { id: h.files.length, name, url: new URL(url, doc.baseURI).href, shown: src };
    const t = []; t.length = base;
    instrument(src, { sites: t, file, sourceType: 'module' });
    for (let i = base; i < t.length; i++) h.rt.sites[i] = t[i];
    h.files.push(file);
    h.rt.trace.sitesUpTo(h.rt.sites.length);
  },
};
if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', build); else build();
