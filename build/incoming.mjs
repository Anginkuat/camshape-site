// Gets articles from HeyCatch to the fact-checker. Nothing here publishes anything.
//   node build/incoming.mjs fetch <folder>   save every HeyCatch article there (the GitHub job)
//   node build/incoming.mjs list             articles waiting to be checked, and their branch names
//   node build/incoming.mjs take <slug>      put HeyCatch's version in articles/, ready to check
//   node build/incoming.mjs preview <slug>   the article's text, for the pull request
// `list` and `take` read the branch `incoming-articles`: run `git fetch origin incoming-articles` first.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { keptFields, readApproved, reviewBranch, waitingForReview, writeForReview } from './approved.mjs';
import { fetchArticles } from './heycatch.mjs';
import { cleanArticle, isSafeSlug } from './render.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ARTICLES = join(ROOT, 'articles');
const BRANCH = 'origin/incoming-articles';
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

const readIncoming = () =>
  git('ls-tree', '--name-only', BRANCH, 'incoming/')
    .split('\n')
    .filter((file) => file.endsWith('.json'))
    .map((file) => JSON.parse(git('show', `${BRANCH}:${file}`)))
    .filter((article) => isSafeSlug(article.slug));

const [command, argument] = process.argv.slice(2);
if (command === 'fetch' && argument) {
  const articles = await fetchArticles({ key: process.env.HEYCATCH_API_KEY });
  rmSync(argument, { recursive: true, force: true });
  mkdirSync(argument, { recursive: true });
  for (const article of articles) {
    const saved = { ...keptFields(article), content_html: article.content_html };
    writeFileSync(join(argument, `${article.slug}.json`), `${JSON.stringify(saved, null, 2)}\n`);
  }
  console.log(`Saved ${articles.length} article(s).`);
} else if (command === 'list') {
  const incoming = readIncoming();
  const approved = readApproved(ARTICLES);
  const waiting = waitingForReview(incoming, approved).map((a) => ({
    slug: a.slug,
    title: a.title,
    branch: reviewBranch(a),
    changed: approved.some((old) => old.slug === a.slug),
  }));
  const gone = approved.filter((a) => !incoming.some((b) => b.slug === a.slug)).map((a) => a.slug);
  console.log(JSON.stringify({ waiting, publishedButGoneFromHeyCatch: gone }, null, 2));
} else if (command === 'take' && argument) {
  const article = readIncoming().find((a) => a.slug === argument);
  if (!article) throw new Error(`HeyCatch has no article "${argument}"`);
  writeForReview(ARTICLES, article);
  console.log(`Wrote articles/${argument}.json and articles/${argument}.html`);
} else if (command === 'preview' && argument) {
  const article = readApproved(ARTICLES).find((a) => a.slug === argument);
  if (!article) throw new Error(`There is no articles/${argument}.json`);
  console.log(`<details><summary>Read the corrected article</summary>\n\n${cleanArticle(article.content_html)}\n</details>`);
} else {
  console.error('Use: node build/incoming.mjs fetch <folder> | list | take <slug> | preview <slug>');
  process.exitCode = 1;
}
