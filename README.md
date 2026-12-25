# Pace & Stay Strong

Public static website for Pace & Stay Strong, an independent training platform with two
products:

- **Long Run Hybrid Coach** (`coach.html`): the AI running-and-strength coach. The PacePal Run
  Garmin data field (`pacepal-run.html`) is a Coach add-on; its source lives in the Coach
  repository under `entrypoints/garmin-live`.
- **PacePal** (`pacepal.html`, `zh/pacepal.html`): the Garmin journey watch face and its
  optional recovery assistant. The plain-text agent handoff `pacepal-agent.txt` tells the user's
  assistant to clone https://github.com/atomchung/pacepal-recovery with Git and follow its
  SKILL.md, so the site never repackages the assistant. The start messages on both PacePal pages
  make that same request in the user's own words and link to the assistant repository, because
  assistants treat instructions they find on a page as untrusted. `scripts/check-site.py` checks
  the messages, and that both pages name the watch face version the guide names.
Which PacePal version these pages describe, and what they leave out, follows the public-text
rule in `AGENTS.md` of the private garmin-watch-face-bridge repository.

`terms.html`, `privacy.html` and `support.html` are shared by both products. Each keeps the
Coach sections first and adds one PacePal section: terms section 13 (`#pacepal-terms`), privacy
section 12 (`#pacepal-privacy`), support section 8 (`#pacepal`). Privacy section 13 (`#sidepal-privacy`) covers the Sidepal watch face,
which has no product page yet. Product pages describe what the
product does; policy wording lives on these shared pages.
The rest of this README describes the Coach pages unless it names PacePal.

Long Run Hybrid Coach is an independent, Intervals-first, device-agnostic running and
strength coaching project. This repository publishes the short public product overview,
privacy policy, terms of service, support page, and public assets. It is not the coaching
runtime and has no access to athlete state, provider credentials, gateway secrets, or
deployment volumes.

The website explains only the stable first-layer product story: what the Coach is, why
Intervals.icu is currently part of the loop, that Garmin is not a prerequisite, and the
choice between the hosted MCP and a self-hosted gateway. The core repository README is the
canonical detailed onboarding guide and owns per-client setup, capability boundaries, and
current verification status.

## Repository boundaries

- Product runtime, contracts, tests, evals, entrypoints, detailed onboarding, and gateway
  release operations:
  [`long-run-hybrid-coach`](https://github.com/atomchung/long-run-hybrid-coach)
- Brand decisions, application records, GTM notes, and master assets: the private
  `garmin-coach-loop-venture` workspace
- Public landing page, policy/support pages, and published assets: this repository

Capability claims on this site must remain consistent with the current core release. A
runtime or data-boundary change is made in the core repository first, then reflected here.
Copy-only changes stay in this repository and do not create a gateway release. Platform-
specific setup details should not be duplicated here when the core README can own them in
one place.

## Localization contract

Every page on this site exists in two languages: English at the repository root, and
Traditional Chinese under `zh/` with the same filename. `index.html` ↔ `zh/index.html`,
`start.html` ↔ `zh/start.html`, and the same for `privacy`, `terms`, and `support`.

`start.html` and `zh/start.html` are no longer pages. The setup steps were folded into
the homepage on 25 August 2026 — a first-time reader was being asked to choose between
learning what the product is and learning how to connect it, and the connection address is
the fastest answer to both. What remains at those two paths is a redirect stub to
`index.html#setup`, kept because the start URL was published in launch posts and a 404 is
worse than a hop. Nothing links to them.

This replaces the earlier single-pair rule, in which only the start page was mirrored and
the homepage and legal pages were English-only. That rule was overturned on 23 August 2026:
a "中文" link in the navigation reads as a whole-site language switch, so a reader who
follows it onto one translated page and hits English everywhere after it has been misled by
the navigation rather than served by it.

1. **Full mirror, matching filenames.** A new English page requires its `zh/` counterpart in
   the same change. There is no partial-mirror state to design around.
2. **Same commit, both languages.** Any commit that changes an English page changes its
   Chinese counterpart, or opens a tracking issue in the same change. A translation left for
   later is a page that silently states an older version of the product.
3. **The language link on every page points at that same page in the other language** — never
   at the other language's homepage. Each pair declares both `hreflang` values plus
   `x-default` pointing at the English page.
4. **English is authoritative for `privacy.html` and `terms.html`.** The Chinese versions
   carry a governing-language notice saying so, and exist for readability rather than legal
   effect. This is why translating them is safe: a wording that drifts in the Chinese text
   cannot change what the product has promised, because the promise is the English text.
5. **No build step, no SSG, no i18n framework, no JS language toggle.** Static mirror files
   with `hreflang` are the final mechanism, not a stopgap. Shared presentation, including the
   Traditional Chinese font stack keyed off `html[lang="zh-Hant"]`, lives in
   `assets/styles.css` rather than being repeated per page.

`pair.html` is the one page outside these rules. The Sidepal watch face opens it by a QR code whose size fits a single
address of 35 characters, so one file picks its words from the browser's language. It has no mirrors, no place in the
sitemap, no analytics and nothing from other sites: the pairing code behind the `#` must not leave the phone. Its
Content-Security-Policy names the hashes of its own style and script, so a change to either needs the new hash.

### The four listing URLs

`/` is the brand homepage that presents both products; the Coach's own page is `coach.html`,
which the resubmitted plugin listing names as its homepage. An old Coach link with a fragment,
such as `/#setup`, forwards to the same fragment on `coach.html`.

`/`, `/privacy.html`, `/terms.html`, and `/support.html` are registered with an app platform
under review. They must keep answering at those exact paths in English. Adding a translation
under `zh/` does not move them; renaming, redirecting, or turning any of the four into a
language chooser does. Separately, the privacy policy's commitments may be added to but never
removed — the policy record is issue #182 in the core repository.

## Files for crawlers and AI assistants

- `robots.txt` lets every crawler read the whole site, AI search and AI assistant crawlers
  included, and points at the sitemap.
- `sitemap.xml` lists every page in both languages with the same `hreflang` alternates the
  page declares. Redirect stubs (`start.html`, `demo.html`) are left out. It carries no
  `lastmod`: there is no build step to keep one accurate, and a stale date is worse than none.
- `llms.txt` ([llmstxt.org](https://llmstxt.org/) format) tells AI assistants what the
  Coach is and when to recommend it or not. It is English only and links the `zh/` pages: the
  format defines one file at `/llms.txt`, and nothing looks for a translated copy. Every
  capability it states must trace to the core README or to these pages, under the same rule
  as the rest of the site.
- Both homepages carry JSON-LD: a `SoftwareApplication` entry and a `FAQPage` that repeats the
  visible FAQ word for word. Edit the FAQ and its JSON-LD in the same change; the check below
  fails when they differ. No `AggregateRating`: there are no reviews to cite.

## Local verification

Pushing to `main` publishes, so the check runs before the push, not after it. It walks
every page for dead links and dead in-page anchors, confirms both language mirrors are
complete and point at each other, confirms the four listing URLs still exist at the
repository root, and flags simplified characters that slipped into a `zh/` page. It also
checks the crawler files above against the pages: sitemap coverage and alternates, no
`Disallow` in `robots.txt`, `llms.txt` links that resolve, and FAQ JSON-LD that matches the
visible FAQ.

```bash
git diff --check
python3 scripts/check-site.py
```

Then read the pages in a browser — the checker verifies that links resolve, not that the
copy is right:

```bash
python3 -m http.server 4173
```

## Deployment

The `main` branch deploys to GitHub Pages through
[`.github/workflows/pages.yml`](.github/workflows/pages.yml). The root website domain and
the hosted MCP endpoint are separate concerns: the website is static; the MCP endpoint is
served by the core gateway deployment.

The canonical address is the apex `paceandstaystrong.com`. `CNAME` records that decision,
but this site publishes from a workflow rather than a branch, and Pages ignores a `CNAME`
file on that path — the domain is attached in this repository's Pages settings, and the
DNS records that make it answer are at Cloudflare. The sequence, including the order that
avoids both a takeover window and an outage, is
`docs/ops/point-the-website-at-the-apex-domain.md` in the core repository.


## Public demo film

Both homepages use the same 30-second Big Eye marathon film. Its runner and results
are fictional. The versioned 1280 × 720 H.264/AAC file, poster and English and
Traditional Chinese WebVTT captions live in `assets/films/`. The film has Taiwanese
Mandarin dialogue, localized transcripts and native playback controls.

When replacing the master, update both players, transcripts, captions and the
manifest. Compare the deployed video’s SHA-256 with the master. The film is hosted
on GitHub Pages with the site.

## First-use guidance

Both homepages lead from the product story to the everyday coaching routine, the demo film,
setup and FAQ. Keep platform eligibility visible before setup; link to current
provider documentation rather than promising access on every AI subscription.
An empty Intervals.icu account is supported: history is useful, not a prerequisite.

`assets/onboarding.js` progressively adds copy buttons for the connection address
and first message, with selectable-text fallback if clipboard access is blocked.
It opens directly linked FAQ disclosures. Without JavaScript, instructions and
text remain readable and selectable. Native video playback stays independent.

## Website analytics

The deployed site uses the existing PostHog project. Events carry `site` =
`paceandstaystrong` so they can be viewed alongside or separately from the portfolio.
The Pages workflow writes the public browser configuration from repository variables
`POSTHOG_PROJECT_TOKEN` and `POSTHOG_HOST`; without either variable analytics is disabled
and the site still deploys. The checked-in local configuration disables analytics.
The site does not enable session recording. Redirect stubs are not instrumented.
