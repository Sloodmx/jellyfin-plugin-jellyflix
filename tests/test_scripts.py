import hashlib
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]


def _repository_version():
    import re

    csproj = REPO_ROOT / "src" / "Jellyfin.Plugin.Jellyflix" / "Jellyfin.Plugin.Jellyflix.csproj"
    match = re.search(r"<Version>([^<]+)</Version>", csproj.read_text(encoding="utf-8"))
    return match.group(1).strip()
sys.path.insert(0, str(REPO_ROOT / "scripts"))

import package as pkg  # noqa: E402
import verify_versions as vv  # noqa: E402


class VerifyVersionsTests(unittest.TestCase):
    def test_repository_versions_are_consistent(self):
        self.assertEqual(vv.check_repository(REPO_ROOT), [])
        version = _repository_version()
        self.assertEqual(vv.check_repository(REPO_ROOT, tag="v" + version), [])
        self.assertTrue(vv.check_repository(REPO_ROOT, tag="v1.3.2.4"))
        self.assertTrue(vv.check_repository(REPO_ROOT, tag="1.3.2.4"))
        self.assertTrue(vv.check_repository(REPO_ROOT, tag="v1.3.2"))

    def _fixture(self):
        tmp = tempfile.mkdtemp()
        root = Path(tmp)
        (root / "src" / "Jellyfin.Plugin.Jellyflix").mkdir(parents=True)
        (root / "CHANGELOG.md").write_text("## [1.0.0.0] - 2026-01-01\n- note\n", encoding="utf-8")
        (root / "build.yaml").write_text(
            'name: "Jellyflix"\n'
            'guid: "4f3b7a52-8f0e-4c7a-9a8e-5b1d2c3e4f60"\n'
            'version: "1.0.0.0"\n'
            'targetAbi: "12.4.0.0"\n'
            'framework: "net10.0"\n'
            'overview: "Skin adapted from StreamFlix"\n'
            'description: "Visual language adapted from StreamFlix"\n'
            'category: "MoviesAndShows"\n'
            'imageUrl: "https://example.com/icon.png"\n'
            'owner: "Sloodmx"\n'
            'artifacts:\n  - "Jellyfin.Plugin.Jellyflix.dll"\n',
            encoding="utf-8",
        )
        return root

    def _write_csproj(
        self,
        root,
        version="1.0.0.0",
        extra="",
        controller_version="12.4.0",
        model_version="12.4.0",
    ):
        (root / "src" / "Jellyfin.Plugin.Jellyflix" / "Jellyfin.Plugin.Jellyflix.csproj").write_text(
            '<Project Sdk="Microsoft.NET.Sdk">\n'
            f"  <PropertyGroup>\n    <Version>{version}</Version>\n"
            "    <AssemblyVersion>$(Version)</AssemblyVersion>\n"
            "    <FileVersion>$(Version)</FileVersion>\n"
            "    <ProductVersion>$(Version)</ProductVersion>\n"
            f"{extra}  </PropertyGroup>\n"
            "  <ItemGroup>\n"
            f'    <PackageReference Include="Jellyfin.Controller" Version="{controller_version}" />\n'
            f'    <PackageReference Include="Jellyfin.Model" Version="{model_version}" />\n'
            "  </ItemGroup>\n</Project>\n",
            encoding="utf-8",
        )

    def _write_lock(self, root, controller="12.4.0", model="12.4.0"):
        lock = {
            "version": 1,
            "dependencies": {
                "net10.0": {
                    "Jellyfin.Controller": {
                        "type": "Direct",
                        "requested": "[12.4.0, )",
                        "resolved": controller,
                    },
                    "Jellyfin.Model": {
                        "type": "Direct",
                        "requested": "[12.4.0, )",
                        "resolved": model,
                    },
                }
            },
        }
        (root / "src" / "Jellyfin.Plugin.Jellyflix" / "packages.lock.json").write_text(
            json.dumps(lock, indent=2) + "\n", encoding="utf-8"
        )

    def test_fixture_detects_mismatches(self):
        root = self._fixture()
        try:
            self._write_csproj(root)
            self._write_lock(root)
            self.assertEqual(vv.check_repository(root), [])
            self._write_csproj(root, version="2.0.0.0")
            errors = vv.check_repository(root)
            self.assertTrue(any("version mismatch" in e for e in errors), errors)
            self._write_csproj(root, extra="    <AssemblyVersion>9.9.9.9</AssemblyVersion>\n")
            errors = vv.check_repository(root)
            self.assertTrue(any("AssemblyVersion" in e for e in errors), errors)
            self._write_csproj(root)
            (root / "CHANGELOG.md").write_text("## [2.0.0.0]\n- x\n", encoding="utf-8")
            errors = vv.check_repository(root)
            self.assertTrue(any("1.0.0.0" in e for e in errors), errors)
            (root / "CHANGELOG.md").write_text("## [1.0.0.0]\n- x\n", encoding="utf-8")
            (root / "build.yaml").write_text((root / "build.yaml").read_text().replace('category: "MoviesAndShows"', 'category: "General"'), encoding="utf-8")
            errors = vv.check_repository(root)
            self.assertTrue(any("category" in e for e in errors), errors)
        finally:
            shutil.rmtree(root)

    def test_target_abi_matches_jellyfin_nuget_packages(self):
        root = self._fixture()
        try:
            self._write_csproj(root)
            self._write_lock(root)
            self.assertEqual(vv.check_repository(root), [])

            # build.yaml targetAbi must match the csproj package version + .0.
            build_yaml = root / "build.yaml"
            build_yaml.write_text(
                build_yaml.read_text(encoding="utf-8").replace(
                    'targetAbi: "12.4.0.0"', 'targetAbi: "12.0.0.0"'
                ),
                encoding="utf-8",
            )
            errors = vv.check_repository(root)
            self.assertTrue(any("targetAbi" in e and "12.4.0.0" in e for e in errors), errors)
            build_yaml.write_text(
                build_yaml.read_text(encoding="utf-8").replace(
                    'targetAbi: "12.0.0.0"', 'targetAbi: "12.4.0.0"'
                ),
                encoding="utf-8",
            )

            # The lock file must agree with the csproj direct references.
            self._write_lock(root, controller="12.4.1")
            errors = vv.check_repository(root)
            self.assertTrue(any("Jellyfin.Controller" in e and "packages.lock.json" in e for e in errors), errors)
            self._write_lock(root)

            # Both Jellyfin.Model and Jellyfin.Controller are checked.
            self._write_csproj(root, model_version="12.5.0")
            errors = vv.check_repository(root)
            self.assertTrue(any("targetAbi" in e or "Jellyfin.Model" in e for e in errors), errors)
        finally:
            shutil.rmtree(root)

    def test_missing_lock_or_package_reference_is_reported(self):
        root = self._fixture()
        try:
            self._write_csproj(root)
            errors = vv.check_repository(root)
            self.assertTrue(any("packages.lock.json" in e for e in errors), errors)
            self._write_lock(root)
            self._write_csproj(root)
            csproj = root / "src" / "Jellyfin.Plugin.Jellyflix" / "Jellyfin.Plugin.Jellyflix.csproj"
            csproj.write_text(
                csproj.read_text(encoding="utf-8").replace(
                    '    <PackageReference Include="Jellyfin.Model" Version="12.4.0" />\n', ""
                ),
                encoding="utf-8",
            )
            errors = vv.check_repository(root)
            self.assertTrue(any("Jellyfin.Model" in e for e in errors), errors)
        finally:
            shutil.rmtree(root)


class PackageTests(unittest.TestCase):
    def test_deterministic_zip_with_fixed_metadata(self):
        tmp = tempfile.TemporaryDirectory()
        try:
            root = Path(tmp.name)
            (root / "src" / "Jellyfin.Plugin.Jellyflix" / "Web" / "fonts").mkdir(parents=True)
            (root / "LICENSE").write_text("license\n", encoding="utf-8")
            (root / "src" / "Jellyfin.Plugin.Jellyflix" / "Web" / "fonts" / "Inter-LICENSE.txt").write_text("ofl\n", encoding="utf-8")
            (root / "THIRD_PARTY_NOTICES.txt").write_text("notices\n", encoding="utf-8")
            dll = root / "build" / "Jellyfin.Plugin.Jellyflix.dll"
            dll.parent.mkdir(parents=True)
            dll.write_bytes(b"MZ-fake-dll")
            out1 = root / "out1"
            out2 = root / "out2"
            z1 = pkg.build_zip(root, dll, out1 / "jellyflix_1.0.0.0.zip")
            z2 = pkg.build_zip(root, dll, out2 / "jellyflix_1.0.0.0.zip")
            self.assertEqual(hashlib.sha256(z1.read_bytes()).hexdigest(), hashlib.sha256(z2.read_bytes()).hexdigest())
            with zipfile.ZipFile(z1) as archive:
                names = archive.namelist()
                self.assertEqual(names, sorted(names))
                self.assertEqual(
                    names,
                    ["Inter-LICENSE.txt", "Jellyfin.Plugin.Jellyflix.dll", "LICENSE", "THIRD_PARTY_NOTICES.txt"],
                )
                for info in archive.infolist():
                    self.assertEqual(info.date_time, (1980, 1, 1, 0, 0, 0))
                    self.assertEqual(info.compress_type, zipfile.ZIP_DEFLATED)
                    self.assertEqual(info.external_attr >> 16, 0o100644)
                self.assertEqual(archive.read("Jellyfin.Plugin.Jellyflix.dll"), b"MZ-fake-dll")
        finally:
            tmp.cleanup()

    def test_optional_notices_omitted_when_absent(self):
        tmp = tempfile.TemporaryDirectory()
        try:
            root = Path(tmp.name)
            (root / "src" / "Jellyfin.Plugin.Jellyflix" / "Web" / "fonts").mkdir(parents=True)
            (root / "LICENSE").write_text("license\n", encoding="utf-8")
            (root / "src" / "Jellyfin.Plugin.Jellyflix" / "Web" / "fonts" / "Inter-LICENSE.txt").write_text("ofl\n", encoding="utf-8")
            dll = root / "dll.dll"
            dll.write_bytes(b"x")
            z = pkg.build_zip(root, dll, root / "out" / "x.zip")
            with zipfile.ZipFile(z) as archive:
                self.assertNotIn("THIRD_PARTY_NOTICES.txt", archive.namelist())
        finally:
            tmp.cleanup()


if __name__ == "__main__":
    unittest.main()
