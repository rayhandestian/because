// Rewrites a JavaScript program so that it does exactly what it did before and also keeps a history.
//
// The idea: every expression leaves, in `B.t`, the number of the history entry that explains the value it has just
// produced. JavaScript evaluates arguments from left to right, so
//
//     a + f(b)     becomes     B.add(site, a, a_$, B.f1(site, f, …, b, b_$), B.t)
//
// and every value arrives together with its explanation, without being wrapped or changed. Each variable `x` gets a
// companion `x_$` in the same scope that holds the entry for its present value; properties of objects keep theirs in a
// side table (see runtime.js). `B.k` is the entry for "why is this code running at all": the last condition that let
// us through, or the call that brought us here.
//
// Negative numbers stand for places in the source that need no entry of their own, such as a literal.

import * as acorn from '../vendor/acorn.mjs';
import { analyse, hasUseStrict } from './scope.js';

// a program may have put things on Object.prototype, and the parser loops over objects
Object.setPrototypeOf(acorn.defaultOptions, null);
Object.setPrototypeOf(acorn.Node.prototype, null);

const NL = l => '\u0001' + l + '\u0002'; // "the text after this was on line l"; resolved at the end

const BIN = {
  '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '%': 'mod', '**': 'exp', '&': 'and', '|': 'or', '^': 'xor',
  '<<': 'shl', '>>': 'shr', '>>>': 'ushr', '==': 'eq', '!=': 'ne', '===': 'seq', '!==': 'sne',
  '<': 'lt', '>': 'gt', '<=': 'le', '>=': 'ge', in: 'in', instanceof: 'inst',
};

export function parse(src, sourceType, opts = {}) {
  const comments = [];
  const ast = acorn.parse(src, {
    ecmaVersion: 'latest', sourceType: sourceType === 'module' ? 'module' : 'script', locations: true,
    allowReturnOutsideFunction: sourceType === 'commonjs', allowAwaitOutsideFunction: sourceType === 'module',
    allowHashBang: true, onComment: opts.comments ? comments : undefined,
  });
  ast.comments = comments;
  return ast;
}

/**
 * @param {string} src
 * @param {{sites: object[], file: object, sourceType?: 'module'|'script'|'commonjs'}} o
 *   `sites` is the table shared by all files; `file` is kept with every site and gets `ast` and `src`.
 */
export function instrument(src, { sites, file, sourceType = 'script' }) {
  const ast = parse(src, sourceType);
  file.src = src;
  file.ast = ast;
  file.sourceType = sourceType;
  file.firstSite = sites.length;
  const root = analyse(ast, sourceType);
  const code = new Writer(src, ast, root, sites, file).program();
  file.lastSite = sites.length;
  return code;
}

const EMPTY = new Set();

class Writer {
  constructor(src, ast, root, sites, file) {
    Object.assign(this, { src, ast, root, sites, file });
    let n = '';
    if (src.includes('_b$.')) throw new Error('because: this file has already been rewritten');
    while (src.includes('_$' + n + 't') || new RegExp(`[\\w$]_\\$${n}(?![\\w$])`).test(src)) n = (+n || 0) + 1;
    this.B = '_b$';
    this.T = this.B + '.t';
    this.K = this.B + '.k';
    this.sfx = '_$' + n;
    this.tmp = '_$' + n + 't' + file.id + '_';
    this.count = 0;
    this.ctx = null;
    this.esc = new Map();
  }

  site(type, node, extra) {
    const s = { type, node, file: this.file };
    if (extra) Object.assign(s, extra);
    this.sites.push(s);
    const id = this.sites.length - 1;
    if (node.sid === undefined) node.sid = id;
    return id;
  }
  raw(node) { return this.src.slice(node.start, node.end); }
  temp() { const t = this.tmp + this.count++; this.ctx.temps.push(t); return t; }

  // ---- whole program -----------------------------------------------------------------------------------------------

  program() {
    const { ast, root, B } = this;
    const fsite = this.site('PROGRAM', ast);
    this.fsite = fsite;
    this.ctx = { kind: 'program', temps: [], parent: null, node: ast, strict: root.strict, thisId: null };
    let i = 0, head = '';
    if (this.src.startsWith('#!')) head = /^#![^\n\r\u2028\u2029]*/.exec(this.src)[0];
    let dirs = '';
    while (i < ast.body.length && ast.body[i].directive !== undefined) dirs += this.raw(ast.body[i++]).replace(/;?$/, ';');
    this.exports = [];
    this.forwards = []; // [name, file, name there]
    this.first = '';
    const reg = this.hoisted(root);
    let body = '';
    for (; i < ast.body.length; i++) body += this.S(ast.body[i]);
    let pre = '';
    if (this.ctx.temps.length) pre += `${root.kind === 'module' || this.file.sourceType === 'commonjs' ? 'let' : 'var'} ${this.ctx.temps.join(',')};`;
    pre += `${B}.go(${fsite});`;
    if (root.kind === 'module') {
      const ex = this.exports.map(([out, id]) => `${JSON.stringify(out)}:()=>${id}`).join(',');
      pre += `${B}.ex(${fsite},{${ex}},${JSON.stringify(this.forwards)});`;
    }
    const code = dirs + pre + this.first + reg + body;
    if (head) return head + '\n' + this.lines(code, 2);
    return this.lines(code, 1);
  }

  // Put line breaks back, so that every statement is on the line it came from and stack traces stay true.
  lines(code, line) {
    if (this.src.includes('\u0001')) return code.replace(/\u0001\d+\u0002/g, '');
    let out = '';
    let at = 0;
    const re = /\u0001(\d+)\u0002/g;
    let m;
    while ((m = re.exec(code))) {
      const part = code.slice(at, m.index);
      for (let i = part.indexOf('\n'); i >= 0; i = part.indexOf('\n', i + 1)) line++;
      out += part;
      const want = +m[1];
      if (want > line) { out += '\n'.repeat(want - line); line = want; }
      at = re.lastIndex;
    }
    return out + code.slice(at);
  }

  // ---- variables ---------------------------------------------------------------------------------------------------

  declSite(b) {
    if (!b.sid) b.sid = this.site('DECL', b.decl || b.node, { name: b.name, bind: b });
    return b.sid;
  }
  isStatic(b) {
    if (b.writes) return false;
    switch (b.kind) {
      case 'function': case 'class': case 'fname': return true;
      case 'const': case 'let': return !!(b.decl.init && b.decl.id === b.node && isLiteral(b.decl.init));
      default: return false;
    }
  }
  idOf(b) {
    if (b.kind === 'function' || b.kind === 'class' || b.kind === 'fname') {
      if (this.isStatic(b)) return '-' + this.fnSite(b.node);
    } else if (this.isStatic(b)) return '-' + this.declSite(b);
    if (b.kind === 'param') {
      let c = this.ctx, inside = false;
      while (c && c.node !== b.scope.node) { if (c.kind === 'default') inside = c; c = c.parent; }
      if (inside) return inside === this.ctx && b.index !== undefined ? `${this.B}.hi(${b.index},${b.name})` : '-' + (b.sid || this.fsite);
    }
    if (this.taking && this.taking.has(b)) return '-' + this.site('SAME', b.node); // `{ a, b = a }`: a's companion comes later
    return b.name + this.sfx;
  }
  fnSite(node) {
    if (node.fsid === undefined) {
      const t = node.type.startsWith('Class') ? 'CLASS' : 'FN';
      node.fsid = this.site(t, node);
    }
    return node.fsid;
  }
  // Companions that are not declared next to their variable: functions and classes that get reassigned, `var`s.
  hoisted(scope) {
    let out = '';
    const isFn = scope === scope.fn;
    const names = [];
    for (const b of scope.vars.values()) {
      if (b.kind === 'function') {
        if (!this.isStatic(b)) names.push(`${b.name}${this.sfx}=-${this.fnSite(b.node)}`);
        if (b.node.id && b.node.id.binding === b && (b.escapes || b.writes || b.node.generator || b.node.async || this.exported(b.node))) {
          out += `${this.B}.F(${this.fnSite(b.node)},${b.name});`;
        }
      } else if (b.kind === 'var' && isFn) names.push(`${b.name}${this.sfx}=-${this.declSite(b)}`);
    }
    if (names.length) out = `var ${names.join(',')};` + out;
    return out;
  }
  exported(node) { return node.parent && node.parent.type.startsWith('Export'); }

  thisId() {
    let c = this.ctx;
    while (c && c.arrow) { if (c.kind === 'default') return '-' + this.fsite; c = c.parent; }
    if (c && c.kind === 'function') { c.usesThis = true; return 'this' + this.sfx; }
    return '-' + this.fsite;
  }

  // ---- expressions -------------------------------------------------------------------------------------------------

  // [value, id] where the id may be read right after the value has been computed
  V(node, name) {
    switch (node.type) {
      case 'Literal':
        return [NL(node.loc.start.line) + this.raw(node), '-' + this.site('LIT', node)];
      case 'Identifier': {
        const b = node.binding;
        if (b) {
          if (b.kind === 'import') {
            const s = b.node, spec = b.decl.source.value;
            const what = s.type === 'ImportDefaultSpecifier' ? 'default' : s.type === 'ImportNamespaceSpecifier' ? '*' : keyName(s.imported);
            return [`${this.B}.im(${this.site('IMPORT', node, { bind: b })},${node.name},${JSON.stringify(spec)},${JSON.stringify(what)})`, this.T];
          }
          return [node.name, this.idOf(b)];
        }
        if (node.isArguments) return ['arguments', '-' + this.site('ARGS', node)];
        if (node.name === 'undefined') return ['undefined', '-' + this.site('LIT', node)];
        return [`${this.B}.gv(${this.site('GLOBAL', node, { name: node.name })},${node.name})`, this.T];
      }
      case 'ThisExpression':
        return ['this', this.thisId()];
      case 'TemplateLiteral':
        if (!node.expressions.length) return [this.raw(node), '-' + this.site('LIT', node)];
        break;
      case 'UnaryExpression':
        if (isLiteral(node)) return [this.raw(node), '-' + this.site('LIT', node)];
        break;
      case 'FunctionExpression': case 'ArrowFunctionExpression': {
        const s = this.fnSite(node);
        let code = this.func(node);
        if (!node.id && name !== undefined) code = named(code, name);
        else code = `(${code})`;
        return [`${this.B}.F(${s},${code})`, '-' + s];
      }
      case 'ClassExpression': {
        const s = this.fnSite(node);
        return [`${this.B}.C(${s},(${this.klass(node, name)}))`, '-' + s]; // the parent, if it has to be worked out first, comes with it
      }
      case 'ParenthesizedExpression': return this.V(node.expression, name);
    }
    return [this.E(node, name), this.T];
  }

  // An expression that also leaves its id in B.t. `quiet` means nobody looks at the value.
  E(node, name, quiet) { return NL(node.loc.start.line) + this.expr(node, name, quiet); }
  expr(node, name, quiet) {
    const { B, T, K } = this;
    switch (node.type) {
      case 'Literal': case 'Identifier': case 'ThisExpression': case 'FunctionExpression': case 'ArrowFunctionExpression':
      case 'ClassExpression': {
        const [v, i] = this.V(node, name);
        return i === T ? v : `${B}.v(${v},${i})`;
      }
      case 'ParenthesizedExpression': return this.E(node.expression, name, quiet);
      case 'TemplateLiteral': {
        if (!node.expressions.length) { const [v, i] = this.V(node); return `${B}.v(${v},${i})`; }
        const s = this.site('TPL', node);
        return `${B}.tp(${s},${node.expressions.map(e => this.V(e).join(',')).join(',')})`;
      }
      case 'TaggedTemplateExpression': return this.tagged(node);
      case 'BinaryExpression': {
        const s = this.site('BIN', node);
        if (node.left.type === 'PrivateIdentifier') {
          const [v, i] = this.V(node.right);
          return `${B}.un(${s},#${node.left.name} in (${v}),${i})`;
        }
        const [a, ia] = this.V(node.left), [b, ib] = this.V(node.right);
        return `${B}.${BIN[node.operator]}(${s},${a},${ia},${NL(node.right.loc.start.line)}${b},${ib})`;
      }
      case 'LogicalExpression': return this.logical(node, node.operator, this.V(node.left), () => this.E(node.right));
      case 'ConditionalExpression': {
        const s = this.site('JOIN', node);
        const c = this.site('BRANCH', node, { test: node.test });
        const [t, it] = this.V(node.test);
        return `${B}.j(${s},${K},${B}.c(${c},${t},${it})?${NL(node.consequent.loc.start.line)}${this.E(node.consequent)}:${NL(node.alternate.loc.start.line)}${this.E(node.alternate)},${T})`;
      }
      case 'SequenceExpression': {
        const xs = node.expressions.map((e, i) => this.E(e, undefined, quiet || i < node.expressions.length - 1));
        return `(${xs.join(',')})`;
      }
      case 'UnaryExpression': return this.unary(node);
      case 'UpdateExpression': return this.update(node, quiet);
      case 'AssignmentExpression': return this.assign(node, quiet);
      case 'MemberExpression': return this.chain(node);
      case 'CallExpression': return this.chain(node);
      case 'ChainExpression': return this.chain(node.expression);
      case 'NewExpression': {
        const s = this.site('NEW', node); this.site('NEWRES', node);
        const [c, ic] = this.V(node.callee);
        if (node.arguments.some(a => a.type === 'SpreadElement')) {
          const t = this.temp();
          return `${B}.nS(${s},${c},${ic},${t}=[],${this.list(node.arguments, t)})`;
        }
        return `${B}.nw(${s},${c},${ic}${this.args(node.arguments)})`;
      }
      case 'ObjectExpression': return this.object(node);
      case 'ArrayExpression': return this.array(node);
      case 'AwaitExpression': {
        const s = this.site('AWAIT', node);
        const [v, i] = this.V(node.argument);
        return `${B}.w2(${B}.w1(${s},${K},${v},${i}),await ${B}.wv())`;
      }
      case 'YieldExpression': {
        const s = this.site('YIELD', node);
        const [v, i] = node.argument ? this.V(node.argument) : ['undefined', '-' + s];
        return `${B}.y2(${B}.w1(${s},${K},${v},${i}),yield${node.delegate ? '*' : ''} ${B}.wv())`;
      }
      case 'ImportExpression': {
        const s = this.site('NATIVE', node);
        const [v, i] = this.V(node.source);
        return `${B}.na(${s},import(${v}${node.options ? ',' + this.E(node.options) : ''}),${i})`;
      }
      case 'MetaProperty': return `${B}.na(${this.site('GLOBAL', node, { name: this.raw(node) })},${this.raw(node)},0)`;
      case 'Super': return 'super';
    }
    throw new Error('because: no rule for ' + node.type);
  }

  // Run something as the program wrote it, without looking inside.
  asis(node) { const s = this.site('NATIVE', node); return `${this.B}.na(${s},(${this.B}.nx(${s}),${this.raw(node)}),0)`; }

  logical(node, op, [l, il], right) {
    const { B, T, K } = this;
    const s = this.site('JOIN', node), c = this.site('BRANCH', node, { test: node.left });
    if (op === '&&') return `${B}.j(${s},${K},${B}.c(${c},${l},${il})?${right()}:${B}.sv(),${T})`;
    if (op === '||') return `${B}.j(${s},${K},${B}.c(${c},${l},${il})?${B}.sv():${right()},${T})`;
    return `${B}.j(${s},${K},${B}.cn(${c},${l},${il})?${right()}:${B}.sv(),${T})`;
  }

  unary(node) {
    const { B } = this;
    const s = this.site('UN', node), a = node.argument;
    if (node.operator === 'delete') {
      if (a.type !== 'MemberExpression' || a.object.type === 'Super') return this.asis(node);
      const o = this.temp(), io = this.temp(), k = this.temp();
      const [v, i] = this.V(a.object);
      const [kv, ik] = this.key(a);
      return `(${o}=${v},${io}=${i},${k}=${B}.pk(${kv},${ik}),${B}.de(${s},${o},${io},${k},${B}.t,delete ${o}[${k}]))`;
    }
    if (node.operator === 'typeof' && a.type === 'Identifier' && !a.binding && !a.isArguments) {
      return `${B}.un(${s},typeof ${a.name},-${s})`;
    }
    const [v, i] = this.V(a);
    if (node.operator === '-' || node.operator === '+' || node.operator === '~') return `${B}.${{ '-': 'neg', '+': 'pos', '~': 'not' }[node.operator]}(${s},${v},${i})`;
    return `${B}.un(${s},${node.operator}${/\w/.test(node.operator) ? ' ' : ''}(${v}),${i})`;
  }

  key(m) { // [value, id] of a property name
    if (m.computed) return this.V(m.property);
    return [JSON.stringify(m.property.name), '-' + this.fsite];
  }

  update(node, quiet) {
    const { B, T } = this;
    const a = node.argument, d = node.operator === '++' ? 1 : -1;
    const s = this.site('UPDATE', node);
    if (a.type === 'Identifier') {
      if (!a.binding) {
        const c = `${a.name}=${B}.inc(${s},${B}.gv(${this.site('GLOBAL', a, { name: a.name })},${a.name}),${T},${d})`;
        return quiet || node.prefix ? `${B}.gs(${JSON.stringify(a.name)},${c})` : `(${B}.gs(${JSON.stringify(a.name)},${c}),${B}.old())`;
      }
      const x = a.name, i = this.idOf(a.binding);
      if (a.binding.kind === 'import') return this.asis(node);
      const set = `${x}=${B}.inc(${s},${x},${i},${d}),${this.shadowed(a.binding, T)}`;
      if (quiet) return `(${set})`;
      return node.prefix ? `(${set},${x})` : `(${set},${B}.old())`;
    }
    if (a.type !== 'MemberExpression') return this.asis(node);
    if (a.property.type === 'PrivateIdentifier' || a.object.type === 'Super') {
      const ref = this.ref(a);
      const set = `(${ref.pre}${ref.set(s, [`${B}.inc(${s},${ref.get(this.site('GET', a))},${T},${d})`, T])})`;
      return quiet || node.prefix ? set : `(${set},${B}.old())`;
    }
    const [o, io] = this.V(a.object), [k, ik] = this.key(a);
    this.site('SET', a);
    this.site('GET', a);
    return `${B}.${this.ctx.strict ? 'ui' : 'us'}(${s},${o},${io},${k},${ik},${d},${node.prefix ? 0 : 1})`;
  }

  // `x_$ = id`, or nothing when the binding needs no companion (then it is never assigned either)
  shadowed(b, id) {
    const i = this.idOf(b);
    return i.startsWith('-') ? '0' : `${i}=${id}`;
  }

  // A place in an object that is read and then written: evaluate its parts once.
  ref(m) {
    const { B, T } = this;
    if (m.object.type === 'Super') {
      const k = this.temp();
      const [kv] = this.key(m);
      return { pre: `${k}=${kv},`, get: s => `${B}.na(${s},super[${k}],0)`, set: (s, [v, i]) => `${B}.v(super[${k}]=${v},${i})` };
    }
    const o = this.temp(), io = this.temp();
    const [ov, oi] = this.V(m.object);
    if (m.property.type === 'PrivateIdentifier') {
      const n = '#' + m.property.name;
      return {
        pre: `${o}=${ov},${io}=${oi},`,
        get: s => `${B}.pg(${s},${o},${io},"${n}",${o}.${n})`,
        set: (s, [v, i]) => `${B}.ps(${s},${o},${io},"${n}",${o}.${n}=${v},${i})`,
      };
    }
    if (!m.computed) {
      const n = JSON.stringify(m.property.name);
      return {
        pre: `${o}=${ov},${io}=${oi},`,
        get: s => `${B}.gp(${s},${o},${io},${n})`,
        set: (s, [v, i]) => `${B}.${this.ctx.strict ? 'ss' : 'zs'}(${s},${o},${io},${n},${v},${i})`,
      };
    }
    const k = this.temp(), ik = this.temp();
    const [kv, ki] = this.V(m.property);
    return {
      pre: `${o}=${ov},${io}=${oi},${k}=${B}.po(${o},${kv},${ki}),${ik}=${T},`,
      get: s => `${B}.g(${s},${o},${io},${k},${ik})`,
      set: (s, [v, i]) => `${B}.${this.ctx.strict ? 's' : 'z'}(${s},${o},${io},${k},${ik},${v},${i})`,
    };
  }

  assign(node, quiet) {
    const { B, T } = this;
    const op = node.operator, l = node.left;
    const bare = node.start === l.start; // `(f) = function () {}` gives the function no name
    if (l.type === 'ParenthesizedExpression') return this.asis(node);
    if (l.type === 'ObjectPattern' || l.type === 'ArrayPattern') {
      const v = this.temp(), i = this.temp();
      const [rv, ri] = this.V(node.right);
      const d = this.pattern(l, v, i, 'assign');
      return `(${v}=${rv},${i}=${ri},${d.zero}${d.code}=${B}.ds(${this.site('SPREAD', l, { of: node.right })},${v},${i},${l.type === 'ArrayPattern' ? 1 : 0})${d.after},${B}.v(${v},${i}))`;
    }
    if (l.type === 'Identifier') {
      const b = l.binding, x = l.name;
      if (!b) {
        const q = JSON.stringify(x), s = this.site('DEF', node, { name: x });
        const cur = () => `${B}.gv(${this.site('GLOBAL', l, { name: x })},${x})`;
        if (op === '=') { const [v, i] = this.V(node.right, bare ? x : undefined); return `${B}.gs(${q},${x}=${v},${i},${s})`; }
        if (op === '&&=' || op === '||=' || op === '??=') return this.logical(node, op.slice(0, -1), [cur(), T], () => `${B}.gs(${q},${x}=${this.E(node.right, bare ? x : undefined)},${T},${s})`);
        const [v, i] = this.V(node.right);
        const bs = this.site('BIN', node);
        return `${B}.gs(${q},${x}=${B}.${BIN[op.slice(0, -1)]}(${bs},${cur()},${T},${v},${i}),${T},${s})`;
      }
      if (b.kind === 'import') return this.asis(node);
      const id = this.idOf(b);
      if (op === '=') {
        const [v, i] = this.V(node.right, bare ? x : undefined);
        const fresh = isFresh(node.right);
        const s = fresh ? 0 : this.site('DEF', node, { name: x });
        const set = `${x}=${v},${this.shadowed(b, fresh ? i : `${B}.d(${s},${x},${i})`)}`;
        return quiet ? `(${set})` : `(${set},${x})`;
      }
      if (op === '&&=' || op === '||=' || op === '??=') {
        const s = this.site('DEF', node, { name: x });
        return this.logical(node, op.slice(0, -1), [x, id], () => { const [v, i] = this.V(node.right, bare ? x : undefined); return `(${x}=${v},${this.shadowed(b, `${B}.d(${s},${x},${i})`)},${x})`; });
      }
      const s = this.site('BIN', node);
      const [v, i] = this.V(node.right);
      const set = `${x}=${B}.${BIN[op.slice(0, -1)]}(${s},${x},${id},${NL(node.right.loc.start.line)}${v},${i}),${this.shadowed(b, T)}`;
      return quiet ? `(${set})` : `(${set},${x})`;
    }
    // a member
    if (op === '=') {
      const s = this.site('SET', node);
      if (l.object.type === 'Super') { const [v, i] = this.V(node.right); return `${B}.v(${l.computed ? `super[${this.E(l.property)}]` : `super.${l.property.name}`}=${v},${i})`; }
      if (l.property.type === 'PrivateIdentifier') {
        const o = this.temp(), io = this.temp();
        const [ov, oi] = this.V(l.object);
        const [v, i] = this.V(node.right);
        return `(${o}=${ov},${io}=${oi},${B}.ps(${s},${o},${io},"#${l.property.name}",${o}.#${l.property.name}=${v},${i}))`;
      }
      const [ov, oi] = this.V(l.object);
      if (!l.computed) {
        const [v, i] = this.V(node.right);
        return `${B}.${this.ctx.strict ? 'ss' : 'zs'}(${s},${ov},${oi},${JSON.stringify(l.property.name)},${NL(node.right.loc.start.line)}${v},${i})`;
      }
      const [kv, ki] = this.V(l.property);
      const [v, i] = this.V(node.right);
      return `${B}.${this.ctx.strict ? 's' : 'z'}(${s},${ov},${oi},${kv},${ki},${NL(node.right.loc.start.line)}${v},${i})`;
    }
    const s = this.site('SET', node);
    const ref = this.ref(l), get = ref.get(this.site('GET', l));
    if (op === '&&=' || op === '||=' || op === '??=') {
      return `(${ref.pre}${this.logical(node, op.slice(0, -1), [get, T], () => ref.set(s, this.V(node.right)))})`;
    }
    const bs = this.site('BIN', node);
    const [v, i] = this.V(node.right);
    return `(${ref.pre}${ref.set(s, [`${B}.${BIN[op.slice(0, -1)]}(${bs},${get},${T},${v},${i})`, T])})`;
  }

  args(list) { return list.map(a => ',' + NL(a.loc.start.line) + this.V(a).join(',')).join(''); }
  // `[…]` whose ids are pushed on `t`
  list(els, t) {
    const { B } = this;
    return '[' + els.map(a => {
      if (!a) return '';
      if (a.type === 'SpreadElement') { const [v, i] = this.V(a.argument); return `...${B}.sp(${t},${v},${i},${this.site('SPREAD', a, { of: a.argument })})`; }
      const [v, i] = this.V(a);
      return `${NL(a.loc.start.line)}${B}.p(${t},${v},${i})`;
    }).join(',') + (els.length && !els[els.length - 1] ? ',' : '') + ']';
  }

  // Members and calls, with or without `?.`
  chain(node) {
    const { B, T } = this;
    const ops = [];
    let n = node;
    while (n.type === 'MemberExpression' || n.type === 'CallExpression') { ops.unshift(n); n = n.type === 'MemberExpression' ? n.object : n.callee; }
    let pre = '';
    let cur;
    let start = 0;
    if (n.type === 'Super') {
      const m = ops[0];
      if (m.type === 'CallExpression') { cur = [this.superCall(m), T]; start = 1; }
      else {
        const get = m.computed ? `super[${this.E(m.property)}]` : `super.${m.property.name}`;
        const c = ops[1];
        const id = this.thisId();
        if (c && c.type === 'CallExpression') {
          const s = this.site('CALL', c); this.site('RES', c); this.site('PUT', c);
          let f = get;
          if (c.optional) { const v = this.temp(); pre += `(${v}=${get},${v}===null||${v}===undefined)?${B}.uo(${this.site('OPT', c)},${id},${v}):`; f = v; }
          cur = [this.callWith(s, 'this', id, f, c), T];
          start = 2;
        } else { cur = [`${B}.na(${this.site('GET', m)},${get},${id})`, T]; start = 1; }
      }
    } else if (n.type === 'Identifier' && n.name === 'eval' && !n.binding && ops[0].type === 'CallExpression' && !ops[0].optional) {
      cur = [`${B}.na(${this.site('NATIVE', ops[0])},eval(${ops[0].arguments.map(a => a.type === 'SpreadElement' ? '...' + this.E(a.argument) : this.E(a)).join(',')}),${T})`, T];
      start = 1;
    } else if (n.type === 'ChainExpression' && ops[0].type === 'CallExpression') return this.asis(node); // (a?.b)() keeps its `this`
    else cur = this.V(n);

    const guard = (s) => { // cur?.
      const v = this.temp(), i = this.temp();
      pre += `(${v}=${cur[0]},${i}=${cur[1]},${v}===null||${v}===undefined)?${B}.uo(${s},${i},${v}):`;
      cur = [v, i];
    };

    for (let q = start; q < ops.length; q++) {
      const m = ops[q];
      if (m.type === 'CallExpression') {
        const s = this.site('CALL', m); this.site('RES', m); this.site('PUT', m);
        if (m.optional) guard(this.site('OPT', m));
        const direct = q === 0 && n.type === 'Identifier' && n.binding && n.binding.kind === 'function' && this.isStatic(n.binding)
          && !n.binding.node.generator && !n.binding.node.async && !m.optional;
        cur = [this.call(s, cur, m, direct), T];
        continue;
      }
      if (m.optional) guard(this.site('OPT', m));
      const next = ops[q + 1];
      const priv = m.property.type === 'PrivateIdentifier';
      if (next && next.type === 'CallExpression') {
        // a method call: `this` has to survive
        const gs = this.site('GET', m);
        const cs = this.site('CALL', next); this.site('RES', next); this.site('PUT', next);
        if (!next.optional && !priv) {
          let [k, ik] = this.key(m);
          const nl = NL(m.property.loc.start.line);
          if (m.computed && m.property.type !== 'Identifier' && m.property.type !== 'Literal') {
            // working out the name may call other methods, so the object has to wait in a variable
            const o = this.temp(), io = this.temp(), tk = this.temp(), tik = this.temp();
            pre += `(${o}=${cur[0]},${io}=${cur[1]},${tk}=${k},${tik}=${ik},false)?0:`;
            cur = [o, io]; k = tk; ik = tik;
          }
          const get = m.computed ? `${nl}${B}.gf(${gs},${k},${ik})` : `${nl}${B}.gn(${gs},${k})`;
          // `a\n.b()\n.c()`: what is said of a call has to stand on the line of its name
          if (m.property.loc.start.line > m.object.loc.start.line) cur = [`(${B}.o=${cur[0]},${B}.oid=${cur[1]},${nl}${this.callWith(cs, `${B}.o`, `${B}.oid`, get, next)})`, T];
          else cur = [this.callWith(cs, `${B}.o=${cur[0]}`, `${B}.oid=${cur[1]}`, get, next), T];
        } else {
          const o = this.temp(), io = this.temp(), f = this.temp(), fi = this.temp();
          pre += `(${o}=${cur[0]},${io}=${cur[1]},${f}=${this.getter(gs, m, o, io)},${fi}=${T},false)?0:`;
          if (next.optional) { cur = [f, fi]; guard(this.site('OPT', next)); }
          cur = [this.callWith(cs, o, io, f, next), T];
        }
        q++;
        continue;
      }
      const gs = this.site('GET', m);
      if (priv) {
        const o = this.temp(), io = this.temp();
        pre += `(${o}=${cur[0]},${io}=${cur[1]},false)?0:`;
        cur = [this.getter(gs, m, o, io), T];
      } else if (m.property.loc.start.line > m.object.loc.start.line) {
        const o = this.temp(), io = this.temp();
        cur = [`(${o}=${cur[0]},${io}=${cur[1]},${NL(m.property.loc.start.line)}${this.getter(gs, m, o, io)})`, T];
      } else cur = [this.getter(gs, m, cur[0], cur[1]), T];
    }
    return pre ? `(${pre}${cur[0]})` : cur[0];
  }
  getter(s, m, o, io) {
    const { B } = this;
    if (m.property.type === 'PrivateIdentifier') return `${B}.pg(${s},${o},${io},"#${m.property.name}",${o}.#${m.property.name})`;
    if (!m.computed) return `${B}.gp(${s},${o},${io},${JSON.stringify(m.property.name)})`;
    const [k, ik] = this.V(m.property);
    return `${B}.g(${s},${o},${io},${k},${ik})`;
  }
  call(s, [f, fi], node, direct) {
    const a = node.arguments, { B } = this;
    if (a.some(x => x.type === 'SpreadElement')) {
      const t = this.temp();
      return `${B}.fS(${s},${f},${fi},${t}=[],${this.list(a, t)})`;
    }
    if (direct) return `${B}.d${a.length < 4 ? a.length : 'N'}(${s},${f},${fi}${this.args(a)})`;
    return `${B}.f${a.length < 4 ? a.length : 'N'}(${s},${f},${fi}${this.args(a)})`;
  }
  callWith(s, o, io, f, node) {
    const a = node.arguments, { B } = this;
    if (a.some(x => x.type === 'SpreadElement')) {
      const t = this.temp();
      return `${B}.mS(${s},${o},${io},${f},${t}=[],${this.list(a, t)})`;
    }
    return `${B}.m${a.length < 4 ? a.length : 'N'}(${s},${o},${io},${f}${this.args(a)})`;
  }
  superCall(node) {
    const { B } = this;
    let c = this.ctx;
    while (c.arrow) c = c.parent;
    const s = this.site('SUPER', node);
    const t = this.temp();
    const inner = this.list(node.arguments, t).slice(1, -1);
    const id = this.thisId();
    return `(${t}=[],super(${inner ? inner + ',' : ''}...${B}.sc(${s},${c.className || 'null'},${t},${id})),${B}.su(this,${id}))`;
  }

  tagged(node) {
    const { B } = this;
    const s = this.site('NATIVE', node);
    const q = node.quasi;
    const t = this.temp();
    let out = '`';
    q.quasis.forEach((el, i) => {
      out += this.src.slice(el.start, el.end);
      if (i < q.expressions.length) { const [v, id] = this.V(q.expressions[i]); out += `\${${B}.p(${t},${v},${id})}`; }
    });
    out += '`';
    let tag = node.tag;
    let tagCode;
    if (tag.type === 'MemberExpression' && !/^(Super|Identifier|ThisExpression)$/.test(tag.object.type) && tag.property.type !== 'PrivateIdentifier') {
      tagCode = `(${this.E(tag.object)})${tag.computed ? `[${this.E(tag.property)}]` : '.' + tag.property.name}`;
    } else if (tag.type === 'Identifier' || tag.type === 'MemberExpression') tagCode = this.raw(tag);
    else tagCode = `(${this.E(tag)})`;
    return `(${t}=[],${B}.na(${s},(${B}.nx(${s}),${tagCode}${out}),0,${t}))`;
  }

  object(node) {
    const { B } = this;
    const s = this.site('OBJ', node);
    if (!node.properties.length) return `${B}.O(${s},null,{})`;
    const t = this.temp();
    const parts = node.properties.map(p => {
      const nl = NL(p.loc.start.line);
      if (p.type === 'SpreadElement') { const [v, i] = this.V(p.argument); return `${nl}...${B}.os(${t},${v},${i})`; }
      const kn = p.computed ? null : keyName(p.key);
      let key;
      if (p.computed) { const [v, i] = this.V(p.key); key = `[${B}.ck(${t},${v},${i})]`; }
      else key = p.key.type === 'Identifier' ? p.key.name : this.raw(p.key);
      if (p.method || p.kind !== 'init') return nl + this.method(p.value, key, p.kind === 'init' ? '' : p.kind + ' ');
      if (!p.computed && kn === '__proto__' && !p.shorthand) return `${nl}${key}:${this.E(p.value)}`;
      if (p.shorthand && kn === '__proto__') key = '["__proto__"]';
      const anon = isAnonymousFn(p.value);
      const [v, i] = this.V(p.value, p.computed ? undefined : kn);
      if (!i.startsWith('-') && !isFresh(p.value)) p.psid = this.site('PROP', p, { name: kn });
      return `${nl}${key}:${B}.p(${t},${p.computed && anon ? `${B}.nm(${v},${t})` : v},${i})`;
    });
    return `${B}.O(${s},${t}=[],{${parts.join(',')}})`;
  }

  array(node) {
    const { B } = this;
    const els = node.elements;
    if (els.length && els.every(e => e && isLiteral(e))) {
      const s = this.site('ARR', node, { flat: true });
      // the elements take the sites that follow
      for (const e of els) this.site('LIT', e);
      return `${B}.A0(${s},[${els.map(e => NL(e.loc.start.line) + this.raw(e)).join(',')}])`;
    }
    const s = this.site('ARR', node);
    if (!els.length) return `${B}.A(${s},null,[])`;
    const t = this.temp();
    return `${B}.A(${s},${t}=[],${this.list(els, t)})`;
  }

  // ---- functions and classes ---------------------------------------------------------------------------------------

  func(node) { // an expression or a declaration, without parentheses
    const { params, body } = this.body(node);
    const a = node.async ? 'async ' : '';
    if (node.type === 'ArrowFunctionExpression') return `${a}(${params})=>{${body}}`;
    return `${a}function${node.generator ? '*' : ''} ${node.id ? node.id.name : ''}(${params}){${body}}`;
  }
  method(fn, key, prefix, extra) {
    this.fnSite(fn);
    const { params, body } = this.body(fn, extra);
    return `${prefix}${fn.async ? 'async ' : ''}${fn.generator ? '*' : ''}${key}(${params}){${body}}`;
  }

  body(node, extra = {}) {
    const { B } = this;
    const s = this.fnSite(node);
    const scope = node.scope;
    const arrow = node.type === 'ArrowFunctionExpression';
    const ctx = { kind: 'function', arrow, parent: this.ctx, node, temps: [], strict: scope.strict, async: node.async && !node.generator, ...extra };
    this.ctx = ctx;
    const a = this.tmp + this.count++;
    const cell = ctx.async ? (ctx.cell = this.tmp + this.count++) : null;
    let head = '';
    const target = p => (p.type === 'AssignmentPattern' ? p.left : p.type === 'RestElement' ? p.argument : p);
    const plain = node.params.every(p => target(p).type === 'Identifier');
    // Where the language can work out defaults and patterns itself, let it. (Arrow functions have no `arguments` to
    // look at afterwards, so their patterns are moved into the body.)
    const inPlace = plain || !arrow;
    const defaults = inPlace && node.params.some(p => p.type === 'AssignmentPattern' || target(p).type !== 'Identifier');
    ctx.hold = `${B}.${node.generator ? 'hg()' : `hd(${s})`}`;
    node.params.forEach((p, i) => { const t = target(p); if (t.binding) t.binding.index = i; });
    const params = node.params.map((p, i) => {
      if (inPlace && p.type === 'AssignmentPattern' && p.left.type === 'Identifier') {
        const x = p.left.name, ps = this.pSite(p.left, i);
        head += this.param(p.left, `${B}.pa(${a},${i},${ps},${x})`);
        return `${x}=${this.inParams(ctx, ps, () => this.V(p.right, x))}`;
      }
      if (inPlace && target(p).type !== 'Identifier') {
        const pat = target(p), ps = this.pSite(pat, i), v = this.temp(), id = this.temp();
        const rest = p.type === 'RestElement';
        const def = p.type === 'AssignmentPattern' ? this.inParams(ctx, ps, () => this.V(p.right)) : null;
        head += rest ? `${v}=${B}.al(arguments,${i});${id}=${B}.ra(${a},${i},${ps},${v});`
          : `${v}=arguments[${i}];${def ? `if(${v}===undefined){${id}=${B}.sl(${ps});${v}=${B}.slv}else ` : ''}${id}=${B}.pa(${a},${i},${ps},${v});`;
        const d = this.pattern(pat, v, id, 'param');
        head += d.after ? `var ${d.after.slice(1)};` : '';
        return (rest ? '...' : '') + d.code + (def ? `=${def}` : '');
      }
      if (p.type === 'Identifier') { head += this.param(p, `${B}.pa(${a},${i},${this.pSite(p, i)},${p.name})`); return p.name; }
      if (p.type === 'AssignmentPattern' && p.left.type === 'Identifier') {
        const x = p.left.name, ps = this.pSite(p.left, i);
        const [v, id] = this.V(p.right, x);
        head += `var ${x}${this.sfx};if(${x}===${B}.H){${x}=${v};${x}${this.sfx}=${B}.d(${ps},${x},${id})}else ${x}${this.sfx}=${B}.pa(${a},${i},${ps},${x});`;
        return `${x}=${B}.H`;
      }
      if (p.type === 'RestElement' && p.argument.type === 'Identifier') {
        const x = p.argument.name;
        head += this.param(p.argument, `${B}.ra(${a},${i},${this.pSite(p.argument, i)},${x})`);
        return `...${x}`;
      }
      // a pattern
      const rest = p.type === 'RestElement';
      const pat = p.type === 'AssignmentPattern' ? p.left : rest ? p.argument : p;
      const v = this.tmp + this.count++, id = this.temp();
      const ps = this.pSite(pat, i);
      if (p.type === 'AssignmentPattern') {
        const [dv, di] = this.V(p.right);
        head += `if(${v}===${B}.H){${v}=${dv};${id}=${di}}else ${id}=${B}.pa(${a},${i},${ps},${v});`;
      } else head += `${id}=${rest ? `${B}.ra(${a},${i},${ps},${v})` : `${B}.pa(${a},${i},${ps},${v})`};`;
      const d = this.pattern(pat, v, id, 'var');
      head += `${d.zero ? d.zero.slice(0, -1) + ';' : ''}var ${d.code}=${B}.ds(${this.site('SPREAD', pat)},${v},${id},${pat.type === 'ArrayPattern' ? 1 : 0})${d.after};`;
      return (rest ? '...' : '') + v + (p.type === 'AssignmentPattern' ? `=${B}.H` : '');
    }).join(',');

    let main = '', dirs = '';
    if (node.body.type === 'BlockStatement') {
      const st = node.body.body;
      let i = 0;
      while (i < st.length && st[i].directive !== undefined) dirs += this.raw(st[i++]).replace(/;?$/, ';');
      main += this.hoisted(scope);
      for (; i < st.length; i++) main += this.S(st[i]);
      const last = st[st.length - 1];
      if (!last || (last.type !== 'ReturnStatement' && last.type !== 'ThrowStatement')) {
        const e = this.site('FNEND', node);
        // where some paths return a value and this one did not, how we got here matters
        const id = returnsValue(node.body) ? `${B}.fe(${e})` : `-${e}`;
        main += ctx.async ? `${B}.ae(${cell},${id});` : `${this.T}=${id};`;
      }
    } else {
      const [v, i] = this.V(node.body);
      if (ctx.async) main += `return ${B}.ar(${cell},${s},${NL(node.body.loc.start.line)}${v},${i});`;
      else main += i === this.T ? `return(${v});` : `return ${B}.v(${v},${i});`;
    }
    let top = `const ${a}=${B}.${node.generator ? 'eg' : defaults ? 'eh' : 'en'}(${s});`;
    if (cell) top += `const ${cell}=${B}.ac();`;
    if (ctx.usesThis && !arrow) top += `let this${this.sfx}=${B}.ti;`;
    if (scope.usesArguments) top += `${B}.ag(${s},arguments,${a});`;
    if (ctx.temps.length) top += `let ${ctx.temps.join(',')};`;
    this.ctx = ctx.parent;
    return { params, body: dirs + top + head + main };
  }
  // Code that runs among the parameters, before the function has a body to keep things in: a value and its id are left
  // with the runtime under the number `slot`.
  inParams(ctx, slot, f) {
    const { B } = this;
    this.ctx = { kind: 'default', arrow: true, parent: ctx, node: null, temps: [], strict: ctx.strict };
    const [v, id] = f();
    let code = `${B}.dp(${slot},${ctx.hold},${v},${id})`;
    const temps = this.ctx.temps;
    this.ctx = ctx;
    if (temps.length) code = `(()=>{let ${temps.join(',')};return(${code})})()`;
    return code;
  }
  pSite(p, i) { const s = this.site('PARAM', p, { name: p.name, index: i }); if (p.binding) p.binding.sid = s; return s; }
  param(p, id) { return `var ${p.name}${this.sfx}=${id};`; }

  klass(node, name, declared) {
    const { B } = this;
    const s = this.fnSite(node);
    // Inside a derived constructor we need a name for the class itself.
    let cname = node.id ? node.id.name : null, wrap = null;
    const hasCtor = node.body.body.some(m => m.type === 'MethodDefinition' && m.kind === 'constructor');
    if (!cname && node.superClass && hasCtor) cname = wrap = this.temp();
    const outer = this.ctx;
    const strict = outer.strict;
    outer.strict = true;
    let sup = '';
    let parent = '';
    if (node.superClass && /^(Identifier|MemberExpression)$/.test(node.superClass.type) && !(node.id && this.raw(node.superClass).includes(node.id.name))) {
      // `console.log(User)` reads the text of the class, and is confused by parentheses there
      const t = this.temp();
      parent = `${t}=${this.E(node.superClass)}${declared ? ';' : ','}`;
      sup = ` extends ${t}`;
    } else if (node.superClass) sup = ` extends (${this.E(node.superClass)})`;
    let out = `class ${node.id ? node.id.name : ''}${sup}{`;
    for (const m of node.body.body) {
      out += NL(m.loc.start.line);
      if (m.type === 'StaticBlock') { out += `static{${this.inner(m, () => this.hoisted(m.scope) + m.body.map(x => this.S(x)).join(''))}}`; continue; }
      const st = m.static ? 'static ' : '';
      if (m.type === 'MethodDefinition') {
        let key;
        if (m.computed) key = `[${this.E(m.key)}]`;
        else key = m.key.type === 'PrivateIdentifier' ? '#' + m.key.name : m.key.type === 'Identifier' ? m.key.name : this.raw(m.key);
        const kind = m.kind === 'get' || m.kind === 'set' ? m.kind + ' ' : '';
        out += this.method(m.value, key, st + kind, m.kind === 'constructor' ? { className: node.superClass ? cname : null, ctor: true } : {});
        continue;
      }
      // a field
      const fs = this.site('FIELD', m);
      let key, name;
      if (m.computed) { const k = this.temp(); const [kv, ki] = this.V(m.key); key = `[${k}=${B}.pk(${kv},${ki})]`; name = k; }
      else if (m.key.type === 'PrivateIdentifier') { key = '#' + m.key.name; name = JSON.stringify(key); }
      else { key = m.key.type === 'Identifier' ? m.key.name : this.raw(m.key); name = JSON.stringify(keyName(m.key)); }
      const init = this.field(m, fs, name);
      out += `${st}${m.type === 'AccessorProperty' ? 'accessor ' : ''}${key}=${init};`;
    }
    out += '}';
    outer.strict = strict;
    if (!node.id && name !== undefined) out = named(out, name);
    return parent + (wrap ? `${wrap}=${out}` : out);
  }
  field(m, s, name) {
    const { B } = this;
    const ctx = { kind: 'field', parent: this.ctx, node: m, temps: [], strict: true };
    this.ctx = ctx;
    const n = !m.computed && m.key.type !== 'PrivateIdentifier' ? keyName(m.key) : m.key.type === 'PrivateIdentifier' ? '#' + m.key.name : undefined;
    const [v, i] = m.value ? this.V(m.value, n) : ['undefined', '-' + s];
    const anon = m.computed && m.value && /^(ArrowFunction|Function|Class)Expression$/.test(m.value.type) && !m.value.id;
    let code = `${B}.fd(${s},this,${name},${anon ? `${B}.nf(${v},${name})` : v},${i})`;
    if (ctx.temps.length) code = `(()=>{let ${ctx.temps.join(',')};return(${code})})()`;
    this.ctx = ctx.parent;
    return code;
  }
  inner(node, f) {
    const ctx = { kind: 'static', parent: this.ctx, node, temps: [], strict: true };
    this.ctx = ctx;
    const body = f();
    this.ctx = ctx.parent;
    return (ctx.temps.length ? `let ${ctx.temps.join(',')};` : '') + body;
  }

  // ---- destructuring -----------------------------------------------------------------------------------------------

  // Lets JavaScript take the value apart, then works out where each piece came from.
  // Returns the pattern as code, assignments to run before (`zero`) and after it.
  pattern(p, v, i, how) {
    const { B, T } = this;
    let zero = '';
    const after = [];
    // What to do with a finished piece. `id` is given the code that reads the piece back.
    const target = (q, id) => {
      if (q.type === 'Identifier') {
        const b = q.binding;
        if (!b) { after.push(`_=${B}.gs(${JSON.stringify(q.name)},${q.name},${id(q.name)})`); return q.name; }
        if (!this.isStatic(b)) after.push(`${b.name}${this.sfx}=${id(q.name)}`);
        return q.name;
      }
      if (q.property.type === 'PrivateIdentifier' || q.object.type === 'Super') return this.raw(q);
      // a member: let the language store it, evaluating the parts of the target once, then write down that it did
      const s = this.site('SET', q), o = this.temp(), io = this.temp(), k = this.temp(), ik = this.temp();
      const [ov, oi] = this.V(q.object), [kv, ki] = this.key(q);
      after.push(`_=${B}.sk(${s},${o},${io},${k},${ik},${id(`${B}.dv(${o},${k})`)})`);
      return `(${o}=${ov},${io}=${oi},${o})[${k}=${kv},${ik}=${ki},${k}]`;
    };
    const piece = (q, src, isrc, key) => { // q: element or property value, possibly with a default
      let def = null, tv, ti;
      if (q.type === 'AssignmentPattern') {
        tv = this.temp(); ti = this.temp();
        const n = q.left.type === 'Identifier' ? q.left.name : undefined;
        if (how === 'param') {
          const slot = this.site('PARAM', q, { inner: true });
          def = this.inParams(this.ctx, slot, () => this.V(q.right, n));
          after.push(`_=(${ti}=${B}.sl(${slot}),${tv}=${B}.slv)`);
        } else {
          zero += `${ti}=0,`;
          const [dv, di] = this.V(q.right, n);
          def = `${B}.v(${tv}=${dv},${ti}=${di})`;
        }
        q = q.left;
      }
      const s = this.site('TAKE', q, { of: key });
      if (q.type === 'ObjectPattern' || q.type === 'ArrayPattern') {
        const nv = this.temp(), ni = this.temp();
        const got = `${nv}=${B}.dv(${src},${key}),${ni}=${B}.dg(${s},${src},${isrc},${key},${nv})`;
        after.push(def ? `_=(${ti}?(${nv}=${tv},${ni}=${ti}):(${got}))` : `_=(${got})`);
        return walk(q, nv, ni) + (def ? `=${def}` : '');
      }
      const id = x => `${B}.dg(${s},${src},${isrc},${key},${x})`;
      const code = target(q, def ? x => `(${ti}||${id(x)})` : id);
      return code + (def ? `=${def}` : '');
    };
    const walk = (q, src, isrc) => {
      if (q.type === 'ArrayPattern') {
        return '[' + q.elements.map((e, n) => {
          if (!e) return '';
          if (e.type === 'RestElement') {
            const s = this.site('TAKE', e.argument, { rest: true });
            if (!e.argument.type.endsWith('Pattern')) return '...' + target(e.argument, x => `${B}.dr(${s},${src},${isrc},${n},${x})`);
            const nv = this.temp(), ni = this.temp();
            after.push(`_=(${nv}=Array.isArray(${src})?${src}.slice(${n}):undefined,${ni}=${B}.dr(${s},${src},${isrc},${n},${nv}))`);
            return '...' + walk(e.argument, nv, ni);
          }
          return piece(e, src, isrc, String(n));
        }).join(',') + (q.elements.length && !q.elements[q.elements.length - 1] ? ',' : '') + ']';
      }
      return '{' + q.properties.map(e => {
        if (e.type === 'RestElement') {
          const s = this.site('TAKE', e.argument, { rest: true });
          return '...' + target(e.argument, x => `${B}.dor(${s},${src},${isrc},${x})`);
        }
        let key, name;
        if (e.computed) {
          const k = this.temp();
          name = k;
          if (how === 'param') {
            const slot = this.site('PARAM', e.key, { inner: true });
            key = `[${this.inParams(this.ctx, slot, () => { const [kv, ki] = this.V(e.key); return [`${B}.pk(${kv},${ki})`, this.T]; })}]`;
            after.push(`_=(${B}.sl(${slot}),${k}=${B}.slv)`);
          } else { const [kv, ki] = this.V(e.key); key = `[${k}=${B}.pk(${kv},${ki})]`; }
        } else { key = e.key.type === 'Identifier' ? e.key.name : this.raw(e.key); name = JSON.stringify(keyName(e.key)); }
        return `${key}:${piece(e.value, src, isrc, name)}`;
      }).join(',') + '}';
    };
    const outer = this.taking;
    if (how !== 'assign') { const names = []; collect(p, names); this.taking = new Set([...(outer || []), ...names.map(n => n.binding)]); }
    const code = walk(p, v, i);
    this.taking = outer;
    if (how === 'assign') return { zero, code, after: after.map(x => ',' + x.replace(/^_=/, '')).join('') };
    // in a declaration every step has to declare something
    return { zero, code, after: after.map(x => ',' + (x.startsWith('_=') ? `${this.tmp}${this.count++}${x.slice(1)}` : x)).join('') };
  }

  // ---- statements --------------------------------------------------------------------------------------------------

  // Which jumps leave this statement? r(eturn), t(hrow), b(reak), c(ontinue), L:label
  jumps(node) {
    if (!node) return EMPTY;
    let r = this.esc.get(node);
    if (r) return r;
    r = new Set();
    const add = (n, not = []) => { for (const j of this.jumps(n)) if (!not.includes(j)) r.add(j); };
    switch (node.type) {
      case 'ReturnStatement': r.add('r'); break;
      case 'ThrowStatement': r.add('t'); break;
      case 'BreakStatement': r.add(node.label ? 'L:' + node.label.name : 'b'); break;
      case 'ContinueStatement': r.add(node.label ? 'L:' + node.label.name : 'c'); break;
      case 'BlockStatement': node.body.forEach(n => add(n)); break;
      case 'IfStatement': add(node.consequent); add(node.alternate); break;
      case 'ForStatement': case 'ForInStatement': case 'ForOfStatement': case 'WhileStatement': case 'DoWhileStatement':
        add(node.body, ['b', 'c']); break;
      case 'SwitchStatement': node.cases.forEach(c => c.consequent.forEach(n => add(n, ['b']))); break;
      case 'LabeledStatement': add(node.body, ['L:' + node.label.name]); break;
      case 'TryStatement': add(node.block, node.handler ? ['t'] : []); if (node.handler) add(node.handler.body); add(node.finalizer); break;
    }
    if (!r.size) r = EMPTY;
    this.esc.set(node, r);
    return r;
  }

  block(node) { // a statement as `{…}`
    if (node.type === 'BlockStatement') return this.S(node);
    return `{${this.S(node)}}`;
  }
  statements(list, scope) { return this.hoisted(scope) + list.map(n => this.S(n)).join(''); }

  S(node, labels = '') {
    const { B, T, K } = this;
    const nl = NL(node.loc.start.line);
    switch (node.type) {
      case 'EmptyStatement': return ';';
      case 'DebuggerStatement': return nl + 'debugger;';
      case 'ExpressionStatement': return `${nl}${guardStart(this.E(node.expression, undefined, true))};`;
      case 'BlockStatement': return `${nl}{${this.statements(node.body, node.scope)}}`;
      case 'VariableDeclaration': return `${nl}${this.vars(node)};`;
      case 'FunctionDeclaration': return `${nl}${this.func(node)}`;
      case 'ClassDeclaration': {
        const b = node.id.binding;
        const extra = this.isStatic(b) ? '' : `let ${b.name}${this.sfx}=-${this.fnSite(node)};`;
        return `${nl}${this.klass(node, undefined, true)}${extra}${B}.C(${this.fnSite(node)},${node.id.name});`;
      }
      case 'ReturnStatement': {
        const s = this.site('RETURN', node);
        const async = this.ctx.async;
        if (!node.argument && this.ctx.node.async && this.ctx.node.generator) return `${nl}{${B}.rt(${s},undefined,0);return;}`;
        if (!node.argument) return async ? `${nl}return ${B}.ar(${this.ctx.cell},${s},undefined,-${s});` : `${nl}return ${B}.rt(${s},undefined,0);`;
        const [v, i] = this.V(node.argument);
        return `${nl}return ${async ? `${B}.ar(${this.ctx.cell},` : `${B}.rt(`}${s},${v},${i});`;
      }
      case 'ThrowStatement': {
        const [v, i] = this.V(node.argument);
        return `${nl}throw ${B}.tw(${this.site('THROW', node)},${v},${i});`;
      }
      case 'IfStatement': {
        const k = this.temp();
        const s = this.site('BRANCH', node, { test: node.test });
        const [t, it] = this.V(node.test);
        let out = `${nl}{${k}=${K};if(${B}.c(${s},${t},${it}))${this.block(node.consequent)}`;
        if (node.alternate) out += `else${this.block(node.alternate)}`;
        return out + (this.jumps(node).size ? '}' : `${K}=${k}}`);
      }
      case 'ForStatement': case 'WhileStatement': case 'DoWhileStatement': return nl + this.loop(node, labels);
      case 'ForInStatement': case 'ForOfStatement': return nl + this.each(node, labels);
      case 'BreakStatement': return `${nl}break${node.label ? ' ' + node.label.name : ''};`;
      case 'ContinueStatement': return `${nl}continue${node.label ? ' ' + node.label.name : ''};`;
      case 'LabeledStatement': {
        const lab = labels + node.label.name + ':';
        if (/^(For|While|DoWhile|Labeled)/.test(node.body.type)) return this.S(node.body, lab);
        const k = this.temp();
        return `${nl}{${k}=${K};${lab}${node.body.type === 'FunctionDeclaration' ? this.S(node.body) : this.block(node.body)}${this.jumps(node).size ? '' : `${K}=${k}`}}`;
      }
      case 'SwitchStatement': {
        const k = this.temp();
        const s = this.site('BRANCH', node, { test: node.discriminant, isSwitch: true });
        const [d, id] = this.V(node.discriminant);
        let out = `${nl}{${k}=${K};switch(${B}.sw(${s},${d},${id})){`;
        const reg = this.hoisted(node.scope);
        for (const c of node.cases) {
          out += `${NL(c.loc.start.line)}${c.test ? `case ${this.E(c.test)}` : 'default'}:${reg}${c.consequent.map(n => this.S(n)).join('')}`;
        }
        return out + `}${this.jumps(node).size ? '' : `${K}=${k}`}}`;
      }
      case 'TryStatement': {
        const k = this.temp();
        let out = `${nl}{${k}=${K};try${this.S(node.block)}`;
        if (node.handler) {
          const h = node.handler, s = this.site('CATCH', h);
          const x = h.param && h.param.type === 'Identifier' ? h.param.name : this.tmp + this.count++;
          out += `catch(${x}){`;
          if (h.param && h.param.type !== 'Identifier') {
            const id = this.temp();
            const d = this.pattern(h.param, x, id, 'let');
            out += `${id}=${B}.ct(${s},${x},${k});${d.zero ? d.zero.slice(0, -1) + ';' : ''}let ${d.code}=${x}${d.after};`;
          } else if (h.param) out += `let ${x}${this.sfx}=${B}.ct(${s},${x},${k});`;
          else out += `${B}.ct(${s},${x},${k});`;
          out += this.S(h.body) + '}';
        }
        if (node.finalizer) {
          const t = this.temp(), kk = this.temp();
          out += `finally{${t}=${T};${kk}=${K};${this.S(node.finalizer)}${T}=${t};${K}=${kk}}`;
        }
        return out + (this.jumps(node).size ? '}' : `${K}=${k}}`);
      }
      case 'WithStatement': return `${nl}${this.raw(node)};`;
      case 'ImportDeclaration': return nl + this.raw(node).replace(/;?$/, ';');
      case 'ExportAllDeclaration':
        if (!node.exported) this.forwards.push(['*', node.source.value, '*']);
        return nl + this.raw(node).replace(/;?$/, ';');
      case 'ExportNamedDeclaration': return nl + this.exportNamed(node);
      case 'ExportDefaultDeclaration': return nl + this.exportDefault(node);
    }
    throw new Error('because: no rule for ' + node.type);
  }

  vars(node) {
    const { B } = this;
    const own = node.kind === 'var' ? null : this.sfx; // `var` companions are declared at the top of the function
    const post = [];
    const out = node.declarations.map(d => {
      const nl = NL(d.loc.start.line);
      if (d.id.type !== 'Identifier') {
        const v = this.temp(), i = this.temp();
        const [rv, ri] = this.V(d.init);
        const p = this.pattern(d.id, v, i, node.kind);
        const zero = p.zero;
        return `${nl}${p.code}=(${v}=${rv},${i}=${ri},${zero}${B}.ds(${this.site('SPREAD', d.id, { of: d.init })},${v},${i},${d.id.type === 'ArrayPattern' ? 1 : 0}))${p.after}`;
      }
      const x = d.id.name, b = d.id.binding, id = this.idOf(b);
      if (!d.init) {
        if (own === null) return x;
        return id.startsWith('-') ? x : `${x},${id}=-${this.declSite(b)}`;
      }
      const [v, i] = this.V(d.init, x);
      if (id.startsWith('-')) return `${nl}${x}=${v}`;
      const val = isFresh(d.init) ? i : `${B}.d(${this.declSite(b)},${x},${i})`;
      return `${nl}${x}=${v},${id}=${val}`;
    });
    return `${node.kind} ${out.join(',')}`;
  }

  loop(node, labels) {
    const { B, K } = this;
    const k = this.temp(), n = this.temp();
    const s = this.site('LOOP', node, { test: node.test });
    const inner = this.jumps(node.body);
    const carries = [...inner].some(j => j !== 'c');
    const [t, it] = node.test ? this.V(node.test) : ['true', '-' + s];
    const test = `${B}.lc(${s},${node.test ? NL(node.test.loc.start.line) : ''}${t},${it},${carries ? -1 : k},${n}++)`;
    const end = this.jumps(node).size ? '' : `${K}=${k}`;
    let out = `{${k}=${K};${n}=1;${labels}`;
    if (node.type === 'ForStatement') {
      let init = '';
      if (node.init) init = node.init.type === 'VariableDeclaration' ? this.vars(node.init) : this.E(node.init, undefined, true);
      const upd = node.update ? this.E(node.update, undefined, true) : '';
      out += `for(${init};${test};${upd})${this.block(node.body)}`;
    } else if (node.type === 'WhileStatement') out += `while(${test})${this.block(node.body)}`;
    else out += `do${this.block(node.body)}while(${test});`;
    return `${out}${end}}`;
  }

  each(node, labels) {
    const { B, K } = this;
    const k = this.temp(), n = this.temp(), src = this.temp(), isrc = this.temp();
    const isOf = node.type === 'ForOfStatement';
    const s = this.site('EACH', node);
    const item = this.site('ITEM', node);
    const [rv, ri] = this.V(node.right);
    let head, first = '';
    const id = (x) => `${B}.oi(${item},${src},${isrc},${n},${x},${isOf ? 1 : 0})`;
    const l = node.left;
    if (l.type === 'VariableDeclaration') {
      const d = l.declarations[0];
      if (d.id.type === 'Identifier') {
        const x = d.id.name;
        head = `${l.kind} ${x}`;
        first = l.kind === 'var' ? `${this.idOf(d.id.binding)}=${id(x)};` : `let ${this.idOf(d.id.binding)}=${id(x)};`;
      } else {
        const v = this.tmp + this.count++, i = this.temp();
        head = `const ${v}`;
        const p = this.pattern(d.id, v, i, l.kind);
        first = `${i}=${id(v)};${p.zero ? p.zero.slice(0, -1) + ';' : ''}${l.kind.includes('using') ? 'const' : l.kind} ${p.code}=${B}.ds(${this.site('SPREAD', d.id, { round: true })},${v},${i},${d.id.type === 'ArrayPattern' ? 1 : 0})${p.after};`;
      }
      if (d.init) head = `${l.kind} ${d.id.name}`; // `for (var i = 0 in …)`, sloppy only; the initialiser has no reader
    } else if (l.type === 'Identifier') {
      if (l.binding && l.binding.kind !== 'import') { head = l.name === 'async' && !node.await ? '(async)' : l.name; first = `${this.shadowed(l.binding, id(l.name))};`; }
      else { head = l.name === 'async' && !node.await ? '(async)' : l.name; first = `${B}.gs(${JSON.stringify(l.name)},${l.name},${id(l.name)});`; }
    } else {
      const v = this.tmp + this.count++, i = this.temp();
      head = `const ${v}`;
      if (l.type === 'MemberExpression') {
        const st = this.site('SET', l);
        if (l.object.type === 'Super' || l.property.type === 'PrivateIdentifier') first = `${this.raw(l)}=${v};`;
        else {
          const [ov, oi] = this.V(l.object), [kv, ki] = this.key(l);
          first = `${i}=${id(v)};${B}.${this.ctx.strict ? 's' : 'z'}(${st},${ov},${oi},${kv},${ki},${v},${i});`;
        }
      } else {
        const p = this.pattern(l, v, i, 'assign');
        first = `${i}=${id(v)};${p.zero ? p.zero.slice(0, -1) + ';' : ''}(${p.code}=${B}.ds(${this.site('SPREAD', l, { round: true })},${v},${i},${l.type === 'ArrayPattern' ? 1 : 0})${p.after});`;
      }
    }
    const carries = [...this.jumps(node.body)].some(j => j !== 'c');
    const end = this.jumps(node).size ? '' : `${K}=${k}`;
    return `{${k}=${K};${n}=0;${labels}for${node.await ? ' await' : ''}(${head} ${isOf ? 'of' : 'in'} (${src}=${rv},${isrc}=${ri},${B}.e0(${s},${src},${isrc},${isOf && !node.await ? 1 : 0}))){`
      + `${B}.it(${s},${isrc},${carries ? -1 : k},++${n});${first}${this.block(node.body)}}${end}}`;
  }

  // ---- modules -----------------------------------------------------------------------------------------------------

  exportNamed(node) {
    if (node.source) for (const s of node.specifiers) this.forwards.push([keyName(s.exported), node.source.value, keyName(s.local)]);
    if (node.source) return this.raw(node).replace(/;?$/, ';');
    if (!node.declaration) {
      for (const s of node.specifiers) {
        const b = s.local.binding;
        if (b && b.kind === 'import') { const i = b.node; this.forwards.push([keyName(s.exported), b.decl.source.value, i.type === 'ImportDefaultSpecifier' ? 'default' : i.type === 'ImportNamespaceSpecifier' ? '*' : keyName(i.imported)]); }
        if (b && b.kind !== 'import') this.exports.push([keyName(s.exported), this.idOf(b)]);
      }
      return this.raw(node).replace(/;?$/, ';');
    }
    const d = node.declaration;
    if (d.type === 'VariableDeclaration') {
      const names = [];
      for (const x of d.declarations) collect(x.id, names);
      for (const id of names) this.exports.push([id.name, this.idOf(id.binding)]);
      return `${this.S(d)}export{${names.map(i => i.name).join(',')}};`;
    }
    this.exports.push([d.id.name, this.idOf(d.id.binding)]);
    if (d.type === 'ClassDeclaration') return `${this.S(d)}export{${d.id.name}};`;
    return 'export ' + this.func(d);
  }
  exportDefault(node) {
    const { B } = this;
    const d = node.declaration;
    if (d.type === 'FunctionDeclaration' || d.type === 'ClassDeclaration') {
      const s = this.fnSite(d);
      this.exports.push(['default', '-' + s]);
      if (d.id) return `${d.type === 'ClassDeclaration' ? this.S(d) : this.func(d)};export{${d.id.name} as default};`;
      if (d.type === 'FunctionDeclaration') {
        const n = this.tmp + 'default';
        const code = this.func({ ...d, id: { name: n } });
        this.first += `${B}.nm2(${B}.F(${s},${n}),"default");`;
        return `${code};export{${n} as default};`;
      }
      return `export default ${B}.C(${s},(${this.klass(d, 'default')}));`;
    }
    const s = this.site('DEF', node, { name: 'default' });
    const t = this.temp();
    this.exports.push(['default', t]);
    const [v, i] = this.V(d, 'default');
    return `export default ${B}.v(${v},${t}=${isFresh(d) ? i : `${B}.d(${s},undefined,${i})`});`;
  }
}

// ---- small questions about nodes -------------------------------------------------------------------------------------

export function isLiteral(n) {
  if (n.type === 'Literal') return !n.regex;
  if (n.type === 'TemplateLiteral') return n.expressions.length === 0;
  return n.type === 'UnaryExpression' && (n.operator === '-' || n.operator === '+') && n.argument.type === 'Literal' && typeof n.argument.value === 'number';
}
// Does evaluating this always write a history entry of its own, here?
function isFresh(n) {
  switch (n.type) {
    case 'BinaryExpression': case 'LogicalExpression': case 'ConditionalExpression': case 'CallExpression': case 'NewExpression':
    case 'MemberExpression': case 'ArrayExpression': case 'ObjectExpression': case 'AwaitExpression': case 'YieldExpression': return true;
    case 'TemplateLiteral': return n.expressions.length > 0;
    case 'UnaryExpression': return !isLiteral(n);
    case 'ChainExpression': return true;
  }
  return false;
}
function returnsValue(n) {
  if (!n) return false;
  if (n.type === 'ReturnStatement') return !!n.argument;
  if (/Function|Class|Expression$/.test(n.type)) return false;
  for (const k of ['body', 'consequent', 'alternate', 'block', 'handler', 'finalizer', 'cases']) {
    const v = n[k];
    if (Array.isArray(v) ? v.some(returnsValue) : v && returnsValue(v)) return true;
  }
  return false;
}
function isAnonymousFn(n) {
  return (n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression' || n.type === 'ClassExpression') && !n.id;
}
export function keyName(k) { return k.type === 'Identifier' ? k.name : String(k.value); }
// An anonymous function takes its name from where it is written; keep that when it is wrapped.
function named(code, name) {
  if (name === '__proto__') return `(${code})`;
  const q = JSON.stringify(name);
  return `({${q}:${code}})[${q}]`;
}
// An expression statement may not start with `{`, `function`, `class` or `let[`.
function guardStart(code) { return /^(\{|function\b|class\b|let\b|async\b)/.test(code.replace(/^(\u0001\d+\u0002)+/, '')) ? `(${code})` : code; }
function collect(p, out) {
  switch (p.type) {
    case 'Identifier': out.push(p); break;
    case 'ObjectPattern': for (const q of p.properties) collect(q.type === 'RestElement' ? q.argument : q.value, out); break;
    case 'ArrayPattern': for (const q of p.elements) if (q) collect(q, out); break;
    case 'AssignmentPattern': collect(p.left, out); break;
    case 'RestElement': collect(p.argument, out); break;
  }
}
