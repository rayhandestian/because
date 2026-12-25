import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { serve } from '../../src/node/serve.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const run = (args, cwd = root) => { const r = spawnSync(process.execPath, args, { cwd, encoding: 'utf8', env: { PATH: process.env.PATH, NO_COLOR: '1' } }); return { out: r.stdout, err: r.stderr, code: r.status }; };
const bin = path.join(root, 'bin/because.mjs');

test('a program without questions behaves as if nothing had happened', () => {
  const plain = run(['examples/report.js']), mine = run([bin, 'examples/report.js']);
  assert.deepEqual(mine, plain);
});
test('exit codes: a crash is still a crash, an unanswered question is a 1', () => {
  assert.equal(run([bin, 'examples/users.js']).code, 1);
  assert.equal(run([bin, '--why', 'NaN', 'examples/report.js']).code, 0);
  assert.equal(run([bin, '--why', 'banana', 'examples/report.js']).code, 1);
  assert.equal(run([bin, 'no-such-file.js']).code, 2);
});
test('--at tells what a line did, and why it never ran', () => {
  assert.match(run([bin, '-q', '--at', '16:total', 'examples/report.js']).out, /Line 16 of examples\/report\.js ran 4 times; its values were 29, 56, 80, 120\./);
  const dir = mkdtempSync(path.join(tmpdir(), 'because-'));
  writeFileSync(path.join(dir, 'a.mjs'), 'const n = 3;\nif (n > 5) {\n  console.log("big");\n}\n');
  assert.match(run([bin, '--at', '3', 'a.mjs'], dir).out, /never ran|did not run/);
  rmSync(dir, { recursive: true });
});
test('--json', () => {
  const j = JSON.parse(run([bin, '-q', '--json', '--why', 'NaN', 'examples/report.js']).out);
  assert.ok(JSON.stringify(j).includes('percentage'));
});
test('a failing test tells its story', () => {
  const r = run(['--import', './register.mjs', '--test', '--test-reporter=tap', 'examples/cart.test.js']);
  assert.match(r.out, /because `sort\(\)` put \[100, 12, 9\] in this order/);
});
test('stack traces name the lines of the original', () => {
  const r = run([bin, 'examples/users.js']);
  assert.match(r.err, /examples\/users\.js:17/);
  assert.doesNotMatch(r.err, /_b\$|src\/runtime\.js/);
});
test('TypeScript and CommonJS', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'because-'));
  writeFileSync(path.join(dir, 'a.ts'), 'type P = { x: number };\nconst p: P = { x: 1 };\nconst q = p as any;\nconsole.log(q.y);\n');
  writeFileSync(path.join(dir, 'b.cjs'), 'const lib = require("./c.cjs");\nconsole.log(lib.half(7));\n');
  writeFileSync(path.join(dir, 'c.cjs'), 'exports.half = n => n / 2;\n');
  assert.match(run([bin, '--why', 'undefined', 'a.ts'], dir).out, /has no `y`/);
  assert.match(run([bin, '--why', '3.5', 'b.cjs'], dir).out, /`half\(\)` gave 3\.5: 7 \/ 2/);
  rmSync(dir, { recursive: true });
});
test('web pages are served with their scripts rewritten', async t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'because-'));
  writeFileSync(path.join(dir, 'index.html'), '<!doctype html><p id="p"></p><script src="a.js"></script><script>p.textContent = one + 1</script>');
  writeFileSync(path.join(dir, 'a.js'), 'const one = 1;');
  const { port, server } = await serve(dir, { port: 0 });
  t.after(() => { server.close(); rmSync(dir, { recursive: true }); });
  const get = (url, headers = {}) => new Promise((yes, no) => http.get({ host: '127.0.0.1', port, path: url, headers: { host: 'localhost', ...headers } }, r => { let s = ''; r.on('data', d => (s += d)).on('end', () => yes({ status: r.statusCode, text: s })); }).on('error', no));
  assert.match((await get('/')).text, /page\.js[^]*__because\.classic\([^]*p\.textContent = one \+ 1/);
  const js = { 'sec-fetch-dest': 'script' };
  assert.match((await get('/a.js', js)).text, /^__because\.classic\(/);
  assert.match((await get('/a.js', { ...js, 'sec-fetch-mode': 'cors' })).text, /_b\$\.go/);
  assert.equal((await get('/a.js')).text, 'const one = 1;');
  assert.notEqual((await get('/../../../../../../etc/passwd')).status, 200);
  assert.notEqual((await get('/%2e%2e/%2e%2e/%2e%2e/%2e%2e/etc/passwd')).status, 200);
  assert.equal((await get('/', { host: 'evil.example' })).status, 403);
});
