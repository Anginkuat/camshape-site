// Reads the published articles from HeyCatch. Its guide: https://heycatch.ai/blog-agents.md
import { isSafeSlug } from './render.mjs';

const API = 'https://api.heycatch.ai/v1';
const PAGE = 50;

const wait = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000));

/** One request. Errors never include the address, because it holds the key. */
async function get(path, params, { key, fetch }) {
  const url = `${API}${path}?${new URLSearchParams({ key, ...params })}`;
  for (let attempt = 1; ; attempt++) {
    let response;
    try {
      response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    } catch {
      throw new Error("couldn't reach HeyCatch");
    }
    if (response.ok) return response.json();
    if (response.status !== 429 || attempt > 1) {
      throw Object.assign(new Error(`HeyCatch answered ${response.status}`), { status: response.status });
    }
    await wait(Math.min(Number(response.headers.get('retry-after')) || 5, 60));
  }
}

/** Every published article, newest first. Throws if HeyCatch can't give the whole set. */
export async function fetchArticles({ key, fetch = globalThis.fetch }) {
  if (!key) throw new Error('HEYCATCH_API_KEY is not set');
  const options = { key, fetch };
  const list = [];
  for (;;) {
    const { articles, total } = await get('/articles', { limit: PAGE, offset: list.length }, options);
    if (!Array.isArray(articles)) throw new Error("HeyCatch's answer wasn't a list of articles");
    list.push(...articles);
    if (!articles.length || list.length >= total) break;
  }
  const all = [];
  for (const { slug } of list) {
    if (!isSafeSlug(slug)) {
      console.warn('Skipped an article with an address that is not safe to use.');
      continue;
    }
    try {
      const { article } = await get(`/articles/${encodeURIComponent(slug)}`, {}, options);
      if (!article?.content_html) throw new Error(`"${slug}" came back empty`);
      all.push({ ...article, slug });
    } catch (error) {
      if (error.status !== 404) throw error; // 404: taken down since the list was made
    }
  }
  return all;
}
