# README screenshot demo library

This directory holds the curated real-film/series metadata and optimized
poster/backdrop artwork used **only** to regenerate the README screenshots
(`assets/screens/*.webp`). It is not part of the Jellyflix plugin, is not
bundled in the plugin distribution, and is not used by the default
deterministic visual regression fixture (the colored rectangles/test-clip
fixture in `setup.sh`).

- `manifest.json` maps the 20 movie fixture slots (`movies.txt` order) to real
  films and the 3 series slots to real TV shows: title, year, genre, plot,
  rating, TMDb id/source URL, poster and backdrop paths. The first movie slot
  (multi-version fixture) is *The Shawshank Redemption*; the player slot is
  *Interstellar*.
- `posters/*.jpg` are 400x600 optimized JPEGs (under 80 KB each).
- `backdrops/*.jpg` are 1280x720 optimized JPEGs (under 150 KB each).
- `setup.sh` with `VT_README_DEMO=1` copies these images into the throwaway
  Jellyfin media folders, writes the real NFO metadata, and encodes a subtle
  zoom/pan master clip from the *Interstellar* backdrop.

## Attribution

Posters, backdrops and metadata come from
[The Movie Database (TMDb)](https://www.themoviedb.org). This product uses the
TMDb API but is not endorsed or certified by TMDb. Artwork copyright remains
with the respective rights holders; it is included in this repository solely
to document the Jellyflix user interface in the README screenshots.
