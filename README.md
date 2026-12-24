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
   it and opens a pull request. Its second
   commit shows the fixes.
3. **Merge** the pull request to publish the article. Close it to turn that version down. Merge only if
   "Files changed" shows just the article's two files, both in `articles/`, and the checks are green.

Update `fact-checker/camshape-facts.md` at each camshape release: the agent checks claims against it.

An edit made in HeyCatch later goes through the same steps. To take an article down, delete its two
files from `articles/`. `build/` holds the code; it cleans the articles' HTML with `sanitize-html`.

`<!--blog-link-->` in a page's menu becomes the Blog link once an article is published.

## Buying Pro

`checkout.js` opens Paddle's checkout from the buttons under Pricing, then goes to `/thanks/`, which shows the
license key. On camshape.app the buttons stay hidden until the live IDs are filled in (`LIVE`, printed by
`node scripts/paddle-setup.mjs --live` in the app's repo) and it is January 12, 2027 in Utah. To buy before then,
as a test with real money: https://camshape.app/#try-checkout

To try it without real money: `npm run build`, then `python3 -m http.server 8123 --bind 127.0.0.1` in `_site/`, and open
http://localhost:8123 (exactly that address: `localhost` picks Paddle's sandbox, and the test license server
answers only port 8123). Card 4242 4242 4242 4242, any later date, CVV 100. The key shows only if the test license
server is running (`npm run dev` in the app's `server/`).

## Trying it on your computer

Needs Node 24. `npm ci --ignore-scripts`, `npm test`, then `npm run build` makes the site in `_site/`.

Manrope font: SIL Open Font License (see fonts/Manrope-OFL.txt).
