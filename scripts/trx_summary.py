#!/usr/bin/env python3
"""Append a compact Markdown summary of dotnet TRX test results to a stream/file.

Usage: scripts/trx_summary.py TestResults/*.trx
Prints Markdown to stdout (CI redirects it to $GITHUB_STEP_SUMMARY).
"""

from __future__ import annotations

import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import List


def summarize(paths: List[str]) -> str:
    lines: List[str] = ["## .NET test results", ""]
    found = False
    total = passed = failed = skipped = 0
    failures: List[str] = []
    for raw in paths:
        path = Path(raw)
        if not path.is_file():
            continue
        found = True
        try:
            root = ET.parse(path).getroot()
        except ET.ParseError as exc:
            lines.append(f"- could not parse `{path}`: {exc}")
            continue
        # xUnit / Microsoft.Testing TRX namespace is usually empty, but strip any ns.
        def local(tag: str) -> str:
            return tag.rsplit("}", 1)[-1]

        counters = None
        for elem in root.iter():
            if local(elem.tag) == "Counters":
                counters = elem
                break
        counter_failed = 0
        if counters is not None:
            total += int(counters.attrib.get("total", 0))
            passed += int(counters.attrib.get("passed", 0))
            counter_failed += int(counters.attrib.get("failed", 0))
            # Some runners count errors separately; include them in failures.
            counter_failed += int(counters.attrib.get("error", 0))
            skipped += int(counters.attrib.get("notExecuted", 0))
        result_failed = 0
        for elem in root.iter():
            if local(elem.tag) != "UnitTestResult":
                continue
            outcome = elem.attrib.get("outcome", "")
            if outcome.lower() not in ("passed", "notexecuted"):
                # Includes Failed, Error, Timeout, Aborted and any other
                # non-passing outcome not accounted for by the failed counter.
                result_failed += 1
                name = elem.attrib.get("testName", "<unknown>")
                message = ""
                for child in elem.iter():
                    if local(child.tag) == "Message" and child.text:
                        message_lines = [
                            line.strip() for line in child.text.splitlines() if line.strip()
                        ]
                        if message_lines:
                            message = message_lines[0][:240]
                        break
                failures.append(f"  - `{name}`: {message}" if message else f"  - `{name}`")
        failed += max(counter_failed, result_failed)
    if not found:
        lines.append("No TRX files found.")
        return "\n".join(lines) + "\n"
    lines.append(f"- Total: {total}, passed: {passed}, failed: {failed}, skipped: {skipped}")
    if failures:
        lines.append("")
        lines.append("### Failed tests")
        lines.extend(failures[:50])
        if len(failures) > 50:
            lines.append(f"- ... and {len(failures) - 50} more")
    return "\n".join(lines) + "\n"


def main(argv: List[str]) -> int:
    sys.stdout.write(summarize(argv[1:]))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
