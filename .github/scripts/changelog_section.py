"""Extract one version section from CHANGELOG.md (stdlib only).

Headings look like:

    ## [1.3.2.4] - 2026-12-22
    ## 1.3.2.4
    ## [Unreleased]

A section ends at the next level-2 heading outside a fenced code block.
Duplicate headings for the requested version are an error, not a silent pick.
"""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path
from typing import List, Optional, Tuple

HEADING_RE = re.compile(r"^##\s+(?:\[(?P<bracketed>[^\]]+)\]|(?P<plain>[^\s]+))(?:\s+-\s+.*)?\s*$")
FENCE_RE = re.compile(r"^\s{0,3}(?P<fence>`{3,}|~{3,})(?P<info>.*)$")


class ChangelogError(ValueError):
    """Raised when a changelog section is missing, empty or duplicated."""


def _normalize_label(label: str) -> str:
    value = label.strip()
    if value.startswith("[") and value.endswith("]"):
        value = value[1:-1].strip()
    if value.lower() == "unreleased":
        return "unreleased"
    return value


def _iter_lines_outside_fences(text: str):
    """Yield (line_number, line, in_fence) for every line in text."""
    fence_char: Optional[str] = None
    fence_len = 0
    for number, line in enumerate(text.splitlines(), start=1):
        line_no_cr = line.rstrip("\r")
        match = FENCE_RE.match(line_no_cr)
        if match:
            marker = match.group("fence")
            char = marker[0]
            if fence_char is None:
                # A backtick fence's info string may not contain backticks.
                if char == "`" and "`" in match.group("info"):
                    pass
                else:
                    fence_char = char
                    fence_len = len(marker)
                    yield number, line_no_cr, True
                    continue
            elif char == fence_char and len(marker) >= fence_len and not match.group("info").strip():
                fence_char = None
                fence_len = 0
                yield number, line_no_cr, True
                continue
        yield number, line_no_cr, fence_char is not None


def _split_sections(text: str) -> List[Tuple[str, str, List[str]]]:
    """Return [(normalized_label, heading_line, body_lines)] outside fences."""
    sections: List[Tuple[str, str, List[str]]] = []
    current_label: Optional[str] = None
    current_heading = ""
    current_body: List[str] = []
    for _, line, in_fence in _iter_lines_outside_fences(text):
        if not in_fence:
            match = HEADING_RE.match(line)
            if match:
                if current_label is not None:
                    sections.append((current_label, current_heading, current_body))
                raw_label = match.group("bracketed") or match.group("plain") or ""
                current_label = _normalize_label(raw_label)
                current_heading = line.rstrip()
                current_body = []
                continue
            if line.startswith("## "):
                # A level-2 heading that is not a version heading still ends
                # the previous section.
                if current_label is not None:
                    sections.append((current_label, current_heading, current_body))
                    current_label = None
                    current_heading = ""
                    current_body = []
                continue
        if current_label is not None:
            current_body.append(line)
    if current_label is not None:
        sections.append((current_label, current_heading, current_body))
    return sections


def extract_changelog_section(changelog_text: str, version: str) -> str:
    """Return the body of the section for *version*.

    Raises ChangelogError when the section is missing, empty or duplicated.
    """
    wanted = _normalize_label(str(version))
    if not wanted:
        raise ChangelogError("version is required")
    matches = [section for section in _split_sections(changelog_text) if section[0].lower() == wanted.lower()]
    if not matches:
        raise ChangelogError(f"CHANGELOG.md has no section for version {version!r}")
    if len(matches) > 1:
        lines = ", ".join(str(line_no) for line_no in _heading_line_numbers(changelog_text, wanted))
        raise ChangelogError(f"CHANGELOG.md has duplicate sections for version {version!r} (lines {lines})")
    body = "\n".join(matches[0][2]).strip()
    if not body:
        raise ChangelogError(f"CHANGELOG.md section for version {version!r} is empty")
    return body


def _heading_line_numbers(changelog_text: str, wanted: str) -> List[int]:
    numbers: List[int] = []
    for number, line, in_fence in _iter_lines_outside_fences(changelog_text):
        if in_fence:
            continue
        match = HEADING_RE.match(line)
        if match:
            raw_label = match.group("bracketed") or match.group("plain") or ""
            if _normalize_label(raw_label).lower() == wanted.lower():
                numbers.append(number)
    return numbers


def extract_changelog_section_from_file(path: str | Path, version: str) -> str:
    p = Path(path)
    try:
        text = p.read_text(encoding="utf-8")
    except OSError as exc:
        raise ChangelogError(f"cannot read changelog {p}: {exc}") from exc
    return extract_changelog_section(text, version)


def main(argv: Optional[List[str]] = None) -> int:
    repo_root = Path(__file__).resolve().parents[2]
    parser = argparse.ArgumentParser(
        description="Extract one version section from CHANGELOG.md and print it (or write it with --output).",
    )
    parser.add_argument("--version", help="Version to extract, e.g. 1.3.2.4 or Unreleased (or pass it as a positional argument)")
    parser.add_argument("positional_version", nargs="?", help=argparse.SUPPRESS)
    parser.add_argument(
        "--file",
        "--changelog-file",
        dest="file",
        default=str(repo_root / "CHANGELOG.md"),
        help="Path to CHANGELOG.md (default: repository CHANGELOG.md)",
    )
    parser.add_argument("--output", "-o", help="Write the section to this file instead of stdout")
    args = parser.parse_args(argv)
    version = args.version or args.positional_version
    if not version:
        parser.error("a version is required (--version X.Y.Z.W or Unreleased)")
    args.version = version
    try:
        section = extract_changelog_section_from_file(args.file, args.version)
    except ChangelogError as exc:
        print(f"changelog_section: {exc}", file=sys.stderr)
        return 1
    if args.output:
        out = Path(args.output)
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(section + "\n", encoding="utf-8", newline="\n")
    else:
        sys.stdout.write(section + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
