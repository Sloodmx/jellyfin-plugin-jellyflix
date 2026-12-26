// Entry for the official Jellyfin website plugin repository list.
//
// Target repository: https://github.com/jellyfin/jellyfin.org
// Target file:       src/data/pluginRepositories.ts
// Target array:      ThirdPartyRepositories
//
// Do NOT open this PR until BOTH of these are true:
//   1. The published `manifest` branch of jellyfin-plugin-jellyflix has working
//      `imageUrl` and per-version `changelog` fields for Jellyflix (the Jellyfin
//      website and clients read them; a missing/empty image or "See ..." changelog
//      placeholder is not acceptable for the official listing).
//   2. The repository info is stable and the manifest URL below returns valid
//      JSON with at least one release whose `targetAbi` matches current Jellyfin.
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
