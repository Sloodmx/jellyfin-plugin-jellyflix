#!/usr/bin/env python3
"""Verify that the single source of truth for the plugin version agrees everywhere.

Checks:
  * src/Jellyfin.Plugin.Jellyflix/Jellyfin.Plugin.Jellyflix.csproj has one
    <Version>X.Y.Z.W</Version>, and AssemblyVersion/FileVersion/ProductVersion/
    InformationalVersion are either absent or bound to $(Version) (or the same
    literal).
  * build.yaml has the same version, valid targetAbi, expected guid and the
    metadata required by the plugin catalog (name, description, overview,
    owner, category MoviesAndShows, imageUrl, StreamFlix credit).
  * CHANGELOG.md contains a non-empty section for that exact version.
  * If --tag is passed (release/CI tag), it must be exactly v<version>.
"""

from __future__ import annotations

import argparse
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import List, Optional

REPO_ROOT = Path(__file__).resolve().parents[1]
SCRIPTS_DIR = REPO_ROOT / ".github" / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from changelog_section import ChangelogError, extract_changelog_section  # noqa: E402
from update_manifest import (  # noqa: E402
    GUID,
    VERSION_RE,
    BuildYamlError,
    ManifestError,
    metadata_from_build_yaml,
    parse_build_yaml,
)

TAG_RE = re.compile(r"^v\d+\.\d+\.\d+\.\d+$")
BOUND_PROPERTIES = ("AssemblyVersion", "FileVersion", "ProductVersion", "InformationalVersion")


def _local_name(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]


def read_csproj_version(csproj_path: Path) -> tuple[str, List[str]]:
    errors: List[str] = []
    if not csproj_path.is_file():
        return "", [f"missing csproj: {csproj_path}"]
    try:
        root = ET.parse(csproj_path).getroot()
    except ET.ParseError as exc:
        return "", [f"invalid csproj XML: {exc}"]
    versions: List[str] = []
    bound_values: dict[str, List[str]] = {name: [] for name in BOUND_PROPERTIES}
    for elem in root.iter():
        name = _local_name(elem.tag)
        if name == "Version":
            versions.append((elem.text or "").strip())
        elif name in bound_values:
            bound_values[name].append((elem.text or "").strip())
    if len(versions) != 1:
        errors.append(f"csproj must contain exactly one <Version>, found {len(versions)}")
        version = versions[0] if versions else ""
    else:
        version = versions[0]
    if version and not VERSION_RE.match(version):
        errors.append(f"csproj <Version> must be X.Y.Z.W, got {version!r}")
    if not bound_values["AssemblyVersion"]:
        errors.append("csproj must derive <AssemblyVersion>$(Version)</AssemblyVersion>")
    if not bound_values["FileVersion"]:
        errors.append("csproj must derive <FileVersion>$(Version)</FileVersion>")
    for prop in BOUND_PROPERTIES:
        for value in bound_values[prop]:
            if value not in ("$(Version)", version):
                errors.append(f"csproj <{prop}> must be $(Version) or {version!r}, got {value!r}")
    return version, errors


def check_repository(root: Path = REPO_ROOT, tag: Optional[str] = None) -> List[str]:
    errors: List[str] = []
    root = Path(root)

    csproj = root / "src" / "Jellyfin.Plugin.Jellyflix" / "Jellyfin.Plugin.Jellyflix.csproj"
    version, csproj_errors = read_csproj_version(csproj)
    errors.extend(csproj_errors)

    build_yaml_path = root / "build.yaml"
    if not build_yaml_path.is_file():
        errors.append(f"missing build.yaml: {build_yaml_path}")
    else:
        try:
            text = build_yaml_path.read_text(encoding="utf-8")
            data = parse_build_yaml(text)
            metadata = metadata_from_build_yaml(text)
            if not metadata:
                errors.append("build.yaml metadata is empty")
            yaml_version = str(data.get("version", "")).strip()
            if not VERSION_RE.match(yaml_version):
                errors.append(f"build.yaml version must be X.Y.Z.W, got {yaml_version!r}")
            elif version and yaml_version != version:
                errors.append(f"version mismatch: csproj {version} != build.yaml {yaml_version}")
            target_abi = str(data.get("targetAbi", "")).strip()
            if not VERSION_RE.match(target_abi):
                errors.append(f"build.yaml targetAbi must be X.Y.Z.W, got {target_abi!r}")
            if str(data.get("category", "")).strip() != "MoviesAndShows":
                errors.append("build.yaml category must be 'MoviesAndShows'")
            if not str(data.get("imageUrl", "")).strip():
                errors.append("build.yaml imageUrl is missing")
            for field in ("description", "overview"):
                if "StreamFlix" not in str(data.get(field, "")):
                    errors.append(f"build.yaml {field} must keep the StreamFlix credit")
            if str(data.get("guid", "")).strip() != GUID:
                errors.append(f"build.yaml guid must be {GUID}")
            if not str(data.get("framework", "")).strip():
                errors.append("build.yaml framework is missing")
            artifacts = data.get("artifacts", [])
            if isinstance(artifacts, list) and "Jellyfin.Plugin.Jellyflix.dll" not in artifacts:
                errors.append("build.yaml artifacts must include Jellyfin.Plugin.Jellyflix.dll")
        except (BuildYamlError, ManifestError, OSError) as exc:
            errors.append(f"build.yaml: {exc}")
            yaml_version = ""

    changelog = root / "CHANGELOG.md"
    if version and changelog.is_file():
        try:
            extract_changelog_section(changelog.read_text(encoding="utf-8"), version)
        except (ChangelogError, OSError) as exc:
            errors.append(str(exc))
    elif version and not changelog.is_file():
        errors.append(f"missing CHANGELOG.md: {changelog}")

    if tag is not None:
        if not TAG_RE.match(tag):
            errors.append(f"tag must match ^v[0-9]+\\.[0-9]+\\.[0-9]+\\.[0-9]+$, got {tag!r}")
        elif version and tag != f"v{version}":
            errors.append(f"tag {tag} does not match version v{version}")

    return errors


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Verify plugin version consistency across csproj, build.yaml and CHANGELOG.md.")
    parser.add_argument("--root", default=str(REPO_ROOT), help="Repository root (default: this repository)")
    parser.add_argument("--tag", help="Optional git tag (vX.Y.Z.W); must match the version")
    args = parser.parse_args(argv)
    errors = check_repository(Path(args.root), tag=args.tag)
    if errors:
        for error in errors:
            print(f"verify_versions: error: {error}", file=sys.stderr)
        return 1
    print(f"versions ok: {args.tag or ''}".strip())
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
