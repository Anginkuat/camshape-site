import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadArticles } from './articles.mjs';
import { cleanArticle, isSafeSlug, renderIndex, renderPost, sitemapEntries, withContents } from './render.mjs';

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
const load = (fake, saved = [], warnings = []) =>
  loadArticles({ key: KEY, saved, fetch: fake.fetch, warn: (w) => warnings.push(w) });

test('reads every page of the list, in order', async () => {
  const all = Array.from({ length: 120 }, (_, i) => article(`post-${i}`));
  const fake = api(all);
  const { articles, stale } = await load(fake);
  assert.deepEqual(articles.map((a) => a.slug), all.map((a) => a.slug));
  assert.equal(stale, false);
  assert.equal(fake.calls.filter((c) => c === '/articles').length, 3);
});

test('asks again only for articles that changed', async () => {
  const saved = [article('same'), article('changed', { updated_at: 'old' })];
  const fake = api([article('same'), article('changed')]);
  await load(fake, saved);
  assert.deepEqual(fake.calls, ['/articles', '/articles/changed']);
});

test('keeps the last good articles when HeyCatch fails, without showing the key', async () => {
  for (const status of [401, 500]) {
    const warnings = [];
    const result = await load(api([], { '/articles': [status] }), [article('good')], warnings);
    assert.deepEqual([result.articles.length, result.stale], [1, true]);
    assert.ok(!warnings.join().includes(KEY));
  }
  const offline = { fetch: async (url) => { throw new Error(`failed: ${url}`); } };
  const warnings = [];
  assert.equal((await load(offline, [article('good')], warnings)).articles.length, 1);
  assert.ok(!warnings.join().includes(KEY));
  assert.deepEqual(await loadArticles({ key: '', warn() {} }), { articles: [], stale: true });
});

test('a revoked key empties the blog', async () => {
  const result = await load(api([], { '/articles': [403] }), [article('good')]);
  assert.deepEqual(result, { articles: [], stale: false });
});

test('waits and tries once more after 429, then gives up', async () => {
  const once = api([article('a')], { '/articles': [429] });
  assert.equal((await load(once)).articles.length, 1);
  const always = api([article('a')], { '/articles': [429, 429, 429] });
  assert.equal((await load(always)).stale, true);
  assert.equal(always.calls.length, 2);
});

test('one article that fails does not lose the others', async () => {
  const fake = api([article('a'), article('b'), article('gone')], { '/articles/b': [500], '/articles/gone': [404] });
  const { articles, stale } = await load(fake);
  assert.deepEqual([articles.map((a) => a.slug), stale], [['a'], true]);
});

test('refuses slugs that could leave the blog folder', async () => {
  for (const bad of ['../index', 'a/b', 'index', '', '.', 'a"b', null]) assert.equal(isSafeSlug(bad), false);
  assert.equal(isSafeSlug('how-to-get-first-users'), true);
  assert.deepEqual((await load(api([article('../x')]))).articles, []);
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
  const html = renderPost(article('a', { title: 'A <b> & "q"', jsonLd: { '@type': 'Article', headline: '</script><b>' } }));
  assert.match(html, /<title>A &#60;b&#62; &#38; &#34;q&#34;<\/title>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/camshape\.app\/blog\/a">/);
  assert.match(html, /<meta property="og:type" content="article">/);
  assert.equal(html.match(/<h1>/g).length, 1);
  assert.doesNotMatch(html.split('<body>')[1], /Meta of a/);
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
  assert.deepEqual([ld.headline, ld.url, ld.mainEntityOfPage], ['</script><b>', 'https://camshape.app/blog/a', 'https://camshape.app/blog/a']);
  assert.doesNotMatch(renderPost(article('a')), /ld\+json/);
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
