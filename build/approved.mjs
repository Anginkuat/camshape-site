// Approved articles: articles/<slug>.json (title, dates and so on) and articles/<slug>.html (the text).
// Only these are published. An article gets here when the owner merges its pull request.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanArticle, isSafeSlug } from './render.mjs';

/** What is kept from HeyCatch. `updated_at` says which of its versions this one came from. */
const KEPT = ['slug', 'title', 'meta_description', 'published', 'published_at', 'updated', 'updated_at', 'read_time', 'language'];
export const keptFields = (article) => Object.fromEntries(KEPT.filter((k) => article[k] !== undefined).map((k) => [k, article[k]]));

/** One block per line, so a pull request shows exactly which sentences changed. */
const oneBlockPerLine = (html) =>
  `${html.replace(/\s*\n\s*/g, ' ').replace(/(<\/(?:h[2-4]|p|li|tr|table|thead|tbody|blockquote|pre)>|<(?:ul|ol|table|thead|tbody|tr|blockquote)>|<\/(?:ul|ol)>)\s*/g, '$1\n').trim()}\n`;

export function readApproved(folder) {
  if (!existsSync(folder)) return [];
  return readdirSync(folder)
    .filter((file) => file.endsWith('.json'))
    .map((file) => {
      const article = JSON.parse(readFileSync(join(folder, file), 'utf8'));
      if (!isSafeSlug(article.slug) || file !== `${article.slug}.json`) throw new Error(`articles/${file} has the wrong slug`);
      if (!article.title) throw new Error(`articles/${file} has no title`);
      const content_html = readFileSync(join(folder, `${article.slug}.html`), 'utf8');
      if (!content_html.trim()) throw new Error(`articles/${article.slug}.html is empty`);
      return { ...article, content_html };
    })
    .sort((a, b) => String(b.published_at ?? b.published).localeCompare(String(a.published_at ?? a.published)));
}

/** Writes an article from HeyCatch, cleaned, ready for checking. */
export function writeForReview(folder, article) {
  if (!isSafeSlug(article.slug)) throw new Error('That slug is not safe to use');
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, `${article.slug}.json`), `${JSON.stringify(keptFields(article), null, 2)}\n`);
  writeFileSync(join(folder, `${article.slug}.html`), oneBlockPerLine(cleanArticle(article.content_html)));
}

/** The branch an article version is checked on. One version gets one branch, so it's checked once. */
export const reviewBranch = ({ slug, updated_at }) =>
  `claude/article-${slug}-${String(updated_at).replace(/[^0-9]/g, '').slice(0, 14)}`;

/** Articles from HeyCatch that are new or changed since they were approved. */
export function waitingForReview(incoming, approved) {
  const versions = new Map(approved.map((a) => [a.slug, a.updated_at]));
  return incoming.filter((a) => versions.get(a.slug) !== a.updated_at);
}
