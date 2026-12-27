// Fills in the release date on pages that are waiting for a camshape release:
//   node build/release-date.mjs 2026-12-31
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const day = process.argv[2] ?? '';
const date = new Date(`${day}T12:00:00Z`);
if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== day) {
  console.error('Give the release date as YYYY-MM-DD, for example: node build/release-date.mjs 2026-12-31');
  process.exit(1);
}
const words = date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

const files = execFileSync('git', ['ls-files', '*.html', 'sitemap.xml'], { encoding: 'utf8' }).split('\n').filter(Boolean);
for (const file of files) {
  const before = readFileSync(file, 'utf8');
  const after = before.replaceAll('RELEASE_DATE', words).replaceAll('RELEASE_ISO', `${day}T12:00:00-07:00`).replaceAll('RELEASE_DAY', day);
  if (after !== before) { writeFileSync(file, after); console.log(`${file}: ${words}`); }
}
