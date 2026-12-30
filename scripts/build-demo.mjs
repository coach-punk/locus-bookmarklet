import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'dist', 'demo');

const DEMO_CSP = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self';";

const POSTERS = [
  { file: 'harbor-lights.svg', title: 'Harbor Lights', fill: '#315b78', mark: 'HL' },
  { file: 'harbor-lights-wide.svg', title: 'Harbor Lights', fill: '#315b78', mark: 'HL', wide: true },
  { file: 'the-quiet-orchard.svg', title: 'The Quiet Orchard', fill: '#18794e', mark: 'QO' },
  { file: 'the-quiet-orchard-wide.svg', title: 'The Quiet Orchard', fill: '#18794e', mark: 'QO', wide: true },
  { file: 'signal-hill.svg', title: 'Signal Hill', fill: '#9a6700', mark: 'SH' },
  { file: 'signal-hill-wide.svg', title: 'Signal Hill', fill: '#9a6700', mark: 'SH', wide: true },
  { file: 'paper-moons.svg', title: 'Paper Moons', fill: '#a83228', mark: 'PM' },
  { file: 'paper-moons-s2.svg', title: 'Paper Moons S2', fill: '#8c2921', mark: 'P2' },
  { file: 'paper-moons-wide.svg', title: 'Paper Moons', fill: '#a83228', mark: 'PM', wide: true }
];

function posterSvg({ title, fill, mark, wide }) {
  const w = wide ? 640 : 400;
  const h = wide ? 360 : 600;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${title} placeholder artwork">
  <rect width="${w}" height="${h}" fill="${fill}"/>
  <rect x="16" y="16" width="${w - 32}" height="${h - 32}" fill="none" stroke="#faf8f2" stroke-width="2"/>
  <text x="${w / 2}" y="${h / 2 - 12}" text-anchor="middle" fill="#faf8f2" font-family="Georgia, serif" font-size="${wide ? 36 : 42}">${mark}</text>
  <text x="${w / 2}" y="${h / 2 + 28}" text-anchor="middle" fill="#faf8f2" font-family="Georgia, serif" font-size="${wide ? 22 : 20}">${title}</text>
</svg>
`;
}

function transformHtml(source) {
  let html = source;

  html = html.replace(
    '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1" />\n  <meta name="robots" content="noindex" />'
  );

  html = html.replace(
    /<meta http-equiv="Content-Security-Policy" content="[^"]*" \/>/,
    `<meta http-equiv="Content-Security-Policy" content="${DEMO_CSP}" />`
  );

  html = html.replace(
    /<script>\s*if \(window\.top !== window\.self\) \{\s*window\.top\.location = window\.self\.location;\s*\}\s*<\/script>/,
    `<script>
    if (window.top !== window.self) {
      window.top.location = window.self.location;
    }
    (function () {
      var p = location.pathname;
      if (p && p.slice(-1) !== '/' && p.slice(-5) !== '.html') {
        location.replace(p + '/' + location.search + location.hash);
      }
    })();
  </script>`
  );

  html = html.replace(
    /<link rel="preconnect" href="https:\/\/fonts\.googleapis\.com">\s*<link rel="preconnect" href="https:\/\/fonts\.gstatic\.com" crossorigin>\s*<link\s*href="https:\/\/fonts\.googleapis\.com\/css2\?[^"]+"\s*rel="stylesheet">/,
    '<link rel="stylesheet" href="css/fonts.css" />'
  );

  html = html.replace(
    '<link rel="stylesheet" href="css/modal.css" />',
    '<link rel="stylesheet" href="css/modal.css" />\n  <link rel="stylesheet" href="css/demo.css" />'
  );

  html = html.replace('<title>Locus TMDB Reviewer — Markdown Review Generator</title>', '<title>Locus TMDB Reviewer — Demo</title>');
  html = html.replace('<body>', '<body class="demo-mode">');

  html = html.replace(
    '</header>',
    `</header>

    <div id="demoBanner" class="demo-banner">
      <p>This is a demo with sample data. The full app uses TMDB. Changes stay in this browser.</p>
      <div class="demo-banner-actions">
        <button type="button" id="demoResetBtn" class="btn btn-secondary">Reset</button>
        <a href="https://generationx.dev/">Back to generationx.dev</a>
      </div>
    </div>`
  );

  html = html.replace(
    '<form id="generatorForm" onsubmit="return false;">',
    `<form id="generatorForm" onsubmit="return false;">
          <div class="form-group">
            <label for="demoSample">Sample title</label>
            <select id="demoSample"></select>
            <p class="demo-disabled-note">Pick a fictional title bundled with this demo. Live TMDB lookup is off.</p>
          </div>
          <div id="demoSamplePreview" class="demo-sample-preview" hidden>
            <img id="demoPoster" alt="" width="80" height="120" />
            <p id="demoSampleBlurb"></p>
          </div>`
  );

  html = html.replace(
    'placeholder="https://www.themoviedb.org/movie/271110..."',
    'placeholder="Choose a sample title above"'
  );

  html = html.replace(
    'placeholder="e.g. captain-america-civil-war-movie-271110"',
    'placeholder="e.g. harbor-lights-movie-900101"'
  );

  html = html.replace(
    'Paste a TMDB link and click Assemble Markdown to preview the template.',
    'Choose a sample title and click Assemble Markdown to preview the template.'
  );

  html = html.replace(
    `<script src="js/template.js"></script>
  <script src="js/api.js"></script>
  <script src="js/app.js"></script>`,
    `<script src="js/template.js"></script>
  <script src="js/api.js"></script>
  <script src="js/sample-data.js"></script>
  <script src="js/demo-boot.js"></script>
  <script src="js/app.js"></script>
  <script src="js/demo.js"></script>`
  );

  if (html.includes('fonts.googleapis.com') || html.includes('api.themoviedb.org') || html.includes('image.tmdb.org')) {
    throw new Error('Demo HTML still references a third-party host');
  }
  if (!html.includes('name="robots" content="noindex"')) {
    throw new Error('Demo HTML is missing noindex');
  }
  return html;
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

for (const dir of ['css', 'js', 'ttm-template']) {
  cpSync(path.join(ROOT, dir), path.join(OUT, dir), { recursive: true });
}
for (const file of ['favicon.svg', 'favicon.ico', 'favicon-96x96.png']) {
  cpSync(path.join(ROOT, file), path.join(OUT, file));
}

cpSync(path.join(ROOT, 'demo', 'css', 'fonts.css'), path.join(OUT, 'css', 'fonts.css'));
cpSync(path.join(ROOT, 'demo', 'css', 'demo.css'), path.join(OUT, 'css', 'demo.css'));
cpSync(path.join(ROOT, 'demo', 'js'), path.join(OUT, 'js'), { recursive: true });
cpSync(path.join(ROOT, 'demo', 'fonts'), path.join(OUT, 'fonts'), { recursive: true });
cpSync(path.join(ROOT, 'demo', '_headers'), path.join(OUT, '_headers'));

mkdirSync(path.join(OUT, 'assets'), { recursive: true });
for (const poster of POSTERS) {
  writeFileSync(path.join(OUT, 'assets', poster.file), posterSvg(poster));
}

const html = transformHtml(readFileSync(path.join(ROOT, 'index.html'), 'utf8'));
writeFileSync(path.join(OUT, 'index.html'), html);

console.log(`Demo bundle written to ${path.relative(ROOT, OUT)}`);
