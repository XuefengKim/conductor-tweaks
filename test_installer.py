"""Synthetic installer tests. No proprietary application fixtures are required."""
import copy
import hashlib
import json
from pathlib import Path
import plistlib
import struct
import tempfile
import unittest
from unittest import mock

import conductor_tweaks as tool


def fixture(module=b"export const value = 1;", other=b"untouched"):
    def entry(body, offset):
        return {"size": len(body), "offset": str(offset), "integrity": {
            "algorithm": "SHA256", "hash": tool.digest(body), "blockSize": 4,
            "blocks": [tool.digest(body[i:i + 4]) for i in range(0, len(body), 4)]}}
    header = {"files": {"module.js": entry(module, 0), "other.txt": entry(other, len(module)),
                        "external": {"size": 8, "unpacked": True}}}
    raw = json.dumps(header, separators=(",", ":")).encode()
    padded = raw + b"\0" * (-len(raw) % 4)
    return struct.pack("<IIII", 4, len(padded) + 8, len(padded) + 4, len(raw)) + padded + module + other


class ArchiveTests(unittest.TestCase):
    def test_only_target_changes_and_block_hashes_are_rebuilt(self):
        original = fixture()
        replacement = b"export const value = 'a longer replacement';"
        rebuilt, raw = tool.repack_archive(original, "/module.js", replacement)
        self.assertEqual(tool.archive_file(rebuilt, "/module.js"), replacement)
        self.assertEqual(tool.archive_file(rebuilt, "/other.txt"), b"untouched")
        header, _, actual = tool.unpack_archive(rebuilt)
        self.assertEqual(raw, actual)
        self.assertTrue(header["files"]["external"]["unpacked"])
        self.assertEqual(header["files"]["module.js"]["integrity"]["blocks"],
                         [tool.digest(replacement[i:i + 4]) for i in range(0, len(replacement), 4)])

    def test_corrupt_original_is_refused(self):
        with self.assertRaises(tool.Refused):
            tool.repack_archive(fixture()[:-1] + b"X", "/module.js", b"new")

    def test_truncated_and_invalid_headers_are_refused(self):
        for data in (b"short", struct.pack("<IIII", 4, 10000, 9996, 9992), b"x" * 50):
            with self.assertRaises(tool.Refused):
                tool.unpack_archive(data)

    def test_missing_target_is_refused(self):
        with self.assertRaises(tool.Refused):
            tool.repack_archive(fixture(), "/missing.js", b"new")

    def test_anchors_must_match_once(self):
        for value in ("", "twice twice"):
            with self.assertRaises(tool.Refused):
                tool.replace_once(value, "twice", "new")

    def test_compatibility_patch_and_opt_out(self):
        anchors = json.loads((tool.ROOT / "patches.json").read_text())
        synthetic = ";".join([*anchors.keys(), tool.ANCHOR, tool.BADGE])
        result = tool.patch_source(synthetic)
        self.assertIn(tool.MARKER, result)
        self.assertIn("function CxUndoHost", result)
        self.assertNotIn(tool.BADGE, result)
        self.assertIn(tool.BADGE, tool.patch_source(synthetic, keep_free_badge=True))
        with self.assertRaises(tool.Refused):
            tool.patch_source(result)

    def test_plan_checks_version_and_hash(self):
        with tempfile.TemporaryDirectory() as temp:
            app = Path(temp) / "Conductor.app"
            (app / "Contents/Resources").mkdir(parents=True)
            archive = fixture()
            (app / tool.FILES[0]).write_bytes(archive)
            info = {"CFBundleIdentifier": "com.conductor.app", "CFBundleShortVersionString": "test",
                    "ElectronAsarIntegrity": {"Resources/app.asar": {"hash": tool.digest(tool.unpack_archive(archive)[2])}}}
            (app / "Contents/Info.plist").write_bytes(plistlib.dumps(info))
            spec = {"module": "/module.js", "app_version": "test", "bundle_id": "com.conductor.app",
                    "original_module_sha256": tool.digest(tool.archive_file(archive, "/module.js"))}
            with mock.patch.object(tool, "compatibility", return_value=spec):
                self.assertTrue(tool.inspect_app(app)["supported_pristine_build"])
                wrong = {**spec, "original_module_sha256": "0" * 64}
                with mock.patch.object(tool, "compatibility", return_value=wrong):
                    with self.assertRaises(tool.Refused):
                        tool.require_pristine(app)
                info["ElectronAsarIntegrity"]["Resources/app.asar"]["hash"] = "bad"
                (app / "Contents/Info.plist").write_bytes(plistlib.dumps(info))
                with self.assertRaises(tool.Refused):
                    tool.inspect_app(app)


class TransactionTests(unittest.TestCase):
    def make_files(self, path, prefix):
        for name in tool.FILES:
            file = path / name
            file.parent.mkdir(parents=True, exist_ok=True)
            file.write_text(prefix + name)

    def test_running_app_guard(self):
        with mock.patch.object(tool, "run", return_value=mock.Mock(stdout=b"/Applications/Conductor.app/Contents/MacOS/Conductor\n")):
            with self.assertRaises(tool.Refused):
                tool.require_quit(Path("/Applications/Conductor.app"))

    def test_build_and_state_cannot_be_inside_app(self):
        with self.assertRaises(tool.Refused):
            tool.build_candidate(Path("/tmp/Conductor.app"), Path("/tmp/Conductor.app/output"))
        with self.assertRaises(tool.Refused):
            tool.install(Path("/tmp/Conductor.app"), Path("/tmp/Conductor.app/state"))

    def test_missing_signing_consent_stops_before_build(self):
        with mock.patch.object(tool, "build_candidate") as build:
            with self.assertRaises(tool.Refused):
                tool.main(["build", "--output", "/tmp/example/Conductor.app"])
            build.assert_not_called()

    def test_failed_install_rolls_back_exact_original_files(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            app, state = root / "Conductor.app", root / "state"
            self.make_files(app, "original:")
            original = tool.signatures(app)

            def build(source, candidate, keep):
                self.make_files(candidate, "patched:")
                return original

            with mock.patch.object(tool, "require_quit"), mock.patch.object(tool, "build_candidate", side_effect=build), \
                    mock.patch.object(tool, "run", side_effect=[tool.Refused("signature failure"), mock.Mock()]):
                with self.assertRaises(tool.Refused):
                    tool.install(app, state)
            self.assertEqual(tool.signatures(app), original)
            backups = list((state / "backups").iterdir())
            self.assertEqual(len(backups), 1)
            self.assertEqual(tool.read_backup(backups[0])["original"], original)

    def test_restore_rejects_newer_app_and_recovers_from_failure(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            app, backup = root / "Conductor.app", root / "backup"
            self.make_files(app, "patched:")
            self.make_files(backup / "original", "original:")
            patched = tool.signatures(app)
            manifest = {"schema": 1, "app": str(app), "original": tool.signatures(backup / "original"), "installed": patched}
            (backup / "backup.json").write_text(json.dumps(manifest))
            with mock.patch.object(tool, "require_macos"), mock.patch.object(tool, "require_quit"), \
                    mock.patch.object(tool, "run", side_effect=tool.Refused("failed verification")):
                with self.assertRaises(tool.Refused):
                    tool.restore(app, backup)
            self.assertEqual(tool.signatures(app), patched)
            (app / tool.FILES[0]).write_text("vendor upgrade")
            with mock.patch.object(tool, "require_macos"), mock.patch.object(tool, "require_quit"), mock.patch.object(tool, "apply_files") as apply:
                with self.assertRaises(tool.Refused):
                    tool.restore(app, backup)
                apply.assert_not_called()

    def test_backup_tampering_is_detected(self):
        with tempfile.TemporaryDirectory() as temp:
            backup = Path(temp)
            self.make_files(backup / "original", "original:")
            hashes = tool.signatures(backup / "original")
            (backup / "backup.json").write_text(json.dumps({"schema": 1, "original": hashes, "installed": hashes}))
            (backup / "original" / tool.FILES[0]).write_text("tampered")
            with self.assertRaises(tool.Refused):
                tool.read_backup(backup)


if __name__ == "__main__":
    unittest.main()
