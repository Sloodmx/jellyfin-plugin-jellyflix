#!/usr/bin/env bash
# Start a throwaway Jellyfin with the freshly built Jellyflix dll and a small,
# fully local test library (no internet metadata, so screenshots are stable).
#
# Usage:
#   bash tests/visual/setup.sh [path/to/Jellyfin.Plugin.Jellyflix.dll]
#
# The default DLL is out/Jellyfin.Plugin.Jellyflix.dll in the repository root.
# All generated files (config, database, media) live in a private temporary
# directory created with mktemp; set VT_ROOT to an absolute path to reuse one
# (it must be empty or created by a previous run of this script).
#
# Optional environment:
#   VT_PORT=8096            host port (default 8096)
#   VT_BIND=127.0.0.1       host address to bind (default loopback only)
#   VT_ROOT=/abs/path       work directory instead of mktemp
#   VT_KEEP=1               keep the work directory if setup fails
#   VT_EXTRA_PLUGINS=...    comma list: customtabs,enhanced (pinned releases)
#   VT_README_DEMO=1        use the real-title/artwork demo library from
#                           tests/visual/readme-demo for README screenshots
#   VT_CONTAINER=jf-vt      docker container name
#   JF_IMAGE=jellyfin/jellyfin:<tag>@sha256:<digest>  image override
#
# On success the container stays up for shoot.mjs and out/setup.env records
# the URL, root and container. Run tests/visual/cleanup.sh afterwards to stop
# the container and remove the temporary work directory.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
OUT_DIR="$SCRIPT_DIR/out"

die() { echo "setup.sh: ERROR: $*" >&2; exit 1; }
log() { echo "setup.sh: $*"; }

# Pinned Jellyfin image (tag + manifest-list digest resolved from Docker Hub).
# The tag alone is mutable; the digest makes every CI run use the same image.
DEFAULT_IMAGE="jellyfin/jellyfin:12.4.20261026-211555@sha256:fea863d0cd9ec445985d9c75fc6ed64e38a1d2766cf0c250a33d553f4fc1b771"
IMAGE="${JF_IMAGE:-$DEFAULT_IMAGE}"
PORT="${VT_PORT:-8096}"
BIND="${VT_BIND:-127.0.0.1}"
CONTAINER="${VT_CONTAINER:-jf-vt}"
URL="http://localhost:$PORT"
DOCKER="${DOCKER:-docker}"
KEEP_ROOT="${VT_KEEP:-0}"
# Where Jellyfin (inside the container) sees the generated media. Only change
# this when running the test server without the container mount.
MEDIA_ROOT="${VT_MEDIA_ROOT:-/media}"
# README screenshot mode: opt-in real films/series metadata and artwork from
# tests/visual/readme-demo. The default fixture stays byte-for-byte synthetic.
README_DEMO="${VT_README_DEMO:-0}"
DEMO_DIR="$SCRIPT_DIR/readme-demo"
LOGIN_BG="Plain"
MULTI_VERSION_TITLE="Amber Road"
DEMO_MOVIE_LINES=()
DEMO_SERIES_LINES=()
DEMO_PLAYER_TITLE=""
created_root=0
root=""
container_started=0

cleanup_root() {
  [ -n "${root:-}" ] && [ -d "$root" ] || return 0
  if [ "$KEEP_ROOT" = "1" ]; then
    log "keeping work directory: $root"
    return 0
  fi
  # The container may have created files as uid 1000; make everything
  # writable, then fall back to sudo rm when the runner is not uid 1000.
  chmod -R a+rwX "$root" 2>/dev/null || sudo -n chmod -R a+rwX "$root" 2>/dev/null || true
  rm -rf "$root" 2>/dev/null || sudo -n rm -rf "$root" 2>/dev/null || {
    echo "setup.sh: WARNING: could not remove work directory $root" >&2
  }
}

cleanup_on_exit() {
  local rc=$?
  if [ "$rc" -ne 0 ]; then
    mkdir -p "$OUT_DIR"
    if command -v "$DOCKER" >/dev/null 2>&1 && [ -n "$("$DOCKER" ps -aq -f "name=^/${CONTAINER}$" 2>/dev/null || true)" ]; then
      "$DOCKER" logs "$CONTAINER" > "$OUT_DIR/setup-jellyfin.log" 2>&1 || true
      echo "setup.sh: Jellyfin container log saved to tests/visual/out/setup-jellyfin.log" >&2
      "$DOCKER" rm -f "$CONTAINER" >/dev/null 2>&1 || true
    fi
    cleanup_root
  fi
}
trap cleanup_on_exit EXIT

# ---------------------------------------------------------------- input paths
DLL_ARG="${1:-$REPO_ROOT/out/Jellyfin.Plugin.Jellyflix.dll}"
case "$DLL_ARG" in
  /*) DLL="$DLL_ARG" ;;
  *) DLL="$PWD/$DLL_ARG" ;;
esac
[ -f "$DLL" ] || die "DLL not found: $DLL (build with: dotnet build src/Jellyfin.Plugin.Jellyflix -c Release -o out)"
DLL_DIR="$(cd "$(dirname "$DLL")" && pwd)"
DLL="$DLL_DIR/$(basename "$DLL")"
[ -s "$DLL" ] || die "DLL is empty: $DLL"
BUILD_YAML="$REPO_ROOT/build.yaml"
[ -f "$BUILD_YAML" ] || die "build.yaml not found at $BUILD_YAML"
VER=$(grep -E '^version:' "$BUILD_YAML" | sed -E 's/.*"(.*)".*/\1/')
ABI=$(grep -E '^targetAbi:' "$BUILD_YAML" | sed -E 's/.*"(.*)".*/\1/')
GUID=$(grep -E '^guid:' "$BUILD_YAML" | sed -E 's/.*"(.*)".*/\1/')
[ -n "$VER" ] && [ -n "$ABI" ] && [ -n "$GUID" ] || die "could not read version/targetAbi/guid from $BUILD_YAML"
MOVIES_TXT="$SCRIPT_DIR/movies.txt"
[ -f "$MOVIES_TXT" ] || die "movies.txt not found: $MOVIES_TXT"
MOVIE_COUNT=$(grep -c '^[^[:space:]#].*|' "$MOVIES_TXT" || true)
[ "$MOVIE_COUNT" -gt 0 ] || die "movies.txt has no entries"
SERIES_NAMES=("Alpha Station" "Bright Harbor" "Cold Signal")
SERIES_COUNT=${#SERIES_NAMES[@]}
SEASONS_PER_SERIES=2
EPISODES_PER_SEASON=4
EXPECTED_EPISODES=$((SERIES_COUNT * SEASONS_PER_SERIES * EPISODES_PER_SEASON))
EXPECTED_ITEMS=$((MOVIE_COUNT + EXPECTED_EPISODES))

# --------------------------------------------------------------- work directory
# Never default to a folder inside the repository: a bad ROOT used to be
# erased by rm -rf "$ROOT" in the current directory.
if [ -n "${VT_ROOT:-}" ]; then
  case "$VT_ROOT" in
    /*) ;;
    *) die "VT_ROOT must be an absolute path (got: $VT_ROOT)" ;;
  esac
  root="$(realpath -m -- "$VT_ROOT")"
  [ -n "$root" ] || die "VT_ROOT resolved to an empty path"
  [ "$root" != "/" ] || die "refusing to use / as VT_ROOT"
  [ "$root" != "$(realpath -m -- "$HOME")" ] || die "refusing to use HOME as VT_ROOT"
  [ "$root" != "$(realpath -m -- "$REPO_ROOT")" ] || die "refusing to use the repository root as VT_ROOT"
  [ "$root" != "$(realpath -m -- "$PWD")" ] || die "refusing to use the current directory as VT_ROOT"
  case "$REPO_ROOT/" in "$root/"*) die "refusing a VT_ROOT that contains the repository: $root" ;; esac
  case "$root/" in "$REPO_ROOT/"*) die "refusing a VT_ROOT inside the repository: $root (use mktemp under /tmp)" ;; esac
  # Require at least two path components (/tmp/foo), never a top-level dir.
  comps=$(printf '%s' "$root" | awk -F/ '{n=0; for(i=1;i<=NF;i++) if($i!="") n++; print n}')
  [ "$comps" -ge 2 ] || die "VT_ROOT is too close to the filesystem root: $root"
  if [ -d "$root" ] && [ -n "$(ls -A "$root" 2>/dev/null)" ] && [ ! -f "$root/.jellyflix-visual-work" ]; then
    die "refusing to reuse non-empty VT_ROOT not created by this script: $root"
  fi
  mkdir -p "$root"
  find "$root" -mindepth 1 -maxdepth 1 ! -name '.jellyflix-visual-work' -exec rm -rf -- {} +
else
  root="$(mktemp -d "${TMPDIR:-/tmp}/jellyflix-visual.XXXXXX")"
  created_root=1
fi
touch "$root/.jellyflix-visual-work"
chmod 755 "$root"
ROOT="$root"
GEN="$ROOT/gen"
mkdir -p "$GEN" "$ROOT/media/movies" "$ROOT/media/shows" "$ROOT/config/plugins/Jellyflix_$VER" "$OUT_DIR"
log "work directory: $ROOT"

# ---------------------------------------------------------------- prerequisites
command -v "$DOCKER" >/dev/null 2>&1 || die "docker not found (install Docker to run the visual suite; image: $IMAGE)"
"$DOCKER" info >/dev/null 2>&1 || die "cannot talk to the Docker daemon (is it running and accessible to this user?)"
command -v curl >/dev/null 2>&1 || die "curl not found"
command -v python3 >/dev/null 2>&1 || die "python3 not found"
command -v unzip >/dev/null 2>&1 || command -v python3 >/dev/null 2>&1 || die "unzip or python3 is required to install optional plugins"

# ffmpeg: use the host binary when present (fast), otherwise the ffmpeg that
# ships inside the pinned Jellyfin image (no host install needed). Both run
# with the work directory as cwd, so relative paths below work for either.
if command -v ffmpeg >/dev/null 2>&1; then
  FF_MODE=host
else
  FF_MODE=docker
fi
log "ffmpeg source: $FF_MODE"

# Pull the pinned image early: the docker ffmpeg fallback needs it, and a
# digest mismatch/pull failure should fail before any media is generated.
"$DOCKER" pull "$IMAGE" >/dev/null || die "could not pull pinned Jellyfin image: $IMAGE"
log "image: $IMAGE"

run_ffmpeg() {
  if [ "$FF_MODE" = host ]; then
    ( cd "$ROOT" && ffmpeg -hide_banner -nostdin -loglevel error -y "$@" )
  else
    "$DOCKER" run --rm --user "$(id -u):$(id -g)" -v "$ROOT:/work" -w /work \
      --entrypoint /usr/lib/jellyfin-ffmpeg/ffmpeg "$IMAGE" -hide_banner -nostdin -loglevel error -y "$@"
  fi
}

# ------------------------------------------------------------ optional plugins
install_plugin_zip() { # name tag url sha256 targetAbi
  local name="$1" ver="$2" url="$3" sha="$4" abi="$5" zip dest got
  zip="$GEN/$name.zip"
  dest="$ROOT/config/plugins/${name}_${ver}"
  log "downloading optional plugin $name $ver"
  curl -fsSL --retry 3 --max-time 120 -o "$zip" "$url" || die "could not download $name from $url"
  got=$(sha256sum "$zip" | awk '{print $1}')
  [ "$got" = "$sha" ] || die "$name zip checksum mismatch: expected $sha, got $got ($url changed?)"
  mkdir -p "$dest"
  if command -v unzip >/dev/null 2>&1; then
    unzip -q -o "$zip" -d "$dest" || die "could not unzip $name"
  else
    python3 - "$zip" "$dest" <<'PY' || die "could not unzip $name"
import sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
    z.extractall(sys.argv[2])
PY
  fi
  rm -f "$dest/meta.json"
  cat > "$dest/meta.json" <<EOF
{"guid":"$GUID","name":"$name","version":"$ver","targetAbi":"$abi","status":"Active","autoUpdate":false}
EOF
}
# Packaging note: the pinned GitHub release assets do not ship a meta.json,
# so setup writes one from the plugin's published manifest. Checksums pin the
# exact bytes; bump all four values together when upgrading Jellyfin.
install_extra_plugins() {
  local list="${VT_EXTRA_PLUGINS:-}" lower
  [ -n "$list" ] || return 0
  lower="$(printf '%s' "$list" | tr '[:upper:]' '[:lower:]')"
  case ",$lower," in
    *",customtabs,"*|*",all,"*|*",1,"*)
      install_plugin_zip "Jellyfin.Plugin.CustomTabs" "0.3.3.0" \
        "https://github.com/IAmParadox27/jellyfin-plugin-custom-tabs/releases/download/0.3.3.0/Release-12.4.0.zip" \
        "d3907d3a049d758175e7e0148a1aa823444d84ff0809cfe81e052a74db201f3f" "12.4.0.0"
      # The catalog GUID differs by name; rewrite meta with the plugin's real GUID.
      cat > "$ROOT/config/plugins/Jellyfin.Plugin.CustomTabs_0.3.3.0/meta.json" <<EOF
{"guid":"fbacd0b6-fd46-4a05-b0a4-2045d6a135b0","name":"Custom Tabs","version":"0.3.3.0","targetAbi":"12.4.0.0","status":"Active","autoUpdate":false}
EOF
      ;;
  esac
  case ",$lower," in
    *",enhanced,"*|*",jellyfin-enhanced,"*|*",all,"*)
      install_plugin_zip "Jellyfin.Plugin.JellyfinEnhanced" "12.19.0.0" \
        "https://github.com/n00bcodr/Jellyfin-Enhanced/releases/download/12.19.0.0/Jellyfin.Plugin.JellyfinEnhanced_12.0.0.zip" \
        "57fb5f9a38615fb0d37f476bf435b3b452d34b0dd0b49f78d340d94ba1b9ef7c" "12.0.0.0"
      # Rewrite with the Jellyfin Enhanced GUID from its manifest.json.
      cat > "$ROOT/config/plugins/Jellyfin.Plugin.JellyfinEnhanced_12.19.0.0/meta.json" <<EOF
{"guid":"f69e946a-4b3c-4e9a-8f0a-8d7c1b2c4d9b","name":"Jellyfin Enhanced","version":"12.19.0.0","targetAbi":"12.0.0.0","status":"Active","autoUpdate":false}
EOF
      # The release zip contains only the plugin dll; the service needs its
      # config page/static assets from the plugin catalog install in real
      # deployments. Treat this as experimental (see README).
      log "WARNING: Jellyfin Enhanced 12.19.0.0 ships a single-dll asset; features needing its web assets may be unavailable"
      ;;
  esac
}
install_extra_plugins

# ------------------------------------------------------------ plugin install
cp "$DLL" "$ROOT/config/plugins/Jellyflix_$VER/"
cat > "$ROOT/config/plugins/Jellyflix_$VER/meta.json" <<EOF
{"guid":"$GUID","name":"Jellyflix","version":"$VER","targetAbi":"$ABI","status":"Active","autoUpdate":false}
EOF

# ------------------------------------------------------- README demo library
# Real titles/plots/posters/backdrops for the README captures only. The files
# are checked in under tests/visual/readme-demo and are never fetched at
# browser time; the default fixture does not read this manifest at all.
if [ "$README_DEMO" = "1" ]; then
  [ -f "$DEMO_DIR/manifest.json" ] || die "README demo manifest not found: $DEMO_DIR/manifest.json"
  if ! python3 - "$DEMO_DIR/manifest.json" "$DEMO_DIR" "$MOVIES_TXT" \
      "$GEN/demo_movies.tsv" "$GEN/demo_series.tsv" "$GEN/demo_player.tsv" <<'PY'
import html, json, os, sys

manifest_path, demo_dir, movies_txt, movies_out, series_out, player_out = sys.argv[1:7]
with open(manifest_path, encoding="utf-8") as f:
    m = json.load(f)

def esc(v):
    return html.escape(str(v), quote=False).replace("\t", " ").replace("\r", " ").replace("\n", " ").strip()

fixture_rows = [line for line in open(movies_txt, encoding="utf-8")
                if line.strip() and not line.strip().startswith("#")]
movies = m.get("movies") or []
series = m.get("series") or []
if len(movies) != len(fixture_rows):
    raise SystemExit(f"manifest movies={len(movies)} != movies.txt rows={len(fixture_rows)}")
if len(series) != 3:
    raise SystemExit(f"manifest series={len(series)}, expected 3")
for group in (movies, series):
    for e in group:
        for field in ("title", "year", "genre", "plot", "rating", "poster", "backdrop"):
            if not e.get(field):
                raise SystemExit(f"manifest entry missing {field}: {e.get('title') or e.get('slug')}")
        for field in ("poster", "backdrop"):
            path = os.path.join(demo_dir, e[field])
            if not os.path.isfile(path):
                raise SystemExit(f"demo asset missing: {path}")

def write_tsv(path, entries):
    fields = ("title", "year", "genre", "rating", "plot", "poster", "backdrop")
    with open(path, "w", encoding="utf-8") as out:
        for e in entries:
            out.write("\t".join(esc(e[k]) for k in fields) + "\n")

write_tsv(movies_out, movies)
write_tsv(series_out, series)
player = m.get("player") or {}
backdrop = player.get("backdrop")
if not backdrop or not os.path.isfile(os.path.join(demo_dir, backdrop)):
    raise SystemExit("manifest player.backdrop is missing or not a file")
with open(player_out, "w", encoding="utf-8") as out:
    out.write(esc(player.get("title") or "") + "\t" + backdrop + "\n")
PY
  then
    die "could not prepare README demo fixture metadata from $DEMO_DIR/manifest.json"
  fi
  mapfile -t DEMO_MOVIE_LINES < "$GEN/demo_movies.tsv"
  mapfile -t DEMO_SERIES_LINES < "$GEN/demo_series.tsv"
  IFS=$'\t' read -r DEMO_PLAYER_TITLE DEMO_STILL_REL < "$GEN/demo_player.tsv"
  IFS=$'\t' read -r MULTI_VERSION_TITLE _demo_rest <<< "${DEMO_MOVIE_LINES[0]}"
  [ -n "$MULTI_VERSION_TITLE" ] || die "README demo manifest has no first movie title"
  cp "$DEMO_DIR/$DEMO_STILL_REL" "$GEN/demo-still.jpg" \
    || die "could not copy demo player backdrop: $DEMO_STILL_REL"
  LOGIN_BG="PosterWall"
  log "README demo mode: real titles/plots/artwork from tests/visual/readme-demo (player: ${DEMO_PLAYER_TITLE:-demo})"
fi

# ------------------------------------------------------------------ test media
# One tiny master reused everywhere: 4 s 1280x720 VP8 + 3 Opus audio tracks
# (fre VFQ, fre VFF, eng VO), 3 WebVTT subtitle tracks (VFQ, VFF, English SDH)
# and 3 chapters. WebM VP8/Opus is used instead of MP4 H.264/AAC because the
# Chromium bundled with Playwright has no H.264/AAC decoders: Jellyfin can
# direct-play this file, which lets the player/OSD/chapter tests run headless.
cat > "$GEN/vfq.srt" <<'EOF'
1
00:00:00,200 --> 00:00:02,500
Bonjour, ceci est le sous-titre VFQ.

2
00:00:02,600 --> 00:00:03,900
Fin du sous-titre VFQ.
EOF
cat > "$GEN/vff.srt" <<'EOF'
1
00:00:00,200 --> 00:00:02,500
Bonjour, ceci est le sous-titre VFF.

2
00:00:02,600 --> 00:00:03,900
Fin du sous-titre VFF.
EOF
cat > "$GEN/sdh.srt" <<'EOF'
1
00:00:00,200 --> 00:00:02,500
[Music] Hello from the test clip.

2
00:00:02,600 --> 00:00:03,900
End of the test clip.
EOF
cat > "$GEN/chapters.txt" <<'EOF'
;FFMETADATA1
title=Jellyflix visual test
artist=Jellyflix
[CHAPTER]
TIMEBASE=1/1000
START=0
END=1500
title=Opening
[CHAPTER]
TIMEBASE=1/1000
START=1500
END=3000
title=Middle
[CHAPTER]
TIMEBASE=1/1000
START=3000
END=4000
title=Ending
EOF
if [ "$README_DEMO" = "1" ]; then
  log "generating 4 s README demo master clip (real backdrop still, VP8/Opus, 3 audio, 3 subtitles, 3 chapters)"
  run_ffmpeg \
    -i gen/demo-still.jpg \
    -f lavfi -i "sine=frequency=440:sample_rate=48000:duration=4" \
    -f lavfi -i "sine=frequency=554:sample_rate=48000:duration=4" \
    -f lavfi -i "sine=frequency=659:sample_rate=48000:duration=4" \
    -f srt -i gen/vfq.srt -f srt -i gen/vff.srt -f srt -i gen/sdh.srt \
    -f ffmetadata -i gen/chapters.txt \
    -filter_complex "[0:v]zoompan=z='1+0.06*on/95':x='(iw-iw/zoom)*(0.4+0.2*on/95)':y='(ih-ih/zoom)*0.5':d=96:s=1280x720:fps=24,format=yuv420p[v];[1:a]aformat=channel_layouts=stereo,volume=0.25[a0];[2:a]aformat=channel_layouts=stereo,volume=0.25[a1];[3:a]aformat=channel_layouts=stereo,volume=0.25[a2]" \
    -map "[v]" -map "[a0]" -map "[a1]" -map "[a2]" -map 4:s -map 5:s -map 6:s \
    -map_metadata 7 -map_chapters 7 -t 4 \
    -c:v libvpx -b:v 500k -crf 30 -deadline realtime -cpu-used 8 -g 48 \
    -c:a libopus -b:a 48k -vbr off \
    -c:s webvtt -strict -2 \
    -metadata:s:a:0 language=fre -metadata:s:a:0 title=VFQ -metadata:s:a:0 handler_name=VFQ \
    -metadata:s:a:1 language=fre -metadata:s:a:1 title=VFF -metadata:s:a:1 handler_name=VFF \
    -metadata:s:a:2 language=eng -metadata:s:a:2 title=VO -metadata:s:a:2 handler_name=VO \
    -metadata:s:s:0 language=fre -metadata:s:s:0 title=VFQ -metadata:s:s:0 handler_name=VFQ \
    -metadata:s:s:1 language=fre -metadata:s:s:1 title=VFF -metadata:s:s:1 handler_name=VFF \
    -metadata:s:s:2 language=eng -metadata:s:s:2 title=SDH -metadata:s:s:2 handler_name=SDH \
    -disposition:a:0 default -disposition:a:1 0 -disposition:a:2 0 \
    -disposition:s:0 0 -disposition:s:1 0 -disposition:s:2 hearing_impaired \
    gen/master.webm || die "ffmpeg failed to generate the README demo master clip (ffmpeg source: $FF_MODE)"
else
  log "generating 4 s master clip (VP8/Opus, 3 audio, 3 subtitles, 3 chapters)"
  run_ffmpeg \
    -f lavfi -i "testsrc2=size=1280x720:rate=24:duration=4" \
    -f lavfi -i "sine=frequency=440:sample_rate=48000:duration=4" \
    -f lavfi -i "sine=frequency=554:sample_rate=48000:duration=4" \
    -f lavfi -i "sine=frequency=659:sample_rate=48000:duration=4" \
    -f srt -i gen/vfq.srt -f srt -i gen/vff.srt -f srt -i gen/sdh.srt \
    -f ffmetadata -i gen/chapters.txt \
    -filter_complex "[1:a]aformat=channel_layouts=stereo,volume=0.25[a0];[2:a]aformat=channel_layouts=stereo,volume=0.25[a1];[3:a]aformat=channel_layouts=stereo,volume=0.25[a2]" \
    -map 0:v -map "[a0]" -map "[a1]" -map "[a2]" -map 4:s -map 5:s -map 6:s \
    -map_metadata 7 -map_chapters 7 -t 4 \
    -c:v libvpx -b:v 500k -crf 30 -deadline realtime -cpu-used 8 -g 48 \
    -c:a libopus -b:a 48k -vbr off \
    -c:s webvtt -strict -2 \
    -metadata:s:a:0 language=fre -metadata:s:a:0 title=VFQ -metadata:s:a:0 handler_name=VFQ \
    -metadata:s:a:1 language=fre -metadata:s:a:1 title=VFF -metadata:s:a:1 handler_name=VFF \
    -metadata:s:a:2 language=eng -metadata:s:a:2 title=VO -metadata:s:a:2 handler_name=VO \
    -metadata:s:s:0 language=fre -metadata:s:s:0 title=VFQ -metadata:s:s:0 handler_name=VFQ \
    -metadata:s:s:1 language=fre -metadata:s:s:1 title=VFF -metadata:s:s:1 handler_name=VFF \
    -metadata:s:s:2 language=eng -metadata:s:s:2 title=SDH -metadata:s:s:2 handler_name=SDH \
    -disposition:a:0 default -disposition:a:1 0 -disposition:a:2 0 \
    -disposition:s:0 0 -disposition:s:1 0 -disposition:s:2 hearing_impaired \
    gen/master.webm || die "ffmpeg failed to generate the master clip (ffmpeg source: $FF_MODE)"
fi

# Plain colored poster/backdrop. No drawtext (fonts differ between ffmpeg
# builds), so images are byte-stable no matter which ffmpeg produced them.
img() { # relative-output-path WxH color
  local out="$1" size="$2" color="$3"
  mkdir -p "$GEN/img"
  run_ffmpeg -f lavfi -i "color=c=$color:s=$size" -frames:v 1 gen/img/out.png \
    || die "ffmpeg failed to generate an image"
  mkdir -p "$(dirname "$ROOT/media/$out")"
  mv "$GEN/img/out.png" "$ROOT/media/$out"
}

NOW_EPOCH=$(date -u +%s)
fmt_date() { date -u -d "@$1" "+%Y-%m-%d %H:%M:%S"; }

write_movie_nfo() { # path title year genre epoch rating
  cat > "$1" <<EOF
<movie>
  <title>$2</title>
  <year>$3</year>
  <genre>$4</genre>
  <plot>Test plot for $2.</plot>
  <mpaa>PG-13</mpaa>
  <rating>$6</rating>
  <dateadded>$(fmt_date "$5")</dateadded>
</movie>
EOF
}

write_demo_movie_nfo() { # path title year genre epoch rating plot
  cat > "$1" <<EOF
<movie>
  <title>$2</title>
  <year>$3</year>
  <genre>$4</genre>
  <plot>$7</plot>
  <mpaa>PG</mpaa>
  <rating>$6</rating>
  <dateadded>$(fmt_date "$5")</dateadded>
</movie>
EOF
}

# Dates are relative to the server's clock at setup time: a few titles land
# in the last 7 days (NEW ribbons, ordered deterministically), the rest are
# older. The NFO dateadded and the file mtime both carry the date so the
# fixture survives either metadata path.
COLORS=(0x8e1b1b 0x1b4f8e 0x2e7d32 0x6a1b9a 0xef6c00 0x00838f 0x5d4037 0x37474f)
age_seconds() { # 0-based movie index -> seconds before now
  case "$1" in
    1) echo $((6 * 3600)) ;;          # Blue Horizon: newest (hero, first row)
    2) echo $((1 * 86400 + 7200)) ;;  # Crimson Tide Line
    3) echo $((2 * 86400 + 14400)) ;; # Dark Meadow
    4) echo $((3 * 86400 + 3600)) ;;  # Echo Valley
    0) echo $((45 * 86400)) ;;        # Amber Road: multi-version, old
    *) echo $(( (40 + $1 * 3) * 86400 )) ;;
  esac
}
if [ "$README_DEMO" = "1" ]; then
  log "generating movie fixtures ($MOVIE_COUNT from movies.txt, README demo metadata)"
  i=0
  while IFS='|' read -r _fixture_title _fixture_year _fixture_genre; do
    [ -z "$_fixture_title" ] && continue
    case "$_fixture_title" in \#*) continue ;; esac
    age=$(age_seconds "$i")
    epoch=$((NOW_EPOCH - age))
    IFS=$'\t' read -r title year genre rating plot poster backdrop <<< "${DEMO_MOVIE_LINES[$i]}"
    [ -n "${title:-}" ] || die "README demo manifest has no movie for fixture index $i"
    d="movies/$title ($year)"
    dir="$ROOT/media/$d"
    mkdir -p "$dir"
    if [ "$i" -eq 0 ]; then
      for v in 1080p 720p; do
        f="$dir/$title ($year) - $v.webm"
        cp "$GEN/master.webm" "$f"
        write_demo_movie_nfo "$dir/$title ($year) - $v.nfo" "$title" "$year" "$genre" "$epoch" "$rating" "$plot"
        touch -d "@$epoch" "$f"
      done
      write_demo_movie_nfo "$dir/movie.nfo" "$title" "$year" "$genre" "$epoch" "$rating" "$plot"
      touch -d "@$epoch" "$dir/movie.nfo" "$dir"/*.nfo
    else
      f="$dir/$title ($year).webm"
      cp "$GEN/master.webm" "$f"
      touch -d "@$epoch" "$f"
      write_demo_movie_nfo "$dir/movie.nfo" "$title" "$year" "$genre" "$epoch" "$rating" "$plot"
      touch -d "@$epoch" "$dir/movie.nfo"
    fi
    cp "$DEMO_DIR/$poster" "$dir/poster.jpg" || die "could not copy demo poster: $poster"
    cp "$DEMO_DIR/$backdrop" "$dir/fanart.jpg" || die "could not copy demo backdrop: $backdrop"
    touch -d "@$epoch" "$dir/poster.jpg" "$dir/fanart.jpg" "$dir"
    i=$((i + 1))
  done < "$MOVIES_TXT"
  [ "$i" -eq "$MOVIE_COUNT" ] || die "README demo movie count mismatch: $i != $MOVIE_COUNT"

  si=0
  while [ "$si" -lt "$SERIES_COUNT" ]; do
    case "$si" in
      0) age=$((1 * 86400 + 10800)) ;; # first series: new
      1) age=$((55 * 86400)) ;;
      *) age=$((85 * 86400)) ;;
    esac
    epoch=$((NOW_EPOCH - age))
    IFS=$'\t' read -r title year genre rating plot poster backdrop <<< "${DEMO_SERIES_LINES[$si]}"
    [ -n "${title:-}" ] || die "README demo manifest has no series for index $si"
    d="shows/$title ($year)"
    dir="$ROOT/media/$d"
    mkdir -p "$dir"
    for se in $(seq 1 "$SEASONS_PER_SERIES"); do
      season_dir="$dir/Season 0$se"
      mkdir -p "$season_dir"
      for ep in $(seq 1 "$EPISODES_PER_SEASON"); do
        f="$season_dir/$title S0${se}E0$ep.webm"
        cp "$GEN/master.webm" "$f"
        touch -d "@$((epoch + se * 60 + ep))" "$f"
      done
      touch -d "@$epoch" "$season_dir"
    done
    cat > "$dir/tvshow.nfo" <<EOF
<tvshow>
  <title>$title</title>
  <year>$year</year>
  <genre>$genre</genre>
  <plot>$plot</plot>
  <mpaa>PG</mpaa>
  <rating>$rating</rating>
  <dateadded>$(fmt_date "$epoch")</dateadded>
</tvshow>
EOF
    touch -d "@$epoch" "$dir/tvshow.nfo"
    cp "$DEMO_DIR/$poster" "$dir/poster.jpg" || die "could not copy demo poster: $poster"
    cp "$DEMO_DIR/$backdrop" "$dir/fanart.jpg" || die "could not copy demo backdrop: $backdrop"
    touch -d "@$epoch" "$dir/poster.jpg" "$dir/fanart.jpg" "$dir"
    si=$((si + 1))
  done
else
log "generating movie fixtures ($MOVIE_COUNT from movies.txt)"
i=0
while IFS='|' read -r title year genre; do
  [ -z "$title" ] && continue
  case "$title" in \#*) continue ;; esac
  age=$(age_seconds "$i")
  epoch=$((NOW_EPOCH - age))
  # Unique CommunityRating per movie (8.0 .. 9.9): the local Top 10 sorts by
  # PlayCount then CommunityRating, and equal ratings would leave ties ordered
  # unpredictably by the server/database. Series stay at 7.5 so they rank
  # below all movies in Top 10.
  rating=$(awk -v i="$i" 'BEGIN { printf "%.1f", 8.0 + i * 0.1 }')
  d="movies/$title ($year)"
  dir="$ROOT/media/$d"
  mkdir -p "$dir"
  c=${COLORS[$((i % 8))]}
  if [ "$i" -eq 0 ]; then
    # Multi-version fixture: Jellyfin groups files whose names differ only by
    # the " - <version>" suffix. Keep the NFOs beside each version as well as
    # the folder-level movie.nfo.
    for v in 1080p 720p; do
      f="$dir/$title ($year) - $v.webm"
      cp "$GEN/master.webm" "$f"
      write_movie_nfo "$dir/$title ($year) - $v.nfo" "$title" "$year" "$genre" "$epoch" "$rating"
      touch -d "@$epoch" "$f"
    done
    write_movie_nfo "$dir/movie.nfo" "$title" "$year" "$genre" "$epoch" "$rating"
    touch -d "@$epoch" "$dir/movie.nfo" "$dir"/*.nfo
  else
    f="$dir/$title ($year).webm"
    cp "$GEN/master.webm" "$f"
    touch -d "@$epoch" "$f"
    write_movie_nfo "$dir/movie.nfo" "$title" "$year" "$genre" "$epoch" "$rating"
    touch -d "@$epoch" "$dir/movie.nfo"
  fi
  img "$d/poster.jpg" 400x600 "$c"
  img "$d/fanart.jpg" 1280x720 "$c"
  touch -d "@$epoch" "$dir/poster.jpg" "$dir/fanart.jpg" "$dir"
  i=$((i + 1))
done < "$MOVIES_TXT"

si=0
for s in "${SERIES_NAMES[@]}"; do
  case "$si" in
    0) age=$((1 * 86400 + 10800)) ;; # Alpha Station: new
    1) age=$((55 * 86400)) ;;
    *) age=$((85 * 86400)) ;;
  esac
  epoch=$((NOW_EPOCH - age))
  c=${COLORS[((i + si) % 8)]}
  d="shows/$s"
  dir="$ROOT/media/$d"
  mkdir -p "$dir"
  for se in $(seq 1 "$SEASONS_PER_SERIES"); do
    season_dir="$dir/Season 0$se"
    mkdir -p "$season_dir"
    for ep in $(seq 1 "$EPISODES_PER_SEASON"); do
      f="$season_dir/$s S0${se}E0$ep.webm"
      cp "$GEN/master.webm" "$f"
      touch -d "@$((epoch + se * 60 + ep))" "$f"
    done
    touch -d "@$epoch" "$season_dir"
  done
  cat > "$dir/tvshow.nfo" <<EOF
<tvshow>
  <title>$s</title>
  <genre>Drama</genre>
  <plot>Test series $s.</plot>
  <rating>7.5</rating>
  <dateadded>$(fmt_date "$epoch")</dateadded>
</tvshow>
EOF
  touch -d "@$epoch" "$dir/tvshow.nfo"
  img "$d/poster.jpg" 400x600 "$c"
  img "$d/fanart.jpg" 1280x720 "$c"
  touch -d "@$epoch" "$dir/poster.jpg" "$dir/fanart.jpg" "$dir"
  si=$((si + 1))
done
fi

# The container runs as uid 1000; make the tree readable/writable for it
# and for the cleanup trap (which may run as another uid). Fix permissions
# before handing ownership over: after a successful sudo chown, a runner
# whose uid is not 1000 (GitHub's is 1001) can no longer chmod the tree.
chmod -R a+rwX "$ROOT" 2>/dev/null || sudo -n chmod -R a+rwX "$ROOT" 2>/dev/null || true
sudo -n chown -R 1000:1000 "$ROOT" 2>/dev/null || true

# --------------------------------------------------------------- start server
if "$DOCKER" ps -a --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  log "removing existing container $CONTAINER"
  "$DOCKER" rm -f "$CONTAINER" >/dev/null
fi
log "starting Jellyfin on $URL ($CONTAINER)"
container_started=1
"$DOCKER" run -d --name "$CONTAINER" --user 1000:1000 -p "${BIND}:${PORT}:8096" -e TZ=UTC \
  -v "$ROOT/config:/config" -v "$ROOT/media:/media:ro" "$IMAGE" >/dev/null \
  || die "docker run failed (port $PORT already in use?)"

wait_ready() {
  local n
  for n in $(seq 1 150); do
    if ! "$DOCKER" ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
      return 1
    fi
    if curl -sSf --max-time 3 "$URL/Startup/Configuration" >/dev/null 2>&1; then
      return 0
    fi
    sleep 2
  done
  return 1
}
wait_ready || die "Jellyfin did not become ready within 300 s (see tests/visual/out/setup-jellyfin.log)"

H='Content-Type: application/json'
curl -sSf --max-time 10 -X POST -H "$H" "$URL/Startup/Configuration" \
  -d '{"UICulture":"en-US","MetadataCountryCode":"US","PreferredMetadataLanguage":"en"}' >/dev/null \
  || die "startup configuration failed"
curl -sSf --max-time 10 "$URL/Startup/User" >/dev/null || die "startup user endpoint failed"
curl -sSf --max-time 10 -X POST -H "$H" "$URL/Startup/User" \
  -d '{"Name":"vt","Password":"vt-password"}' >/dev/null || die "creating the admin user failed"
curl -sSf --max-time 10 -X POST -H "$H" "$URL/Startup/RemoteAccess" \
  -d '{"EnableRemoteAccess":false}' >/dev/null || die "remote access step failed"
curl -sSf --max-time 20 -X POST "$URL/Startup/Complete" >/dev/null || die "startup completion failed"

AUTH='MediaBrowser Client="vt", Device="ci", DeviceId="vt-ci", Version="1"'
TOKEN=$(curl -sSf --max-time 15 -X POST -H "$H" -H "Authorization: $AUTH" \
  "$URL/Users/AuthenticateByName" -d '{"Username":"vt","Pw":"vt-password"}' \
  | python3 -c 'import sys,json;print(json.load(sys.stdin)["AccessToken"])') \
  || die "login as vt failed"
[ -n "$TOKEN" ] || die "Jellyfin returned an empty access token"
A="Authorization: $AUTH, Token=\"$TOKEN\""

# Deterministic plugin configuration: local metadata only, local Top 10 (no
# TMDb requests), no YouTube trailers, no seasonal row (date dependent), fixed
# billboard order, plain login background, no hand-picked row, 1 genre row.
log "writing Jellyflix configuration (Top10Source=Local, HeroTrailers=false, RowSeasonal=false)"
curl -sSf --max-time 15 -H "$A" "$URL/Plugins/$GUID/Configuration" \
  | python3 -c '
import sys, json
login_bg = sys.argv[1] if len(sys.argv) > 1 else "Plain"
c = json.load(sys.stdin)
c.update({
    "Enabled": True,
    "Top10Source": "Local",
    "HeroTrailers": False,
    "HeroSource": "Latest",
    "HeroIntervalSeconds": 3600,
    "HeroItemCount": 8,
    "ShowHero": True,
    "StreamingHome": True,
    "HoverPreview": True,
    "MyListButton": True,
    "ShowTop10": True,
    "LoginBackground": login_bg,
    "RowSeasonal": False,
    "RowBecauseYouWatched": False,
    "RowBecauseYouLiked": False,
    "RowNewEpisodes": False,
    "RowContinue": True,
    "RowLatest": True,
    "RowMyList": True,
    "RowGenres": True,
    "GenreRowCount": 1,
    "FeaturedTag": "",
    "FeaturedTitle": "",
    "NewBadgeDays": 7,
    "PlayerSkin": True,
    "PauseScreen": True,
    "PauseScreenDelay": 60,
    "DefaultAudio": "",
    "BrandName": "",
    "BrandLogoUrl": "",
    "ShowProfilePicker": False,
    "RowOrder": "continue,latest,top10,seasonal,mylist,because,liked,neweps,featured,genres"
})
print(json.dumps(c))
' "$LOGIN_BG" > "$GEN/config.json" || die "could not read plugin configuration"
curl -sSf --max-time 15 -X POST -H "$H" -H "$A" "$URL/Plugins/$GUID/Configuration" \
  -d @"$GEN/config.json" >/dev/null || die "could not save plugin configuration"

# Local metadata only: nfo + poster/fanart next to the media.
OPTS='{"LibraryOptions":{"EnableRealtimeMonitor":false,"EnableInternetProviders":false,"MetadataSavers":[],
 "TypeOptions":[{"Type":"Movie","MetadataFetchers":[],"ImageFetchers":[]},{"Type":"Series","MetadataFetchers":[],"ImageFetchers":[]},
 {"Type":"Season","MetadataFetchers":[],"ImageFetchers":[]},{"Type":"Episode","MetadataFetchers":[],"ImageFetchers":[]}]}}'
curl -sSf --max-time 20 -X POST -H "$H" -H "$A" \
  "$URL/Library/VirtualFolders?name=Movies&collectionType=movies&paths=${MEDIA_ROOT}/movies&refreshLibrary=false" \
  -d "$OPTS" >/dev/null || die "could not create Movies library"
curl -sSf --max-time 20 -X POST -H "$H" -H "$A" \
  "$URL/Library/VirtualFolders?name=TV%20Shows&collectionType=tvshows&paths=${MEDIA_ROOT}/shows&refreshLibrary=false" \
  -d "$OPTS" >/dev/null || die "could not create TV Shows library"
curl -sSf --max-time 20 -X POST -H "$A" "$URL/Library/Refresh" >/dev/null || die "library refresh failed"

# ------------------------------------------------------------------ scan check
api_counts() {
  local m s e
  m=$(curl -sSf --max-time 15 -H "$A" "$URL/Items?Recursive=true&IncludeItemTypes=Movie&Limit=0" \
    | python3 -c 'import sys,json;print(json.load(sys.stdin)["TotalRecordCount"])') || return 1
  s=$(curl -sSf --max-time 15 -H "$A" "$URL/Items?Recursive=true&IncludeItemTypes=Series&Limit=0" \
    | python3 -c 'import sys,json;print(json.load(sys.stdin)["TotalRecordCount"])') || return 1
  e=$(curl -sSf --max-time 15 -H "$A" "$URL/Items?Recursive=true&IncludeItemTypes=Episode&Limit=0" \
    | python3 -c 'import sys,json;print(json.load(sys.stdin)["TotalRecordCount"])') || return 1
  printf '{"Movie":%s,"Series":%s,"Episode":%s}\n' "$m" "$s" "$e"
}
log "waiting for library scan: expecting $MOVIE_COUNT movies, $SERIES_COUNT series, $EXPECTED_EPISODES episodes"
counts=""
for attempt in $(seq 1 120); do
  if ! "$DOCKER" ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
    die "Jellyfin container exited during the library scan"
  fi
  if counts=$(api_counts 2>/dev/null); then
    ok=$(printf '%s' "$counts" | python3 -c '
import json, sys
c = json.load(sys.stdin)
want = dict(zip(("Movie", "Series", "Episode"), map(int, sys.argv[1:4])))
print("yes" if all(c.get(k) == v for k, v in want.items()) else "no")
' "$MOVIE_COUNT" "$SERIES_COUNT" "$EXPECTED_EPISODES")
    if [ "$ok" = "yes" ]; then
      break
    fi
  else
    counts="{}"
  fi
  sleep 2
done

# Re-check after a short settle: catches a second pass (or a split
# multi-version movie) changing the final counts.
sleep 3
final_counts=$(api_counts) || die "could not query item counts after the scan"
printf '%s' "$final_counts" | python3 -c '
import json, sys
c = json.load(sys.stdin)
want = dict(zip(("Movie", "Series", "Episode"), map(int, sys.argv[1:4])))
for k, v in want.items():
    if c.get(k) != v:
        print(f"setup.sh: scan count mismatch: {k}: got {c.get(k)}, expected {v}", file=sys.stderr)
        sys.exit(1)
print("setup.sh: scan counts verified: " + ", ".join(f"{k}={c[k]}" for k in want), file=sys.stderr)
' "$MOVIE_COUNT" "$SERIES_COUNT" "$EXPECTED_EPISODES" \
  || die "library scan did not produce the exact expected item counts (got $final_counts; multi-version files may not have grouped, or a metadata refresh re-added items)"

# Validate the fixture shape the visual tests rely on (multi-version movie,
# 3 audio tracks with FR/EN titles, 3 subtitles). Fails early with a clear
# message instead of producing confusing browser failures later.
curl -sSf --max-time 20 -H "$A" "$URL/Items?Recursive=true&IncludeItemTypes=Movie&Fields=MediaSources,MediaStreams&Limit=100" \
  | python3 -c '
import json, sys
name = sys.argv[1] if len(sys.argv) > 1 else "Amber Road"
data = json.load(sys.stdin)
items = {i["Name"]: i for i in data.get("Items", [])}
amber = items.get(name)
assert amber, f"{name} (multi-version fixture movie) is missing from the library"
sources = amber.get("MediaSources") or []
assert len(sources) >= 2, f"{name} has {len(sources)} media source(s), expected 2 grouped versions (check \" - 1080p\" / \" - 720p\" naming)"
src = sources[0]
streams = src.get("MediaStreams") or []
audio = [s for s in streams if s.get("Type") == "Audio"]
subs = [s for s in streams if s.get("Type") == "Subtitle"]
assert len(audio) == 3, f"{name} has {len(audio)} audio streams, expected 3"
assert len(subs) == 3, f"{name} has {len(subs)} subtitle streams, expected 3"
titles = " | ".join(str(s.get("Title", "")) for s in audio).upper()
for want in ("VFQ", "VFF", "VO"):
    assert want in titles, f"audio track title {want} missing (titles: {titles})"
sub_titles = " | ".join(str(s.get("Title", "")) for s in subs).upper()
for want in ("VFQ", "VFF", "SDH"):
    assert want in sub_titles, f"subtitle track title {want} missing (titles: {sub_titles})"
print(f"setup.sh: fixture verified: {name} versions={len(sources)}, audio={len(audio)} ({titles}), subtitles={len(subs)} ({sub_titles})", file=sys.stderr)
' "$MULTI_VERSION_TITLE" || die "test media did not scan with the expected tracks/versions (see above)"

if [ "$README_DEMO" = "1" ]; then
  # Enable the sign-in poster wall for the README login capture (local posters
  # only). PosterWallService filters by the physical library folder ids found
  # on the scanned items, so collect one movie and one series parent id.
  DEMO_MOVIE_FOLDER=$(curl -sSf --max-time 20 -H "$A" \
    "$URL/Items?Recursive=true&IncludeItemTypes=Movie&Fields=ParentId&Limit=1" \
    | python3 -c 'import sys,json; print(json.load(sys.stdin)["Items"][0]["ParentId"])') \
    || die "could not read README demo movie library folder id"
  DEMO_SHOW_FOLDER=$(curl -sSf --max-time 20 -H "$A" \
    "$URL/Items?Recursive=true&IncludeItemTypes=Series&Fields=ParentId&Limit=1" \
    | python3 -c 'import sys,json; print(json.load(sys.stdin)["Items"][0]["ParentId"])') \
    || die "could not read README demo series library folder id"
  [ -n "$DEMO_MOVIE_FOLDER" ] && [ -n "$DEMO_SHOW_FOLDER" ] \
    || die "README demo poster wall library folder ids are missing"
  curl -sSf --max-time 15 -H "$A" "$URL/Plugins/$GUID/Configuration" \
    | python3 -c '
import json, sys
c = json.load(sys.stdin)
c["LoginBackground"] = "PosterWall"
c["PosterWallLibraryIds"] = sys.argv[1] + "," + sys.argv[2]
print(json.dumps(c))
' "$DEMO_MOVIE_FOLDER" "$DEMO_SHOW_FOLDER" > "$GEN/config.json" \
    || die "could not update README demo poster wall config"
  curl -sSf --max-time 15 -X POST -H "$H" -H "$A" "$URL/Plugins/$GUID/Configuration" \
    -d @"$GEN/config.json" >/dev/null || die "could not save README demo poster wall config"
fi

# Plugin injection and the CSS-only TV endpoint. Capture the bodies instead
# of piping into `grep -q` (with pipefail, grep exiting early can SIGPIPE curl).
INDEX_HTML=$(curl -sSf --max-time 10 "$URL/web/index.html") \
  || die "could not fetch /web/index.html"
case "$INDEX_HTML" in
  *data-jellyflix*) ;;
  *) die "Jellyflix tags are not injected into /web/index.html (plugin not loaded? check logs)" ;;
esac
TV_CSS=$(curl -sSf --max-time 10 "$URL/Jellyflix/tv.css?vt=$(date +%s)") \
  || die "could not fetch /Jellyflix/tv.css"
case "$TV_CSS" in
  *html.layout-tv*) ;;
  *) die "/Jellyflix/tv.css did not return the CSS-only TV stylesheet" ;;
esac

# Container log + state for cleanup.sh and for diagnostics.
"$DOCKER" logs "$CONTAINER" > "$OUT_DIR/jellyfin-setup.log" 2>&1 || true
printf '%s\n' "$ROOT" > "$OUT_DIR/vt-root"
printf '%s\n' "$CONTAINER" > "$OUT_DIR/vt-container"
printf '%s\n' "http://localhost:$PORT" > "$OUT_DIR/vt-url"
cat > "$OUT_DIR/setup.env" <<EOF
VT_ROOT=$ROOT
VT_CONTAINER=$CONTAINER
VT_PORT=$PORT
JF_URL=http://localhost:$PORT
EOF
log "ready: $URL (Jellyflix $VER, Jellyfin image pinned by digest)"
log "movies=$MOVIE_COUNT series=$SERIES_COUNT episodes=$EXPECTED_EPISODES (total $EXPECTED_ITEMS)"
log "log: tests/visual/out/jellyfin-setup.log; stop/clean: bash tests/visual/cleanup.sh"
