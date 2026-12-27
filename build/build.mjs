// Makes the whole website in _site/: a copy of the repo's pages, plus the blog's approved articles.
// Run by .github/workflows/site.yml, or by hand with: npm run build
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readApproved } from './approved.mjs';
import { photoProblems, renderIndex, renderPost, sitemapEntries } from './render.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, '_site');
const BLOG_LINK = '<!--blog-link-->';

/** Files in the repo that aren't part of the website. */
const NOT_PAGES = /^(articles\/|build\/|fact-checker\/|\.github\/|\.claude\/|\.gitignore$|README\.md$|package(-lock)?\.json$)/;

const articles = readApproved(join(ROOT, 'articles'));
const readPhoto = (src) => (existsSync(join(ROOT, src)) ? readFileSync(join(ROOT, src)) : null);
const problems = articles.flatMap((a) => photoProblems(a.content_html, readPhoto).map((p) => `articles/${a.slug}.html: ${p}`));
if (problems.length) throw new Error(problems.join('\n'));

rmSync(OUT, { recursive: true, force: true });
const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' })
  .split('\0')
  .filter((file) => file && !NOT_PAGES.test(file) && existsSync(join(ROOT, file)));
for (const file of files) cpSync(join(ROOT, file), join(OUT, file));

// The Blog link shows in the menus only when there is something to read.
const link = articles.length ? '<a href="/blog/">Blog</a>' : '';
for (const file of files.filter((f) => f.endsWith('.html'))) {
  const html = readFileSync(join(OUT, file), 'utf8');
  if (html.includes(BLOG_LINK)) writeFileSync(join(OUT, file), html.replaceAll(BLOG_LINK, link));
}

mkdirSync(join(OUT, 'blog'), { recursive: true });
writeFileSync(join(OUT, 'blog', 'index.html'), renderIndex(articles));
for (const article of articles) writeFileSync(join(OUT, 'blog', `${article.slug}.html`), renderPost(article));

const sitemap = readFileSync(join(OUT, 'sitemap.xml'), 'utf8');
writeFileSync(join(OUT, 'sitemap.xml'), sitemap.replace('</urlset>', () => `${sitemapEntries(articles)}</urlset>`));

console.log(`Built _site with ${articles.length} approved article(s).`);
