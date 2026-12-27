// Gets photos ready for a blog article (on a Mac: it uses the built-in `sips`).
//   npm run photo -- <article-slug> <photo> [more photos]
// Makes each one at most 1600 px, turns it upright, removes the place, time and camera details, saves it
// in img/blog/<article-slug>/ and prints the lines to paste into the article.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { orientationOf, sizeOf, withoutNotes } from './jpeg.mjs';
import { isSafeSlug } from './render.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LONGEST = 1600;
const TURN = { 3: 180, 6: 90, 8: 270 };
const sips = (...args) => execFileSync('sips', args, { stdio: ['ignore', 'ignore', 'inherit'] });

const [slug, ...photos] = process.argv.slice(2);
if (!isSafeSlug(slug) || slug !== slug.toLowerCase() || !photos.length) {
  console.error('Use: npm run photo -- <article-slug> <photo> [more photos]');
  process.exit(1);
}

const folder = join(ROOT, 'img', 'blog', slug);
const temp = mkdtempSync(join(tmpdir(), 'photo-'));
try {
  for (const photo of photos) {
    const name = basename(photo, extname(photo)).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'photo';
    const work = join(temp, 'photo.jpg');
    sips('-s', 'format', 'jpeg', '-s', 'formatOptions', '90', resolve(photo), '--out', work);
    // The notes are taken off before turning, so nothing can turn it a second time.
    const turn = TURN[orientationOf(readFileSync(work))];
    writeFileSync(work, withoutNotes(readFileSync(work)));
    const { width, height } = sizeOf(readFileSync(work));
    const changes = [];
    if (turn) changes.push('-r', String(turn));
    if (Math.max(width, height) > LONGEST) changes.push('-Z', String(LONGEST));
    sips(...changes, '-s', 'format', 'jpeg', '-s', 'formatOptions', '80', work);
    const done = withoutNotes(readFileSync(work));
    const size = sizeOf(done);
    mkdirSync(folder, { recursive: true });
    // 'wx': never replace a photo that's already there.
    writeFileSync(join(folder, `${name}.jpg`), done, { flag: 'wx' });
    console.log(`<figure><img src="/img/blog/${slug}/${name}.jpg" alt="DESCRIBE THE PHOTO" width="${size.width}" height="${size.height}"><figcaption>CAPTION</figcaption></figure>`);
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
