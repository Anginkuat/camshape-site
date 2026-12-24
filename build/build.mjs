// Makes the whole website in _site/: a copy of the repo's pages, plus the blog from HeyCatch.
// Run by .github/workflows/site.yml. By hand: HEYCATCH_API_KEY=... npm run build
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadArticles } from './articles.mjs';
import { renderIndex, renderPost, sitemapEntries } from './render.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, '_site');
const SAVED = join(ROOT, '.blog-cache', 'articles.json');
const BLOG_LINK = '<!--blog-link-->';

/** Files in the repo that aren't part of the website. */
const NOT_PAGES = /^(build\/|\.github\/|\.gitignore$|README\.md$|package(-lock)?\.json$)/;

function readSaved() {
  try {
    const saved = JSON.parse(readFileSync(SAVED, 'utf8'));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function write(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

const { articles, stale } = await loadArticles({ key: process.env.HEYCATCH_API_KEY, saved: readSaved() });
if (!stale) write(SAVED, JSON.stringify(articles));

rmSync(OUT, { recursive: true, force: true });
const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' })
  .split('\0')
  .filter((file) => file && !NOT_PAGES.test(file) && existsSync(join(ROOT, file)))
  .sort();
for (const file of files) cpSync(join(ROOT, file), join(OUT, file));

// The Blog link shows in the menus only when there is something to read.
const link = articles.length ? '<a href="/blog/">Blog</a>' : '';
for (const file of files.filter((f) => f.endsWith('.html'))) {
  const html = readFileSync(join(OUT, file), 'utf8');
  if (html.includes(BLOG_LINK)) writeFileSync(join(OUT, file), html.replaceAll(BLOG_LINK, link));
}

write(join(OUT, 'blog', 'index.html'), renderIndex(articles));
for (const article of articles) write(join(OUT, 'blog', `${article.slug}.html`), renderPost(article));

const sitemap = readFileSync(join(OUT, 'sitemap.xml'), 'utf8');
writeFileSync(join(OUT, 'sitemap.xml'), sitemap.replace('</urlset>', () => `${sitemapEntries(articles)}</urlset>`));

// A fingerprint of everything published. The scheduled run compares it with the live site's copy
// and publishes only when something changed.
const hash = createHash('sha256');
for (const file of [...files, 'blog/index.html', ...articles.map((a) => `blog/${a.slug}.html`)]) {
  hash.update(file).update('\0').update(readFileSync(join(OUT, file)));
}
const id = hash.digest('hex');
writeFileSync(join(OUT, 'build-id.txt'), `${id}\n`);

if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `id=${id}\nstale=${stale}\n`);
console.log(`Built _site with ${articles.length} article(s)${stale ? ', using saved articles' : ''}.`);
