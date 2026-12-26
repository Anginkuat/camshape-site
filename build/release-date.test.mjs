import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

test('no page is still waiting for its release date (node build/release-date.mjs YYYY-MM-DD)', () => {
  const files = execFileSync('git', ['ls-files', '*.html', 'sitemap.xml'], { encoding: 'utf8' }).split('\n').filter(Boolean);
  assert.deepEqual(files.filter((file) => /RELEASE_(DATE|ISO|DAY)/.test(readFileSync(file, 'utf8'))), []);
});
