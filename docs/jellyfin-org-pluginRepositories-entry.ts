// Entry for the official Jellyfin website plugin repository list.
//
// Target repository: https://github.com/jellyfin/jellyfin.org
// Target file:       src/data/pluginRepositories.ts
// Target array:      ThirdPartyRepositories
//
// Do NOT open this PR until BOTH of these are true:
//   1. The published `manifest` branch of jellyfin-plugin-jellyflix has working
//      `imageUrl` and a per-version `changelog` for the current release (the
//      release workflow writes real notes extracted from CHANGELOG.md; a
//      missing/empty image or a "See release" placeholder is not acceptable for
//      the official listing). Older frozen manifest entries are handled
//      separately and are not a reason to rewrite the published history.
//   2. The repository info is stable and the manifest URL below returns valid
//      JSON with at least one current release whose `targetAbi` (`12.4.0.0`)
//      matches current Jellyfin 12.4.
//
// How to submit:
//   1. Fork jellyfin/jellyfin.org.
//   2. Add the entry below to `ThirdPartyRepositories` in
//      `src/data/pluginRepositories.ts`, keeping the file's alphabetical order
//      and trailing-comma style (currently sorted by repository id).
//   3. Run the site's checks/build locally (`npm install`, `npm run build` or the
//      documented lint/typecheck script in that repository).
//   4. Open a PR titled e.g. `Add Jellyflix plugin repository` with a short
//      description and a link to the manifest URL; mention that the repository
//      already serves `manifest/manifest.json` with `imageUrl` (assets/icon.png)
//      and real changelogs.
//
// Exact entry to add:
//
//   {
//     id: 'gh:Sloodmx/jellyfin-plugin-jellyflix',
//     name: 'Jellyflix',
//     url: 'https://raw.githubusercontent.com/Sloodmx/jellyfin-plugin-jellyflix/manifest/manifest.json',
//     includes: {
//       Jellyflix: 'https://github.com/Sloodmx/jellyfin-plugin-jellyflix'
//     }
//   },
//
// (Keep the same shape as the surrounding entries; `includes` maps the plugin
// name shown in the manifest to its source repository.)

export const jellyflixPluginRepository = {
  id: 'gh:Sloodmx/jellyfin-plugin-jellyflix',
  name: 'Jellyflix',
  url: 'https://raw.githubusercontent.com/Sloodmx/jellyfin-plugin-jellyflix/manifest/manifest.json',
  includes: {
    Jellyflix: 'https://github.com/Sloodmx/jellyfin-plugin-jellyflix',
  },
};
