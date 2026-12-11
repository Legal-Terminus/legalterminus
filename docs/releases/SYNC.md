# Ambyflow → Legal Terminus release sync

Legal Terminus runs in **production**. Ambyflow is where features and fixes are
written. Nothing reaches LT without passing through here first.

```
  Ambyflow main
        │  release cut          →  vX.Y.Z
        ▼
  LT-QA workspace               →  the team tests the release
        │  approved
        ▼
  LT repo                       →  vX.Y.Z-lt.N
        │
        ▼
  LT production                 →  deploy, confirm on /health
```

## The version scheme

An LT tag names the Ambyflow release it carries, plus an LT-local counter:

| Tag | Means |
|---|---|
| `v1.2.0-lt.1` | Ambyflow v1.2.0, first LT build of it |
| `v1.2.0-lt.2` | an LT-only patch on top of the same Ambyflow code |

The base version answers *"which Ambyflow code is this?"* at a glance. The
suffix exists because LT is production and will eventually need a fix that
cannot wait for the next Ambyflow release — and tagging that as a plain
`v1.2.1` would claim an Ambyflow release that does not contain it.

**Releases are taken in order. Nothing is skipped.** A release with nothing
applicable to LT still gets an LT tag (a no-op sync), so the numbers never
diverge and "same base version = same code" stays true. A gap in the sequence
would otherwise need explaining every time someone reads the history.

## Why this is a ledger, not a git operation

The two repositories have **no shared commit history** — Ambyflow was
generalised out of the LT codebase and re-started, so not one SHA is common to
both. Nothing can be cherry-picked, and `git log A..B` cannot tell you what LT
is missing.

So what has been ported is recorded here, by hand, at the moment it happens.
`npm run sync:status` compares the tags; this file records the judgement that
went with each one.

## The ledger

| Ambyflow | LT tag | Ported | What carried across |
|---|---|---|---|
| — | `v1.0.0` | 2026-09-19 | Production baseline, before the sync process existed. LT's own 1198-commit history. |
| `v1.1.0` | `v1.1.0-lt.1` | 2026-09-19 | **Baseline alignment, not a code port.** Sets both repos to the same release number so drift is measurable from here. Carried across: versioning (`/health` build identity, release script), the sync process and this ledger, the client-activity fixes (raw HTML → formatted text, `COMPLETE_STEP` → "Step completed"). |
| `v1.1.0` | `v1.1.0-lt.2` | 2026-09-19 | **E37.4 — firm workbook export.** `GET /api/reports/workbook`, admin-only. Ported by content: `req.db` → module `db`, workspace vocabulary → firm. 9 tests came with it (suite 56 → 65). Adds `xlsx`. |
| `v1.1.0` | `v1.1.0-lt.3` | 2026-09-19 | **E35 — statutory deadline engine.** Date-anchored `dueRule`s (forward, backward, statutory) + the firm-editable calendar at `/api/settings/statutory-calendar`. Wired into matter creation and every transition through one resolver. 25 tests. |
| `v1.1.0` | `v1.1.0-lt.3` | 2026-09-19 | **E34 — step conditions & form steps.** Server-evaluated `stepCondition` on the matter, and `GET/PUT /api/tasks/:id/form/:stepNumber`. 38 tests. |
| `v1.1.0` | `v1.1.0-lt.4` | 2026-09-19 | **E34/E35 screens.** Settings → Statutory Calendar; deadline-rule and condition editors in the workflow editor; the form step on the matter page. Backends shipped in `-lt.3` with no way to reach them. |
| `v1.1.0` | `v1.1.0-lt.5` | 2026-09-19 | **E28 — rebuilt workflow editor.** 1083-line page → 431 + extracted step components, so the -lt.4 deadline/condition editors sit inside StepCard rather than bolted below the form. Library seeding and the automation runtime deliberately excluded. |
| `v1.1.0` | `v1.1.0-lt.6` | 2026-09-19 | **Fixes.** The public-API IPv6 rate-limit bypass (E21-S02, from Ambyflow `74a2604`); editor behaviour the E28 port regressed; e2e advances by authored position, not step number (#195). *Row added retroactively on 2026-09-26: this tag was cut without one.* |
| `v1.2.0` | `v1.2.0-lt.1` | 2026-09-26 | **Epic 42 — Legal Terminus production feedback.** #204 client completes client-assigned steps, #192 every assignee can complete a shared step, #198 internal step reminders, #199 activity newest-first, #200 @mentions (+ autosuggest), #201 client contact in the matters list, #202 amount paid from the payment history (LT `0020e28d`, `9e8e903f`). Story 42.8: deleted users refused at once on every route, reopen by flow position (LT `ccb58237`, adapted to single-tenant auth). **Not ported, not applicable:** platform-console build exclusion (`b65358a` — LT has no platform console); the end-user manual and its release notes (`d01b1c8`, `e04789b`, `e69c965` — LT has no docs site); GitHub-Release step in the release script (`6e8a83f` — LT releases are cut by hand per this file); `automationLog.at` index (LT has no collection-group automation-log query). **Not ported yet:** DataGrid table semantics (accessibility; LT's grid has diverged). **LT-only at this tag:** #196/#197 Lead Dashboard fields and the DM Cost / Income / Reporting module (`86885f44`). |
| `v1.3.0` | `v1.3.0-lt.1` | 2026-09-26 | **#203 — account links land in the portal, passwordless sign-in, staff "Send sign-in link"** (Story 42.9; Ambyflow `d1c9781` + `e43b3ee` → LT `7da26901`). Adapted to single-tenant `db`, fixed Legal Terminus copy, no audit entry. Email-link sign-in and `localhost` enabled on `legal-terminus-web`. **Not applicable:** API clients take a licence seat (`adc1e42` — LT has no plans or seats). **Not ported yet:** definition cache, non-blocking sends, compression, declared indexes (`1bbceda`). **LT-only at this tag:** mandatory lead fields and Indian mobile validation on the public site forms (`be1614d6`). |
| `v1.4.0` | `v1.4.0-lt.1` | 2026-10-03 | **#205 — the client contact record** on the Clients page (alternative number, contact designation, Professional picker, group suggestions, contact card, Excel download; Reports → Client Database), and **#206 — admin-only Client / Group Work & Fee report** by financial year (Stories 42.11–42.12; Ambyflow `86986ac` → LT `d87ae2b2`). **#200 follow-up — the @ list shows the whole team** and leaves out seeded test accounts (Ambyflow `1937598` → LT `1740a515`). Adapted to single-tenant `db`. **Not ported, not applicable:** the end-user manual pages (LT has no docs site). **Still not ported:** definition cache, non-blocking sends, compression, declared indexes (`1bbceda`). **LT-only at this tag:** trademark application plans reworked into three tiers on the public site (`4b123436`); `reporting-module` tests now discover the live sheet columns (`94797f66`, test only). **Open:** #200, notifying the team when a client posts — waiting on the firm. |
| `v1.5.0` | `v1.5.0-lt.1` | 2026-10-03 | **#200 — a client message notifies the matter owner and the current step's assignees**, or the admins when there are none; one notification and one email each, from the new internal template `matter_message_team` (Story 42.5; Ambyflow `70ca08d` → LT `1c23d69e`). Adapted to single-tenant `db`. **LT-only at this tag:** the project docs LT's checklist requires were backfilled for #203, #200, #205 and #206 (`epics.md`, `architecture.md`, `spec.md`), and `AGENTS.md` / `CLAUDE.md` now link to the rules file so every agent loads it (`e0871313`). **Not applicable:** the end-user manual pages. **Still not ported:** definition cache, non-blocking sends, compression, declared indexes (`1bbceda`). |
| `v1.5.0` | `v1.6.0-lt.1` | 2026-10-06 | **LT-only release — no Ambyflow code.** The tag should have been `v1.5.0-lt.2` under the scheme above; it was cut as `v1.6.0-lt.1` by mistake. **E24 — online payments on the website, switched off:** server-owned website prices read from `/api/public/pricing`, Settings → Website Prices, website orders with signed return and webhook, checkout and result pages, staff Website Orders screen (`a83e7f92`, `df926129`, `ebc7582c`, `f38fb362`, `4fd62f79`, `c008e937`); "Buy Now" stays hidden behind `PAYMENTS_ENABLED`. **Security:** test credentials removed from the repo, test accounts refused on production (`538a3bfb`, `b8108237`). **Delivery:** trunk-based — `main` deploys to QA, a tag deploys to production (`82e41651`, `9fa945d9`). **Website:** trademark application plan features rewritten (`6a8416af`). |
| `v1.5.0` | `v1.6.0-lt.2` | 2026-10-06 | **LT-only patch — no Ambyflow code.** Trademark application plan badges renamed: ★ BASIC, ★ MOST POPULAR, ✦ FULL HEARING COVERAGE (`4d00f9bb`). Carries everything in `v1.6.0-lt.1`. |
| `v1.5.0` | `v1.6.0-lt.3` | 2026-10-06 | **LT-only patch — no Ambyflow code.** Odisha trademark page plans match the main trademark page — same badges, prices, features and card layout (`189d1290`). |
| `v1.5.0` | `v1.6.0-lt.4` | 2026-10-06 | **LT-only patch — no Ambyflow code.** New blog post: "Private Limited Company Registration in India: A Complete Guide to the Process and the Paperwork Behind It" (`e80d694d`). |
| `v1.5.0` | `v1.6.0-lt.5` | 2026-10-06 | **LT-only patch — no Ambyflow code.** Featured and inline images for the Private Limited Company registration guide post (`cde07824`). |
| `v1.5.0` | `v1.6.0-lt.6` | 2026-10-07 | **LT-only patch — no Ambyflow code.** WhatsApp button and links use +91 8280093456 (`6bf19e3b`). |
| `v1.5.0` | `v1.6.0-lt.7` | 2026-10-07 | **LT-only patch — no Ambyflow code.** Blog listing shows 6 posts per page instead of 4 (`23b55006`). |
| `v1.5.0` | `v1.6.0-lt.8` | 2026-10-17 | **LT-only release — no Ambyflow code.** **Blog:** "Passing Off Trademark in India" post with featured and inline images (`ea3ebf47`). **Website:** Theme C redesign on a shared stylesheet, Buy Now popup and reviews slider, testimonial videos and Media Coverage hidden (#209); Google sign-in works on phones (#213); cut prices come from the portal only (#212, E24-S01). **Payments (E24):** GST added at payment and a paid order approved before its matter opens (#212); Razorpay test mode on QA, retry after decline, staff order details view (E24-S02, E24-S04). **Matters:** Create Matter opens the new matter (#211); deleted service steps leave running matters intact, Request changes on the same step (#214, #215); 1,000-word messages, one email per event, Back returns to source (#194, #207, #208). **Platform:** Tailwind CSS 4 and Node 26, dependency updates, Portal lint clean; website enquiries keep their inbox across deploys (#20). |
| `v1.5.0` | `v1.6.0-lt.9` | 2026-11-03 | **LT-only release — no Ambyflow code.** **Android app support:** shared Portal fixes for the app's WebView (sign-in, role handling, uploads, exports, refused-account message), `CORS_ORIGINS=https://localhost` on the production API, `assetlinks.json` (Play app-signing + upload keys). **Portal:** Client Database screen (#205), Employee Performance report (#216), trademark reports (#210), thirteen company worksheets (#217), comment images (#122), team-member buttons and My Tasks limited to what they can do. **Website:** Theme C round 3 and Supreme Plus plans on OPC and Trademark (#209). **Security and platform:** exact CORS allowlist (`938046aa`), dependency audit and Node 26.13.0 image (#218). **Needed in the live database first, done 2026-11-03:** 8 composite Firestore indexes and 3 field overrides (`steps`, `events`, `worksheetRecords`, `tasks`). Tag on `b19594a7`; Deploy to Production run #13 succeeded; **no required reviewer is set on the `production` environment, so the tag deployed without waiting for approval**. |
| `v1.5.0` | `v1.6.0-lt.10` | 2026-11-03 | **LT-only release — no Ambyflow code.** **Website:** Theme C redesign switched on in the production build (`VITE_THEME_C`), approved by the firm on #209; payments stay off. **Live database, done first:** full document backup to `gs://legal-terminus-web-backups/2026-11-03-before-lt.10/` (counts verified), then the live `pricingCatalog` copied from QA (61 products, Supreme Plus and the firm's ten portal-set prices). Tag on `d14f14ba`. |
| `v1.5.0` | `v1.6.0-lt.11` | 2026-11-03 | **LT-only release — no Ambyflow code.** The Android app is still in development, so the live site carries no app pages: `webview-update.html` now ships only in the app build. `assetlinks.json` removed from the repo, but **Firebase Hosting still serves one**, generated from the Android app registered in the Firebase project settings (it is not in our code). Comment images open full size on Safari again (tab opened in the click). Backup first: `gs://legal-terminus-web-backups/2026-11-03-before-lt.11/` (counts verified). Tag on `c738f4c9`; Deploy to Production run 41669368700 succeeded. |
| `v1.5.0` | `v1.6.0-lt.12` | 2026-11-04 | **LT-only release — no Ambyflow code.** **Website:** new Technology Services page (`/technology-services`) and main-menu item — software development sold by Legal Terminus, delivered by Infynia Labs; catalogue product SVC-062. **Live database:** backup to `gs://legal-terminus-web-backups/2026-11-04-before-lt.12/` (3,680 docs, counts verified), then `technology-services` added to the live `pricingCatalog` (62 products). Tag on `3b2c2a32`. |
| `v1.5.0` | `v1.6.0-lt.13` | 2026-11-04 | **LT-only release — no Ambyflow code.** **Payments on the live site:** Razorpay LIVE keys passed to the API from `production` environment secrets, website built with `VITE_PAYMENTS_ENABLED=true`, webhook `https://legalterminus.com/api/orders/webhook` registered. No new backup at the owner's request; counts checked against the lt.12 backup (only differences: +1 product, +1 real lead). Tag on `508dbd8a`; Deploy to Production run 41780416830 succeeded; `/api/orders/config` reports `razorpay` and the Technology Services spec passes against legalterminus.com. |
| `v1.5.0` | `v1.6.0-lt.14` | 2026-11-04 | **LT-only release — no Ambyflow code.** **Website:** Technology Services on the home page and in the footer (#228). **Repo:** Dependabot configuration (#229); ledger rows for lt.12 and lt.13 (#227). **Live database:** no change (no index or rules change). Tag on `f48d4d9c`; Deploy to Production run 41881756116 succeeded. *Row added retroactively on 2026-11-06: this tag was cut without one.* |
| `v1.5.0` | `v1.6.0-lt.15` | 2026-11-04 | **LT-only release — no Ambyflow code.** **Payments (#220):** Pay Now on a matter for the amount due, and Mark as Paid follows the payment ledger; the switch changes as soon as it is clicked (#236). **Live database:** no change (no index or rules change). Tag on `367c4bcd`; Deploy to Production run 41888940157 succeeded. *Row added retroactively on 2026-11-06: this tag was cut without one.* |
| `v1.5.0` | `v1.6.0-lt.16` | 2026-11-05 | **LT-only release — no Ambyflow code.** **GST returns (#219):** monthly and quarterly GST return matters with their reminder emails, and data-file uploads (#237). **Live database:** no change (no index or rules change). Tag on `fc13d93c`; Deploy to Production run 41976326955 succeeded. *Row added retroactively on 2026-11-06: this tag was cut without one.* |
| `v1.5.0` | `v1.6.0-lt.17` | 2026-11-05 | **LT-only release — no Ambyflow code.** **Matter chat:** edit and delete your own messages, and confirm before a message is shared with the client (#238). **Live database:** no change (no index or rules change). Tag on `ec5be084`; Deploy to Production run 41986012388 succeeded. *Row added retroactively on 2026-11-06: this tag was cut without one.* |
| `v1.5.0` | `v1.6.0-lt.18` | 2026-11-06 | **LT-only release — no Ambyflow code.** Everything on `main` since lt.17: the **website cart** with one checkout for several services and its checkout layout (#244, takes live payments); additional payment requests (#222); the refund log and the pre-approval client dashboard (#240, #242); managers edit website prices (#241); services keep step conditions, forms and actions, with GST returns at 09:00 IST; dependency updates. **Live database:** no change needed (no index, no seed). `firestore.rules` only adds deny rules. No backup was taken first. Tag on `5beb0c9d` (merge of #261); Deploy to Production run 42176683545 succeeded; the cart spec passes against legalterminus.com. |
| `v1.5.0` | `v1.6.0-lt.19` | 2026-11-06 | **LT-only release — no Ambyflow code.** **Coupon codes** (#256, #257, #260): staff create percentage or fixed codes for all services, chosen services or orders above a minimum, valid once or for a period; clients apply them at the website checkout (discount before GST); Coupon & Discount report. Rupee amounts with paise show two decimals; the coupon description is sanitised (CodeQL). **Live database:** no change needed (`coupons` and `couponRedemptions` are created on first use; no index). No backup was taken first. Tag on `6d1ff78a` (merge of #265); Deploy to Production run 42186222573 succeeded; `/api/orders/quote` answers 401 without sign-in, and the cart spec passes against legalterminus.com. From this release, the `main` ruleset blocks a merge on any new CodeQL alert. |
| `v1.5.0` | `v1.6.0-lt.20` | 2026-11-07 | **LT-only release — no Ambyflow code.** **Trademark user type** (#221): the trademark pages (India and Odisha) ask Proposed to be Used or Prior User, Proposed selected by default; Prior User adds ₹2,500 to all four plans, editable on Website Prices; the server adds the surcharge before GST and coupons, and the order and matter record the answer. **Sign-up** (#35): password rules and a Terms agreement. **Website:** 512 unused component files removed, no visible change. **Live database:** no change needed (the seed choice is merged into the stored catalogue when it is read; no index). No backup was taken first. Tag on `248b5efe`; Deploy to Production run 42340933905 succeeded; the live `/api/public/pricing` carries the choice, and the trademark user-type spec passes against legalterminus.com. |
| `v1.5.0` | `v1.6.0-lt.21` | 2026-11-10 | **LT-only release — no Ambyflow code.** **Technology Services: Request Portfolio** (#243): the page's "View Portfolio" button, which opened infynialabs.com in a new tab, is now "Request Portfolio" and opens the consultation form on the page; the lead's subject and message start with "Portfolio request". The note's portfolio link and the FAQ answer ask for it the same way; the plain infynialabs.com credit link stays. Checked on legalterminus.com after deploy (form opens, no new tab; lead intercepted, not sent). |
| `v1.5.0` | `v1.6.0-lt.22` | 2026-11-10 | **Partly ported to Ambyflow** (`ba48473`, `3c9f969`: the matters/clients lists, the client-name sync and the sign-in name rule; Worksheets and Reports items are LT-only). **Matters and clients** (#275, #277): the Matters page lists every matter (it held the 25 most recently updated), the Clients page every client (it held 100), a renamed client's name follows onto their matters, and sign-in no longer writes the email address (or blanks) over a profile's name and contact details. Live data repaired the same day: 26 matters' client names, 3 client profiles whose name had become their email. **TDS Sheet** in Worksheets (#280) and editable dropdown choices; **GST Return Filing sheet** under Reports (#279), Monthly / Quarterly, filled from the GST matters. Two new Firestore indexes created by hand on the live and QA databases (`tasks: serviceKey+updatedAt`, `worksheetRecords: book+sourceMatterId`) — the release pipeline does not deploy indexes. |
| `v1.5.0` | `v1.6.0-lt.23` | 2026-11-10 | **LT-only release — no Ambyflow code.** Security patches from Dependabot (#245, #246, #247): `follow-redirects` 1.16.2 in the backend and the Portal (two high-severity alerts), `@grpc/grpc-js` 1.14.7 in the backend. Checked on QA and after deploy (site, portal and payments config respond). Still open: medium `minimatch` / `uuid` alerts (need `firebase-admin` 14) and the MobileApp lockfile's alerts. |
| `v1.5.0` | `v1.6.0-lt.24` | 2026-11-14 | **LT-only release — no Ambyflow code.** **GST** (#292, #294, #219, #279): Filing Month tag on GST matters; "Filed on" dates on the GSTR-1 / GSTR-3B tasks, which staff can correct; the GST first email subject for matters opened by hand; GST sheet fixes (GSTR-1 date in its own column, Completion Check dropdown, return-period filter); GST Pswd masked, and clicking it copies it and opens the GST portal (not encrypted — owner's decision, #311). **Matters and Chat** (#293, #295–#297): assignment emails, no payment messages in Steps, Chat on phones, edit notifications. **Website cart quantities** (#244) and **Razorpay Customer Fee Bearer** support (#276 — inactive until Razorpay enables it on the live account). CodeQL set up, with 61 of 67 alerts fixed (#298, #303, #306); deploy runners pinned to Ubuntu 24.04 (#305); Technology Services wording (#308); Dependabot (#299, #300); iOS app code (#290, no app release; Android not rebuilt). **Live database:** no change needed (no index or rules change). Tag on `bbf96085`; Deploy to Production run 43597868091 succeeded; the new GST password endpoint answers 401 without sign-in on legalterminus.com. GST spec 16/16 on QA before tagging. |
| `v1.5.0` | `v1.6.0-lt.25` | 2026-11-19 | **LT-only release — no Ambyflow code** (Ambyflow has its own port of #293/#295). **Invoices** on a matter's Payments tab: admin/manager upload PDFs, the client downloads (#313). **TDS sheet** Assigned to / Checker list the staff (#280). **Chat:** images load and show at one size with a dimension check, drafts kept, darker received bubble (#297, #319). **Completion email** carries an editable "Explore more services" block, on by default; managers get Settings for it (#310). **GST:** filing dates entered by hand on the GSTR-1/3B tasks and synced matter → sheet only, sheet rows can no longer be linked to another client's or period's matter (#294); quarterly matters are quarterly everywhere and every GST matter email carries the period subject (#219). **Several assignees** survive every save and each can complete the step (#192). Website: Odisha company pages sell the four Private Limited plans at its prices; Private Limited cost table updates; Technology Services copy (#315, #320–#323). CodeQL #73 (#317, #318). One mobile app that opens the hosted Portal; production API no longer allows any localhost origin (#336, E29-S13 — not user-visible; Android not rebuilt, version code 3 in Play review not published). **Live database:** no manual change; the first server to run #294 records its switch-over time itself, and the GST sheet re-derives its rows once when next opened. Tag on `b5e1b7a9`; Deploy to Production run 44456679732 succeeded; on legalterminus.com a localhost preflight gets no allow-origin header, legalterminus.com gets its own, and the new invoice and completion-email routes answer 401 without sign-in. QA before tagging: 154 of 157 browser tests passed; the three failures were test mistakes (fixed in #335 and #338). **After release:** re-tick extra assignees on Services saved in the workflow editor since September; tidy GST sheet rows overwritten before the #294 fix. |
| `v1.5.0` | `v1.6.0-lt.26` | 2026-11-21 | **LT-only release — no Ambyflow code** (Website Prices is LT-only). **The Odisha landing pages are priced on their own** (#241): Company Registration in Odisha (`/company-registration-consultancy-in-odisha`, `/company-registration-odisha`) and Trademark Registration in Odisha (`/trademark-registration-in-odisha`) sell their own Website Prices entries, apart from the India pages; their "starting from" headline and the trademark terms' plan prices follow the cards (the company headline said ₹4,999 against a ₹5,999 cheapest plan; the terms quoted three stale prices). **Live database:** `npm run db:seed:pricing` run on the live database 2026-11-21 (created the 2 entries, renamed `company-registration`, refreshed `trademark-application`'s pages; no price touched — dry run first). Tag on `eadcd72f`; Deploy to Production run 44877623275 succeeded; live pages show ₹5,999 and the corrected terms; live `/api/public/pricing` lists both new entries. **Same tag, Android:** the pipeline built Android **1.0.2 (Build 8)**, production-pointed, signed with the new upload key (Play upload key reset requested 2026-11-21, valid from 2026-11-23 08:58 UTC); attached to this tag's GitHub Release; not yet uploaded to Play. |
| `v1.5.0` | `v1.6.0-lt.27` | 2026-11-21 | **LT-only release — no Ambyflow code.** Portal compressed and cached so the apps and portal start faster (#345); apps reload onto a new website version, iPhone UI tests, Apple team id (#341); docs (#343, #344). Tag on `14f48ad7`. *Row added retroactively on 2026-11-28: this tag was cut without one.* |
| `v1.5.0` | `v1.6.0-lt.28` | 2026-11-21 | **LT-only release — no Ambyflow code.** Privacy policy covers the Android and iPhone apps and in-app account deletion (#223); clients have no Reports, staff reports show cards on a phone (#346); iOS 1.0 (8) and App Store signing (#347, #349); Android build number from Releases (#342); store listing and runbook (#348). Tag on `12cc5718`. *Row added retroactively on 2026-11-28.* |
| `v1.5.0` | `v1.6.0-lt.29` | 2026-11-28 | **LT first; Ambyflow port follows** (Stories 42.40–42.45, `67f082a`, `be34d99` — #294 and the #219 sheet fix are LT-only). **Reports** (#365, #366, #368, #369, #370): filters that apply together, Admin Remarks, Audit (admin + manager, fully paid only), Excel / CSV of the rows on screen, "Has amount due" + Due by client, Revenue cards that open the Master Sheet (Pending card removed; Outstanding counts completed matters with a balance). **Matters:** payment status derived at creation (#367), GST filing date required before completing the filing task (#294), GST sheet row missing on first view (#219), `.rar` uploads (#373), client uploads email the step's people (#358), Services categories collapsed (#356). Node image (#324). Tag on `aa779877`; Deploy to Production run 46142795857 succeeded (approved); live Portal carries the new screens. **Live database:** `backend/scripts/backfill-payment-status.js` to be run after the release (dry run first) — #367. |
| `v1.5.0` | `v1.6.0-lt.30` | 2026-11-30 | **LT-only release — no Ambyflow code.** Website content publishing without a release: `deploy-website-content.yml` (automatic on a content merge, QA then production, environment `website`, no approval), skill `publish-website-content`, Content guard (required check), production guard against older content (`allow_content_rollback`); blog posts in `sitemap.xml`, prerendered, own title/description/`og:image` (#376). Tag on `74ad2484`; Deploy to Production run 46347836854. **Live database:** nothing. |
| `v1.5.0` | `v1.6.0-lt.31` | 2026-12-03 | **LT first; Ambyflow port follows.** **GST:** one schedule per client — "Repeats" on a GST matter switches the client's GST setting on and the recurring copy skips GST matters (live clients had both on: two matters a month); Stop / Resume auto-creation (#386); later GST matters auto-approved once one is approved (#383); back periods from Create Matter (#385); GST User ID, password and Constitution carry to later sheet rows, password removable (#387). Storage report measured from the bucket (#382); document Remarks (#384); Professional role in the user form (#381); Pay Now on not-paid matters (#380); red @mention note in Chat (#200). Tag on `c3133041`; Deploy to Production run 47033169571 succeeded (approved); live Portal carries the new screens. **Live database:** "Repeats" cleared on the 3 GST matters of 28 Nov (owner approved, 3 Dec). |
| `v1.5.0` | `v1.6.0-lt.32` | 2026-12-06 | **LT first; Ambyflow port follows.** Registers fill themselves from matters and clients (#394); a professional set as a matter's client acts as its client (#393); document Remarks required, Document type removed (#384); one "GST Return Filing" in the Service filter (#386); a file picked during an upload stays chosen. Tag on `69080817`; Deploy to Production run 47619453181 succeeded (approved). |
| `v1.5.0` | `v1.6.0-lt.33` | 2026-12-06 | **Not released.** Tag on `4a8b63d7` (recurring services, PR #404); its production run 47636594637 was cancelled before approval so the maintenance fixes (PR #405) could ship with it as lt.34. |
| `v1.5.0` | `v1.6.0-lt.34` | 2026-12-06 | **LT first; Ambyflow port in draft (cometflow PRs #45–#48).** Everything planned for lt.33: recurring services on one engine, GST unchanged (before/after on QA IDENTICAL: 35 synthetic + 13 production-clone scenarios); Repeats card, client schedules, back periods, per-service-per-client approval, stop / resume, filing dates (#398–#402); data reminder (#403); TDS return due dates; TDS Sheet per quarter. **Plus maintenance (PR #405, #406–#412):** per-user rate limits behind Hosting, `npm audit fix`, security headers, iOS privacy manifest, Firestore rules and indexes deployed with each release (first live rules update since 4 Oct), PhonePe config removed. Tag on `a5764afd`; Deploy to Production run 47647472154 succeeded (approved). Production checked: headers present, no 5xx in the first 20 min. QA full run stopped at 537/687 by the owner; failures were known QA artefacts. |
| `v1.5.0` | `v1.6.0-lt.35` | 2026-12-06 | **LT first; Ambyflow port in draft (cometflow PRs #45–#48).** Firestore reads and hosting cost (#431 change check, bounded notifications, cached staff list and picker, incremental history and notifications, My Tasks in one query, read meter; #432 lazy Portal pages; #433 website images; #435 blog posts as their own chunks) plus the recurring-services follow-ups (#398–#403: period placeholders, the firm's email wording as defaults, request/reminder per frequency, March TDS payment due 30 April) and CodeQL fixes on blog loading. PR #438 (with #437). Local full run 661 passed (fails were local uploads + 2 test fixes); QA upload + recurring specs 59/59; GST before/after vs lt.34 IDENTICAL. Tag on `af699821`; Deploy to Production run 47669534355 succeeded (approved). **Live setup (owner-approved):** Repeats set on TDS Return Filing (quarterly), TDS Payment, EPF, ESI, EPF & ESI (monthly), reminder day 5; TDS Sheet linked to TDS Return Filing with Data Received / Excel Prepared filled from tasks 2 / 3. GST reminder left off by the owner. |
| `v1.5.0` | `v1.6.0-lt.36` | 2026-12-12 | **LT first; Ambyflow port: cometflow PR #55 (CSP sink only — Ambyflow already enforces its own CSP).** Repeats card offers an authored final task as the filing task (#400); Content-Security-Policy report-only on website + Portal with `POST /api/public/csp-report` (#423). PR #440. Tag on `24455aa9`; Deploy to Production run 48854210646 succeeded (approved by the owner). Production checked: CSP header served, sink 204. |
| `v1.5.0` | `v1.6.0-lt.37` | 2026-12-12 | **LT first; Ambyflow port: cometflow PR #56 (Story 48.6).** Several filing dates per service (#400); TDS Sheet: edits carried to later quarters, new quarter seeded from the latest earlier one, Return Period filter, Traces / IT passwords sealed and masked (#398); firebase-admin 14 + firebase 13 (#422; Capacitor 9 held). PRs #441, #442, #443. Local full e2e 675 passed (8 upload failures, same on main with firebase-admin 12 — local signing); deployed QA 97/97 targeted (uploads, sign-in all roles, users, account links, recurring, worksheets, CSP). Tag on `dad2e757`; Deploy to Production run 48871742648 succeeded (approved on the owner's instruction while away). Production checked: website, Portal, pricing 200; CSP sink 204; protected route 401. **Live setup:** EPF / ESI / EPF & ESI filing dates = Challan (task 41) + Acknowledgement (task 44). Known, unrelated: `GET /api/auth/firebase-config` answers 500 (env not set on the API; unused). |

*Add a row when an Ambyflow release reaches LT. An Ambyflow release that is not
applicable still gets a row, marked "no-op — nothing applicable".*

### Known gap at the baseline

`v1.1.0-lt.1` aligns the NUMBERS; it does not claim LT contains every Ambyflow
**All queued epics are now ported.** E37.4 (workbook export), E35 (statutory
deadlines) and E34 (conditions and forms) are in LT as of `v1.1.0-lt.3`; the
multi-assignee step work (#192) was applied directly earlier.

What remains unported is deliberate and always will be: the multi-tenant
machinery (workspace resolution, the control plane) and the platform console,
neither of which has meaning in a single-firm installation. Service deletion is
the one open item — small, and not yet requested.

LT's backend test suite went 56 → 128 across the three ports, because the tests
travelled with the code rather than being left behind.

That is deliberate. Those are features, not fixes: each needs porting by
content and testing on LT-QA before it reaches production, which is exactly the
process below. Tagging them as "synced" without that work would make the
version number lie.

**So read `v1.1.0-lt.1` as: same release line, same recent fixes, features
still to come.** The next sync that ports a feature says so in its row.

## Cutting a sync

1. **Check what is pending**

   ```bash
   npm run sync:status            # both repos, side by side
   npm run sync:status -- --verbose
   ```

2. **Test on LT-QA.** The workspace exists for exactly this. Sign in as the
   seeded roles and exercise what the release touched.

3. **Apply the changes to the LT repo.** By content, not cherry-pick — see
   above. Only what is applicable: the marketing site is a separate repo, and
   `/platform/*` is Ambyflow's own business console, which LT has no use for.

4. **Tag and publish**

   ```bash
   cd <lt-repo>
   git tag -a v1.2.0-lt.1 -m "Ambyflow v1.2.0"
   git push --follow-tags
   gh release create v1.2.0-lt.1 --notes-file <notes>
   ```

   The release notes must name the Ambyflow release they came from, so the
   lineage is readable from the Releases page without opening this file.

5. **Add a row to the ledger above**, and deploy.

6. **Confirm what is live**

   ```bash
   curl -s https://<lt-backend>/health
   ```

   `/health` reports `{ version, commit, builtAt }`. If `commit` is `unknown`,
   the deploy pipeline is not passing `APP_VERSION` / `GIT_SHA` / `BUILT_AT` —
   fix that rather than guessing what is running.

## What never syncs

- **The marketing site** (`cometflowwebsite`) — its own repo and release line.
- **`/platform/*`** — tenant provisioning, licence plans, the sales-lead inbox.
  Ambyflow's business console, not part of the product LT runs.
- **Multi-tenancy machinery** — workspace resolution, the control plane. LT is
  a single installation; these have no meaning there.
- **BMAD artifacts and internal docs** — `_bmad-output/`, `docs/business/`.
