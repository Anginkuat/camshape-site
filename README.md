# camshape.app

The camshape website, served by GitHub Pages at https://camshape.app.

The pages are plain HTML files. Pushing to `main` runs the tests and publishes the site ("Site" under
Actions). If a test fails, the old version stays up. Settings > Pages > Source must be "GitHub Actions".

## The blog

HeyCatch writes the articles, and **only articles in `articles/` are published**:

1. Once a day, "Incoming articles" copies HeyCatch's articles to the branch `incoming-articles`. It
   needs the secret `HEYCATCH_API_KEY` (the `hck_lv_...` key from HeyCatch > Settings > Integrations).
   This asks for it without showing it: `gh secret set HEYCATCH_API_KEY -R Anginkuat/camshape-site`
2. A Claude agent follows `fact-checker/instructions.md`: it checks each new or changed article, fixes
   it, has the `article-reader` agent (`.claude/agents/`) look for filler and gaps as a reader would, and opens
   a pull request. Its second commit shows the changes.
3. **Merge** the pull request to publish the article. Close it to turn that version down. Merge only if
   "Files changed" shows just the article's two files, both in `articles/`, and the checks are green.

Update `fact-checker/camshape-facts.md` at each camshape release: the agent checks claims against it.

At a camshape release, set its date before merging: `node build/release-date.mjs 2026-12-31`. The tests fail,
so nothing is published, while a page still has a `RELEASE_` marker in it.

The two download buttons in `index.html` go straight to that version's installers. For each release, change the
version in both links and in the "Version" line above them (a test checks they match). Merge only after the app's release is
published: until then the links don't work.

An edit made in HeyCatch later goes through the same steps. To take an article down, delete its two
files from `articles/`. `build/` holds the code; it cleans the articles' HTML with `sanitize-html`.

### Photos in articles

On the Mac, `npm run photo -- <article-slug> ~/Desktop/jig.heic` makes a photo web-sized, removes where and when
it was taken, saves it in `img/blog/<article-slug>/` and prints the line to paste into the article's `.html`. Write
its description and caption. Check that nothing private shows in the picture itself.

Only photos in `img/blog/` show; pictures from anywhere else are dropped, HeyCatch's included. The build stops if a
photo is missing, has no description or still holds such details. Branches named `claude/article-...` may change only
`articles/`, so an article with photos goes on a branch with another name.

`<!--blog-link-->` in a page's menu becomes the Blog link once an article is published.

## Trying it on your computer

Needs Node 24. `npm ci --ignore-scripts`, `npm test`, then `npm run build` makes the site in `_site/`.

Manrope font: SIL Open Font License (see fonts/Manrope-OFL.txt).
