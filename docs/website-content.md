# Publishing website content yourself

**Last updated:** 2026-11-30
**Applies to:** the marketing site, https://legalterminus.com (`Frontend/` in this repository)

Blog posts and page text can go live without waiting for a release. You make the
change in GitHub, merge it into `main`, and run one pipeline. It deploys the website
to QA and then to the live site in the same run. Nobody has to approve it.

The pipeline is **Actions → "Deploy website content"**
(`.github/workflows/deploy-website-content.yml`).

## What you can change this way

| What | Where it lives |
|---|---|
| Blog post list (title, summary, date, category, picture) | `Frontend/src/data/blogData.js` |
| Blog post text | `Frontend/src/data/blogContent.js`, one entry per post, keyed by its slug |
| Blog pictures | `Frontend/public/blog-images/` |
| Page titles and descriptions for search engines, and other site data | `Frontend/src/data/` |
| The text on a page | `Frontend/src/Components/` and `Frontend/src/Pages/` |
| Other images used on pages | `Frontend/src/assets/` |

Anything else, such as a new page address, menus and routes (`App.jsx`), the build
settings or the hosting rules, is a change to the website's code. The pipeline
refuses to run if any of that has changed since the last release, and lists the files.
Ask the developers for a release in that case.

## Steps

1. In GitHub, open the file and click the pencil (**Edit**). Make the change.
2. **Commit changes… → Create a new branch → Propose changes → Create pull request.**
3. Wait for the checks to go green, then **Merge pull request**. A broken file fails
   the build here, so nothing broken gets merged.
4. **Actions → Deploy website content → Run workflow**, branch `main` → **Run workflow**.
5. The run shows three steps: *Only content changed*, *Deploy to QA*, *Deploy to
   production*. About 10 minutes in all. When the last one is green, the change is on
   https://legalterminus.com.

If *Deploy to QA* fails, the live site is not touched.

### Adding a blog post

1. Upload the picture to `Frontend/public/blog-images/` (**Add file → Upload files**).
   Use `.webp`, under 300 KB, with a short lowercase name using hyphens.
2. In `blogData.js`, copy the first entry in `posts` and put the copy above it. Give
   it a new `id` (the highest one plus 1), a new `slug` (lowercase words joined by
   hyphens; this becomes the address `/blog/<slug>`), and its title, excerpt, date
   (for example `November 30, 2026`), category (one of `CATEGORIES`) and image
   (`/blog-images/<file name>`).
3. In `blogContent.js`, add an entry with the same slug. The text goes between
   backticks as HTML: `<p>` for paragraphs, `<h2>` for headings, `<ul><li>` for lists.
   Do not type a backtick inside the text.
4. Then follow the steps above.

## Rules for the developers

- **Anything in a content folder goes live without review.** The firm chose this on
  2026-11-30. Check with the owner before adding a path to `CONTENT_PATHS`.
- **Keep `main` releasable in the content folders too.** A component change merged to
  `main` goes live at the next content deploy, not only at the next tag. Unfinished
  work stays switched off (`docs/delivery.md`, rule 2).
- **A hotfix tag cut from an old release** (`docs/delivery.md`, rule 5) redeploys the
  website from that old commit and drops any content published since. After it, run
  "Deploy website content" from `main` again.
- **Keep the build settings in step.** The two build steps copy the Frontend build
  variables from `deploy-qa.yml` and `deploy-production.yml`. Change all three
  together.

## How it is kept safe

- **Only the website moves.** The API, the Portal and the apps are not built or
  deployed, so unreleased app code cannot go out this way.
- **The path check.** The first job compares the website with the last release tag
  and stops if anything outside the content folders changed, including
  `firebase.json`, `firebase.qa.json` and the app-link files.
- **`main` only.** The run refuses any other branch. The GitHub Environment `website`
  deploys only from `main`, and the Google Cloud login (`github-provider`) accepts
  `website` only from `refs/heads/main`.
- **Every change is a merged pull request** on `main`, so each one can be seen and
  undone. To undo a change, revert its pull request and run the pipeline again.
