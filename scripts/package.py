#!/usr/bin/env python3
"""Create a deterministic release ZIP for Jellyflix.

Archive entries are sorted, timestamps are fixed at 1980-01-01 00:00:00,
permissions are normalized, and compression is deterministic. Running the
script twice on the same DLL/LICENSE files produces byte-identical archives.

Contents: Jellyfin.Plugin.Jellyflix.dll, LICENSE, Inter-LICENSE.txt and
THIRD_PARTY_NOTICES.txt when present.
"""

from __future__ import annotations

import argparse
import hashlib
import re
import sys
import zipfile
from pathlib import Path
from typing import Dict, List, Optional, Tuple

REPO_ROOT = Path(__file__).resolve().parents[1]
VERSION_RE = re.compile(r"^\d+\.\d+\.\d+\.\d+$")


def read_version(root: Path) -> str:
    build_yaml = root / "build.yaml"
    if build_yaml.is_file():
        for line in build_yaml.read_text(encoding="utf-8").splitlines():
            match = re.match(r'^version:\s*"?([^"\s]+)"?\s*$', line)
            if match:
                version = match.group(1)
                if not VERSION_RE.match(version):
                    raise ValueError(f"invalid version in build.yaml: {version!r}")
                return version
    csproj = root / "src" / "Jellyfin.Plugin.Jellyflix" / "Jellyfin.Plugin.Jellyflix.csproj"
    if csproj.is_file():
        match = re.search(r"<Version>([^<]+)</Version>", csproj.read_text(encoding="utf-8"))
        if match and VERSION_RE.match(match.group(1).strip()):
            return match.group(1).strip()
    raise ValueError("cannot determine plugin version from build.yaml or csproj")


def collect_entries(root: Path, dll_path: Path) -> List[Tuple[str, Path]]:
    if not dll_path.is_file():
        raise FileNotFoundError(f"plugin DLL not found: {dll_path}")
    entries: Dict[str, Path] = {"Jellyfin.Plugin.Jellyflix.dll": dll_path}
    required = [
        ("LICENSE", root / "LICENSE"),
        ("Inter-LICENSE.txt", root / "src" / "Jellyfin.Plugin.Jellyflix" / "Web" / "fonts" / "Inter-LICENSE.txt"),
    ]
    for name, source in required:
        if not source.is_file():
            raise FileNotFoundError(f"required release file not found: {source}")
        entries[name] = source
    third_party = root / "THIRD_PARTY_NOTICES.txt"
    if third_party.is_file():
        entries["THIRD_PARTY_NOTICES.txt"] = third_party
    return sorted(entries.items(), key=lambda item: item[0])


def build_zip(root: Path, dll_path: Path, output_zip: Path) -> Path:
    entries = collect_entries(root, dll_path)
    output_zip.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = output_zip.with_name(output_zip.name + ".tmp")
    with zipfile.ZipFile(tmp_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for arcname, source in entries:
            info = zipfile.ZipInfo(arcname, date_time=(1980, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.create_system = 3  # Unix
            info.external_attr = (0o100644 & 0xFFFF) << 16
            info.internal_attr = 0
            info.flag_bits = 0
            info.extra = b""
            info.comment = b""
            archive.writestr(info, source.read_bytes(), compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    tmp_path.replace(output_zip)
    return output_zip


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Build the deterministic Jellyflix release ZIP (out/jellyflix_VERSION.zip).")
    parser.add_argument("--root", default=str(REPO_ROOT), help="Repository root")
    parser.add_argument("--out", default=None, help="Output directory (default: <root>/out)")
    parser.add_argument("--dll", default=None, help="Path to Jellyfin.Plugin.Jellyflix.dll")
    parser.add_argument("--version", default=None, help="Override version (default: build.yaml)")
    args = parser.parse_args(argv)
    root = Path(args.root).resolve()
    try:
        version = args.version or read_version(root)
        if not VERSION_RE.match(version):
            raise ValueError(f"invalid version: {version!r}")
        out_dir = Path(args.out).resolve() if args.out else root / "out"
        dll = Path(args.dll).resolve() if args.dll else root / "src" / "Jellyfin.Plugin.Jellyflix" / "bin" / "Release" / "net10.0" / "Jellyfin.Plugin.Jellyflix.dll"
        output_zip = out_dir / f"jellyflix_{version}.zip"
        build_zip(root, dll, output_zip)
    except (OSError, ValueError, FileNotFoundError) as exc:
        print(f"package: error: {exc}", file=sys.stderr)
        return 1
    data = output_zip.read_bytes()
    md5 = hashlib.md5(data).hexdigest()
    sha256 = hashlib.sha256(data).hexdigest()
    print(f"zip={output_zip}")
    print(f"version={version}")
    print(f"md5={md5}")
    print(f"sha256={sha256}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
