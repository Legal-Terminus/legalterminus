# Publishing website content yourself

**Last updated:** 2026-11-30
**Applies to:** the marketing site, https://legalterminus.com (`Frontend/` in this repository)

Blog posts and page text can go live without waiting for a release. Once a content
change is merged into `main`, the pipeline **Actions → "Deploy website content"**
(`.github/workflows/deploy-website-content.yml`) starts by itself. It deploys the website
to QA and then to the live site in the same run. Nobody has to approve it.

**The easy way: ask Claude.** In Claude Code, opened in this repository, say for example
"publish this blog post" and paste the text (or give a Word file) and a picture. The
skill `publish-website-content` (`.claude/skills/`) does everything below and tells you
when the post is live. One-time setup: Claude Code, a copy of this repository, and
`gh auth login`.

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
4. The pipeline starts by itself (**Actions → Deploy website content**). Running it by
   hand (**Run workflow**, branch `main`) does the same.
5. The run shows three steps: *Only content changed*, *Deploy to QA*, *Deploy to
   production*. About 10 minutes in all. When the last one is green, the change is on
   https://legalterminus.com.

If *Deploy to QA* fails, the live site is not touched. If the run is green but both
deploy steps say *skipped*, the developers have website code waiting for a release. Your
change is saved and goes live with that release.

**Search engines need nothing extra.** Every build adds each post to `sitemap.xml` with
its date and prerenders it, and gives it its own title, description and preview picture,
all taken from `blogData.js`.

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
- **Never let older content overwrite newer.** Two guards:
  - *Content guard* (`content-guard.yml`, every PR) fails if the PR removes a published
    post or blog picture, for example by resolving a conflict in `blogData.js` /
    `blogContent.js` with an old copy, or if a post is half-added. An intended removal
    needs the label `remove-content`. Rebase on `main` before resolving conflicts in
    content files; never take "ours" for them wholesale.
  - *Deploy to Production* refuses to deploy the website from a commit that is older
    than content on `main` (a hotfix tag from an old release, or a tag pushed just
    before a content merge). Release from the tip of `main`. If you must, run it by hand
    with `allow_content_rollback`, then run "Deploy website content" straight after.
  - Not caught: a branch that rewrites the *same sentence* the firm just changed. Git
    reports that as a conflict; resolve it in favour of `main`'s wording.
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
