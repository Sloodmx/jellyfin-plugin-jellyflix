# Jellyflix launch and community promotion plan

This document is an **action plan**, not an announcement. Nothing here has been
posted yet. Work through the prerequisites first, then use the channel checklists
and draft texts below. Keep every claim accurate (no fake screenshots, no
promises about native apps, no "Netflix official" wording).

## 1. Release cadence and channels

- **Stable (`main` + stable `manifest` branch):** promoted from `dev` by a
  reviewed release PR, roughly **weekly or biweekly** depending on what is ready.
  Tags use the strict format `vX.Y.Z.W` (for example `v1.3.2.5`) and must point
  to a commit reachable from `main` (the release workflow checks this). The
  publish job runs in the `release` GitHub environment, which can require
  maintainer approval in repository settings.
- **Dev channel (rolling pre-release):** every push to `dev` publishes a rolling
  pre-release under the fixed tag `dev-latest` with `jellyflix-dev.zip` and
  `build-info.json`; users opt in with the plugin's `UpdateChannel=dev` setting
  (the in-plugin updater never updates automatically). There is no separate beta
  manifest, no `-beta.N` tag format and no beta repository URL; stable manifest
  entries are never replaced by dev builds.
- **Out-of-band releases:** only for blockers (broken update/startup) and security
  fixes. Never move or delete a published tag or rewrite manifest history;
  publish a new version instead.
- **Version policy:** document the version, date, changes and migration notes in
  `CHANGELOG.md` and release notes. Experimental features ship off by default
  behind an explicit setting until they are stable.
- **Target:** current `targetAbi` in `build.yaml` is `12.4.0.0` (Jellyfin 12.4,
  .NET 10), matching the Jellyfin.Controller/Jellyfin.Model 12.4.0 NuGet packages
  (enforced by `scripts/verify_versions.py`). Announce support only for
  **Jellyfin 12.4.0+ (see build.yaml)**, not 12.0-12.3; older releases that
  declared 12.0 remain historical.

More detail: [CONTRIBUTING.md](../CONTRIBUTING.md#release-and-branch-policy).

## 2. Prerequisites (all must be done before posting)

- [ ] Audit fixes merged: docs, privacy disclosures, settings, tests and visual
      baselines, `scripts/build.sh`, `global.json`.
- [ ] CI and Visual workflows **green** on `main` (and `dev`).
- [ ] A stable release is published with a ZIP containing
      `Jellyfin.Plugin.Jellyflix.dll`, `LICENSE`, `THIRD_PARTY_NOTICES.txt` and
      `Inter-LICENSE.txt`.
- [ ] `manifest` branch updated with working per-version **`changelog`** for
      the current release (the release workflow extracts the real section from
      `CHANGELOG.md`; no `"See release"` placeholder is generated or required)
      and **`imageUrl`** pointing to `assets/icon.png` (or the raw GitHub URL of
      `assets/icon.png`). The published manifest history is frozen/immutable:
      older legacy entries with old placeholders are handled separately and are
      not rewritten as part of a release; do not force-push or rewrite the
      branch. Verify by loading the manifest URL and installing from a clean
      Jellyfin 12.4 test server.
- [ ] README.md and README.fr.md are current, screenshots in `assets/` are
      regenerated with the visual test tooling (no stale or fake images), and the
      privacy section reflects the shipped defaults
      (`HeroTrailers` off by default, no tracking).
- [ ] TV instructions say **Samsung Tizen only** needs
      `@import url("https://your-server/Jellyflix/tv.css");`; LG webOS loads the
      web client from the server and gets the script automatically.
- [ ] GitHub repo metadata is filled in: description, website (repo README),
      topics (`jellyfin`, `jellyfin-plugin`, `jellyfin-theme`, `netflix`, `skin`),
      issue templates enabled, discussions enabled if used by the templates.
- [ ] **20-30 second demo video (MP4, 1080p) and an animated GIF** exist and are
      hosted (for example in a GitHub release asset or a docs/media folder).
      Record with a real Jellyfin library and no copyrighted logos/branding that
      you do not own; blur or use public-domain test media if needed.
      Suggested shots (20-30 s, fast cuts, no audio needed or light royalty-free
      music):
        1. 0-5 s: home page, billboard and rows, one row glide.
        2. 5-10 s: hover preview opening with Play / My List / watched buttons.
        3. 10-15 s: details page with logo, quality chips, episode list, spoiler blur.
        4. 15-20 s: player pause screen and quality menu.
        5. 20-25 s: phone layout and, if available, TV layout or LG webOS.
        6. 25-30 s: sign-in page + end card: "Jellyflix - free, open source
           (GPLv3), Jellyfin 12.4+, install from ...".
      **Status: follow-up task - video/GIF not yet recorded in this repo.**
- [ ] Optional short post images: `assets/screens/home.webp`, `assets/screens/details.webp`,
      `assets/screens/preview.webp`, `assets/screens/top10.webp`, `assets/screens/phone.webp`.
- [ ] A maintainer is available to answer comments for 48 hours after each post.
- [ ] Stable release notes and a short "What's new in this release" summary are
      ready to paste.

## 3. Channel plan and exact steps

Do the official/community listings first (they give a canonical install link),
then social posts. Space posts over 1-2 weeks; do not post the same message to
every community on the same day.

### 3.1 Jellyfin official forum (Plugins / Themes)

1. Create or log in to a forum account at https://forum.jellyfin.org/.
2. Open the **Plugins/Themes** area (check the current category name and rules;
   third-party plugin announcements usually go in the community/third-party
   plugins or themes subsection, not the core bug tracker).
3. Read the pinned posting rules and plugin announcement format, if any.
4. Create a new topic titled `[Plugin] Jellyflix - streaming-style skin for the Jellyfin web client (Jellyfin 12.4+)`.
5. Use the English draft in section 4, add the demo GIF/video, 3-5 screenshots
   and the repository install URL. Mention that the plugin is GPLv3, not
   affiliated with Netflix or Jellyfin, and that trailers are off by default.
6. Subscribe to the topic and answer replies with logs/version requests.

### 3.2 r/jellyfin

1. Check the subreddit rules and pinned posts (self-promotion and open-source
   project rules change; ask moderators first if unsure).
2. Prefer a **text post with images/GIF** or a link post to the GitHub release,
   with a title such as:
   `Jellyflix - open-source streaming-style skin for Jellyfin 12.4 (server plugin, no client install)`
3. Set the correct flair (for example "Plugin" / "Theme" if available).
4. Post body: short pitch (section 4), include the demo GIF and 3 screenshots
   inline, install code block, and disclosures (GPLv3, not affiliated with
   Netflix/Jellyfin, TMDb attribution sentence, trailers opt-in and privacy note).
5. Add the first comment with install instructions and known limitations
   (Samsung Tizen needs TV CSS; native apps not restyled; Jellyfin 12.4+).
6. Reply to questions; do not repost more than once per major release, and do
   not use alt accounts to upvote.

### 3.3 French-speaking Jellyfin and homelab communities

Audience: francophone users, with emphasis on **VFQ vs VFF** audio selection
(Quebec French vs France French), French UI and documentation (`README.fr.md`).

1. Identify the current French-language Jellyfin communities (French Jellyfin
   Discord servers, French Jellyfin/forum threads, Quebec and France homelab
   Discord/Facebook/Matrix groups, r/selfhosted French threads). Verify each
   community's self-promotion rules and ask a moderator before posting in
   Discord servers.
2. Prepare a French post from the section 4 FR draft and the French screenshots
   (`README.fr.md` links).
3. In Discord: post once in the appropriate `#plugins` / `#showcase` /
   `#partage-de-projets` channel, with the GIF, repo link and a short note about
   VFQ/VFF. Do not DM users or cross-post in multiple channels of the same server.
4. In forums/Reddit: title example
   `Jellyflix - une interface façon streaming pour Jellyfin 12.4 (plugin serveur, VFQ/VFF)`.
5. Highlight the French-specific features accurately: VFQ/VFF/VO selection per
   user and server default, VFQ/VFF/VFI track labels when the files provide
   them, French UI (`Ma liste`, etc.). Do not claim it detects dubs that are not
   tagged in the media files.
6. Remind users that `HeroTrailers` is off by default and can be enabled in
   Dashboard > Plugins > Jellyflix > Home.

### 3.4 awesome-jellyfin theme listing

Only after **9 January 2027** (4 weeks after repository creation on
12 December 2026) and when CI/Visual are green on the default branch:

1. Follow [docs/awesome-jellyfin/jellyflix.yaml](awesome-jellyfin/jellyflix.yaml):
   copy it to `assets/themes/themes.d/jellyflix.yaml` in
   `https://github.com/awesome-jellyfin/awesome-jellyfin`.
2. Check the schema again (`assets/themes/schema.json`) and validate the YAML.
3. Open a PR with Conventional Commit title **`feat: add Jellyflix theme`**.
   Never edit `THEMES.md` directly.
4. Answer review comments; once merged, link the awesome-jellyfin page from the
   README optionally.

### 3.5 Official Jellyfin website plugin repository list

Only after the current release's manifest `imageUrl` and per-version `changelog`
are verified on a clean Jellyfin 12.4 server (older frozen manifest entries are
handled separately, not by rewriting history):

1. Follow
   [docs/jellyfin-org-pluginRepositories-entry.ts](jellyfin-org-pluginRepositories-entry.ts).
2. Add the entry to `ThirdPartyRepositories` in
   `jellyfin/jellyfin.org` `src/data/pluginRepositories.ts`, run the site build
   and open a PR.
3. Wait for review; do not ask maintainers in unrelated issues or Discord DMs.

### 3.6 Dev channel and follow-ups

- The dev channel is the existing rolling `dev-latest` GitHub pre-release built
  from the `dev` branch (not a beta manifest or beta tags). Mention it as an
  opt-in for testers who choose `dev` in the plugin update settings and explain
  how to switch back to `latest`/stable; do not present it as a separate beta
  repository URL.
- For each weekly/biweekly stable release: update the forum topic title/reply,
  add a short r/jellyfin comment only for notable releases, and update the
  changelog. Avoid a new Reddit post for every patch release.
- Security fixes: publish a GitHub Security Advisory and a release note; do not
  disclose details before a fixed version is available.
- Track questions/feature requests from the launch in GitHub issues (ask users to
  use the bug report template and include Jellyfin/web client version, layout,
  device/app, plugins, HeroTrailers state and redacted logs).

## 4. Draft post texts

### 4.1 English (forum / Reddit)

**Title:** Jellyflix - open-source streaming-style skin for the Jellyfin web client (Jellyfin 12.4)

**Body:**

> Hi everyone,
>
> I maintain **Jellyflix**, a free and open-source (GPLv3) server plugin that
> restyles the Jellyfin web client like a modern streaming service. Install the
> plugin once on your server and the browsers and apps that load your server's
> web client (desktop/phone browsers, Jellyfin for Android/iOS, Jellyfin Media
> Player, LG webOS) get the new look. Nothing to install on those clients. Fully
> native apps (Android TV, Google TV, Swiftfin, Roku) are not changed because
> they draw their own UI.
>
> What it does:
> - Top navigation, billboard with optional muted trailer, 16:9 rows with hover
>   previews and Netflix-style row paging.
> - Top 10 from this week's TMDb trends in your library (optional TMDb API key),
>   seasonal and hand-picked rows, My List (= Jellyfin Favorites, synced with the
>   native apps).
> - Redesigned details page (title logo, quality chips, version/source selector,
>   episode list with spoiler blur), player skin with pause screen, chapters and
>   a corrected quality menu, sign-in page with optional poster wall.
> - Per-user French audio version (VFQ / VFF / original) applied server-side so
>   every device follows it.
> - Custom Tabs and Jellyfin Enhanced (Seerr) integration.
> - Samsung Tizen app gets a CSS-only build via Jellyfin's Custom CSS; the LG
>   webOS app loads the web client from the server and gets the full skin
>   automatically.
>
> Requirements: **Jellyfin 12.4.0+ (see `targetAbi` in build.yaml)**, .NET 10
> bundled with Jellyfin. Works in Jellyfin's Modern, Legacy and TV layouts.
>
> Install: add the repository
> `https://raw.githubusercontent.com/Sloodmx/jellyfin-plugin-jellyflix/manifest/manifest.json`
> in Dashboard > Plugins > Repositories, install **Jellyflix** from the catalog,
> restart Jellyfin and reload the page. Details, screenshots and the manual ZIP:
> https://github.com/Sloodmx/jellyfin-plugin-jellyflix
>
> Privacy: no analytics or tracking. The billboard's YouTube trailers
> (`youtube-nocookie.com`) are **off by default** because enabling them sends
> the visitor's IP and your server's domain to YouTube. The poster wall is
> opt-in and shown only on the sign-in page. Top 10 uses the TMDb API from your
> server with an admin API key.
>
> This product uses the TMDb API but is not endorsed or certified by TMDb.
>
> Feedback and bugs: please use the GitHub issue templates and include your
> Jellyfin version, web client version, layout, device/app, other plugins, and
> whether billboard trailers are enabled. Security issues: use GitHub Security
> Advisories.
>
> Jellyflix is not affiliated with Netflix, Inc. or the Jellyfin project.

### 4.2 French (Discord / forums / Reddit)

**Titre :** Jellyflix - une interface façon streaming pour Jellyfin 12.4 (plugin serveur, VFQ/VFF)

**Texte :**

> Bonjour à tous,
>
> Je maintiens **Jellyflix**, un plugin serveur gratuit et open source (GPLv3)
> qui habille le client web de Jellyfin comme un service de streaming moderne.
> On l'installe une fois sur le serveur : les navigateurs et les applications qui
> chargent le client web du serveur (navigateurs ordinateur/téléphone, Jellyfin
> pour Android/iOS, Jellyfin Media Player, application LG webOS) prennent le
> nouveau look, sans rien installer côté client. Les applications entièrement
> natives (Android TV, Google TV, Swiftfin, Roku) ne changent pas : elles
> dessinent leur propre interface.
>
> Au programme :
> - Barre de navigation en haut, bandeau (billboard) avec bande-annonce muette
>   en option, rangées 16:9 avec aperçu au survol et défilement façon Netflix.
> - Top 10 basé sur les tendances TMDb de la semaine présentes dans votre
>   bibliothèque (clé API TMDb optionnelle), rangée saisonnière, sélection
>   manuelle, Ma liste (= Favoris Jellyfin, synchronisée avec les applis
>   natives).
> - Page de détails retravaillée (logo du titre, badges qualité, choix de
>   version/source, liste d'épisodes avec flou anti-spoiler), skin du lecteur
>   avec écran de pause, chapitres et menu qualité corrigé, page de connexion
>   avec mur d'affiches en option.
> - Version audio française par utilisateur (**VFQ, VFF ou version originale**)
>   appliquée par le serveur : tous les appareils suivent, y compris les applis
>   TV. Les pistes French (VFQ)/(VFF)/(VFI) sont étiquetées quand les fichiers
>   le permettent.
> - Compatibilité Custom Tabs et Jellyfin Enhanced (Seerr).
> - Application Samsung Tizen : build CSS uniquement via le CSS personnalisé de
>   Jellyfin. L'application LG webOS charge le client web du serveur et profite
>   donc du skin complet automatiquement.
>
> Prérequis : **Jellyfin 12.4.0+ (voir `targetAbi` dans build.yaml)**. Fonctionne
> avec les mises en page Modern, Legacy et TV.
>
> Installation : ajoutez le dépôt
> `https://raw.githubusercontent.com/Sloodmx/jellyfin-plugin-jellyflix/manifest/manifest.json`
> dans Tableau de bord > Plugins > Dépôts, installez **Jellyflix** depuis le
> catalogue, redémarrez Jellyfin puis rechargez la page. Captures, détails et ZIP
> manuel : https://github.com/Sloodmx/jellyfin-plugin-jellyflix (README.fr.md).
>
> Vie privée : aucun suivi ni statistiques. Les bandes-annonces YouTube
> (`youtube-nocookie.com`) du bandeau sont **désactivées par défaut**, car les
> activer transmet l'IP du visiteur et le domaine de votre serveur à YouTube. Le
> mur d'affiches est optionnel et n'apparaît que sur la page de connexion. Le
> Top 10 interroge l'API TMDb depuis votre serveur avec une clé fournie par
> l'administrateur.
>
> This product uses the TMDb API but is not endorsed or certified by TMDb.
>
> Pour les bugs : utilisez les modèles d'issue GitHub en indiquant la version de
> Jellyfin, la version du client web, la mise en page, l'appareil/l'application,
> les autres plugins actifs et si les bandes-annonces du bandeau sont activées.
> Pour les failles : GitHub Security Advisories uniquement.
>
> Jellyflix n'est affilié ni à Netflix, Inc. ni au projet Jellyfin.

## 5. Post-launch follow-up

- [ ] Pin a comment or edit the forum topic with the current stable version and
      install URL after each release.
- [ ] Keep the demo GIF current when the UI changes noticeably.
- [ ] Watch issue quality: ask for missing environment details (template fields)
      before debugging.
- [ ] Review launch feedback and open GitHub issues for actionable requests;
      mark experimental ideas as opt-in and off by default.
