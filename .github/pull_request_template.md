## Summary

<!-- What does this PR change and why? -->

## Related issues

<!-- Fixes #... / Refers to ... -->

## Type of change

- [ ] Bug fix
- [ ] New feature
- [ ] UI / visual change
- [ ] Documentation
- [ ] Tooling / build / tests
- [ ] Release prep (version bump, CHANGELOG, manifest metadata)

## How I tested it

<!-- Commands run, browsers/apps/devices used, layouts tested. -->

## Checklist

- [ ] I read [CONTRIBUTING.md](../CONTRIBUTING.md) and my branch targets `dev` (or this is a release PR targeting `main`).
- [ ] `./scripts/build.sh` passes (or `dotnet build` / `dotnet test` pass) and I added or updated .NET tests where needed.
- [ ] JS checks pass (`node --check` and `node --test`) and I added/updated JS tests where needed.
- [ ] Manifest/Python tests pass if I touched manifest scripts or release metadata.
- [ ] Visual tests were run (`npm test` in `tests/visual`); baselines are updated if the change is intentionally visible, or I explained why no visual change is expected.
- [ ] No version bump in `build.yaml` / `.csproj` in this feature or fix PR (version bumps belong in release prep only).
- [ ] Tested in Jellyfin 12.4 with the layouts this change affects: Modern, Legacy and/or TV (`layout-tv`), including the Tizen `tv.css` build if relevant.
- [ ] Tested with other plugins where relevant (Custom Tabs, Jellyfin Enhanced/Seerr, File Transformation, GetAvatar); DOM changes are guarded and degrade gracefully.
- [ ] No Jellyfin core files are patched; the skin is injected through the existing middleware.
- [ ] i18n considered: generic labels use Jellyfin `globalize`, Netflix-specific strings are in the plugin dictionaries (en/fr/de/es).
- [ ] Accessibility and reduced motion considered (keyboard/remote focus, ARIA, no forced motion or autoplay).
- [ ] Privacy/security reviewed: no secrets or TMDb key in public endpoints/logs, no unsanitized HTML, new external requests are opt-in and documented.
- [ ] Docs updated if needed: `README.md`, `README.fr.md`, `THIRD_PARTY_NOTICES.txt`, settings help on the config page, and `CHANGELOG.md` for user-facing changes.
- [ ] Screenshots attached for visual changes (not fake or hand-edited mockups; README screenshots are regenerated with the visual tooling).

## Screenshots / notes

<!-- Before/after screenshots, breaking changes, migration notes, follow-ups. -->
