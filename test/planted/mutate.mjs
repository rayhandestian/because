// Small mistakes of the kind people make, each on one line of code.
import fs from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import * as acorn from '../../vendor/acorn.mjs';

Object.setPrototypeOf(acorn.defaultOptions, null); // csstree's tests put a trap on Object.prototype
Object.setPrototypeOf(acorn.Node.prototype, null);

export const read = f => { const s = fs.readFileSync(f, 'utf8'); return f.endsWith('.ts') ? stripTypeScriptTypes(s) : s; };

const SWAP = { '+': '-', '-': '+', '*': '/', '/': '*', '<': '<=', '<=': '<', '>': '>=', '>=': '>', '===': '!==', '!==': '===', '==': '!=', '!=': '==', '&&': '||', '||': '&&', '%': '*', '**': '*' };

export function mutants(src) {
  const ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'module', locations: true });
  const out = [];
  const add = (kind, start, end, text, node) => out.push({ kind, start, end, text, line: src.slice(0, start).split('\n').length, was: src.slice(start, end), multi: node && node.loc.start.line !== node.loc.end.line });
  const walk = (n, parent, key, names) => {
    if (!n || typeof n.type !== 'string') return;
    if (/Function/.test(n.type)) {
      const own = [];
      for (const p of n.params) if (p.type === 'Identifier') own.push(p.name);
      names = [...names, ...own].slice(-4);
    }
    switch (n.type) {
      case 'BinaryExpression': case 'LogicalExpression': {
        const at = src.indexOf(n.operator, n.left.end);
        if (SWAP[n.operator] && at < n.right.start) add('operator', at, at + n.operator.length, SWAP[n.operator]);
        break;
      }
      case 'AssignmentExpression': if (/^[-+*/]=$/.test(n.operator)) { const at = src.indexOf(n.operator, n.left.end); add('operator', at, at + 2, SWAP[n.operator[0]] + '='); } break;
      case 'Literal': if (typeof n.value === 'number' && parent.type !== 'Property') add('number', n.start, n.end, String(n.value + 1)); break;
      case 'ConditionalExpression': if (n.test.loc.start.line === n.test.loc.end.line) add('condition', n.test.start, n.test.end, `!(${src.slice(n.test.start, n.test.end)})`); break;
      case 'IfStatement': if (n.test.loc.start.line === n.test.loc.end.line) add('condition', n.test.start, n.test.end, `!(${src.slice(n.test.start, n.test.end)})`); break;
      case 'ReturnStatement': if (n.argument && n.loc.start.line === n.loc.end.line) add('forgotten return', n.start, n.argument.start, 'void '); break;
      case 'MemberExpression': if (!n.computed && !(parent.type === 'AssignmentExpression' && key === 'left') && !(parent.type === 'CallExpression' && key === 'callee') && n.property.name.length > 1 && n.object.name !== 'Math') add('misspelt property', n.property.start, n.property.end, n.property.name.slice(0, -2) + n.property.name.slice(-1) + n.property.name.slice(-2, -1) + (n.property.name.at(-1) === n.property.name.at(-2) ? 'x' : '')); break;
      case 'Identifier': {
        const reads = (/^(Binary|Logical)Expression$/.test(parent.type) || (parent.type === 'CallExpression' && key === 'arguments') || (parent.type === 'ReturnStatement'));
        const other = names.find(x => x !== n.name);
        if (reads && other && names.includes(n.name)) add('wrong variable', n.start, n.end, other);
        break;
      }
    }
    for (const k in n) {
      if (k === 'loc' || k === 'type') continue;
      const v = n[k];
      if (Array.isArray(v)) v.forEach(x => walk(x, n, k, names)); else if (v && typeof v.type === 'string') walk(v, n, k, names);
    }
  };
  walk(ast, null, null, []);
  return out;
}
export const apply = (src, m) => (m ? src.slice(0, m.start) + m.text + src.slice(m.end) : src);
