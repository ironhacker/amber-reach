// Shared by the tests: a tiny static server and a headless browser that can run WebGL without a GPU.
import { createServer } from 'node:http';
import { createReadStream, statSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
export const root = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json' };
export const serve = () => new Promise(res => { const s = createServer((q, r) => { const p = join(root, normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[/\\])+/, '')), f = p.endsWith('/') ? p + 'index.html' : p; if (!existsSync(f)) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream', 'content-length': statSync(f).size }); createReadStream(f).pipe(r); }).listen(0, () => res({ url: `http://localhost:${s.address().port}/`, close: () => s.close() })); });
export async function browser() { const { chromium } = createRequire(import.meta.url)('playwright'); return chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] }); }
export const watch = page => { const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' || /shader|webgl.*error|INVALID_/i.test(m.text())) errors.push(m.text().slice(0, 600)); }); return errors; };
export const check = (name, ok, note = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note !== '' ? '  ' + note : ''}`); if (!ok) process.exitCode = 1; };
