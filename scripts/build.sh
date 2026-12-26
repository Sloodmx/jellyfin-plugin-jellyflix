#!/usr/bin/env bash
# Unified Jellyflix build: JS deps/checks, Python script tests, locked .NET
# restore/build/test (which also builds the embedded web bundles) and the
# deterministic release ZIP in out/jellyflix_VERSION.zip.
#
# Usage: scripts/build.sh [--skip-npm] [--skip-checks] [--skip-dotnet-tests] [--skip-package]
set -euo pipefail
cd "$(dirname "$0")/.."

SKIP_NPM=0
SKIP_CHECKS=0
SKIP_DOTNET_TESTS=0
SKIP_PACKAGE=0

usage() {
  cat <<'EOF'
Usage: scripts/build.sh [options]

Options:
  --skip-npm            Do not run npm ci (node_modules must already exist)
  --skip-checks         Skip JS lint/check/tests, Python tests and version check
  --skip-dotnet-tests   Build but do not run dotnet test
  --skip-package        Do not create the deterministic ZIP in out/
  -h, --help            Show this help
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --skip-npm) SKIP_NPM=1 ;;
    --skip-checks) SKIP_CHECKS=1 ;;
    --skip-dotnet-tests) SKIP_DOTNET_TESTS=1 ;;
    --skip-package) SKIP_PACKAGE=1 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "build.sh: unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
  shift
done

export DOTNET_CLI_TELEMETRY_OPTOUT=1
export DOTNET_NOLOGO=1
export NPM_CONFIG_AUDIT=false
export NPM_CONFIG_FUND=false

if ! command -v node >/dev/null 2>&1; then
  echo "build.sh: node is required (Node 24+)" >&2
  exit 1
fi
if ! command -v dotnet >/dev/null 2>&1; then
  echo "build.sh: dotnet is required (.NET SDK from global.json)" >&2
  exit 1
fi

if [[ "$SKIP_NPM" -eq 0 ]]; then
  echo "==> npm ci"
  npm ci --no-audit --no-fund
fi

if [[ "$SKIP_CHECKS" -eq 0 ]]; then
  echo "==> web checks"
  node scripts/check-web.mjs
  echo "==> lint"
  npm run lint
  echo "==> JS unit tests"
  node --test tests/js/*.test.mjs
  echo "==> Python script tests"
  python3 -m unittest discover -s tests -p 'test_*.py' -v
  echo "==> version consistency"
  python3 scripts/verify_versions.py
fi

echo "==> dotnet restore (locked)"
dotnet restore Jellyfin.Plugin.Jellyflix.slnx --locked-mode

echo "==> dotnet build"
dotnet build Jellyfin.Plugin.Jellyflix.slnx -c Release --no-restore

if [[ "$SKIP_DOTNET_TESTS" -eq 0 ]]; then
  echo "==> dotnet test"
  dotnet test Jellyfin.Plugin.Jellyflix.slnx -c Release --no-build
fi

if [[ "$SKIP_PACKAGE" -eq 0 ]]; then
  echo "==> package (deterministic ZIP)"
  rm -f out/jellyflix_*.zip
  python3 scripts/package.py --out out
fi
