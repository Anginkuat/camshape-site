import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { readApproved, reviewBranch, waitingForReview, writeForReview } from './approved.mjs';
import { fetchArticles } from './heycatch.mjs';
import { hasNotes, orientationOf, sizeOf, withoutNotes } from './jpeg.mjs';
import { cleanArticle, isSafeSlug, photoProblems, renderIndex, renderPost, sitemapEntries, withContents } from './render.mjs';

const KEY = 'hck_lv_test';
const article = (slug, more = {}) => ({
  slug,
  title: `Title of ${slug}`,
  meta_description: `Meta of ${slug}`,
  published: '2026-10-14',
  updated: '2026-10-15',
  updated_at: '2026-10-15T08:00:00Z',
  read_time: 6,
  language: 'en',
  content_html: '<h2>Key takeaways</h2><ul><li>One</li></ul><p>Hi</p><h2 id="a">First</h2><h2 id="faq">FAQ</h2>',
  jsonLd: {},
  ...more,
});

/** A stand-in for HeyCatch. `fail` maps a path to the statuses it answers, in turn. */
function api(articles, fail = {}) {
  const calls = [];
  const answer = (status, body, headers) => new Response(JSON.stringify(body), { status, headers });
  const fetch = async (address, init) => {
    const url = new URL(address);
    const path = url.pathname.replace('/v1', '');
    calls.push(path);
    assert.equal(url.searchParams.get('key'), KEY);
    assert.equal(init.headers, undefined);
    const status = fail[path]?.shift();
    if (status) return answer(status, {}, { 'retry-after': '0.01' });
    if (path === '/articles') {
      const offset = Number(url.searchParams.get('offset'));
      const page = articles.slice(offset, offset + 50).map(({ content_html, jsonLd, ...item }) => item);
      return answer(200, { articles: page, total: articles.length });
    }
    const found = articles.find((a) => path === `/articles/${a.slug}`);
    return found ? answer(200, { article: found }) : answer(404, {});
  };
  return { fetch, calls };
}
const load = (fake) => fetchArticles({ key: KEY, fetch: fake.fetch });

test('reads every page of the list, in order', async () => {
  const all = Array.from({ length: 120 }, (_, i) => article(`post-${i}`));
  const fake = api(all);
  assert.deepEqual((await load(fake)).map((a) => a.slug), all.map((a) => a.slug));
  assert.equal(fake.calls.filter((c) => c === '/articles').length, 3);
});

test('fails without showing the key', async () => {
  const hidesKey = (error) => !String(error.stack).includes(KEY);
  for (const status of [401, 403, 500]) await assert.rejects(load(api([], { '/articles': [status] })), hidesKey);
  await assert.rejects(load(api([article('a')], { '/articles/a': [500] })), hidesKey);
  await assert.rejects(load({ fetch: async (url) => { throw new Error(`failed: ${url}`); } }), hidesKey);
  await assert.rejects(fetchArticles({ key: '' }), /not set/);
});

test('waits and tries once more after 429, then gives up; skips an article taken down', async () => {
  assert.equal((await load(api([article('a')], { '/articles': [429] }))).length, 1);
  const always = api([article('a')], { '/articles': [429, 429, 429] });
  await assert.rejects(load(always));
  assert.equal(always.calls.length, 2);
  assert.equal((await load(api([article('a'), article('b')], { '/articles/b': [404] }))).length, 1);
});

function inFolder(run) {
  const folder = mkdtempSync(join(tmpdir(), 'articles-'));
  try { run(folder); } finally { rmSync(folder, { recursive: true }); }
}

test('an article is cleaned when it is taken for review, one block per line', () => inFolder((folder) => {
  writeForReview(folder, article('a', { content_html: '<!-- hidden --><p>One</p><script>x()</script><ul><li>Two</li></ul>', content_markdown: 'x' }));
  assert.equal(readFileSync(join(folder, 'a.html'), 'utf8'), '<p>One</p>\n<ul>\n<li>Two</li>\n</ul>\n');
  assert.doesNotMatch(readFileSync(join(folder, 'a.json'), 'utf8'), /content_/);
  assert.equal(readApproved(folder)[0].title, 'Title of a');
  assert.throws(() => writeForReview(folder, article('../a')));
}));

test('approved articles come newest first, and broken ones stop the build', () => inFolder((folder) => {
  writeForReview(folder, article('old', { published: '2026-01-01' }));
  writeForReview(folder, article('new', { published: '2026-02-01' }));
  assert.deepEqual(readApproved(folder).map((a) => a.slug), ['new', 'old']);
  writeFileSync(join(folder, 'old.html'), ' ');
  assert.throws(() => readApproved(folder), /empty/);
  assert.deepEqual(readApproved(join(folder, 'none')), []);
}));

test('only new and changed articles wait for review, each version on its own branch', () => {
  const approved = [article('same'), article('changed', { updated_at: '2026-01-01T00:00:00Z' })];
  const waiting = waitingForReview([article('same'), article('changed'), article('new')], approved);
  assert.deepEqual(waiting.map((a) => a.slug), ['changed', 'new']);
  assert.equal(reviewBranch(article('a')), 'claude/article-a-20261015080000');
});

test('refuses slugs that could leave the blog folder', async () => {
  for (const bad of ['../index', 'a/b', 'index', '', '.', 'a"b', null]) assert.equal(isSafeSlug(bad), false);
  assert.equal(isSafeSlug('how-to-get-first-users'), true);
  assert.deepEqual(await load(api([article('../x')])), []);
});

test('cleans unsafe HTML and keeps the structure', () => {
  const html = cleanArticle(
    '<h2 id="x" onclick="a()">T</h2><script>bad()</script><style>p{}</style><iframe src="https://e.com"></iframe>' +
      '<img src=x onerror=bad()><a href="javascript:bad()">j</a><a href="https://ok.com" onclick="b()">ok</a>' +
      '<table><tr><td colspan="2">c</td></tr></table><p style="color:red"><strong>s</strong><em>e</em><code>c</code></p>',
  );
  assert.doesNotMatch(html, /script|style|iframe|img|onclick|onerror|bad\(/);
  assert.match(html, /<h2 id="x">T<\/h2>/);
  assert.match(html, /<a href="https:\/\/ok\.com">ok<\/a>/);
  assert.match(html, /<td colspan="2">c<\/td>.*<strong>s<\/strong><em>e<\/em><code>c<\/code>/s);
});

test('puts the table of contents after the takeaways, without the FAQ', () => {
  const html = withContents('<h2>Key takeaways</h2><ul><li>One<ul><li>Two</li></ul></li></ul><p>Hi</p><h2 id="a">A <em>b</em> &amp; c</h2><h2 id="faq">FAQ</h2>');
  assert.match(html, /<\/ul><\/li><\/ul><nav class="contents".*<\/nav><p>Hi/s);
  assert.match(html, /<ul><li><a href="#a">A b &amp; c<\/a><\/li><\/ul><\/nav>/);
  assert.ok(withContents('<p>Hi</p><h2 id="a">A</h2>').startsWith('<nav'));
  assert.equal(withContents('<p>Hi</p><h2 id="faq">FAQ</h2>'), '<p>Hi</p><h2 id="faq">FAQ</h2>');
});

test('the article page has the right head, and the description only there', () => {
  const html = renderPost(article('a', { title: 'A <b> & "q"', jsonLd: { articleBody: 'unchecked' } }));
  assert.match(html, /<title>A &#60;b&#62; &#38; &#34;q&#34;<\/title>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/camshape\.app\/blog\/a">/);
  assert.match(html, /<meta property="og:type" content="article">/);
  assert.equal(html.match(/<h1>/g).length, 1);
  assert.doesNotMatch(html.split('<body>')[1], /Meta of a/);
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
  assert.deepEqual([ld.headline, ld.url], ['A <b> & "q"', 'https://camshape.app/blog/a']);
  assert.doesNotMatch(html, /unchecked/);
});

test('marks other languages, right to left where needed', () => {
  assert.match(renderPost(article('a', { language: 'ar' })), /<article lang="ar" dir="rtl">/);
  assert.match(renderPost(article('a', { language: 'de' })), /<article lang="de">/);
  assert.match(renderPost(article('a')), /<article>/);
});

test('the index lists titles, dates and read times only', () => {
  const html = renderIndex([article('a')]);
  assert.match(html, /<a href="\/blog\/a">Title of a<\/a><\/h2><p><time datetime="2026-10-14">October 14, 2026<\/time> &middot; 6 min read<\/p>/);
  assert.doesNotMatch(html, /Meta of a/);
  const empty = renderIndex([]);
  assert.match(empty, /No articles yet/);
  assert.doesNotMatch(empty, />Blog<\/a>/);
});

test('the sitemap lists the blog and every article', () => {
  const xml = sitemapEntries([article('a'), article('b', { updated: '2026-11-01' })]);
  assert.match(xml, /blog\/<\/loc><lastmod>2026-11-01/);
  assert.match(xml, /blog\/a<\/loc><lastmod>2026-10-15/);
});

const segment = (marker, body) => {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([head, body]);
};
/** A tiny JPEG outline, 40 x 30, with the given notes in front. */
const jpeg = (...notes) => Buffer.concat([
  Buffer.from([0xff, 0xd8]), ...notes,
  segment(0xc0, Buffer.from([8, 0, 30, 0, 40, 1, 1, 0x11, 0])),
  Buffer.from([0xff, 0xda, 0, 2, 1, 2, 3, 0xff, 0xd9]),
]);
const exif = segment(0xe1, Buffer.concat([
  Buffer.from('Exif\0\0MM\0*\0\0\0\x08\0\x01', 'latin1'), Buffer.from([1, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0]),
]));
const colors = segment(0xe2, Buffer.from('ICC_PROFILE\0colors', 'latin1'));

test('photos: keeps the site\'s own, drops pictures from anywhere else', () => {
  const kept = cleanArticle('<figure><img src="/img/blog/a/jig.jpg" alt="A jig" width="40" height="30" onerror="x()"><figcaption>Jig</figcaption></figure>');
  assert.equal(kept, '<figure><img src="/img/blog/a/jig.jpg" alt="A jig" width="40" height="30" loading="lazy" /><figcaption>Jig</figcaption></figure>');
  for (const src of ['https://x.com/a.jpg', '//x.com/a.jpg', 'data:image/png;base64,x', '/img/main.jpg', '/img/blog/../main.jpg', '/img/blog/a/x.svg', '/img/blog/a/b.jpg?x'])
    assert.doesNotMatch(cleanArticle(`<p>Hi<img src="${src}" alt="x"></p>`), /<img/);
});

test('photos: place and camera notes are removed, colors are kept', () => {
  const photo = jpeg(exif, colors, segment(0xfe, Buffer.from('home')));
  assert.equal(orientationOf(photo), 6);
  assert.equal(hasNotes(photo), true);
  assert.deepEqual(withoutNotes(photo), jpeg(colors));
  assert.equal(hasNotes(jpeg(colors)), false);
  assert.deepEqual(sizeOf(photo), { width: 40, height: 30 });
  assert.throws(() => hasNotes(Buffer.from('not a photo')), /not a JPEG/);
});

test('photos: says what is wrong before publishing', () => {
  const img = (more) => `<img src="/img/blog/a/jig.jpg" ${more}>`;
  const good = img('alt="A jig" width="40" height="30"');
  assert.deepEqual(photoProblems(good, () => jpeg()), []);
  assert.match(photoProblems(good, () => null).join(), /missing/);
  assert.match(photoProblems(good, () => jpeg(exif)).join(), /where it was taken/);
  assert.match(photoProblems(img('width="40" height="30"'), () => jpeg()).join(), /description/);
  assert.match(photoProblems(img('alt="A jig"'), () => jpeg()).join(), /width="40"/);
});
