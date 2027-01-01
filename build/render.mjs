// Turns HeyCatch articles into the blog's HTML. Nothing here reads files or the network, so the
// same code can run in a Cloudflare Worker after the site moves (camshape repo, docs/site-move.md).
import sanitizeHtml from 'sanitize-html';
import { hasNotes, sizeOf } from './jpeg.mjs';

export const SITE = 'https://camshape.app';

const escape = (text) =>
  String(text ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A slug becomes a file name and an address, so anything but plain words and dashes is refused. */
export const isSafeSlug = (slug) =>
  typeof slug === 'string' && slug.length <= 200 && slug !== 'index' && /^[a-z0-9]+([-_][a-z0-9]+)*$/i.test(slug);

export const postUrl = (slug) => `${SITE}/blog/${slug}`;

/** Photos come only from this site's own folder, so an article can't load anything from elsewhere. */
const PHOTO = /^\/img\/blog\/[a-z0-9_-]+\/[a-z0-9_-]+\.jpg$/;

/** Articles come from outside: keep the text and its structure, drop scripts, styles and the rest. */
export function cleanArticle(html) {
  return sanitizeHtml(String(html ?? ''), {
    allowedTags: [
      'h2', 'h3', 'h4', 'p', 'br', 'hr', 'ul', 'ol', 'li', 'a', 'blockquote', 'strong', 'b', 'em', 'i',
      'code', 'pre', 'table', 'caption', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
      'figure', 'figcaption', 'img',
    ],
    allowedAttributes: { img: ['src', 'alt', 'width', 'height', 'loading'], a: ['href'], h2: ['id'], th: ['colspan', 'rowspan', 'scope'], td: ['colspan', 'rowspan'] },
    allowedSchemes: ['https', 'http', 'mailto'],
    allowProtocolRelative: false,
    transformTags: { img: (tagName, attribs) => ({ tagName, attribs: { ...attribs, loading: 'lazy' } }) },
    exclusiveFilter: ({ tag, attribs }) => tag === 'img' && !PHOTO.test(attribs.src ?? ''),
  });
}

/** What's wrong with an article's photos, as sentences. `read(src)` gives a photo's bytes, or null. */
export function photoProblems(html, read) {
  const problems = [];
  sanitizeHtml(cleanArticle(html), {
    allowedTags: ['img'],
    allowedAttributes: { img: ['src', 'alt', 'width', 'height'] },
    onOpenTag: (tag, { src, alt, width, height }) => {
      if (tag !== 'img') return;
      const bytes = read(src);
      if (!bytes) return problems.push(`${src} is missing`);
      if (!alt?.trim() || alt === 'DESCRIBE THE PHOTO') problems.push(`${src} needs a description (alt)`);
      if (hasNotes(bytes)) problems.push(`${src} may say where it was taken: run it through "npm run photo"`);
      const size = sizeOf(bytes);
      if (Number(width) !== size.width || Number(height) !== size.height) problems.push(`${src} needs width="${size.width}" height="${size.height}"`);
    },
  });
  if (/>CAPTION</.test(html)) problems.push('a photo still has the placeholder CAPTION');
  return problems;
}

/** Where the list that starts at `start` ends, counting lists inside it. */
function listEnd(html, start) {
  const tag = /<(\/?)(?:ul|ol)\b[^>]*>/g;
  tag.lastIndex = start;
  let depth = 0;
  for (let m; (m = tag.exec(html)); ) {
    depth += m[1] ? -1 : 1;
    if (depth === 0) return tag.lastIndex;
  }
  return start;
}

/** Adds the table of contents after the Key takeaways list, or at the top when there isn't one. */
export function withContents(html) {
  const links = [...html.matchAll(/<h2 id="([^"]+)">(.*?)<\/h2>/gs)]
    .filter(([, id]) => id !== 'faq')
    .map(([, id, text]) => `<li><a href="#${id}">${text.replace(/<[^>]*>/g, '')}</a></li>`);
  if (!links.length) return html;
  const contents = `<nav class="contents" aria-labelledby="contents-title"><h2 id="contents-title">Table of contents</h2><ul>${links.join('')}</ul></nav>`;
  // Key takeaways is the only h2 without an id, and it comes first.
  const takeaways = html.match(/^\s*<h2>.*?<\/h2>\s*(?=<[uo]l>)/s);
  const at = takeaways ? listEnd(html, takeaways[0].length) : 0;
  return html.slice(0, at) + contents + html.slice(at);
}

function dateAndTime(article) {
  const parts = [];
  const date = new Date(article.published || article.published_at || NaN);
  if (!Number.isNaN(date.getTime())) {
    const shown = date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
    parts.push(`<time datetime="${date.toISOString().slice(0, 10)}">${shown}</time>`);
  }
  const minutes = Math.round(Number(article.read_time));
  if (minutes > 0) parts.push(`${minutes} min read`);
  return parts.join(' &middot; ');
}

const RIGHT_TO_LEFT = /^(ar|he|fa|ur)\b/i;

function languageOf(article) {
  const language = String(article.language ?? '');
  if (!/^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(language) || /^en\b/i.test(language)) return '';
  return ` lang="${language}"${RIGHT_TO_LEFT.test(language) ? ' dir="rtl"' : ''}`;
}

/** Written here from checked fields. HeyCatch's own `jsonLd` could repeat a claim the checker removed. */
function jsonLd(article) {
  const url = postUrl(article.slug);
  const camshape = { '@type': 'Organization', '@id': `${SITE}/#organization`, name: 'camshape', url: `${SITE}/` };
  const data = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: article.title,
    description: article.meta_description,
    url,
    mainEntityOfPage: url,
    image: `${SITE}/img/main.jpg`,
    author: camshape,
    publisher: camshape,
    datePublished: article.published_at || article.published,
    dateModified: article.updated_at || article.updated,
    inLanguage: article.language || 'en',
  };
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>\n`;
}

function page({ title, description, url, type, extraHead = '', main, hasArticles }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<meta name="description" content="${escape(description)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="camshape">
<meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}/img/main.jpg">
<meta property="og:image:width" content="1600">
<meta property="og:image:height" content="1000">
<meta property="og:image:alt" content="camshape with a part and its toolpaths in 3D">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:description" content="${escape(description)}">
${extraHead}<link rel="icon" href="/img/camshape-mark.svg" type="image/svg+xml">
<link rel="stylesheet" href="/page.css">
<link rel="stylesheet" href="/blog.css">
<!-- Visits and clicks (HeyCatch). Keeps nothing in the browser and stores no internet address: the privacy policy promises both. -->
<script type="module">
import { analytics } from 'https://esm.sh/@heycatch/sdk@0.8.6';
analytics.init({
  projectKey: 'hck_pk_OOEKPMT1JqmgXb1lFjxl-yvR6EURDpA_',
  site: 'landing',
  requestBatching: false,
  persistence: 'memory',
  collectIp: false,
  respectDnt: true,
  install: { framework: 'web', agent: 'claude-code' },
});
</script>
</head>
<body>
<header><nav><a class="logo" href="/"><img src="/img/camshape-mark.svg" width="30" height="30" alt="">camshape</a>
<div class="links"><a href="/#features">Features</a><a href="/#pricing">Pricing</a><a href="/#download">Download</a><a href="/guide/">Guide</a>${hasArticles ? '<a href="/blog/">Blog</a>' : ''}</div></nav></header>
${main}
<footer><nav class="foot" aria-label="Site"><a href="/#pricing">Pricing</a><a href="/guide/">Guide</a><a href="/terms/">Terms</a><a href="/refunds/">Refunds</a><a href="/privacy/">Privacy</a><a href="mailto:support@camshape.app">support@camshape.app</a></nav>&copy; 2026 CAMSHAPE LLC</footer>
<!-- Counts visits (Cloudflare Web Analytics, no cookies). Described in the privacy policy. -->
<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "c7e4d7d91fe446618e3648fef7d11298"}'></script>
</body>
</html>
`;
}

export function renderIndex(articles) {
  const list = articles.map(
    (a) => `<li${languageOf(a)}><h2><a href="/blog/${a.slug}">${escape(a.title)}</a></h2><p>${dateAndTime(a)}</p></li>`,
  );
  return page({
    title: 'camshape blog',
    description: 'Articles from camshape about CAM for CNC routers and lasers.',
    url: `${SITE}/blog/`,
    type: 'website',
    hasArticles: articles.length > 0,
    main: `<main class="doc blog">
<h1>camshape blog</h1>
${list.length ? `<ul class="posts">\n${list.join('\n')}\n</ul>` : '<p>No articles yet.</p>'}
</main>`,
  });
}

export function renderPost(article) {
  return page({
    title: article.title,
    description: article.meta_description,
    url: postUrl(article.slug),
    type: 'article',
    extraHead: jsonLd(article),
    hasArticles: true,
    main: `<main class="doc blog">
<article${languageOf(article)}>
<h1>${escape(article.title)}</h1>
<p>${dateAndTime(article)}</p>
${withContents(cleanArticle(article.content_html))}
</article>
</main>`,
  });
}

/** The blog's lines for sitemap.xml. */
export function sitemapEntries(articles) {
  const day = (a) => (/^\d{4}-\d{2}-\d{2}/.exec(a.updated || a.published || '') ?? [''])[0];
  const entry = (url, date) => `  <url><loc>${url}</loc>${date ? `<lastmod>${date}</lastmod>` : ''}</url>\n`;
  const newest = articles.map(day).sort().at(-1) ?? '';
  return entry(`${SITE}/blog/`, newest) + articles.map((a) => entry(postUrl(a.slug), day(a))).join('');
}
