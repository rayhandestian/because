// Where did this word on the page come from? Who put this element here, and who gave it its colour?

export function installDom(rt, win) {
  const { host, shadows } = rt;
  const { Node, Element, CSSStyleDeclaration, DOMTokenList } = win;
  if (!Node) return null;

  const wasClassify = host.classify;
  host.classify = o => (o instanceof Node ? 'element' : o instanceof CSSStyleDeclaration ? 'style' : o instanceof DOMTokenList ? 'classes' : wasClassify ? wasClassify(o) : null);

  // attributes and texts that arrive through methods rather than assignments
  const attrs = sh => sh.attrs || (sh.attrs = new Map());
  const texts = sh => sh.texts || (sh.texts = []);
  const wasCalled = host.called;
  host.called = (sh, f, o, args, ids, id, r) => {
    if (sh.kind === 'element') {
      const n = f.name;
      switch (n) {
        case 'setAttribute': attrs(sh).set(String(args[0]).toLowerCase(), { id, a: ids[1] }); break;
        case 'createElement': case 'createElementNS': case 'cloneNode': case 'importNode': if (r) rt.shadowOf(r).origin = id; break;
        case 'createTextNode': if (r) { const t = rt.shadowOf(r); t.origin = id; t.data = { id, a: ids[0] }; } break;
        case 'append': case 'prepend': case 'appendChild': case 'insertBefore': case 'replaceChildren': case 'before': case 'after': case 'replaceWith': case 'replaceChild':
          args.forEach((a, i) => { if (a instanceof Node) rt.shadowOf(a).placed = id; else if (typeof a === 'string') texts(sh).push({ id, a: ids[i], text: a, html: false }); });
          break;
        case 'insertAdjacentHTML': case 'insertAdjacentText': texts(sh).push({ id, a: ids[1], text: String(args[1]), html: n === 'insertAdjacentHTML' }); break;
        case 'write': case 'writeln': texts(sh).push({ id, a: ids[0], text: String(args[0]), html: true }); break;
      }
      return;
    }
    if (sh.kind === 'style' && f.name === 'setProperty') { attrs(sh).set(String(args[0]), { id, a: ids[1] }); return; }
    if (sh.kind === 'classes') { attrs(sh).set('class', { id, a: ids[0] }); return; }
    if (wasCalled) wasCalled(sh, f, o, args, ids, id, r);
  };

  // All the ways a text can have been put below `q`, newest first.
  function sources(q) {
    const sh = shadows.get(q);
    if (!sh) return [];
    const out = [];
    for (const k of ['textContent', 'innerText', 'innerHTML', 'outerHTML', 'data', 'nodeValue', 'value', 'title', 'placeholder']) {
      const id = sh.get(k);
      if (id > 0) out.push({ id, a: id, text: String(rt.valueOf(id)), html: /HTML$/.test(k), prop: k });
    }
    if (sh.texts) out.push(...sh.texts);
    if (sh.data) out.push({ id: sh.data.id, a: sh.data.a, text: String(rt.valueOf(sh.data.a)), html: false });
    return out.sort((a, b) => b.id - a.id);
  }

  /** The row that supplied character `at` of a text node: { id, at, put } */
  // Without `at`, the question is about the whole text; if it came in with other text around it, its last letter stands for it.
  function textSource(t, at) {
    if (at === undefined) {
      const s = textSource(t, t.data.trimEnd().length - 1);
      return s && !s.within ? { ...s, at: undefined } : s;
    }
    const own = sources(t)[0];
    if (own) return { id: own.a, at, put: own.id };
    let best = null;
    for (let q = t.parentNode, depth = 0; q && depth < 60; q = q.parentNode, depth++) {
      for (const s of sources(q)) {
        if (best && best.put > s.id) continue;
        if (!s.html) { if (depth === 0) { const o = s.text.indexOf(t.data); if (o >= 0) best = { id: s.a, at: o + at, put: s.id, within: s.text !== t.data }; } continue; }
        const o = inHtml(s.text, q, t);
        if (o !== null) best = { id: s.a, at: o + at, put: s.id, within: s.text !== t.data };
      }
    }
    return best;
  }
  // Find the text of `t` in the HTML that was given to its ancestor `q`.
  function inHtml(html, q, t) {
    const words = t.data.trim().split(/\s+/)[0] || '';
    let from = 0;
    const p = t.parentNode;
    if (p !== q) {
      const all = [...q.querySelectorAll('*')], i = all.indexOf(p);
      const tag = nthTag(html, i, all);
      if (tag === null) return null;
      from = tag;
    }
    for (let s = t.previousSibling; s; s = s.previousSibling) {
      if (s.nodeType === 1) { const all = [...q.querySelectorAll('*')]; const e = nthTag(html, all.indexOf(s), all); if (e !== null) { const c = html.toLowerCase().indexOf(`</${s.nodeName.toLowerCase()}`, e); if (c >= 0) from = html.indexOf('>', c) + 1; } break; }
    }
    const raw = html.indexOf(t.data, from);
    if (raw >= 0) return raw;
    const w = html.indexOf(words, from);
    return w >= 0 ? w - t.data.indexOf(words) : null;
  }
  // The position just after the start tag of the i-th element; elements the browser added itself are skipped.
  function nthTag(html, i, all) {
    if (i < 0) return null;
    const re = /<([a-zA-Z][\w-]*)(?:"[^"]*"|'[^']*'|[^'">])*>/g;
    let m, k = 0;
    while ((m = re.exec(html))) {
      while (k < all.length && all[k].nodeName.toLowerCase() !== m[1].toLowerCase()) k++;
      if (k === i) return re.lastIndex;
      k++;
      if (k > i) return null;
    }
    return null;
  }

  /** What can be asked about an element: [{ q, id, at? }] */
  function about(e) {
    const out = [];
    const sh = shadows.get(e);
    const st = e.style ? shadows.get(e.style) : null;
    if (st) {
      for (const k of Object.keys(st.ids)) if (st.ids[k] > 0 && k !== 'cssText') out.push({ q: `Why is its ${dashed(k)} ${rt.valueOf(st.ids[k])}?`, id: st.ids[k], kind: 'style' });
      if (st.ids.cssText > 0) out.push({ q: 'Why does it look like this?', id: st.ids.cssText, kind: 'style' });
      if (st.attrs) for (const [k, v] of st.attrs) out.push({ q: `Why is its ${k} ${rt.valueOf(v.a)}?`, id: v.a, kind: 'style' });
    }
    if (sh) {
      for (const k of ['className', 'hidden', 'src', 'href', 'value', 'checked', 'disabled', 'id']) { const id = sh.get(k); if (id > 0) out.push({ q: `Why is its ${k === 'className' ? 'class' : k} ${short(rt.valueOf(id))}?`, id, kind: 'attr' }); }
      if (sh.attrs) for (const [k, v] of sh.attrs) out.push({ q: `Why is its ${k} ${short(rt.valueOf(v.a))}?`, id: v.a, kind: 'attr' });
    }
    const cl = e.classList ? shadows.get(e.classList) : null;
    if (cl && cl.attrs) for (const v of cl.attrs.values()) out.push({ q: `Why does it have the class ${short(rt.valueOf(v.a))}?`, id: v.a, kind: 'attr' });
    return out;
  }
  /** The row that put this element (or the nearest ancestor we know about) on the page. */
  function placed(e) {
    for (let q = e; q && q.nodeType !== 9; q = q.parentNode) {
      const sh = shadows.get(q);
      if (sh && sh.placed) return { id: sh.placed, el: q };
      const s = q.parentNode && sources(q.parentNode).find(x => x.html);
      if (s) return { id: s.id, el: q };
    }
    return null;
  }
  const dashed = k => k.replace(/[A-Z]/g, c => '-' + c.toLowerCase());
  const short = v => { const s = String(v); return s.length > 24 ? s.slice(0, 23) + '…' : s; };
  void Element;
  return { textSource, about, placed, sources };
}
