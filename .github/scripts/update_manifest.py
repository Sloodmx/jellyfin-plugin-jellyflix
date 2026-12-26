"""Add or refresh one version in the Jellyfin plugin repository manifest.

Design rules (see tests/test_update_manifest.py):
  * An existing manifest is parsed strictly. Missing/empty files are accepted
    only with --init; corrupt JSON or the wrong shape is an error and is never
    silently replaced by [].
  * Plugin metadata (name, description, overview, owner, category, imageUrl)
    comes from build.yaml, the single source of truth.
  * A version is immutable: same version + same checksum is an idempotent
    no-op that keeps the original timestamp/entry; same version + different
    checksum is an error.
  * Versions are sorted numerically descending (1.10.0.0 before 1.9.0.0).
  * Writes are atomic (temp file in the same directory + os.replace) and the
    output is deterministic JSON with indent 2 and a trailing newline.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlparse

try:
    from changelog_section import ChangelogError, extract_changelog_section
except ImportError:  # loaded directly without its directory on sys.path
    import importlib.util

    _spec = importlib.util.spec_from_file_location(
        "_jellyflix_changelog_section", Path(__file__).resolve().with_name("changelog_section.py")
    )
    if _spec is None or _spec.loader is None:
        raise
    _module = importlib.util.module_from_spec(_spec)
    _spec.loader.exec_module(_module)
    ChangelogError = _module.ChangelogError
    extract_changelog_section = _module.extract_changelog_section

GUID = "4f3b7a52-8f0e-4c7a-9a8e-5b1d2c3e4f60"
VERSION_RE = re.compile(r"^\d+\.\d+\.\d+\.\d+$")
MD5_RE = re.compile(r"^[0-9a-fA-F]{32}$")
REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_BUILD_YAML = REPO_ROOT / "build.yaml"
DEFAULT_CHANGELOG = REPO_ROOT / "CHANGELOG.md"


class ManifestError(ValueError):
    """Raised when the manifest, inputs or metadata are invalid."""


class BuildYamlError(ValueError):
    """Raised when build.yaml is missing required metadata."""


def _strip_quotes(value: str) -> str:
    value = value.strip()
    if len(value) >= 2 and value[0] == value[-1] and value[0] in ("'", '"'):
        quote = value[0]
        inner = value[1:-1]
        if quote == '"':
            inner = (
                inner.replace("\\n", "\n")
                .replace("\\t", "\t")
                .replace('\\"', '"')
                .replace("\\\\", "\\")
            )
        else:
            inner = inner.replace("''", "'")
        return inner
    return value


def _is_indented(line: str) -> bool:
    return bool(line) and line[0] in (" ", "\t")


def parse_build_yaml(text: str) -> Dict[str, Any]:
    """Small parser for the top-level Jellyfin build.yaml schema.

    Supports quoted/unquoted scalars, folded (>) and literal (|) block scalars
    and simple block sequences. It intentionally avoids a PyYAML dependency so
    the release scripts run on a stock GitHub runner.
    """
    lines = text.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    data: Dict[str, Any] = {}
    i = 0
    top_key_re = re.compile(r"^([A-Za-z0-9_]+):(?:\s*(.*))?$")
    while i < len(lines):
        line = lines[i]
        if not line.strip() or line.lstrip().startswith("#") or line.strip() in ("---", "..."):
            i += 1
            continue
        if _is_indented(line):
            # Stray indented content outside a block; ignore.
            i += 1
            continue
        match = top_key_re.match(line)
        if not match:
            raise BuildYamlError(f"build.yaml: unsupported top-level line: {line!r}")
        key = match.group(1)
        raw = (match.group(2) or "").strip()
        i += 1
        if raw in (">", ">-", ">+", "|", "|-", "|+"):
            folded = raw.startswith(">")
            block: List[str] = []
            while i < len(lines):
                nxt = lines[i]
                if nxt.strip() == "":
                    block.append("")
                    i += 1
                    continue
                if not _is_indented(nxt):
                    break
                block.append(nxt)
                i += 1
            # Remove trailing blank lines and common indentation.
            while block and block[-1] == "":
                block.pop()
            indent = min((len(b) - len(b.lstrip(" \t")) for b in block if b.strip()), default=0)
            stripped = [b[indent:] if b.strip() else "" for b in block]
            if folded:
                paragraphs: List[str] = []
                current: List[str] = []
                for part in stripped:
                    if part.strip() == "":
                        if current:
                            paragraphs.append(" ".join(s.strip() for s in current))
                            current = []
                    else:
                        current.append(part)
                if current:
                    paragraphs.append(" ".join(s.strip() for s in current))
                data[key] = "\n".join(p for p in paragraphs if p)
            else:
                data[key] = "\n".join(stripped)
            continue
        if raw == "":
            # Could be a block sequence (e.g. artifacts:) or an empty scalar.
            items: List[str] = []
            while i < len(lines):
                nxt = lines[i]
                if nxt.strip() == "":
                    i += 1
                    continue
                if not _is_indented(nxt):
                    break
                stripped_line = nxt.strip()
                if stripped_line.startswith("- "):
                    items.append(_strip_quotes(stripped_line[2:].strip()))
                i += 1
            data[key] = items if items else ""
            continue
        # Quoted or unquoted scalar. Ignore a trailing comment on unquoted values.
        if raw[0] not in ("'", '"'):
            raw = re.sub(r"\s+#.*$", "", raw)
        data[key] = _strip_quotes(raw)
    return data


REQUIRED_METADATA_KEYS = ("name", "description", "overview", "owner", "category")


def metadata_from_build_yaml(build_yaml_text: str) -> Dict[str, str]:
    data = parse_build_yaml(build_yaml_text)
    missing = [key for key in REQUIRED_METADATA_KEYS if not str(data.get(key, "")).strip()]
    if missing:
        raise BuildYamlError(f"build.yaml missing required metadata: {', '.join(missing)}")
    guid = str(data.get("guid", "")).strip()
    if guid and guid != GUID:
        raise BuildYamlError(f"build.yaml guid {guid!r} does not match expected {GUID!r}")
    metadata = {key: str(data[key]).strip() for key in REQUIRED_METADATA_KEYS}
    image_url = str(data.get("imageUrl", "")).strip()
    if image_url:
        metadata["imageUrl"] = image_url
    return metadata


def _validate_version(version: str) -> str:
    value = str(version).strip()
    if not VERSION_RE.match(value):
        raise ManifestError(f"version must match X.Y.Z.W (four numeric parts), got {version!r}")
    return value


def _validate_target_abi(target_abi: str) -> str:
    value = str(target_abi).strip()
    if not VERSION_RE.match(value):
        raise ManifestError(f"targetAbi must match X.Y.Z.W (four numeric parts), got {target_abi!r}")
    return value


def _validate_checksum(checksum: str) -> str:
    value = str(checksum).strip().lower()
    if not MD5_RE.match(value):
        raise ManifestError(f"checksum must be a 32-character hex MD5, got {checksum!r}")
    return value


def _validate_url(url: str) -> str:
    value = str(url).strip()
    parsed = urlparse(value)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise ManifestError(f"source URL must be an absolute http(s) URL, got {url!r}")
    return value


def _version_key(version: str) -> Tuple[int, ...]:
    parts = str(version).split(".")
    if len(parts) != 4 or not all(part.isdigit() for part in parts):
        raise ManifestError(f"invalid version in manifest: {version!r}")
    return tuple(int(part) for part in parts)


def _sort_versions(versions: List[Dict[str, Any]]) -> None:
    # Python's sort is stable: equal keys keep their existing relative order.
    versions.sort(key=lambda item: _version_key(str(item.get("version", ""))), reverse=True)


def validate_manifest_shape(data: Any) -> List[Dict[str, Any]]:
    if not isinstance(data, list):
        raise ManifestError("manifest root must be a JSON array")
    for index, plugin in enumerate(data):
        if not isinstance(plugin, dict):
            raise ManifestError(f"manifest entry #{index} must be an object")
        versions = plugin.get("versions")
        if versions is not None:
            if not isinstance(versions, list):
                raise ManifestError(f"manifest entry #{index} 'versions' must be an array")
            seen: set[str] = set()
            for version_index, entry in enumerate(versions):
                if not isinstance(entry, dict):
                    raise ManifestError(f"manifest entry #{index} version #{version_index} must be an object")
                version_value = entry.get("version")
                if not isinstance(version_value, str):
                    raise ManifestError(f"manifest entry #{index} version #{version_index} has no string version")
                if version_value in seen:
                    raise ManifestError(f"manifest has duplicate version {version_value!r}")
                seen.add(version_value)
    return data


def load_manifest(path: str | Path, init: bool = False) -> List[Dict[str, Any]]:
    manifest_path = Path(path)
    if not manifest_path.exists():
        if init:
            return []
        raise ManifestError(f"manifest not found: {manifest_path} (pass --init only to create a new manifest)")
    try:
        text = manifest_path.read_text(encoding="utf-8")
    except OSError as exc:
        raise ManifestError(f"cannot read manifest {manifest_path}: {exc}") from exc
    if text.strip() == "":
        if init:
            return []
        raise ManifestError(f"manifest is empty: {manifest_path} (pass --init only to create a new manifest)")
    try:
        data = json.loads(text)
    except json.JSONDecodeError as exc:
        raise ManifestError(f"manifest is not valid JSON ({manifest_path}): {exc}") from exc
    # Wrong shape is always an error, even with --init.
    return validate_manifest_shape(data)


def serialize_manifest(manifest: List[Dict[str, Any]]) -> str:
    return json.dumps(manifest, indent=2, ensure_ascii=False) + "\n"


def atomic_write_text(path: str | Path, content: str) -> None:
    """Write content to a temp file in the same directory and atomically replace."""
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=f".{target.name}.", suffix=".tmp", dir=str(target.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(tmp_name, target)
    except BaseException:
        try:
            os.unlink(tmp_name)
        except OSError:
            pass
        raise


def format_timestamp(moment: Optional[datetime] = None) -> str:
    if moment is None:
        moment = datetime.now(timezone.utc)
    elif moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    return moment.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def update_manifest(
    manifest_path: str | Path,
    version: str,
    target_abi: str,
    url: str,
    checksum: str,
    changelog: str,
    build_yaml_text: str,
    *,
    init: bool = False,
    now: Optional[datetime] = None,
) -> Dict[str, Any]:
    """Update the manifest file and return a summary dict.

    The summary has keys: status ('added', 'updated-metadata' or 'unchanged'),
    version, changed (bool), manifest (the in-memory manifest).
    """
    version = _validate_version(version)
    target_abi = _validate_target_abi(target_abi)
    checksum = _validate_checksum(checksum)
    url = _validate_url(url)
    changelog = str(changelog).strip()
    if not changelog:
        raise ManifestError("changelog must not be empty")
    metadata = metadata_from_build_yaml(build_yaml_text)

    manifest = load_manifest(manifest_path, init=init)
    original_text = None
    p = Path(manifest_path)
    if p.exists():
        try:
            original_text = p.read_text(encoding="utf-8")
        except OSError:
            original_text = None

    plugin = next((entry for entry in manifest if entry.get("guid") == GUID), None)
    created_plugin = plugin is None
    if plugin is None:
        plugin = {"guid": GUID, "versions": []}
        manifest.append(plugin)
    if "versions" not in plugin or plugin["versions"] is None:
        plugin["versions"] = []
    if not isinstance(plugin["versions"], list):
        raise ManifestError("manifest plugin 'versions' must be an array")

    metadata_changed = False
    for key, value in metadata.items():
        if plugin.get(key) != value:
            plugin[key] = value
            metadata_changed = True
    # Keep the conventional key order for a brand new plugin object.
    if created_plugin:
        ordered = {
            "guid": GUID,
            "name": plugin["name"],
            "description": plugin["description"],
            "overview": plugin["overview"],
            "owner": plugin["owner"],
            "category": plugin["category"],
        }
        if "imageUrl" in plugin:
            ordered["imageUrl"] = plugin["imageUrl"]
        ordered["versions"] = plugin["versions"]
        for key, value in plugin.items():
            if key not in ordered:
                ordered[key] = value
        manifest[manifest.index(plugin)] = ordered
        plugin = ordered

    versions: List[Dict[str, Any]] = plugin["versions"]
    existing = next((entry for entry in versions if entry.get("version") == version), None)
    if existing is not None:
        existing_checksum = str(existing.get("checksum", "")).strip().lower()
        if existing_checksum != checksum:
            raise ManifestError(
                f"version {version} is already published with checksum {existing_checksum or '<none>'}; "
                f"refusing to replace it with checksum {checksum} (bump the version instead)"
            )
        # Same version + same checksum: keep the original entry and timestamp.
        if metadata_changed or created_plugin:
            status = "updated-metadata"
            changed = True
        else:
            status = "unchanged"
            changed = False
    else:
        entry = {
            "version": version,
            "changelog": changelog,
            "targetAbi": target_abi,
            "sourceUrl": url,
            "checksum": checksum,
            "timestamp": format_timestamp(now),
        }
        versions.append(entry)
        _sort_versions(versions)
        status = "added"
        changed = True

    if changed:
        _sort_versions(versions)
        content = serialize_manifest(manifest)
        if original_text == content:
            changed = False
            status = "unchanged"
        else:
            atomic_write_text(manifest_path, content)

    return {
        "status": status,
        "version": version,
        "changed": changed,
        "manifest": manifest,
    }


def resolve_changelog(
    version: str,
    *,
    changelog_file: Optional[str | Path] = None,
    changelog_text: Optional[str] = None,
    notes_file: Optional[str | Path] = None,
    changelog_version: Optional[str] = None,
    default_changelog_file: Optional[str | Path] = None,
) -> str:
    """Resolve the changelog text for a release.

    Precedence: notes_file (raw text) > changelog_text (inline text or path) >
    changelog_file (CHANGELOG.md, section extracted for the version). If none
    is passed, the repository CHANGELOG.md is used.
    """
    sources = [bool(changelog_file), changelog_text is not None, bool(notes_file)]
    if sum(sources) > 1:
        raise ManifestError("pass only one of --changelog-file, --changelog or --notes-file")

    if notes_file:
        p = Path(notes_file)
        try:
            text = p.read_text(encoding="utf-8")
        except OSError as exc:
            raise ManifestError(f"cannot read notes file {p}: {exc}") from exc
        if not text.strip():
            raise ManifestError(f"notes file is empty: {p}")
        return text.strip()

    if changelog_text is not None:
        candidate = Path(changelog_text) if "\n" not in changelog_text else None
        if candidate is not None:
            try:
                is_file = candidate.is_file()
            except OSError:
                is_file = False
            if is_file:
                return resolve_changelog(
                    version,
                    changelog_file=candidate,
                    changelog_version=changelog_version,
                )
        text = changelog_text
        if text.startswith("## ") or "\n## " in text:
            try:
                return extract_changelog_section(text, changelog_version or version)
            except ChangelogError as exc:
                raise ManifestError(str(exc)) from exc
        if not text.strip():
            raise ManifestError("inline changelog is empty")
        return text.strip()

    target_version = changelog_version or version
    file_path: str | Path
    if changelog_file:
        file_path = changelog_file
    elif default_changelog_file:
        file_path = default_changelog_file
    else:
        raise ManifestError("no changelog source provided")
    p = Path(file_path)
    try:
        text = p.read_text(encoding="utf-8")
    except OSError as exc:
        raise ManifestError(f"cannot read changelog file {p}: {exc}") from exc
    try:
        return extract_changelog_section(text, target_version)
    except ChangelogError as exc:
        raise ManifestError(str(exc)) from exc


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            "Add one version to a Jellyfin plugin repository manifest. "
            "Metadata is read from build.yaml; the changelog is extracted from CHANGELOG.md "
            "for --version unless --notes-file/--changelog is given."
        ),
        epilog=(
            "Example: update_manifest.py --manifest ../manifest/manifest.json --init "
            "--version 1.3.2.4 --target-abi 12.4.0.0 "
            "--url https://github.com/Sloodmx/jellyfin-plugin-jellyflix/releases/download/v1.3.2.4/jellyflix_1.3.2.4.zip "
            "--md5 0123456789abcdef0123456789abcdef --changelog-file CHANGELOG.md"
        ),
    )
    parser.add_argument("--manifest", required=True, help="Path to manifest.json")
    parser.add_argument("--version", required=True, help="Version being published (X.Y.Z.W)")
    parser.add_argument("--target-abi", required=True, help="Jellyfin target ABI version (X.Y.Z.W)")
    parser.add_argument("--url", "--source-url", dest="url", required=True, help="Public release asset URL")
    parser.add_argument("--md5", "--checksum", dest="checksum", required=True, help="MD5 checksum of the release asset")
    parser.add_argument("--build-yaml", "--build-yaml-file", dest="build_yaml", default=str(DEFAULT_BUILD_YAML), help="Path to build.yaml (metadata source)")
    parser.add_argument("--changelog-file", help="Full changelog file; the --version section is extracted")
    parser.add_argument("--changelog-version", help="Version section to extract from --changelog-file (default: --version)")
    parser.add_argument("--changelog", "--changelog-text", dest="changelog", help="Inline changelog text, or a path to a changelog file")
    parser.add_argument("--notes-file", help="File whose raw contents are used as the changelog")
    parser.add_argument("--init", action="store_true", help="Allow creating a missing/empty manifest (corrupt JSON is still an error)")
    parser.add_argument("--quiet", action="store_true", help="Suppress the success status line")
    return parser


def main(argv: Optional[List[str]] = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    try:
        build_yaml_path = Path(args.build_yaml)
        try:
            build_yaml_text = build_yaml_path.read_text(encoding="utf-8")
        except OSError as exc:
            raise ManifestError(f"cannot read build.yaml {build_yaml_path}: {exc}") from exc
        if not any([args.changelog_file, args.changelog is not None, args.notes_file]):
            args.changelog_file = str(DEFAULT_CHANGELOG)
        changelog = resolve_changelog(
            args.version,
            changelog_file=args.changelog_file,
            changelog_text=args.changelog,
            notes_file=args.notes_file,
            changelog_version=args.changelog_version,
        )
        result = update_manifest(
            args.manifest,
            args.version,
            args.target_abi,
            args.url,
            args.checksum,
            changelog,
            build_yaml_text,
            init=args.init,
        )
    except (ManifestError, BuildYamlError, ChangelogError) as exc:
        print(f"update_manifest: error: {exc}", file=sys.stderr)
        return 1
    if not args.quiet:
        print(f"{result['status']}: {result['version']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
