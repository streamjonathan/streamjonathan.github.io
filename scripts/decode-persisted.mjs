// Persisted direct-upload assets are stored as .b64 text (connector is UTF-8 only).
// Decode persisted-assets/**/*.b64 into _site/ mirroring the path, after eleventy.
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
const root = 'persisted-assets';
let n = 0;
function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith('.b64')) {
      const out = join('_site', relative(root, p).slice(0, -4));
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, Buffer.from(readFileSync(p, 'utf8').trim(), 'base64'));
      n++;
    }
  }
}
if (existsSync(root)) walk(root);
console.log('decode-persisted:', n, 'assets');
