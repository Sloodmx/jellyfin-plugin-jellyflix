#!/usr/bin/env python3
"""Generate build-info.json metadata for Jellyflix release assets.

The metadata describes the updater channel ("latest" for stable releases,
"dev" for rolling dev builds), the plugin version and commit, and the
SHA-256 hashes of the published plugin DLL and release ZIP.

Schema (exact keys, camelCase):
{
  "channel": "latest" | "dev",
  "version": "X.Y.Z.W",
  "commit": "<git sha>",
  "dllSha256": "<lowercase hex>",
  "zipSha256": "<lowercase hex>",
  "zipName": "jellyflix_X.Y.Z.W.zip" | "jellyflix-dev.zip",
  "builtAt": "YYYY-MM-DDTHH:MM:SSZ"
}
"""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import os
import re
import sys
import tempfile
from pathlib import Path
from typing import Optional

VERSION_RE = re.compile(r"\d+\.\d+\.\d+\.\d+\Z")
COMMIT_RE = re.compile(r"[0-9a-fA-F]{7,40}\Z")
CHANNELS = ("latest", "dev")
BUILT_AT_RE = re.compile(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z\Z")
ZIP_NAME_RE = re.compile(r"[A-Za-z0-9][A-Za-z0-9._-]*\Z")


class BuildInfoError(ValueError):
    """Raised when build-info inputs are invalid."""


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def validate_zip_name(zip_name: str) -> str:
    if (
        not zip_name
        or not ZIP_NAME_RE.fullmatch(zip_name)
        or Path(zip_name).name != zip_name
    ):
        raise BuildInfoError(f"zip name must be a simple basename, got {zip_name!r}")
    return zip_name


def expected_zip_name(channel: str, version: str) -> str:
    if channel == "dev":
        return "jellyflix-dev.zip"
    return f"jellyflix_{version}.zip"


def build_info(
    channel: str,
    version: str,
    commit: str,
    dll_path: Path,
    zip_path: Path,
    zip_name: str,
    built_at: Optional[str] = None,
) -> dict:
    if channel not in CHANNELS:
        raise BuildInfoError(f"channel must be one of {', '.join(CHANNELS)}, got {channel!r}")
    if not VERSION_RE.fullmatch(version):
        raise BuildInfoError(f"version must be X.Y.Z.W, got {version!r}")
    if not COMMIT_RE.fullmatch(commit):
        raise BuildInfoError(f"commit must be 7-40 hex characters, got {commit!r}")
    normalized_commit = commit.lower()
    validate_zip_name(zip_name)
    expected_name = expected_zip_name(channel, version)
    if zip_name != expected_name:
        raise BuildInfoError(
            f"zip name for channel {channel!r} must be {expected_name!r}, got {zip_name!r}"
        )
    if not built_at:
        built_at = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    elif not BUILT_AT_RE.fullmatch(built_at):
        raise BuildInfoError(f"built-at must be UTC YYYY-MM-DDTHH:MM:SSZ, got {built_at!r}")
    dll_path = Path(dll_path)
    zip_path = Path(zip_path)
    if not dll_path.is_file():
        raise BuildInfoError(f"plugin DLL not found: {dll_path}")
    if not zip_path.is_file():
        raise BuildInfoError(f"release zip not found: {zip_path}")
    if zip_path.name != zip_name:
        raise BuildInfoError(
            f"release zip basename {zip_path.name!r} does not match zip name {zip_name!r}"
        )
    return {
        "channel": channel,
        "version": version,
        "commit": normalized_commit,
        "dllSha256": sha256_file(dll_path),
        "zipSha256": sha256_file(zip_path),
        "zipName": zip_name,
        "builtAt": built_at,
    }


def write_json_atomic(data: dict, output_path: Path) -> Path:
    output_path = Path(output_path)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    serialized = json.dumps(data, indent=2) + "\n"
    tmp_path: Optional[Path] = None
    try:
        with tempfile.NamedTemporaryFile(
            "w",
            encoding="utf-8",
            dir=output_path.parent,
            prefix=output_path.name + ".",
            suffix=".tmp",
            delete=False,
        ) as handle:
            tmp_path = Path(handle.name)
            handle.write(serialized)
            handle.flush()
            os.fsync(handle.fileno())
        tmp_path.replace(output_path)
    except OSError:
        if tmp_path is not None:
            try:
                tmp_path.unlink()
            except OSError:
                pass
        raise
    return output_path


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Generate build-info.json for a Jellyflix release asset.")
    parser.add_argument("--channel", required=True, choices=CHANNELS, help="Updater channel")
    parser.add_argument("--version", required=True, help="Plugin version X.Y.Z.W")
    parser.add_argument("--commit", required=True, help="Git commit SHA (7-40 hex characters)")
    parser.add_argument("--dll", required=True, help="Path to Jellyfin.Plugin.Jellyflix.dll")
    parser.add_argument("--zip", required=True, help="Path to the published release zip")
    parser.add_argument("--zip-name", required=True, help="Published zip asset filename")
    parser.add_argument("--output", required=True, help="Output path for build-info.json")
    parser.add_argument("--built-at", default=None, help="Build timestamp (UTC YYYY-MM-DDTHH:MM:SSZ; default: now)")
    args = parser.parse_args(argv)
    try:
        data = build_info(
            channel=args.channel,
            version=args.version,
            commit=args.commit,
            dll_path=Path(args.dll),
            zip_path=Path(args.zip),
            zip_name=args.zip_name,
            built_at=args.built_at,
        )
        output_path = write_json_atomic(data, Path(args.output))
        json.loads(output_path.read_text(encoding="utf-8"))
    except (BuildInfoError, OSError, ValueError) as exc:
        print(f"build_info: error: {exc}", file=sys.stderr)
        return 1
    print(f"output={output_path}")
    print(f"channel={data['channel']}")
    print(f"version={data['version']}")
    print(f"commit={data['commit']}")
    print(f"dll_sha256={data['dllSha256']}")
    print(f"zip_sha256={data['zipSha256']}")
    print(f"zip_name={data['zipName']}")
    print(f"built_at={data['builtAt']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
