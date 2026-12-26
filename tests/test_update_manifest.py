import contextlib
import io
import json
import os
import subprocess
import sys
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
SCRIPTS = REPO_ROOT / ".github" / "scripts"
sys.path.insert(0, str(SCRIPTS))

import update_manifest as um  # noqa: E402

BUILD_YAML = """name: "Jellyflix"
guid: "4f3b7a52-8f0e-4c7a-9a8e-5b1d2c3e4f60"
version: "1.0.0.0"
overview: "Streaming-style skin for the Jellyfin web client, adapted from StreamFlix"
description: >
  Jellyflix restyles the Jellyfin web client like a streaming service
  (visual language adapted from StreamFlix): rows and details.
category: "MoviesAndShows"
imageUrl: "https://raw.githubusercontent.com/Sloodmx/jellyfin-plugin-jellyflix/main/assets/icon.png"
owner: "Sloodmx"
"""
CHECKSUM = "0123456789abcdef0123456789abcdef"
URL = "https://github.com/Sloodmx/jellyfin-plugin-jellyflix/releases/download/v1.0.0.0/jellyflix_1.0.0.0.zip"
NOW = datetime(2026, 1, 2, 3, 4, 5, tzinfo=timezone.utc)


class ManifestTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)
        self.manifest_path = self.dir / "manifest.json"

    def tearDown(self):
        self.tmp.cleanup()

    def write_manifest(self, obj):
        self.manifest_path.write_text(json.dumps(obj, indent=2) + "\n", encoding="utf-8")

    def add(self, version="1.0.0.0", checksum=CHECKSUM, url=URL, changelog="- Fix.", now=NOW, init=False, build_yaml=BUILD_YAML):
        return um.update_manifest(
            self.manifest_path,
            version,
            "12.4.0.0",
            url,
            checksum,
            changelog,
            build_yaml,
            init=init,
            now=now,
        )

    def read(self):
        return json.loads(self.manifest_path.read_text(encoding="utf-8"))

    def test_corrupt_json_is_refused_and_never_reset(self):
        self.manifest_path.write_text('{"broken": [', encoding="utf-8")
        with self.assertRaises(um.ManifestError):
            self.add(init=False)
        self.assertEqual(self.manifest_path.read_text(encoding="utf-8"), '{"broken": [')
        with self.assertRaises(um.ManifestError):
            self.add(init=True)
        self.assertEqual(self.manifest_path.read_text(encoding="utf-8"), '{"broken": [')

    def test_wrong_shape_is_refused_even_with_init(self):
        self.write_manifest({"guid": um.GUID, "versions": []})
        with self.assertRaises(um.ManifestError):
            self.add(init=True)
        self.write_manifest([{"guid": um.GUID, "versions": "nope"}])
        with self.assertRaises(um.ManifestError):
            self.add(init=True)
        self.write_manifest([1, 2, 3])
        with self.assertRaises(um.ManifestError):
            self.add(init=True)

    def test_missing_or_empty_manifest_requires_init(self):
        with self.assertRaises(um.ManifestError):
            self.add(init=False)
        self.assertFalse(self.manifest_path.exists())
        result = self.add(init=True)
        self.assertEqual(result["status"], "added")
        self.assertTrue(self.manifest_path.exists())

        self.manifest_path.write_text("", encoding="utf-8")
        with self.assertRaises(um.ManifestError):
            self.add(init=False)
        self.assertEqual(self.manifest_path.read_text(encoding="utf-8"), "")
        result = self.add(init=True)
        self.assertEqual(result["status"], "added")

    def test_new_version_metadata_from_build_yaml_with_credit_and_image(self):
        result = self.add(init=True)
        self.assertEqual(result["status"], "added")
        manifest = self.read()
        self.assertEqual(len(manifest), 1)
        plugin = manifest[0]
        self.assertEqual(plugin["guid"], um.GUID)
        self.assertEqual(plugin["name"], "Jellyflix")
        self.assertEqual(plugin["overview"], "Streaming-style skin for the Jellyfin web client, adapted from StreamFlix")
        self.assertIn("StreamFlix", plugin["description"])
        self.assertEqual(plugin["category"], "MoviesAndShows")
        self.assertEqual(plugin["imageUrl"], "https://raw.githubusercontent.com/Sloodmx/jellyfin-plugin-jellyflix/main/assets/icon.png")
        self.assertEqual(plugin["owner"], "Sloodmx")
        version = plugin["versions"][0]
        self.assertEqual(version["version"], "1.0.0.0")
        self.assertEqual(version["targetAbi"], "12.4.0.0")
        self.assertEqual(version["sourceUrl"], URL)
        self.assertEqual(version["checksum"], CHECKSUM)
        self.assertEqual(version["timestamp"], "2026-01-02T03:04:05Z")
        self.assertEqual(version["changelog"], "- Fix.")
        raw = self.manifest_path.read_text(encoding="utf-8")
        self.assertTrue(raw.endswith("\n"))
        self.assertIn('\n    "guid"', raw)

    def test_real_build_yaml_metadata(self):
        text = (REPO_ROOT / "build.yaml").read_text(encoding="utf-8")
        metadata = um.metadata_from_build_yaml(text)
        self.assertEqual(metadata["category"], "MoviesAndShows")
        self.assertEqual(metadata["imageUrl"], "https://raw.githubusercontent.com/Sloodmx/jellyfin-plugin-jellyflix/main/assets/icon.png")
        self.assertIn("StreamFlix", metadata["description"])
        self.assertIn("StreamFlix", metadata["overview"])

    def test_same_version_same_checksum_is_idempotent_and_keeps_timestamp(self):
        self.add(now=NOW, init=True)
        original = self.read()
        original_ts = original[0]["versions"][0]["timestamp"]
        before_bytes = self.manifest_path.read_text(encoding="utf-8")

        later = datetime(2026, 5, 6, 7, 8, 9, tzinfo=timezone.utc)
        with contextlib.redirect_stdout(io.StringIO()):
            result = self.add(now=later)
        self.assertEqual(result["status"], "unchanged")
        self.assertFalse(result["changed"])
        self.assertEqual(self.manifest_path.read_text(encoding="utf-8"), before_bytes)
        after = self.read()
        self.assertEqual(after[0]["versions"][0]["timestamp"], original_ts)
        self.assertEqual(len(after[0]["versions"]), 1)

    def test_same_version_different_checksum_is_refused(self):
        self.add(init=True)
        before = self.manifest_path.read_text(encoding="utf-8")
        other = "fedcba9876543210fedcba9876543210"
        with self.assertRaises(um.ManifestError) as ctx:
            self.add(checksum=other)
        self.assertIn("already published", str(ctx.exception))
        self.assertEqual(self.manifest_path.read_text(encoding="utf-8"), before)

    def test_versions_sorted_numerically_descending(self):
        versions = ["1.9.0.0", "1.10.0.0", "1.2.0.0", "1.9.10.0"]
        for version in versions:
            self.add(version=version, init=(version == versions[0]))
        got = [v["version"] for v in self.read()[0]["versions"]]
        self.assertEqual(got, ["1.10.0.0", "1.9.10.0", "1.9.0.0", "1.2.0.0"])

    def test_preserves_unknown_top_level_plugin_and_version_fields(self):
        existing = [
            {
                "guid": um.GUID,
                "name": "Old name",
                "category": "General",
                "customPluginField": {"keep": True},
                "versions": [
                    {"version": "0.9.0.0", "checksum": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "customVersionField": 42},
                    {"version": "1.0.0.0", "checksum": CHECKSUM, "timestamp": "2025-01-01T00:00:00Z", "customVersionField": "x"},
                ],
            },
            {"guid": "other-guid", "versions": [], "otherPluginField": "keep"},
        ]
        self.write_manifest(existing)
        result = self.add()
        self.assertEqual(result["status"], "updated-metadata")
        manifest = self.read()
        self.assertEqual(len(manifest), 2)
        plugin = manifest[0]
        self.assertEqual(plugin["customPluginField"], {"keep": True})
        self.assertEqual(plugin["name"], "Jellyflix")
        self.assertEqual(manifest[1], existing[1])
        by_version = {v["version"]: v for v in plugin["versions"]}
        self.assertEqual(by_version["1.0.0.0"]["customVersionField"], "x")
        self.assertEqual(by_version["1.0.0.0"]["timestamp"], "2025-01-01T00:00:00Z")
        self.assertEqual(by_version["0.9.0.0"]["customVersionField"], 42)
        self.assertEqual(plugin["versions"][0]["version"], "1.0.0.0")
        self.assertEqual(plugin["versions"][1]["version"], "0.9.0.0")

    def test_atomic_write_leaves_only_manifest(self):
        self.add(init=True)
        files = sorted(p.name for p in self.dir.iterdir())
        self.assertEqual(files, ["manifest.json"])
        self.read()  # valid JSON

    def test_invalid_inputs_are_rejected(self):
        with self.assertRaises(um.ManifestError):
            self.add(version="1.2.3")
        with self.assertRaises(um.ManifestError):
            self.add(checksum="xyz")
        with self.assertRaises(um.ManifestError):
            self.add(url="ftp://example.com/x.zip")
        with self.assertRaises(um.ManifestError):
            self.add(changelog="   ")

    def test_build_yaml_metadata_rules(self):
        # The updater copies whatever metadata build.yaml provides.
        meta = um.metadata_from_build_yaml(BUILD_YAML.replace('category: "MoviesAndShows"', 'category: "General"'))
        self.assertEqual(meta["category"], "General")
        # imageUrl is copied when present and omitted when absent.
        self.assertIn("imageUrl", meta)
        without_image = "\n".join(line for line in BUILD_YAML.splitlines() if not line.startswith("imageUrl:"))
        self.assertNotIn("imageUrl", um.metadata_from_build_yaml(without_image))
        with self.assertRaises(um.BuildYamlError):
            um.metadata_from_build_yaml(BUILD_YAML.replace('owner: "Sloodmx"', ""))
        with self.assertRaises(um.BuildYamlError):
            um.metadata_from_build_yaml(BUILD_YAML.replace(um.GUID, "00000000-0000-0000-0000-000000000000"))

    def test_changelog_extracted_from_file_not_see_url(self):
        changelog = self.dir / "CHANGELOG.md"
        changelog.write_text(
            "# Changelog\n\n## [1.0.0.0] - 2026-01-01\n\n### Added\n- From changelog file.\n\n## [0.9.0.0]\nOld\n",
            encoding="utf-8",
        )
        notes = um.resolve_changelog("1.0.0.0", changelog_file=changelog)
        self.assertIn("From changelog file.", notes)
        result = self.add(init=True, changelog=notes)
        self.assertEqual(result["manifest"][0]["versions"][0]["changelog"], notes)
        self.assertNotIn("See https://", json.dumps(result["manifest"]))

        with self.assertRaises(um.ManifestError):
            um.resolve_changelog("9.9.9.9", changelog_file=changelog)

    def test_resolve_changelog_variants(self):
        self.assertEqual(um.resolve_changelog("1.0.0.0", changelog_text="### Fixed\n- inline"), "### Fixed\n- inline")
        notes = self.dir / "notes.md"
        notes.write_text("raw notes\n", encoding="utf-8")
        self.assertEqual(um.resolve_changelog("1.0.0.0", notes_file=notes), "raw notes")
        text = "## 1.0.0.0\n- from text\n"
        self.assertEqual(um.resolve_changelog("1.0.0.0", changelog_text=text), "- from text")
        changelog = self.dir / "CHANGELOG.md"
        changelog.write_text("## 1.0.0.0\n- from path\n", encoding="utf-8")
        self.assertEqual(um.resolve_changelog("1.0.0.0", changelog_text=str(changelog)), "- from path")
        with self.assertRaises(um.ManifestError):
            um.resolve_changelog("1.0.0.0", notes_file=notes, changelog_text="both")

    def test_cli_exit_codes_and_help(self):
        script = SCRIPTS / "update_manifest.py"
        args = [
            sys.executable,
            str(script),
            "--manifest",
            str(self.manifest_path),
            "--version",
            "1.0.0.0",
            "--target-abi",
            "12.4.0.0",
            "--url",
            URL,
            "--md5",
            CHECKSUM,
            "--build-yaml",
            str(self.dir / "build.yaml"),
            "--changelog",
            "### Fixed\n- CLI inline",
            "--init",
        ]
        (self.dir / "build.yaml").write_text(BUILD_YAML, encoding="utf-8")
        ok = subprocess.run(args, capture_output=True, text=True, cwd=REPO_ROOT)
        self.assertEqual(ok.returncode, 0, ok.stderr)
        self.assertIn("added: 1.0.0.0", ok.stdout)
        self.assertTrue(self.manifest_path.exists())

        # Corrupt manifest + --init must still exit non-zero.
        self.manifest_path.write_text("{oops", encoding="utf-8")
        bad = subprocess.run(args, capture_output=True, text=True, cwd=REPO_ROOT)
        self.assertNotEqual(bad.returncode, 0)
        self.assertIn("error", bad.stderr)
        self.assertEqual(self.manifest_path.read_text(encoding="utf-8"), "{oops")

        help_run = subprocess.run([sys.executable, str(script), "--help"], capture_output=True, text=True, cwd=REPO_ROOT)
        self.assertEqual(help_run.returncode, 0)
        self.assertIn("--changelog-file", help_run.stdout)
        self.assertIn("build.yaml", help_run.stdout)


if __name__ == "__main__":
    unittest.main()
