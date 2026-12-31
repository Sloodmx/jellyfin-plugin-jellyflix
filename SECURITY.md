# Security Policy

Jellyflix is a server plugin for Jellyfin that injects a stylesheet and script into
the Jellyfin web client, serves a few `/Jellyflix/*` endpoints, and optionally
proxies a configured brand logo and changes the default audio track. We take the
security of the plugin and of the servers running it seriously.

## Supported versions

- **Latest stable release** published from `main` / the `manifest` branch is
  supported with security fixes.
- Security fixes target the **Jellyfin 12.x** line matching the release's
  `targetAbi` in [`build.yaml`](build.yaml) (currently Jellyfin 12.4+,
  `targetAbi 12.4.0.0`; the plugin is compiled against Jellyfin 12.4 packages
  and the visual suite runs on Jellyfin 12.4, .NET 10).
- Older Jellyflix releases and Jellyfin versions below the current `targetAbi`
  are **not** supported. Please reproduce the issue on the latest release before
  reporting it; if you cannot upgrade, tell us in the report.

## Reporting a vulnerability

**Please do not open a public GitHub issue, discussion or pull request for a
security vulnerability.** Public reports can put other servers at risk before a
fix is available.

Report privately through GitHub Security Advisories:

**https://github.com/Sloodmx/jellyfin-plugin-jellyflix/security/advisories/new**

This opens a private advisory visible only to you and the maintainer. If the
button is unavailable in your region or account, open a minimal public issue
asking for a private security contact **without any vulnerability details**,
and we will invite you to a private advisory.

Please do not send secrets (passwords, Jellyfin API tokens, TMDb API keys, private
server addresses, user lists) in your report. Redact logs and screenshots.

### What to include

A useful report contains:

- **Summary** of the vulnerability and the affected component.
- **Affected version**: exact Jellyflix version (from Dashboard > Plugins or the
  release tag) and, if you tested from source, the commit hash.
- **Environment**: Jellyfin server version, web client version/commit, layout
  (Modern, Legacy, TV / `layout-tv`), browser or client app and version, and any
  other installed plugins (Custom Tabs, Jellyfin Enhanced, File Transformation,
  GetAvatar, ...).
- **Reproduction**: step-by-step instructions, a proof of concept, or the exact
  HTTP requests (with tokens replaced by placeholders).
- **Impact**: what an attacker gains, which user role or network position is
  required, and whether authentication or administrator access is needed.
- **Evidence**: sanitized logs, screenshots, or a short screen recording.
- **Disclosure preference**: whether and how you would like to be credited.

## Scope

In scope (Jellyflix's own code and behaviour):

- **Server endpoints** under `/Jellyflix/*` (`Config`, `BrandLogo`, `TvLogo`,
  `LoginBackdrops`, `Top10`, `Me`, TV CSS, static assets, font) - authorization
  bypass, permission or data leaks, injection, caching of another user's data.
- **Logo proxies** (`/Jellyflix/BrandLogo`, `/Jellyflix/TvLogo`) - SSRF beyond
  the administrator-configured URLs, redirect or content-type/size bypass, unexpected
  request forgery, or leaking data from internal networks.
- **Avatar guard** - bypass of the "Hide the profile picture change button"
  guard (non-administrator uploads or deletes of profile images) when enabled.
- **Audio version proxy / default audio handling** - spoofing another user's
  preference, changing tracks for the wrong user or stream, or leaking
  preferences across users.
- **Configuration handling** - exposure of the TMDb API key or other secrets in
  `/Jellyflix/Config`, responses, logs, or error messages; settings that allow
  privilege escalation or cross-user changes; injection through administrator
  fields when it crosses a trust boundary (for example into a non-admin session).
- **Web client injection (XSS / DOM injection)** - script or HTML injection via
  plugin settings, item metadata, titles, tags, URLs or API responses in the
  injected script/CSS on the Jellyfin web client.
- **Permission leaks** - unauthenticated access to library metadata, posters,
  titles, or ratings beyond the opt-in poster wall (ratings above 13 must be
  skipped); signed-in users seeing items their Jellyfin permissions forbid;
  Top 10 or poster-wall endpoints disclosing restricted items.
- **Privacy regressions** - data sent to third parties without the documented
  opt-in (for example trailers enabled by default), per-user caches leaking
  between accounts, or preferences stored/read in a shared location.
- **Release and build integrity** - manifest, update, or packaging issues that
  could deliver a tampered plugin (for build/CI issues without a runtime security
  impact, a normal issue is fine if no secret is exposed).

Out of scope:

- **Jellyfin core or Jellyfin web vulnerabilities** - report those to the
  Jellyfin project following its security policy
  (https://github.com/jellyfin/jellyfin/security/policy).
- **Third-party services** such as TMDb or YouTube/Google - report issues in
  their API, embed or privacy practices to those providers. You can still tell us
  if Jellyflix's own handling of those services violates the documented privacy
  behaviour.
- **Other plugins** (Custom Tabs, Jellyfin Enhanced, File Transformation,
  GetAvatar, ...) - report to their maintainers.
- **Missing hardening or best-practice suggestions** with no demonstrable
  security impact (open a normal issue or feature request instead).
- **Attacks that require an administrator to configure a malicious value** and
  only affect that administrator's own server, unless the value escapes the
  administrator's trust boundary (for example reaches non-admin users or the
  public sign-in page).
- **Social engineering, physical access, stolen credentials, or vulnerabilities
  in a user's browser extensions or operating system.**
- **Automated scanner output without a concrete, reproducible finding.**

## What to expect

- We aim to **acknowledge** new reports within **3-5 business days**.
- We will **triage** the report, ask for clarification if needed, and tell you
  whether we consider it in scope and its likely severity.
- **Fixes** are prepared privately and released as soon as practical depending
  on severity and complexity. Security fixes may be released out of band.
- **Coordinated disclosure**: we will agree on a disclosure date with you,
  publish a GitHub Security Advisory and a release note once a fixed version is
  available, and credit you by name or handle unless you prefer to stay
  anonymous.
- Please give us a reasonable opportunity to release a fix before public
  disclosure. If a vulnerability is being actively exploited, tell us in the
  advisory so we can prioritize accordingly.

## Good faith

We welcome security research on your own server and test instances. We will not
pursue action against researchers who act in good faith, avoid privacy
violations, avoid service disruption, and follow this policy. Do not access
other people's servers or data.

Thank you for helping keep Jellyflix and its users safe.
