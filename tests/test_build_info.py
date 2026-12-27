import hashlib
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO_ROOT / "scripts"))

import build_info as bi  # noqa: E402


class BuildInfoTests(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.root = Path(self._tmp.name)
        self.dll = self.root / "Jellyfin.Plugin.Jellyflix.dll"
        self.zip = self.root / "jellyflix-dev.zip"
        self.dll.write_bytes(b"MZ-fake-dll-content")
        self.zip.write_bytes(b"PK\x03\x04fake-zip-content")
        self.output = self.root / "dist" / "build-info.json"

    def tearDown(self):
        self._tmp.cleanup()

    def _run(self, *extra):
        args = [
            sys.executable,
            str(REPO_ROOT / "scripts" / "build_info.py"),
            "--version",
            "1.3.2.6",
            "--commit",
            "ABCDEF1234567890ABCDEF1234567890ABCDEF12",
            "--dll",
            str(self.dll),
            "--zip",
            str(self.zip),
            "--zip-name",
            "jellyflix-dev.zip",
            "--output",
            str(self.output),
            "--built-at",
            "2026-12-27T00:00:00Z",
            *extra,
        ]
        return subprocess.run(args, capture_output=True, text=True)

    def test_dev_channel_exact_schema_and_hashes(self):
        result = self._run("--channel", "dev")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn(f"output={self.output}", result.stdout)
        data = json.loads(self.output.read_text(encoding="utf-8"))
        self.assertEqual(
            list(data.keys()),
            ["channel", "version", "commit", "dllSha256", "zipSha256", "zipName", "builtAt"],
        )
        self.assertEqual(data["channel"], "dev")
        self.assertEqual(data["version"], "1.3.2.6")
        self.assertEqual(data["commit"], "abcdef1234567890abcdef1234567890abcdef12")
        self.assertEqual(data["dllSha256"], hashlib.sha256(self.dll.read_bytes()).hexdigest())
        self.assertEqual(data["zipSha256"], hashlib.sha256(self.zip.read_bytes()).hexdigest())
        self.assertEqual(data["zipName"], "jellyflix-dev.zip")
        self.assertEqual(data["builtAt"], "2026-12-27T00:00:00Z")
        self.assertEqual(set(data.keys()), {
            "channel", "version", "commit", "dllSha256", "zipSha256", "zipName", "builtAt",
        })

    def test_latest_channel_zip_name(self):
        self.zip = self.root / "jellyflix_1.3.2.6.zip"
        self.zip.write_bytes(b"PK\x03\x04latest")
        data = bi.build_info(
            channel="latest",
            version="1.3.2.6",
            commit="abc1234",
            dll_path=self.dll,
            zip_path=self.zip,
            zip_name="jellyflix_1.3.2.6.zip",
            built_at="2026-12-27T00:00:00Z",
        )
        self.assertEqual(data["channel"], "latest")
        self.assertEqual(data["commit"], "abc1234")
        self.assertEqual(data["zipName"], "jellyflix_1.3.2.6.zip")
        self.assertEqual(data["zipSha256"], hashlib.sha256(b"PK\x03\x04latest").hexdigest())

    def test_default_built_at_is_utc_format(self):
        data = bi.build_info(
            channel="dev",
            version="1.3.2.6",
            commit="abcdef1234567",
            dll_path=self.dll,
            zip_path=self.zip,
            zip_name="jellyflix-dev.zip",
        )
        self.assertRegex(data["builtAt"], r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$")

    def test_invalid_inputs_rejected(self):
        with self.assertRaises(bi.BuildInfoError):
            bi.build_info("beta", "1.3.2.6", "abcdef1", self.dll, self.zip, "jellyflix-dev.zip")
        with self.assertRaises(bi.BuildInfoError):
            bi.build_info("dev", "1.3.2", "abcdef1", self.dll, self.zip, "jellyflix-dev.zip")
        with self.assertRaises(bi.BuildInfoError):
            bi.build_info("dev", "v1.3.2.6", "abcdef1", self.dll, self.zip, "jellyflix-dev.zip")
        with self.assertRaises(bi.BuildInfoError):
            bi.build_info("dev", "1.3.2.6", "xyz1234", self.dll, self.zip, "jellyflix-dev.zip")
        with self.assertRaises(bi.BuildInfoError):
            bi.build_info("dev", "1.3.2.6", "abc123", self.dll, self.zip, "jellyflix-dev.zip")
        with self.assertRaises(bi.BuildInfoError):
            bi.build_info("dev", "1.3.2.6", "abcdef1", self.root / "missing.dll", self.zip, "jellyflix-dev.zip")
        with self.assertRaises(bi.BuildInfoError):
            bi.build_info("dev", "1.3.2.6", "abcdef1", self.dll, self.root / "missing.zip", "jellyflix-dev.zip")
        for bad_name in ("../x.zip", "dir/x.zip", "", ".", "..", "a b.zip", "/tmp/x.zip"):
            with self.assertRaises(bi.BuildInfoError, msg=bad_name):
                bi.build_info("dev", "1.3.2.6", "abcdef1", self.dll, self.zip, bad_name)
        with self.assertRaises(bi.BuildInfoError):
            bi.build_info(
                "dev", "1.3.2.6", "abcdef1", self.dll, self.zip, "jellyflix-dev.zip",
                built_at="2026-12-27 00:00:00",
            )

    def test_zip_name_must_match_channel_version_and_file_basename(self):
        # latest requires jellyflix_<version>.zip and dev requires jellyflix-dev.zip.
        with self.assertRaises(bi.BuildInfoError):
            bi.build_info("latest", "1.3.2.6", "abcdef1", self.dll, self.zip, "jellyflix-dev.zip")
        with self.assertRaises(bi.BuildInfoError):
            bi.build_info("latest", "1.3.2.6", "abcdef1", self.dll, self.zip, "jellyflix_1.3.2.5.zip")
        latest_zip = self.root / "jellyflix_1.3.2.6.zip"
        latest_zip.write_bytes(self.zip.read_bytes())
        with self.assertRaises(bi.BuildInfoError):
            bi.build_info("latest", "1.3.2.6", "abcdef1", self.dll, latest_zip, "jellyflix_1.3.2.5.zip")
        # The zip file basename must match the declared zipName.
        wrong_basename = self.root / "renamed.zip"
        wrong_basename.write_bytes(self.zip.read_bytes())
        with self.assertRaises(bi.BuildInfoError):
            bi.build_info("dev", "1.3.2.6", "abcdef1", self.dll, wrong_basename, "jellyflix-dev.zip")

    def test_trailing_newlines_are_rejected(self):
        cases = [
            ("version", "1.3.2.6\n"),
            ("commit", "abcdef1\n"),
            ("zip_name", "jellyflix-dev.zip\n"),
            ("built_at", "2026-12-27T00:00:00Z\n"),
        ]
        for field, bad in cases:
            kwargs = {
                "channel": "dev",
                "version": "1.3.2.6",
                "commit": "abcdef1",
                "dll_path": self.dll,
                "zip_path": self.zip,
                "zip_name": "jellyflix-dev.zip",
                "built_at": "2026-12-27T00:00:00Z",
            }
            kwargs[field] = bad
            with self.assertRaises(bi.BuildInfoError, msg=field):
                bi.build_info(**kwargs)

    def test_cli_errors_return_nonzero_and_no_output(self):
        result = self._run("--channel", "bogus")
        self.assertNotEqual(result.returncode, 0)
        self.assertFalse(self.output.exists())
        result = self._run("--channel", "dev", "--version", "bad")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("version", result.stderr)

    def test_cli_writes_compact_valid_utf8_json(self):
        latest_zip = self.root / "jellyflix_1.3.2.6.zip"
        latest_zip.write_bytes(self.zip.read_bytes())
        result = self._run(
            "--channel", "latest", "--zip", str(latest_zip), "--zip-name", "jellyflix_1.3.2.6.zip"
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        raw = self.output.read_text(encoding="utf-8")
        self.assertTrue(raw.endswith("\n"))
        self.assertEqual(json.loads(raw)["zipSha256"], hashlib.sha256(latest_zip.read_bytes()).hexdigest())
        self.assertEqual([p.name for p in self.output.parent.iterdir()], ["build-info.json"])


if __name__ == "__main__":
    unittest.main()
