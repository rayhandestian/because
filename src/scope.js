// Which declaration does each name in a program refer to?
//
// Walks an ESTree tree once, gives every node a `parent`, and gives every identifier that reads or writes a variable a
// `binding`. Names that belong to nobody here (globals) keep `binding === null`.

export class Scope {
  constructor(kind, parent, node) {
    this.kind = kind; // 'module' | 'script' | 'function' | 'block' | 'class' | 'catch'
    this.parent = parent;
    this.node = node;
    this.vars = new Map();
    this.fn = kind === 'function' || kind === 'module' || kind === 'script' ? this : parent.fn;
  }
  declare(name, kind, node, decl) {
    let b = this.vars.get(name);
    if (b) {
      // `var x` again, or a function that shares its name with a parameter: from here on nothing is static about it.
      b.writes++;
      return b;
    }
    b = { name, kind, node, decl, scope: this, writes: 0, escapes: false, sid: 0 };
    this.vars.set(name, b);
    return b;
  }
  find(name) {
    for (let s = this; s; s = s.parent) {
      const b = s.vars.get(name);
      if (b) return b;
    }
    return null;
  }
}

export function analyse(ast, sourceType) {
  const refs = [];
  const root = new Scope(sourceType === 'module' ? 'module' : 'script', null, ast);
  root.strict = sourceType === 'module' || hasUseStrict(ast.body);
  ast.scope = root;

  const ref = (node, scope, write) => {
    refs.push({ node, scope, write });
  };

  function list(nodes, parent, scope) {
    for (const n of nodes) if (n) visit(n, parent, scope);
  }

  // A pattern that declares (`let {a} = …`, parameters) or assigns (`[a, b] = …`).
  function pattern(p, parent, scope, how) {
    p.parent = parent;
    switch (p.type) {
      case 'Identifier':
        if (how.declare) p.binding = how.declare(p);
        else ref(p, scope, true);
        break;
      case 'ObjectPattern':
        for (const q of p.properties) {
          q.parent = p;
          if (q.type === 'RestElement') pattern(q.argument, q, scope, how);
          else {
            if (q.computed) visit(q.key, q, scope);
            else q.key.parent = q;
            pattern(q.value, q, scope, how);
          }
        }
        break;
      case 'ArrayPattern':
        for (const q of p.elements) {
          if (!q) continue;
          if (q.type === 'RestElement') { q.parent = p; pattern(q.argument, q, scope, how); }
          else pattern(q, p, scope, how);
        }
        break;
      case 'AssignmentPattern':
        pattern(p.left, p, scope, how);
        visit(p.right, p, scope);
        break;
      case 'RestElement':
        pattern(p.argument, p, scope, how);
        break;
      default: // a member expression as a target
        visit(p, parent, scope);
    }
  }

  function func(node, scope) {
    let outer = scope;
    if (node.type === 'FunctionExpression' && node.id) {
      outer = new Scope('block', scope, node);
      node.id.parent = node;
      node.id.binding = outer.declare(node.id.name, 'fname', node, node);
    }
    const s = new Scope('function', outer, node);
    s.strict = scope.fn.strict || scope.inClass || (node.body.type === 'BlockStatement' && hasUseStrict(node.body.body));
    for (let q = scope; q && !s.strict; q = q.parent) if (q.kind === 'class') s.strict = true;
    node.scope = s;
    for (const p of node.params) pattern(p, node, s, { declare: id => s.declare(id.name, 'param', id, node) });
    node.body.parent = node;
    if (node.body.type === 'BlockStatement') { node.body.scope = s; list(node.body.body, node.body, s); }
    else visit(node.body, node, s);
  }

  function klass(node, scope) {
    const s = new Scope('class', scope, node);
    node.scope = s;
    if (node.id) {
      node.id.parent = node;
      s.declare(node.id.name, 'class', node, node);
    }
    if (node.superClass) visit(node.superClass, node, s);
    node.body.parent = node;
    for (const m of node.body.body) {
      m.parent = node.body;
      if (m.type === 'StaticBlock') {
        const f = new Scope('function', s, m);
        f.strict = true;
        m.scope = f;
        list(m.body, m, f);
        continue;
      }
      if (m.computed) visit(m.key, m, s); else m.key.parent = m;
      if (m.value) {
        if (m.type === 'PropertyDefinition' || m.type === 'AccessorProperty') {
          const f = new Scope('function', s, m);
          f.strict = true;
          visit(m.value, m, f);
        } else visit(m.value, m, s);
      }
    }
  }

  function visit(node, parent, scope) {
    node.parent = parent;
    switch (node.type) {
      case 'Identifier':
        ref(node, scope, false);
        return;
      case 'FunctionDeclaration': {
        if (node.id) {
          node.id.parent = node;
          node.id.binding = scope.declare(node.id.name, 'function', node, node);
          if (scope !== scope.fn && !scope.fn.strict && !scope.fn.vars.has(node.id.name)) {
            // Annex B: in sloppy code the name is also visible in the whole function
            scope.fn.declare(node.id.name, 'function', node, node).escapes = true;
            node.id.binding.escapes = true;
          }
        }
        func(node, scope);
        return;
      }
      case 'FunctionExpression':
      case 'ArrowFunctionExpression':
        func(node, scope);
        return;
      case 'ClassDeclaration':
        if (node.id) node.id.binding = scope.declare(node.id.name, 'class', node, node);
        klass(node, scope);
        return;
      case 'ClassExpression':
        klass(node, scope);
        return;
      case 'VariableDeclaration': {
        const target = node.kind === 'var' ? scope.fn : scope;
        const inHead = (parent.type === 'ForInStatement' || parent.type === 'ForOfStatement') && parent.left === node;
        for (const d of node.declarations) {
          d.parent = node;
          pattern(d.id, d, scope, {
            declare: id => {
              const b = target.declare(id.name, node.kind, id, d);
              if (inHead || (node.kind === 'var' && d.init)) b.writes++;
              return b;
            },
          });
          if (d.init) visit(d.init, d, scope);
        }
        return;
      }
      case 'BlockStatement': {
        const s = new Scope('block', scope, node);
        node.scope = s;
        list(node.body, node, s);
        return;
      }
      case 'ForStatement': {
        const s = new Scope('block', scope, node);
        if (node.init) visit(node.init, node, s);
        if (node.test) visit(node.test, node, s);
        if (node.update) visit(node.update, node, s);
        visit(node.body, node, s);
        return;
      }
      case 'ForInStatement':
      case 'ForOfStatement': {
        const s = new Scope('block', scope, node);
        if (node.left.type === 'VariableDeclaration') visit(node.left, node, s);
        else pattern(node.left, node, s, {});
        visit(node.right, node, s);
        visit(node.body, node, s);
        return;
      }
      case 'SwitchStatement': {
        visit(node.discriminant, node, scope);
        const s = new Scope('block', scope, node);
        node.scope = s;
        for (const c of node.cases) {
          c.parent = node;
          if (c.test) visit(c.test, c, s);
          list(c.consequent, c, s);
        }
        return;
      }
      case 'CatchClause': {
        const s = new Scope('catch', scope, node);
        if (node.param) pattern(node.param, node, s, { declare: id => s.declare(id.name, 'catch', id, node) });
        visit(node.body, node, s);
        return;
      }
      case 'LabeledStatement':
        node.label.parent = node;
        visit(node.body, node, scope);
        return;
      case 'BreakStatement':
      case 'ContinueStatement':
        if (node.label) node.label.parent = node;
        return;
      case 'MetaProperty':
        return;
      case 'MemberExpression':
        visit(node.object, node, scope);
        if (node.computed) visit(node.property, node, scope); else node.property.parent = node;
        return;
      case 'Property':
        if (node.computed) visit(node.key, node, scope); else node.key.parent = node;
        if (node.shorthand) { node.value = { ...node.value }; }
        visit(node.value, node, scope);
        return;
      case 'AssignmentExpression':
        if (node.left.type === 'MemberExpression') visit(node.left, node, scope);
        else pattern(node.left, node, scope, {});
        visit(node.right, node, scope);
        return;
      case 'UpdateExpression':
        if (node.argument.type === 'Identifier') { node.argument.parent = node; ref(node.argument, scope, true); }
        else visit(node.argument, node, scope);
        return;
      case 'ImportDeclaration':
        for (const s of node.specifiers) {
          s.parent = node;
          s.local.parent = s;
          s.local.binding = scope.declare(s.local.name, 'import', s, node);
        }
        return;
      case 'ExportAllDeclaration':
        return;
      case 'ExportNamedDeclaration':
        if (node.declaration) visit(node.declaration, node, scope);
        else if (!node.source) for (const s of node.specifiers) { s.parent = node; s.local.parent = s; ref(s.local, scope, false); }
        return;
      default:
        for (const key of Object.keys(node)) {
          if (key === 'parent' || key === 'type' || key === 'scope' || key === 'binding' || key === 'loc') continue;
          const v = node[key];
          if (Array.isArray(v)) { for (const n of v) if (n && typeof n.type === 'string') visit(n, node, scope); }
          else if (v && typeof v.type === 'string') visit(v, node, scope);
        }
    }
  }

  list(ast.body, ast, root);

  for (const { node, scope, write } of refs) {
    const b = scope.find(node.name);
    node.binding = b;
    if (!b) {
      if (node.name === 'arguments') {
        let f = scope.fn;
        while (f && f.node.type === 'ArrowFunctionExpression') f = f.parent && f.parent.fn;
        if (f && f.kind === 'function') { f.usesArguments = true; node.isArguments = true; }
      }
      continue;
    }
    if (write) { b.writes++; (b.writeNodes || (b.writeNodes = [])).push(node); }
    const p = node.parent;
    if (!(p.type === 'CallExpression' && p.callee === node)) b.escapes = true;
  }
  return root;
}

export function hasUseStrict(body) {
  for (const s of body) {
    if (s.type !== 'ExpressionStatement' || s.directive === undefined) return false;
    if (s.directive === 'use strict') return true;
  }
  return false;
}
