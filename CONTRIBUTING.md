# Contributing to Jellyflix

Thanks for taking the time to improve Jellyflix! This document explains how to
build, test and submit changes, and how releases are managed.

By contributing, you agree that your contributions are licensed under the
GNU General Public License v3.0 (see [LICENSE](LICENSE)). Be respectful and
constructive in issues and reviews. For security vulnerabilities, **do not open
a public issue** - follow [SECURITY.md](SECURITY.md).

## Prerequisites

| Tool | Version / notes |
|---|---|
| **.NET SDK** | **10.0.x** (pinned by `global.json`; the plugin targets `net10.0` and compiles against Jellyfin 12.4) |
| **Node.js** | **24.x** (JavaScript checks, JS unit tests and visual tests) |
| **npm** | Comes with Node.js; use `npm ci` where a lockfile exists |
| **Python** | **3.x** (manifest tests and helper scripts) |
| **Docker** | Required for visual tests (starts a throwaway Jellyfin 12.4 container with a local test library) |
| **ffmpeg** | Used to generate the visual test media (`tests/visual/setup.sh` runs it inside the Jellyfin container; a local install helps when running steps manually) |

The toolchain is pinned so local builds match CI. Do not upgrade SDK or test
dependency versions in a feature PR; propose toolchain changes separately.

## Getting started

```bash
git clone https://github.com/Sloodmx/jellyfin-plugin-jellyflix.git
cd jellyfin-plugin-jellyflix
./scripts/build.sh
```

`scripts/build.sh` runs the release build with the pinned toolchain, checks
versions, runs the .NET tests and produces the plugin output. It is the same
entry point used by CI.

### Build and test commands

```bash
# Unified build (release build, version checks, tests)
./scripts/build.sh

# .NET build and tests
dotnet build Jellyfin.Plugin.Jellyflix.slnx -c Release
dotnet test tests/Jellyfin.Plugin.Jellyflix.Tests -c Release

# JavaScript checks and tests (npm ci installs the pinned dev tooling)
npm ci
node --check src/Jellyfin.Plugin.Jellyflix/Web/jellyflix.js
npm run test:web         # node --test tests/js/*.test.mjs
npm run lint
npm test                 # JS unit tests + manifest tests

# Manifest script tests alone (Python)
python3 -m unittest discover -s tests -p "test_*.py" -v

# Visual tests (Docker + Playwright, compares screenshots with tests/visual/baseline)
cd tests/visual
npm ci
npm test
```

Visual test setup, baselines, updating screenshots and troubleshooting are
documented in [tests/visual/README.md](tests/visual/README.md).

Builds should be **deterministic**: do not embed timestamps, absolute paths or
machine-specific data in the assembly, manifest or ZIP. Keep `package-lock.json`
and `global.json` committed when they change.

## Release and branch policy

Jellyflix uses a small, predictable release process:

- **`dev` is the daily integration branch.** Feature and fix PRs branch from
  `dev` and target `dev`. Keep `dev` buildable and green.
- **PRs reach `main` only through review.** Stable releases are promoted from
  `dev` to `main` via a release PR; nobody pushes directly to `main` and there
  are no direct, unreviewed stable releases.
- **Release cadence:** stable releases are published roughly **weekly or
  biweekly**, depending on what is ready. Pushes to `dev` also publish a rolling
  dev pre-release under the fixed tag `dev-latest` (`jellyflix-dev.zip` +
  `build-info.json`) for the in-plugin `dev` updater channel; it never
  overwrites or replaces stable entries in the stable `manifest` branch. There
  is no separate beta tag format or beta manifest: release tags are strictly
  `vX.Y.Z.W`.
- **Out-of-band releases** are reserved for blockers (a broken update or startup)
  and security fixes.
- **Never move or delete a published tag** or rewrite published manifest history.
  If a release is wrong, publish a new version on top of it. Release tags must
  point to commits reachable from `main`, and publishing runs in the `release`
  GitHub environment (optional required-reviewer protection configured in
  repository settings).
- **Never bump the version in a feature or fix PR.** Version bumps belong in the
  release prep PR (and must stay in sync between `build.yaml` and the `.csproj`,
  as CI checks). Release tags use the format `vX.Y.Z.W` (for example
  `v1.3.2.5`).
- **No experimental defaults.** New or experimental features must default to off
  behind an explicit setting/flag until they are considered stable. Do not
  silently change existing defaults without documenting the change and its
  privacy impact.
- **Document version policy in `CHANGELOG.md` and release notes**: version,
  date, Added / Changed / Fixed / Security / Removed, migration notes, minimum
  Jellyfin version (`targetAbi`) and any new opt-in behaviour.

A release PR should update versions, `CHANGELOG.md`, the manifest metadata and
any docs, pass CI and Visual, and be tagged with `vX.Y.Z.W`. The release workflow
builds and packages the ZIP (`Jellyfin.Plugin.Jellyflix.dll`, `LICENSE`,
`THIRD_PARTY_NOTICES.txt`, `Inter-LICENSE.txt`), publishes the GitHub release and
updates `manifest.json` on the `manifest` branch.

## Coding conventions

### Jellyfin compatibility

- Target **Jellyfin 12.4+** (see `targetAbi` in `build.yaml`: currently
  `12.4.0.0`). The plugin compiles against Jellyfin 12.4 packages and the
  visual suite runs against Jellyfin 12.4; `scripts/verify_versions.py` checks
  that `targetAbi` matches the NuGet package versions. Do not claim support for
  Jellyfin 12.0-12.3 or 10.11 and older.
- Preserve DOM compatibility across Jellyfin **Modern**, **Legacy** and **TV**
  (`html.layout-tv`) layouts. The TV layout and Tizen `tv.css` build must keep
  working when the script is not injected.
- **Never patch Jellyfin's code or files on disk.** The skin is injected into the
  served `index.html` response and adds classes/elements at runtime.
- **Guard every DOM change**: check for elements and APIs before using them, keep
  observers narrow, and degrade gracefully to the stock Jellyfin look instead of
  breaking a page when Jellyfin changes. Remove listeners and timers when nodes
  go away.
- Keep the server endpoints anonymous only when needed (`Config`, `tv.css`,
  `BrandLogo`, `TvLogo`, `LoginBackdrops`); anything user-specific must require
  authentication and scope data to the current user.

### Tests and visual baselines

- Add or update **.NET tests** for server logic (configuration, endpoints,
  avatar guard, audio selection, manifest helpers).
- Add or update **JS tests** (`npm run test:web`, i.e. `node --test tests/js/*.test.mjs`) for pure helpers, settings logic and regressions.
- Visual changes need **screenshots and visual baselines**. Run the visual tests
  and include updates in the PR when the change is intentional; see
  [tests/visual/README.md](tests/visual/README.md).
- Do not put screenshots or binary test artifacts in unrelated folders.

### Internationalization (i18n)

- Use **Jellyfin's `globalize` API** for generic labels that Jellyfin already
  translates (Home, Movies, TV Shows, Settings, etc.).
- Use Jellyflix's **own dictionaries** for Netflix-specific strings and new UI
  labels. Keep `en`, `fr`, `de` and `es` in sync; fall back to English rather
  than leaving a blank label. Never hardcode user-visible English in templates or
  JS.
- Keep the wording natural in each language (for example French distinguishes
  VFQ and VFF).

### Accessibility

- Keep controls reachable and operable by keyboard and remote (focusable,
  visible focus ring, logical order, Enter/OK and Back/Escape behaviour).
- Use semantic elements/ARIA for new controls and dialogs; make sure the
  redesigned lists and dialogs expose labels to screen readers.
- Honor `prefers-reduced-motion`: skip transitions, auto-advance, autoplaying
  trailers and parallax-like motion; offer manual pause/play where needed.
- Keep text readable on dark backgrounds and at TV distance; do not remove the
  stock captions or keyboard shortcuts.

### Security, privacy and data

- **No secrets or config leaks.** Never return API keys (including the TMDb API
  key), tokens, file paths or other sensitive values from anonymous endpoints or
  include them in logs. Review `/Jellyflix/Config` whenever you add a setting.
- Never write user input with `innerHTML`; use `textContent`/safe DOM builders.
  Validate URLs (http/https only where appropriate).
- New external requests (iframes, fetch, images) must be **opt-in** and documented
  in the Privacy section of both READMEs and `THIRD_PARTY_NOTICES.txt`. Trailers
  stay off by default.
- Per-user data belongs in `DataPath/jellyflix/` (currently
  `DataPath/jellyflix/users.json` for preferences). **Migrate** existing files
  from older locations (for example `DataFolderPath/users.json`) atomically on
  startup, keep the old format readable, and never share or leak user caches
  across accounts.
- Keep the brand-logo proxy restricted to the single configured URL (no open
  proxy), validate content type and size, and keep avatar refusal enforced
  server-side.

### Other plugins

Jellyflix must coexist with plugins that also touch the web client, especially
**Custom Tabs**, **Jellyfin Enhanced** (Seerr), **File Transformation** and
**GetAvatar**. Prefer feature detection and avoid fighting over the same nodes;
test with those plugins enabled when your change touches navigation, home rows,
details or the login page.

## Screenshots in the README

The README (English and French) screenshots live in `assets/` (as compressed
WebP files generated from the full-size PNGs next to them) and are **not
hand-edited mockups**. They are regenerated from the visual test setup/tooling
(see [tests/visual/README.md](tests/visual/README.md)) when the UI changes, then
converted to WebP where possible. README screenshots can lag behind a release;
if a screenshot is stale, refresh it with the visual tooling in a dedicated PR
instead of editing or faking one. Do not update README image links to files that
do not exist.

## Reporting bugs and requesting features

Use the GitHub issue templates:

- **Bug report**: `.github/ISSUE_TEMPLATE/bug_report.yml`
- **Feature request**: `.github/ISSUE_TEMPLATE/feature_request.yml`
- **Security issue**: use [GitHub Security Advisories](https://github.com/Sloodmx/jellyfin-plugin-jellyflix/security/advisories/new) (see [SECURITY.md](SECURITY.md)), never a public issue.

A bug report must include:

- **Exact Jellyfin server version** (for example `12.4.0`), and the exact
  **Jellyflix version**.
- **Web client version/commit** (from Jellyfin's About page, the app build, or
  the URL/bundle hash if visible).
- **Layout**: Modern, Legacy (desktop or mobile), or TV (`layout-tv`).
- **Device and app**: browser name/version, Jellyfin Android, Jellyfin iOS,
  Jellyfin Media Player, LG webOS, Samsung Tizen, etc.
- **Other plugins active** and their versions, especially Custom Tabs, Jellyfin
  Enhanced, File Transformation and GetAvatar.
- **Steps to reproduce**, expected result and actual result. Screenshots or a
  short recording help a lot.
- **Whether `Play trailers in the billboard` (HeroTrailers) is enabled**.
- **Relevant logs** (server log or browser console) with **all secrets removed**:
  never paste Jellyfin API tokens, passwords, TMDb API keys, cookie headers or
  private hostnames. Redact them first.

Feature requests should describe the problem, the proposed behaviour, which
clients/layouts it applies to (web browsers, phone, TV layout, Tizen CSS),
whether it can work without the injected script, and mockups or examples if
available. Requests that require drawing a native app UI are out of scope:
Jellyflix only restyles the web client served by Jellyfin.

## Pull requests

Follow the pull request template checklist. In short:

- Branch from `dev`, target `dev`; keep each PR focused.
- Explain the change, link related issues, include screenshots for UI changes.
- Run the tests, JS checks and visual tests (or explain why not applicable).
- Do not bump versions in feature/fix PRs.
- Confirm Modern/Legacy/TV and multi-plugin compatibility.
- Update README/README.fr (and `CHANGELOG.md` for user-facing changes).
- No secrets, no debug logging left on, no unrelated formatting churn.

Thanks for contributing!
