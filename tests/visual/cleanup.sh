#!/usr/bin/env bash
# Stop the throwaway Jellyfin started by setup.sh and remove its temporary
# work directory. Safe to run when nothing is running. Override the docker
# command with DOCKER=... if needed.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
OUT_DIR="$SCRIPT_DIR/out"
DOCKER="${DOCKER:-docker}"

if command -v "$DOCKER" >/dev/null 2>&1; then
  if [ -f "$OUT_DIR/vt-container" ]; then
    CONTAINER="$(cat "$OUT_DIR/vt-container")"
  else
    CONTAINER="${VT_CONTAINER:-jf-vt}"
  fi
  if [ -n "$CONTAINER" ]; then
    "$DOCKER" rm -f "$CONTAINER" >/dev/null 2>&1 || true
    echo "cleanup.sh: removed container ${CONTAINER} (if it existed)"
  fi
fi

if [ -f "$OUT_DIR/vt-root" ]; then
  root="$(cat "$OUT_DIR/vt-root")"
  if [ -n "$root" ] && [ -d "$root" ] && [ -f "$root/.jellyflix-visual-work" ]; then
    # Same safety checks as setup.sh before deleting anything.
    rp="$(realpath -m -- "$root")"
    home_rp="$(realpath -m -- "$HOME")"
    repo_rp="$(realpath -m -- "$REPO_ROOT")"
    comps=$(printf '%s' "$rp" | awk -F/ '{n=0; for(i=1;i<=NF;i++) if($i!="") n++; print n}')
    if [ "$rp" = "/" ] || [ "$rp" = "$home_rp" ] || [ "$rp" = "$repo_rp" ] || [ "$comps" -lt 2 ] \
       || { [ "${rp#"$repo_rp"/}" != "$rp" ]; }; then
      echo "cleanup.sh: refusing to remove unsafe path: $rp" >&2
      exit 1
    fi
    chmod -R a+rwX "$rp" 2>/dev/null || sudo -n chmod -R a+rwX "$rp" 2>/dev/null || true
    rm -rf "$rp" 2>/dev/null || sudo -n rm -rf "$rp" 2>/dev/null || {
      echo "cleanup.sh: WARNING: could not remove $rp" >&2
      exit 1
    }
    echo "cleanup.sh: removed work directory $rp"
  fi
fi

rm -f "$OUT_DIR/vt-root" "$OUT_DIR/vt-container" "$OUT_DIR/vt-url" "$OUT_DIR/setup.env"
