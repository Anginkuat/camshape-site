import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

test('no page is still waiting for its release date (node build/release-date.mjs YYYY-MM-DD)', () => {
  const files = execFileSync('git', ['ls-files', '*.html', 'sitemap.xml'], { encoding: 'utf8' }).split('\n').filter(Boolean);
  assert.deepEqual(files.filter((file) => /RELEASE_(DATE|ISO|DAY)/.test(readFileSync(file, 'utf8'))), []);
});

test('the download buttons get the installers of the version the page names', () => {
  const page = readFileSync('index.html', 'utf8');
  const version = page.match(/<p>Version (\d+\.\d+\.\d+)\./)?.[1];
  assert.ok(version, 'index.html should say "Version X.Y.Z." above the download buttons');
  const links = [...page.matchAll(/<a class="btn main dl" href="([^"]+)"/g)].map((m) => m[1]);
  const from = `https://github.com/Anginkuat/camshape-releases/releases/download/v${version}/camshape_${version}_`;
  assert.deepEqual(links, [`${from}x64-setup.exe`, `${from}universal.dmg`]);
});
