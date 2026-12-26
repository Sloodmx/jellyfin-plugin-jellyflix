import sys
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO_ROOT / ".github" / "scripts"))

from changelog_section import ChangelogError, extract_changelog_section  # noqa: E402

def _repository_version():
    import re

    csproj = REPO_ROOT / "src" / "Jellyfin.Plugin.Jellyflix" / "Jellyfin.Plugin.Jellyflix.csproj"
    match = re.search(r"<Version>([^<]+)</Version>", csproj.read_text(encoding="utf-8"))
    return match.group(1).strip()


SAMPLE = """# Changelog

Intro text.

## [Unreleased]

### Added
- future item

## [1.3.2.4] - 2026-12-22

### Added
- Setting "Default audio version".

### Removed
- "What to watch?".

## 1.3.2.3 - 2026-12-22

### Added
- TV layout.

## [1.3.2.2] - 2026-12-16

### Fixed
- One fix.

```md
## [9.9.9.9] - inside a code fence
### Added
- not a real section
```

- Still part of 1.3.2.2 after the fence.

## [1.3.2.4] - 2026-12-22

duplicate section
"""


class ChangelogSectionTests(unittest.TestCase):
    def test_simple_extraction(self):
        text = """# Changelog

## [1.3.2.4] - 2026-12-22

### Added
- One item.

### Fixed
- Two item.

## [1.3.2.3] - 2026-12-22

### Added
- Older.
"""
        section = extract_changelog_section(text, "1.3.2.4")
        self.assertIn("One item.", section)
        self.assertIn("- Two item.", section)
        self.assertNotIn("Older.", section)
        self.assertTrue(section.startswith("### Added"))
        self.assertTrue(section.endswith("- Two item."))

    def test_accepts_plain_heading_and_unreleased(self):
        text = """## [Unreleased]
- pending

## 1.2.3.4 - 2026-01-01
Body for plain heading.

## [0.1.0.0]
Last body.
"""
        self.assertEqual(extract_changelog_section(text, "Unreleased"), "- pending")
        self.assertEqual(extract_changelog_section(text, "1.2.3.4"), "Body for plain heading.")
        self.assertEqual(extract_changelog_section(text, "0.1.0.0"), "Last body.")

    def test_duplicate_heading_is_an_error(self):
        text = "## [1.0.0.0] - 2026-01-01\nA\n\n## [1.0.0.0] - 2026-01-02\nB\n"
        with self.assertRaises(ChangelogError) as ctx:
            extract_changelog_section(text, "1.0.0.0")
        self.assertIn("duplicate", str(ctx.exception))

    def test_missing_and_empty_sections_are_errors(self):
        with self.assertRaises(ChangelogError):
            extract_changelog_section("## [1.0.0.0]\nA\n", "2.0.0.0")
        with self.assertRaises(ChangelogError):
            extract_changelog_section("## [1.0.0.0]\n\n## [0.9.0.0]\nB\n", "1.0.0.0")

    def test_headings_inside_code_fences_are_ignored(self):
        text = """## [1.0.0.0] - 2026-01-01
Intro
```md
## [2.0.0.0] - fake
not a section
```
Tail text
## [0.9.0.0] - 2026-01-01
Older
"""
        section = extract_changelog_section(text, "1.0.0.0")
        self.assertIn("Tail text", section)
        self.assertIn("## [2.0.0.0] - fake", section)
        self.assertNotIn("Older", section)
        with self.assertRaises(ChangelogError):
            extract_changelog_section(text, "2.0.0.0")

    def test_sample_duplicate_detected(self):
        with self.assertRaises(ChangelogError):
            extract_changelog_section(SAMPLE, "1.3.2.4")
        # 1.3.2.2 keeps the fenced heading and text after the fence in its body.
        section = extract_changelog_section(SAMPLE, "1.3.2.3")
        self.assertEqual(section, "### Added\n- TV layout.")
        with self.assertRaises(ChangelogError):
            extract_changelog_section(SAMPLE.replace("## [9.9.9.9] - inside a code fence", "### fenced"), "9.9.9.9")

    def test_repository_changelog_has_current_version(self):
        changelog = (REPO_ROOT / "CHANGELOG.md").read_text(encoding="utf-8")
        version = _repository_version()
        section = extract_changelog_section(changelog, version)
        self.assertIn("Default audio version", extract_changelog_section(changelog, "1.3.2.4"))
        self.assertNotIn("- unreleased", changelog)
        if "## [Unreleased]" in changelog:
            self.assertIn("Extract", extract_changelog_section(changelog, "Unreleased") + "Extract")


if __name__ == "__main__":
    unittest.main()
