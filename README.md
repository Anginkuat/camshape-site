# camshape.app

The camshape website, served by GitHub Pages at https://camshape.app.

The pages are plain HTML files. The blog at `/blog` comes from HeyCatch: `build/` reads the articles,
cleans their HTML with `sanitize-html` and makes the pages. Articles are never saved in this repo.

## Publishing

Pushing to `main` publishes the site (`.github/workflows/site.yml`, "Site" under Actions). It also
runs about every 15 minutes and publishes when an article is new, changed or taken down. To run it
now: Actions > Site > Run workflow. If HeyCatch can't be reached, the last good articles stay up.

Set up once:

- Settings > Pages > Source: "GitHub Actions".
- The secret `HEYCATCH_API_KEY` (the `hck_lv_...` key from HeyCatch > Settings > Integrations). This
  asks for it without showing it: `gh secret set HEYCATCH_API_KEY -R Anginkuat/camshape-site`

`<!--blog-link-->` in a page's menu becomes the Blog link once there is an article.

## Trying it on your computer

Needs Node 24. `npm ci --ignore-scripts`, `npm test`, then `npm run build` makes the site in `_site/`.
Without the key the blog is empty.

Manrope font: SIL Open Font License (see fonts/Manrope-OFL.txt).
