// Reads the published articles from HeyCatch. Its guide: https://heycatch.ai/blog-agents.md
import { isSafeSlug } from './render.mjs';

const API = 'https://api.heycatch.ai/v1';
const PAGE = 50;

class ApiError extends Error {
  constructor(status) {
    super(`HeyCatch answered ${status}`);
    this.status = status;
  }
}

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
    if (response.status !== 429 || attempt > 1) throw new ApiError(response.status);
    await wait(Math.min(Number(response.headers.get('retry-after')) || 5, 60));
  }
}

async function listAll(options) {
  const all = [];
  for (;;) {
    const { articles, total } = await get('/articles', { limit: PAGE, offset: all.length }, options);
    if (!Array.isArray(articles)) throw new Error("HeyCatch's answer wasn't a list of articles");
    all.push(...articles);
    if (!articles.length || all.length >= total) return all;
  }
}

/**
 * Every article, newest first. `saved` is the last good set, used for articles that haven't changed
 * and when HeyCatch can't be reached. `stale` says that happened, so a good live blog isn't replaced.
 */
export async function loadArticles({ key, saved = [], fetch = globalThis.fetch, warn = console.warn }) {
  if (!key) {
    warn('HEYCATCH_API_KEY is not set.');
    return { articles: saved, stale: true };
  }
  const options = { key, fetch };
  let list;
  try {
    list = await listAll(options);
  } catch (error) {
    // 403: the key was revoked or the HeyCatch project is gone, so the articles come down.
    if (error.status === 403) {
      warn('HeyCatch refused the key (403), so the blog is empty.');
      return { articles: [], stale: false };
    }
    warn(`Using the last good articles: ${error.message}.`);
    return { articles: saved, stale: true };
  }

  const known = new Map(saved.map((a) => [a.slug, a]));
  const articles = new Map();
  let stale = false;
  for (const item of list) {
    if (!isSafeSlug(item?.slug)) {
      warn('Skipped an article with an address that is not safe to use.');
      continue;
    }
    const old = known.get(item.slug);
    if (old && item.updated_at && old.updated_at === item.updated_at) {
      articles.set(item.slug, old);
      continue;
    }
    try {
      const { article } = await get(`/articles/${encodeURIComponent(item.slug)}`, {}, options);
      if (!article?.content_html) throw new Error('the article was empty');
      articles.set(item.slug, { ...article, slug: item.slug });
    } catch (error) {
      if (error.status === 404) continue; // taken down since the list was made
      warn(`Couldn't get "${item.slug}": ${error.message}.`);
      stale = true;
      if (old) articles.set(item.slug, old);
    }
  }
  return { articles: [...articles.values()], stale };
}
