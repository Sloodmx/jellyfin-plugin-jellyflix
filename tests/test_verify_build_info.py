import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO_ROOT / "scripts"))

import build_info as bi  # noqa: E402
import verify_build_info as vbi  # noqa: E402


class VerifyBuildInfoTests(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.root = Path(self._tmp.name)
        self.dll = self.root / "Jellyfin.Plugin.Jellyflix.dll"
        self.dll.write_bytes(b"MZ-dll-content")
        self.zip = self.root / "jellyflix-dev.zip"
        self.zip.write_bytes(b"PK\x03\x04dev-zip")
        self.info = self.root / "build-info.json"

    def tearDown(self):
        self._tmp.cleanup()

    def make_info(self, channel="dev", version="1.4.0.2", zip_path=None, zip_name=None):
        if channel == "latest":
            target_zip = zip_path or self.root / f"jellyflix_{version}.zip"
            target_zip.write_bytes(self.zip.read_bytes())
            name = zip_name or target_zip.name
        else:
            target_zip = zip_path or self.zip
            name = zip_name or "jellyflix-dev.zip"
        data = bi.build_info(
            channel=channel,
            version=version,
            commit="ABCDEF1234567890ABCDEF1234567890ABCDEF12",
            dll_path=self.dll,
            zip_path=target_zip,
            zip_name=name,
            built_at="2026-12-27T00:00:00Z",
        )
        self.info.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
        return data, target_zip

    def verify(self, data, zip_path, *, channel="dev", version="1.4.0.2", commit="abcdef1234567890abcdef1234567890abcdef12"):
        return vbi.verify_build_info_data(
            data,
            channel=channel,
            version=version,
            commit=commit,
            dll_path=self.dll,
            zip_path=zip_path,
        )

    def test_valid_dev_and_latest_metadata(self):
        data, zip_path = self.make_info(channel="dev")
        self.assertEqual(self.verify(data, zip_path), [])
        self.assertEqual(
            vbi.verify_build_info_file(
                self.info,
                channel="dev",
                version="1.4.0.2",
                commit="abcdef1234567890abcdef1234567890abcdef12",
                dll_path=self.dll,
                zip_path=zip_path,
            ),
            [],
        )

        latest_data, latest_zip = self.make_info(channel="latest", version="1.4.0.2")
        self.assertEqual(
            self.verify(latest_data, latest_zip, channel="latest"), []
        )

    def test_schema_and_metadata_mismatches_are_reported(self):
        data, zip_path = self.make_info(channel="dev")

        missing = dict(data)
        del missing["zipName"]
        self.assertTrue(any("missing build-info keys" in e for e in self.verify(missing, zip_path)))
        extra = dict(data, extra=1)
        self.assertTrue(any("unexpected build-info keys" in e for e in self.verify(extra, zip_path)))

        self.assertTrue(any("channel mismatch" in e for e in self.verify(data, zip_path, channel="latest")))
        self.assertTrue(any("version mismatch" in e for e in self.verify(data, zip_path, version="1.4.0.3")))
        self.assertTrue(any("commit mismatch" in e for e in self.verify(data, zip_path, commit="1234567")))
        self.assertTrue(any("builtAt" in e for e in self.verify(dict(data, builtAt="2026-12-27 00:00:00"), zip_path)))
        self.assertTrue(any("dllSha256" in e for e in self.verify(dict(data, dllSha256="ABC"), zip_path)))

        wrong_zip_name = dict(data, zipName="jellyflix_1.4.0.2.zip")
        self.assertTrue(any("zipName" in e for e in self.verify(wrong_zip_name, zip_path)))

    def test_hash_and_basename_mismatches_are_reported(self):
        data, zip_path = self.make_info(channel="latest")
        bad_dll = dict(data, dllSha256="0" * 64)
        self.assertTrue(any("dllSha256" in e for e in self.verify(bad_dll, zip_path, channel="latest")))
        bad_zip = dict(data, zipSha256="0" * 64)
        self.assertTrue(any("zipSha256" in e for e in self.verify(bad_zip, zip_path, channel="latest")))

        renamed = self.root / "other.zip"
        renamed.write_bytes(zip_path.read_bytes())
        errors = self.verify(data, renamed, channel="latest")
        self.assertTrue(any("basename" in e for e in errors), errors)

        corrupt = self.root / "jellyflix_1.4.0.2.zip"
        corrupt.write_bytes(b"not the same zip")
        errors = self.verify(data, corrupt, channel="latest")
        self.assertTrue(any("zipSha256" in e for e in errors), errors)

    def test_missing_or_invalid_file_is_reported(self):
        self.assertTrue(any("not found" in e for e in vbi.verify_build_info_file(
            self.root / "missing.json",
            channel="dev", version="1.4.0.2", commit="abcdef1",
            dll_path=self.dll, zip_path=self.zip,
        )))
        self.info.write_text("{not json", encoding="utf-8")
        self.assertTrue(any("cannot parse" in e for e in vbi.verify_build_info_file(
            self.info,
            channel="dev", version="1.4.0.2", commit="abcdef1",
            dll_path=self.dll, zip_path=self.zip,
        )))

    def test_cli_exit_codes(self):
        data, zip_path = self.make_info(channel="dev")
        args = [
            sys.executable,
            str(REPO_ROOT / "scripts" / "verify_build_info.py"),
            "--info", str(self.info),
            "--channel", "dev",
            "--version", "1.4.0.2",
            "--commit", data["commit"],
            "--dll", str(self.dll),
            "--zip", str(zip_path),
        ]
        ok = subprocess.run(args, capture_output=True, text=True)
        self.assertEqual(ok.returncode, 0, ok.stderr)
        self.assertIn("build-info verified", ok.stdout)
        bad = subprocess.run(args + ["--version", "1.4.0.3"], capture_output=True, text=True)
        self.assertNotEqual(bad.returncode, 0)
        self.assertIn("version mismatch", bad.stderr)


if __name__ == "__main__":
    unittest.main()
