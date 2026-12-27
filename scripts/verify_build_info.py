#!/usr/bin/env python3
"""Verify a build-info.json file against its channel, version, commit and files.

Checks the exact schema produced by scripts/build_info.py, the channel/version/
commit/zipName fields, the builtAt format and the SHA-256 hashes of both the
plugin DLL and the release ZIP. Used before uploading or publishing release
assets so a mismatched or corrupt artifact is never published.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional

from build_info import (
    BUILT_AT_RE,
    CHANNELS,
    COMMIT_RE,
    VERSION_RE,
    expected_zip_name,
    sha256_file,
)

EXPECTED_KEYS = (
    "channel",
    "version",
    "commit",
    "dllSha256",
    "zipSha256",
    "zipName",
    "builtAt",
)
SHA256_RE = re.compile(r"[0-9a-f]{64}\Z")


def verify_build_info_data(
    data: Any,
    *,
    channel: str,
    version: str,
    commit: str,
    dll_path: Optional[Path] = None,
    zip_path: Optional[Path] = None,
) -> List[str]:
    errors: List[str] = []
    if not isinstance(data, dict):
        return ["build-info must be a JSON object"]
    if set(data.keys()) != set(EXPECTED_KEYS):
        missing = sorted(set(EXPECTED_KEYS) - set(data.keys()))
        extra = sorted(set(data.keys()) - set(EXPECTED_KEYS))
        if missing:
            errors.append(f"missing build-info keys: {', '.join(missing)}")
        if extra:
            errors.append(f"unexpected build-info keys: {', '.join(extra)}")

    if channel not in CHANNELS:
        errors.append(f"expected channel is invalid: {channel!r}")
    if not VERSION_RE.fullmatch(str(version)):
        errors.append(f"expected version must be X.Y.Z.W, got {version!r}")
    if not COMMIT_RE.fullmatch(str(commit)):
        errors.append(f"expected commit must be 7-40 hex characters, got {commit!r}")

    actual_channel = data.get("channel")
    if actual_channel != channel:
        errors.append(f"channel mismatch: got {actual_channel!r}, expected {channel!r}")
    actual_version = data.get("version")
    if actual_version != version:
        errors.append(f"version mismatch: got {actual_version!r}, expected {version!r}")
    actual_commit = data.get("commit")
    if not isinstance(actual_commit, str) or not COMMIT_RE.fullmatch(actual_commit):
        errors.append(f"commit is invalid: {actual_commit!r}")
    elif actual_commit.lower() != str(commit).lower():
        errors.append(f"commit mismatch: got {actual_commit!r}, expected {commit!r}")

    if channel in CHANNELS and VERSION_RE.fullmatch(str(version)):
        wanted_zip_name = expected_zip_name(channel, version)
        actual_zip_name = data.get("zipName")
        if actual_zip_name != wanted_zip_name:
            errors.append(
                f"zipName mismatch: got {actual_zip_name!r}, expected {wanted_zip_name!r}"
            )
    else:
        actual_zip_name = data.get("zipName")
        if not isinstance(actual_zip_name, str) or not actual_zip_name:
            errors.append(f"zipName is invalid: {actual_zip_name!r}")

    built_at = data.get("builtAt")
    if not isinstance(built_at, str) or not BUILT_AT_RE.fullmatch(built_at):
        errors.append(f"builtAt must be UTC YYYY-MM-DDTHH:MM:SSZ, got {built_at!r}")

    for key in ("dllSha256", "zipSha256"):
        value = data.get(key)
        if not isinstance(value, str) or not SHA256_RE.fullmatch(value):
            errors.append(f"{key} must be 64 lowercase hex characters, got {value!r}")

    if zip_path is not None:
        zip_path = Path(zip_path)
        if not zip_path.is_file():
            errors.append(f"release zip not found: {zip_path}")
        else:
            if isinstance(actual_zip_name, str) and zip_path.name != actual_zip_name:
                errors.append(
                    f"release zip basename {zip_path.name!r} does not match zipName {actual_zip_name!r}"
                )
            actual_zip_sha = sha256_file(zip_path)
            if data.get("zipSha256") != actual_zip_sha:
                errors.append("zipSha256 does not match sha256 of the release zip")

    if dll_path is not None:
        dll_path = Path(dll_path)
        if not dll_path.is_file():
            errors.append(f"plugin DLL not found: {dll_path}")
        else:
            actual_dll_sha = sha256_file(dll_path)
            if data.get("dllSha256") != actual_dll_sha:
                errors.append("dllSha256 does not match sha256 of the plugin DLL")

    return errors


def verify_build_info_file(
    info_path: Path,
    *,
    channel: str,
    version: str,
    commit: str,
    dll_path: Path,
    zip_path: Path,
) -> List[str]:
    info_path = Path(info_path)
    if not info_path.is_file():
        return [f"build-info not found: {info_path}"]
    try:
        data = json.loads(info_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        return [f"cannot parse build-info {info_path}: {exc}"]
    return verify_build_info_data(
        data,
        channel=channel,
        version=version,
        commit=commit,
        dll_path=dll_path,
        zip_path=zip_path,
    )


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Verify a Jellyflix build-info.json and artifact hashes.")
    parser.add_argument("--info", required=True, help="Path to build-info.json")
    parser.add_argument("--channel", required=True, choices=CHANNELS, help="Expected updater channel")
    parser.add_argument("--version", required=True, help="Expected plugin version X.Y.Z.W")
    parser.add_argument("--commit", required=True, help="Expected git commit SHA")
    parser.add_argument("--dll", required=True, help="Path to Jellyfin.Plugin.Jellyflix.dll")
    parser.add_argument("--zip", required=True, help="Path to the release ZIP")
    args = parser.parse_args(argv)

    errors = verify_build_info_file(
        Path(args.info),
        channel=args.channel,
        version=args.version,
        commit=args.commit,
        dll_path=Path(args.dll),
        zip_path=Path(args.zip),
    )
    if errors:
        for error in errors:
            print(f"verify_build_info: error: {error}", file=sys.stderr)
        return 1
    data: Dict[str, Any] = json.loads(Path(args.info).read_text(encoding="utf-8"))
    print(
        f"build-info verified: channel={data['channel']} version={data['version']} "
        f"zip={data['zipName']} dll_sha256={data['dllSha256']} zip_sha256={data['zipSha256']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
