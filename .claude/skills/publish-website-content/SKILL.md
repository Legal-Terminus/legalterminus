---
name: publish-website-content
description: Publish a new blog post or change text or pictures on the Legal Terminus website (legalterminus.com) end to end — edit the content files, check the build, show the person what will change, merge it, wait for the automatic deploy to QA and the live site, and confirm the live page. Use whenever someone asks to add, publish, post, update, correct, remove or replace a blog post, article, page text, heading, FAQ, price wording, picture or SEO title/description on the website, even if they only paste the text or attach a Word file or image. Not for the Portal, the API, the apps, new pages, menus or website code.
---

# Publish website content

The person asking is usually from the firm and **not technical**. They want their words
on the live site. You do every step yourself. Talk to them in plain language: say
"the website", "your post", "live"; never "commit", "PR", "branch", "workflow", "slug",
"JSX". Show them technical detail only when something fails and they need to forward it
to the developers.

Background for you (do not explain it to them): a merge to `main` that changes only
content runs `.github/workflows/deploy-website-content.yml`, which deploys the website to
QA and then to https://legalterminus.com with no approval. The rules are in
`docs/website-content.md`. Read it once at the start.

## What you may change

Only files under these folders (the same list as `CONTENT_PATHS` in the workflow):

- `Frontend/src/data/`: `blogData.js` (post list), `blogContent.js` (post text), `seoMeta.js` (search titles/descriptions)
- `Frontend/src/Components/`, `Frontend/src/Pages/`: the text on pages
- `Frontend/src/assets/`: pictures used on pages
- `Frontend/public/blog-images/`: blog pictures

Anything else (a new page address, a menu, `App.jsx`, `utils/`, `package.json`, build or
hosting settings) is a developer's job, and so is any change to how a page works
(buttons, forms, prices charged, logic). Say so plainly, for example "That needs the
developers, because it changes how the page works, not just its words. I can write the
request for you.", and offer to open a GitHub issue for them. Inside a component, change
only text between tags, `alt`/`title` text, and string values. Never change imports,
props, logic or class names.

## 0. Get ready (silently)

```bash
gh auth status                       # must be signed in to GitHub
git status --porcelain               # must be empty; if not, stop and ask the developers
git switch main && git pull --ff-only
(cd Frontend && [ -d node_modules ] || npm ci)
```

If `gh` is not signed in, ask them to run `gh auth login` and follow the prompts. If the
working copy has someone else's unsaved changes, do not touch them; stop and say so.

## 1. Understand the request

Get what you need **from them**, never by inventing it:

- **New blog post**: the title, the full text (pasted, or a `.docx`/`.pdf`/`.txt` path:
  read it), a category, and a picture. If they give no picture, ask for one. Do not use a
  stock or AI image unless they explicitly say to.
- **Text change**: the page (an address like `legalterminus.com/gst-registration`, or its
  name) and the old and new wording.

Ask in one message for everything that is missing. Do not rewrite their text. Fix only
obvious typos, and list each one you fixed.

## 2a. A new blog post

1. **Picture.** Convert to WebP, at most 1600 px wide and under 300 KB:
   `cwebp -q 80 -resize 1600 0 <in> -o Frontend/public/blog-images/<slug>.webp`
   (lower `-q` until it fits). If `cwebp` is missing: `brew install webp`.
2. **Slug.** Lowercase words of the title joined by `-`, ASCII only, at most about 8
   words, unique in `blogData.js` (`grep -c 'slug: "<slug>"'` must be 0).
3. **`blogData.js`.** Insert a new object at the **top** of `posts`, with the same shape
   as its neighbours:
   - `id`: the highest existing `id` + 1
   - `slug`, `title`
   - `excerpt`: one or two sentences taken from the post's opening, at most about 200 characters, no claims the post does not make
   - `date`: today, as `November 30, 2026`
   - `category`: exactly one of `CATEGORIES` except `"All"`; ask if none fits, and never add one
   - `image`: `/blog-images/<slug>.webp`

   Escape `"` inside strings as `\"`.
4. **`blogContent.js`.** Add `"<slug>": \`...\`,` as the **first** entry of
   `blogContent`. The body is HTML using only `<p> <h2> <h3> <ul> <ol> <li> <strong>
   <em> <a href="…">` (open external links with `target="_blank" rel="noopener"`). Do
   not repeat the title as a heading. Escape every `` ` `` as `` \` `` and every `${`
   as `\${`. Paste no `<script>`, `<style>`, `<iframe>` or inline `style=`.

## 2b. A text change

1. Find the exact wording: `grep -rn --include=*.jsx --include=*.js "<a distinctive phrase>" Frontend/src`.
   If it is in several files, it usually means a shared block that is the same on many
   pages. Tell them how many pages it appears on and ask whether to change all of them.
2. Change only that text. Keep the surrounding JSX as it is: quotes, `{' '}`, tags.
   Escape `{`, `}`, `<`, `>` in JSX text as `{'{'}` and so on.
3. A search title or description lives in `Frontend/src/data/seoMeta.js`, keyed by page address.

## 3. Check before showing them

```bash
git diff --stat                                       # only the folders above
git diff --name-only | grep -vE '^Frontend/(src/(data|Components|Pages|assets)|public/blog-images)/' && echo "OUT OF SCOPE"
(cd Frontend && node scripts/check-content.mjs --base origin/main)   # post complete, nothing lost
(cd Frontend && npx vite build --logLevel error)      # must succeed; this is the syntax check
```

`check-content.mjs` names each problem (missing text or picture, bad date or category,
duplicate slug, a post removed). Fix it in your edit. The same check runs on the pull
request ("Content guard"), so nothing half-done can be merged.

If the build fails, fix your edit. Never touch other files to make it pass. Then look at
it the way a visitor will:

```bash
(cd Frontend && npx vite preview --port 4173 &) ; sleep 3
node .claude/skills/publish-website-content/scripts/check-live.mjs http://localhost:4173/blog/<slug> "<first words of the post>" /tmp/preview.png
```

(For a text change, use that page's address and the new wording.) Stop the preview
server afterwards. Show them the screenshot and a short plain summary, for example: "New
post 'X' in GST, dated 30 November, with your picture. It will appear first on the blog
page. Shall I put it live?"

**Wait for a clear yes.** Putting it live is public. If they want changes, make them and
show them again.

## 4. Put it live

```bash
B=content/$(date +%Y%m%d)-<slug-or-short-name>
git switch -c "$B" && git add -A Frontend/ && git commit -m "content(website): <plain summary>"
git push -u origin "$B"
gh pr create --base main --title "content(website): <plain summary>" --body "Published by the firm with the publish-website-content skill."
gh pr checks --watch --fail-fast       # CodeQL and the other checks; several minutes
gh pr merge --squash --delete-branch
git switch main && git pull --ff-only
```

Tell them it's on its way and takes about 10 minutes. If a check fails, do not merge.
Read the failure; if it comes from your edit, fix and push again, otherwise stop (step 6).

## 5. Watch the deploy and confirm

```bash
SHA=$(git rev-parse HEAD)
sleep 20; RUN=$(gh run list --workflow deploy-website-content.yml --commit "$SHA" --json databaseId -q '.[0].databaseId')
gh run watch "$RUN" > /dev/null          # no --exit-status: it reports skipped jobs as a failure
gh run view "$RUN" --json conclusion,jobs -q '.conclusion, (.jobs[] | "\(.name): \(.conclusion)")'
```

- All three jobs `success`: check the real site, then tell them it is live and give
  them the link:
  `node .claude/skills/publish-website-content/scripts/check-live.mjs https://legalterminus.com/blog/<slug> "<first words>"`
  (QA is `https://legal-terminus-qa.web.app`.) If the check fails right after a green
  run, wait a minute and try once more. Nothing else is needed for search engines: the
  same build adds the post to `sitemap.xml`, prerenders it, and gives it its own title,
  description and preview picture.
- `Only content changed: success` but the deploy jobs `skipped`: the developers have
  website code waiting for a release, so content cannot go out on its own right now. Their
  change is saved and will go live with the next release. Tell them that, and offer to
  let the developers know (step 6).
- Any `failure`: step 6.

## 6. When it goes wrong

Never retry blindly, force-push, edit workflows, change settings or bypass a check.
Explain in one or two plain sentences what happened and that their work is safe in
GitHub. Offer to open an issue for the developers:

```bash
gh issue create --title "Website content not published: <summary>" --body "<what was asked, the PR link, the run link, the failing step and its last lines>"
```

## Removing or undoing

- **Remove a post:** delete its object from `blogData.js`, its entry from
  `blogContent.js` and its picture, then steps 3–5. Its address will then show "not
  found"; say so before doing it. The content guard refuses removals by default: after
  `gh pr create`, run `gh pr edit --add-label remove-content`, and run the check in step
  3 with `ALLOW_CONTENT_REMOVAL=1`. Use the label only when they asked for the removal.
- **Undo the last publish:** `gh pr list --state merged --search "content(website)" --limit 5`,
  pick theirs, then `git revert -m 1 <merge sha>`, or for a squash merge
  `git revert <sha>`, on a new branch, followed by step 4.
