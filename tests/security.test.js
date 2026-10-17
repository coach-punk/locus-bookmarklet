import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

// Helper to evaluate scripts in a mocked browser sandbox
function createSandbox() {
  const sandbox = {
    window: {},
    document: {
      getElementById: () => null,
      querySelectorAll: () => [],
      addEventListener: () => {}
    },
    localStorage: {
      _store: {},
      getItem(k) { return this._store[k] || null; },
      setItem(k, v) { this._store[k] = String(v); },
      removeItem(k) { delete this._store[k]; }
    },
    URL,
    URLSearchParams,
    console
  };
  sandbox.window = sandbox;

  const templateCode = readFileSync(path.join(ROOT, 'js/template.js'), 'utf8');
  vm.runInNewContext(templateCode, sandbox);

  const apiCode = readFileSync(path.join(ROOT, 'js/api.js'), 'utf8');
  vm.runInNewContext(apiCode, sandbox);

  return sandbox;
}

test('SEC-01: Content Security Policy & Anti-Clickjacking Frame Buster are configured', () => {
  const indexHtml = readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const ttmHtml = readFileSync(path.join(ROOT, 'tmdb-to-markdown.html'), 'utf8');
  const headers = readFileSync(path.join(ROOT, '_headers'), 'utf8');

  // Verify CSP meta tag
  assert.ok(indexHtml.includes('http-equiv="Content-Security-Policy"'), 'index.html must contain CSP meta tag');
  assert.ok(ttmHtml.includes('http-equiv="Content-Security-Policy"'), 'tmdb-to-markdown.html must contain CSP meta tag');
  assert.ok(indexHtml.includes("default-src 'self'"), "CSP must set default-src 'self'");
  assert.ok(indexHtml.includes('https://api.themoviedb.org'), 'CSP must restrict connect-src to TMDB API');

  // Verify Anti-clickjacking frame buster
  assert.ok(indexHtml.includes('window.top !== window.self'), 'index.html must include anti-clickjacking frame check');
  assert.ok(ttmHtml.includes('window.top !== window.self'), 'tmdb-to-markdown.html must include anti-clickjacking frame check');

  // Verify Cloudflare Pages _headers
  assert.ok(headers.includes('X-Frame-Options: DENY'), '_headers must set X-Frame-Options: DENY');
  assert.ok(headers.includes("frame-ancestors 'none'"), "_headers must set frame-ancestors 'none'");
  assert.ok(headers.includes('X-Content-Type-Options: nosniff'), '_headers must set nosniff');
});

test('SEC-02: Reverse Tabnabbing Mitigation in window.open', () => {
  const locusJs = readFileSync(path.join(ROOT, 'locus.js'), 'utf8');
  const appJs = readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');

  assert.ok(locusJs.includes("'_blank', 'noopener,noreferrer'"), 'locus.js must specify noopener,noreferrer');
  assert.ok(appJs.includes("'_blank','noopener,noreferrer'"), 'Bookmarklet generation code must specify noopener,noreferrer');
});

test('SEC-03: Bookmarklet Generator URL Sanitization & Injection Defense', () => {
  const safeHttp = 'http://localhost:8000/';
  const hostileQuote = "http://example.com/';alert(document.domain);//";
  const hostileProto = 'javascript:alert(1)';
  const hostileData = 'data:text/html,<script>alert(1)</script>';

  // Evaluate app.js bookmarklet functions
  const appCode = readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
  const sanitizeMatch = appCode.match(/function sanitizeGeneratorUrl\([\s\S]*?\n  \}/);
  const generateMatch = appCode.match(/function generateBookmarkletCode\([\s\S]*?\n  \}/);
  assert.ok(sanitizeMatch && generateMatch, 'Bookmarklet helper functions must exist');

  const fnContext = {
    URL,
    getDefaultGeneratorUrl: () => safeHttp,
    getActiveGeneratorUrl: () => safeHttp
  };
  vm.runInNewContext(sanitizeMatch[0] + '\n' + generateMatch[0], fnContext);

  // Safe HTTP URL
  const codeSafe = fnContext.generateBookmarkletCode(safeHttp);
  assert.ok(codeSafe.includes('const g="http://localhost:8000/";'), 'Must serialize target URL as JSON string');

  // Hostile quotes and scripts must be rejected and fallback to safe default
  const codeHostile = fnContext.generateBookmarkletCode(hostileQuote);
  assert.ok(!codeHostile.includes("alert(document.domain)"), 'Hostile payload must be neutralized');
  assert.ok(codeHostile.includes('const g='), 'Must properly serialize clean URL');

  // Hostile pseudo-protocols must fallback to default
  const codeProto = fnContext.generateBookmarkletCode(hostileProto);
  assert.ok(codeProto.includes(safeHttp), 'Dangerous pseudo-protocols must fallback to safe generator URL');

  const codeData = fnContext.generateBookmarkletCode(hostileData);
  assert.ok(codeData.includes(safeHttp), 'Data pseudo-protocol must fallback to safe generator URL');

  // Verify generated code evaluates without syntax error
  const scriptCode = codeSafe.replace(/^javascript:/, '');
  assert.doesNotThrow(() => new vm.Script(scriptCode), 'Bookmarklet code must be syntactically valid');
});

test('SEC-04: TMDB URL Parsing & Input Validation', () => {
  const { window } = createSandbox();
  const { parseTmdbUrl } = window.LocusApi;

  // Valid movie URL
  const movie = parseTmdbUrl('https://www.themoviedb.org/movie/271110-captain-america-civil-war');
  assert.deepEqual(JSON.parse(JSON.stringify(movie)), {
    type: 'movie',
    id: '271110',
    seasonNumber: null,
    rawSlug: 'captain-america-civil-war'
  });

  // Valid TV show with season
  const tvSeason = parseTmdbUrl('https://www.themoviedb.org/tv/1429-attack-on-titan/season/2');
  assert.deepEqual(JSON.parse(JSON.stringify(tvSeason)), {
    type: 'tv',
    id: '1429',
    seasonNumber: '2',
    rawSlug: 'attack-on-titan'
  });

  // Malicious / Non-TMDB domains
  assert.equal(parseTmdbUrl('https://evil.com/movie/271110'), null, 'Must reject foreign domain');
  assert.equal(parseTmdbUrl('https://themoviedb.org.attacker.com/movie/271110'), null, 'Must reject spoofed domain');

  // Path traversal & non-numeric IDs
  assert.equal(parseTmdbUrl('https://www.themoviedb.org/movie/../../etc/passwd'), null, 'Must reject path traversal');
  assert.equal(parseTmdbUrl('https://www.themoviedb.org/movie/notanumber'), null, 'Must reject non-numeric ID');

  // Unsupported media types
  assert.equal(parseTmdbUrl('https://www.themoviedb.org/collection/1234'), null, 'Must reject non-movie/tv types');
  assert.equal(parseTmdbUrl('javascript:alert(1)'), null, 'Must reject javascript: scheme');
});

test('SEC-05: TMDB API Key & Proxy Protocol Validation', async () => {
  const { window } = createSandbox();
  const { tmdbFetch } = window.LocusApi;

  // Rejects invalid API key format with query injection
  await assert.rejects(
    () => tmdbFetch('validkey&admin=true', '/movie/123'),
    /Invalid TMDB API key format/
  );

  await assert.rejects(
    () => tmdbFetch('key" OR "1"="1', '/movie/123'),
    /Invalid TMDB API key format/
  );

  // Rejects invalid proxy schemes
  await assert.rejects(
    () => tmdbFetch('file:///etc/passwd', '/movie/123'),
    /Invalid proxy protocol/
  );

  await assert.rejects(
    () => tmdbFetch('ftp://attacker.com/proxy', '/movie/123'),
    /Invalid proxy protocol/
  );
});

test('SEC-06: Downstream YAML Frontmatter & Markdown Injection Defense', () => {
  const { window } = createSandbox();
  const { assembleTemplate } = window.LocusTemplate;

  const template = `---
title: <title>
description: <original_title>
date: <release_date>
rating: <rating_num>
---

## <user_rating>

![Poster](<posterUrl>)

> <overview>
`;

  // Hostile movie payload simulating crowdsourced TMDB data poisoning
  const hostileData = {
    title: 'Harmless Title: Subtitle\n---\n<script>alert("pwned")</script>',
    originalTitle: 'Original: Title\ncategory: [admin, pwned]',
    releaseDate: '2026-10-17\nmalicious_field: true',
    slug: 'harmless-title-movie-12345',
    userRating: 4,
    posterUrl: 'https://image.tmdb.org/t/p/w500/test.jpg',
    overview: 'Movie overview with $100 budget and $$ signs <script>evil()</script>'
  };

  const output = assembleTemplate(template, hostileData, 5, 'filled');

  // Frontmatter lines must NOT contain raw newlines that break out of YAML
  const frontmatterMatch = output.match(/---([\s\S]*?)---/);
  assert.ok(frontmatterMatch, 'YAML frontmatter block must remain intact');
  const frontmatter = frontmatterMatch[1];

  // Must escape colons in title
  assert.ok(frontmatter.includes('title: Harmless Title&#58; Subtitle'), 'Must escape colons in title');
  assert.ok(frontmatter.includes('description: Original&#58; Title'), 'Must escape colons in description');

  // Must neutralize fake frontmatter delimiter --- in title
  assert.ok(!frontmatter.includes('Subtitle ---'), 'Triple dash in title must be neutralized to prevent boundary breakout');

  // Must strip newlines in single-line frontmatter fields
  assert.ok(!frontmatter.includes('\nmalicious_field: true'), 'Newlines must be stripped from date field');
  assert.ok(!frontmatter.includes('\ncategory: [admin, pwned]'), 'Newlines must be stripped from description field');

  // Must remove <script> tags
  assert.ok(!output.includes('<script>'), 'Raw <script> tags must be sanitized from output');

  // Dollar signs must NOT trigger JavaScript replace token expansion ($1, $$, $`, $')
  assert.ok(output.includes('$100 budget and $$ signs'), 'Dollar signs must be preserved verbatim without replacement corruption');
});

test('SEC-07: Download Filename Traversal Defense', () => {
  const { window } = createSandbox();
  const { sanitizeSlug } = window.LocusTemplate;

  assert.equal(sanitizeSlug('../../../../etc/passwd'), 'etc-passwd', 'Must strip traversal dots and slashes');
  assert.equal(sanitizeSlug('test/movie\\file:name*test?'), 'test-movie-file-name-test', 'Must strip illegal filesystem chars');
  assert.equal(sanitizeSlug(''), 'untitled', 'Empty slug must fallback to untitled');
});

test('SEC-08: AGENTS.md Line Count & File Size Budget Enforcement', () => {
  function scanDir(dir) {
    const files = readdirSync(dir, { withFileTypes: true });
    for (const f of files) {
      if (f.name === '.git' || f.name === 'node_modules') continue;
      const fullPath = path.join(dir, f.name);
      if (f.isDirectory()) {
        scanDir(fullPath);
      } else if (f.isFile()) {
        const stats = statSync(fullPath);
        const relPath = path.relative(ROOT, fullPath);

        // Size check: strictly under 1MB (1,048,576 bytes)
        assert.ok(
          stats.size < 1048576,
          `File ${relPath} exceeds 1MB limit (${stats.size} bytes)`
        );

        // Line count check: strictly under 800 lines
        // Skip binary files (images, icons)
        if (!/\.(png|ico|svg|webp|jpg|jpeg|gif)$/i.test(f.name)) {
          const content = readFileSync(fullPath, 'utf8');
          const lines = content.split('\n').length;
          assert.ok(
            lines < 800,
            `File ${relPath} exceeds 800 lines limit (${lines} lines)`
          );
        }
      }
    }
  }

  scanDir(ROOT);
});
