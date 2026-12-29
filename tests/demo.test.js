import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'dist', 'demo');

function walk(dir, files = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, files);
    else files.push(full);
  }
  return files;
}

test('DEMO-01: static demo bundle is self-contained and uses fictional samples', () => {
  const built = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'build-demo.mjs')], {
    cwd: ROOT,
    encoding: 'utf8'
  });
  assert.equal(built.status, 0, built.stderr || built.stdout);

  const indexHtml = readFileSync(path.join(OUT, 'index.html'), 'utf8');
  const liveHtml = readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const sampleJs = readFileSync(path.join(ROOT, 'demo', 'js', 'sample-data.js'), 'utf8');

  assert.ok(indexHtml.includes('name="robots" content="noindex"'), 'demo pages must be noindex');
  assert.ok(indexHtml.includes('This is a demo with sample data'), 'demo banner must say this is sample data');
  assert.ok(indexHtml.includes('The full app uses TMDB'), 'demo must say the full app uses TMDB');
  assert.ok(indexHtml.includes('This product uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.'), 'TMDB attribution notice must be present');
  assert.ok(indexHtml.includes('https://generationx.dev/'), 'demo must link back to generationx.dev');
  assert.ok(indexHtml.includes('id="demoResetBtn"'), 'demo must include a reset control');
  assert.ok(indexHtml.includes('id="demoSample"'), 'demo must include a sample title picker');
  assert.ok(!indexHtml.includes('fonts.googleapis.com'), 'demo must not load Google Fonts');
  assert.ok(!indexHtml.includes('fonts.gstatic.com'), 'demo must not load Google font files');
  assert.ok(!indexHtml.includes('api.themoviedb.org'), 'demo CSP must not allow the TMDB API');
  assert.ok(!indexHtml.includes('image.tmdb.org'), 'demo CSP must not allow TMDB images');
  assert.ok(indexHtml.includes("connect-src 'self'"), 'demo CSP must keep connections on this origin');

  assert.ok(liveHtml.includes('fonts.googleapis.com'), 'normal mode must keep the current font loading');
  assert.ok(liveHtml.includes('https://api.themoviedb.org'), 'normal mode must keep the live TMDB connection');
  assert.ok(!liveHtml.includes('demoSample'), 'normal mode HTML must stay unchanged');

  const files = walk(OUT);
  assert.ok(files.some(f => f.endsWith(`${path.sep}index.html`)), 'bundle must contain index.html');
  for (const file of files) {
    const rel = path.relative(OUT, file);
    assert.ok(!rel.endsWith('.map'), `source map must not ship: ${rel}`);
    const text = /\.(html|css|js|svg|txt|md|json)$/i.test(file) ? readFileSync(file, 'utf8') : '';
    if (text) {
      assert.ok(!/sourceMappingURL/.test(text), `source map comment must not ship: ${rel}`);
      assert.ok(!/googletagmanager|google-analytics|gtag\(|segment\.com|hotjar/i.test(text), `tracker found in ${rel}`);
    }
    assert.ok(statSync(file).size < 1048576, `${rel} exceeds 1MB`);
  }

  assert.ok(existsSync(path.join(OUT, 'fonts', 'ibm-plex-sans-latin-400-normal.woff2')), 'demo must bundle local fonts');
  assert.ok(existsSync(path.join(OUT, 'assets', 'harbor-lights.svg')), 'demo must bundle placeholder artwork');
  assert.ok(existsSync(path.join(OUT, 'js', 'app.js')), 'demo must reuse the live app logic');
  assert.ok(existsSync(path.join(OUT, 'js', 'template.js')), 'demo must reuse the live template engine');

  const forbidden = [
    'Captain America',
    'Civil War',
    'Oppenheimer',
    'Attack on Titan',
    'themoviedb.org/t/p',
    'image.tmdb.org'
  ];
  for (const phrase of forbidden) {
    assert.ok(!sampleJs.includes(phrase), `sample data must not copy TMDB material: ${phrase}`);
  }
  assert.ok(sampleJs.includes('Harbor Lights'), 'sample data must include original titles');
  assert.ok(sampleJs.includes('Signal Hill'), 'sample data must include a TV title');

  const sandbox = { window: {}, document: { getElementById: () => null, querySelectorAll: () => [], addEventListener: () => {} }, localStorage: { _store: {}, getItem(k) { return this._store[k] || null; }, setItem(k, v) { this._store[k] = String(v); }, removeItem(k) { delete this._store[k]; } }, URL, URLSearchParams, console };
  sandbox.window = sandbox;
  vm.runInNewContext(readFileSync(path.join(ROOT, 'js', 'template.js'), 'utf8'), sandbox);
  vm.runInNewContext(readFileSync(path.join(ROOT, 'js', 'api.js'), 'utf8'), sandbox);
  vm.runInNewContext(sampleJs, sandbox);
  vm.runInNewContext(readFileSync(path.join(ROOT, 'demo', 'js', 'demo-boot.js'), 'utf8'), sandbox);

  const found = sandbox.window.LocusDemoData.findSample('sample:harbor-lights', '');
  assert.equal(found.sample.title, 'Harbor Lights');
});
