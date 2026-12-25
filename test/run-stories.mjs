// Runs every program in test/stories the way its first line says, and compares what `because` says with the .txt file
// beside it. `node test/run-stories.mjs --write` writes those files; read the difference before you believe them.
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('stories/', import.meta.url)), bin = fileURLToPath(new URL('../bin/because.mjs', import.meta.url));

export function tellStory(file) {
  const first = readFileSync(dir + file, 'utf8').split('\n')[0];
  const args = (first.replace('// because', '').match(/"[^"]*"|\S+/g) || []).map(a => a.replace(/"/g, ''));
  const r = spawnSync(process.execPath, [bin, ...args, file], { cwd: dir, encoding: 'utf8', env: { PATH: process.env.PATH, NO_COLOR: '1', TZ: 'UTC' } });
  return (r.stdout + r.stderr).replaceAll(new URL('stories/', import.meta.url).href, '').trim() + '\n';
}
export const files = readdirSync(dir).filter(f => f.endsWith('.js'));
export const expected = f => { const t = dir + f.replace(/\.js$/, '.txt'); return existsSync(t) ? readFileSync(t, 'utf8') : ''; };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const f of files) {
    const now = tellStory(f), old = expected(f);
    if (process.argv.includes('--write')) writeFileSync(dir + f.replace(/\.js$/, '.txt'), now);
    if (now !== old) console.log(`===== ${f}\n${readFileSync(dir + f, 'utf8')}\n${now}`);
  }
}
