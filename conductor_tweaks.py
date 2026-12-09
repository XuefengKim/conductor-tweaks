#!/usr/bin/env python3
"""Version-pinned, reversible local UI tweaks for Conductor on macOS."""
from __future__ import annotations

import argparse
import copy
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import platform
import plistlib
import shutil
import struct
import subprocess
import sys
import tempfile
import uuid

ROOT = Path(__file__).resolve().parent
VERSION = "0.1.0"
MARKER = f"/* conductor-tweaks:{VERSION} */"
FILES = ("Contents/Resources/app.asar", "Contents/Info.plist",
         "Contents/MacOS/Conductor", "Contents/_CodeSignature/CodeResources")
STATE = Path.home() / "Library/Application Support/Conductor Tweaks"
ANCHOR = 'function cEo(t){const{payload:e}=t;return u.jsxs(u.Fragment,{children:[u.jsx(F5o,{}),'
BADGE = 'className:"h-4 shrink-0 border-dashed !border-muted-foreground/80 text-muted-foreground/80",children:f'


class Refused(RuntimeError):
    """An unsupported or unsafe state; leave the installed application alone."""


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def file_digest(path: Path) -> str:
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest() if hasattr(hashlib, "file_digest") else digest(stream.read())


def entries(node, prefix=""):
    for name, entry in node["files"].items():
        path = f"{prefix}/{name}"
        if "files" in entry:
            yield from entries(entry, path)
        else:
            yield path, entry


def unpack_archive(data: bytes):
    if len(data) < 16:
        raise Refused("Truncated ASAR archive.")
    size, header_pickle, payload, length = struct.unpack_from("<IIII", data)
    base = 8 + header_pickle
    if size != 4 or payload != header_pickle - 4 or not (0 < length <= header_pickle - 8) or base > len(data):
        raise Refused("Unrecognized ASAR header.")
    raw = data[16:16 + length]
    header = json.loads(raw)
    for _, entry in entries(header):
        if "offset" in entry and not (0 <= int(entry["offset"]) <= len(data) - base - entry["size"]):
            raise Refused("An ASAR entry is outside the archive.")
    return header, base, raw


def archive_file(data: bytes, path: str) -> bytes:
    header, base, _ = unpack_archive(data)
    entry = dict(entries(header)).get(path)
    if entry is None or "offset" not in entry:
        raise Refused(f"Required packed module was not found: {path}")
    start = base + int(entry["offset"])
    return data[start:start + entry["size"]]


def repack_archive(data: bytes, target: str, replacement: bytes):
    header, base, _ = unpack_archive(data)
    old = copy.deepcopy(header)
    content = bytearray()
    changed = []
    for path, entry in entries(header):
        if "offset" not in entry:
            continue
        start = base + int(entry["offset"])
        body = data[start:start + entry["size"]]
        integrity = entry.get("integrity")
        if integrity and digest(body) != integrity["hash"]:
            raise Refused(f"Original ASAR integrity check failed: {path}")
        if path == target:
            body = replacement
            entry["size"] = len(body)
            if integrity:
                block = integrity["blockSize"]
                integrity["hash"] = digest(body)
                integrity["blocks"] = [digest(body[i:i + block]) for i in range(0, len(body), block)]
            changed.append(path)
        entry["offset"] = str(len(content))
        content.extend(body)
    if changed != [target]:
        raise Refused("Expected exactly one modified module.")
    raw = json.dumps(header, separators=(",", ":"), ensure_ascii=False).encode()
    padded = raw + b"\0" * (-len(raw) % 4)
    rebuilt = struct.pack("<IIII", 4, len(padded) + 8, len(padded) + 4, len(raw)) + padded + content
    verify_header, verify_base, _ = unpack_archive(rebuilt)
    previous = dict(entries(old))
    for path, entry in entries(verify_header):
        if "offset" not in entry:
            continue
        start = verify_base + int(entry["offset"])
        body = rebuilt[start:start + entry["size"]]
        if path != target:
            original = previous[path]
            original_start = base + int(original["offset"])
            if body != data[original_start:original_start + original["size"]]:
                raise Refused(f"Unexpected change outside the target module: {path}")
        if entry.get("integrity", {}).get("hash", digest(body)) != digest(body):
            raise Refused(f"Rebuilt ASAR integrity check failed: {path}")
    return bytes(rebuilt), raw


def replace_once(source: str, old: str, new: str) -> str:
    if source.count(old) != 1:
        raise Refused("A compatibility anchor is missing or ambiguous. No application files were changed.")
    return source.replace(old, new, 1)


def patch_source(source: str, keep_free_badge=False) -> str:
    if "function CxRecentSidebar" in source or "conductor-tweaks:" in source:
        raise Refused("This application already contains tweaks. Restore its matching backup first.")
    for old, new in json.loads((ROOT / "patches.json").read_text()).items():
        source = replace_once(source, old, new)
    components = "\n".join((ROOT / name).read_text() for name in ("undo.js", "activity.js", "tabs.js"))
    source = replace_once(source, ANCHOR, MARKER + "\n" + components + "\n" + ANCHOR.replace("u.jsx(F5o,{})", "u.jsx(CxRecentSidebar,{})"))
    if not keep_free_badge:
        source = replace_once(source, BADGE, 'className:"hidden",children:f')
    return source


def compatibility():
    return json.loads((ROOT / "compatibility.json").read_text())


def inspect_app(app: Path):
    info = plistlib.loads((app / "Contents/Info.plist").read_bytes())
    spec = compatibility()
    data = (app / FILES[0]).read_bytes()
    _, _, header = unpack_archive(data)
    expected = info.get("ElectronAsarIntegrity", {}).get("Resources/app.asar", {}).get("hash")
    if digest(header) != expected:
        raise Refused("The application Info.plist and ASAR integrity header do not match.")
    module = archive_file(data, spec["module"])
    result = {"app": str(app), "version": info.get("CFBundleShortVersionString"),
              "bundle_id": info.get("CFBundleIdentifier"), "module_sha256": digest(module),
              "already_patched": b"function CxRecentSidebar" in module}
    result["supported_pristine_build"] = (result["version"] == spec["app_version"] and
        result["bundle_id"] == spec["bundle_id"] and result["module_sha256"] == spec["original_module_sha256"])
    return result


def require_pristine(app: Path):
    result = inspect_app(app)
    if not result["supported_pristine_build"]:
        raise Refused(f"Unsupported or already modified build ({result['version']}). This release requires the exact pristine Conductor {compatibility()['app_version']} module in compatibility.json.")
    return result


def run(args):
    return subprocess.run([str(a) for a in args], check=True, capture_output=True)


def require_macos(need_node=True):
    if sys.platform != "darwin":
        raise Refused("Building, installing, and restoring require macOS.")
    if need_node and platform.machine() != compatibility()["tested_architecture"]:
        raise Refused("This release has only been validated on Apple Silicon (arm64).")
    for command in (("codesign", "node") if need_node else ("codesign",)):
        if shutil.which(command) is None:
            raise Refused(f"Required command was not found: {command}")


def require_quit(app: Path):
    processes = run(["ps", "-axo", "comm="]).stdout.decode().splitlines()
    if any(p.strip().startswith(str(app) + "/") for p in processes):
        raise Refused("Conductor is running. Quit it normally, then retry. This tool never stops agents or force-quits the app.")


def signatures(app: Path):
    return {name: file_digest(app / name) for name in FILES}


def copy_bundle(source: Path, destination: Path):
    if destination.exists():
        raise Refused(f"Output already exists: {destination}")
    destination.parent.mkdir(parents=True, exist_ok=True)
    try:
        run(["/bin/cp", "-cR", source, destination])
    except subprocess.CalledProcessError:
        if destination.exists():
            shutil.rmtree(destination)
        run(["/usr/bin/ditto", source, destination])


def build_candidate(app: Path, output: Path, keep_free_badge=False):
    app, output = app.resolve(), output.resolve()
    if output == app or output.is_relative_to(app) or app.is_relative_to(output):
        raise Refused("The candidate must be outside the source application bundle.")
    require_macos()
    require_pristine(app)
    run(["codesign", "--verify", "--deep", "--strict", app])
    source_hashes = signatures(app)
    copy_bundle(app, output)
    archive_path = output / FILES[0]
    data = archive_path.read_bytes()
    spec = compatibility()
    patched = patch_source(archive_file(data, spec["module"]).decode(), keep_free_badge).encode()
    # Parse as an ES module without executing vendor or injected code.
    with tempfile.TemporaryDirectory(prefix="conductor-tweaks-check-") as temp:
        module = Path(temp) / "check.mjs"
        module.write_bytes(patched)
        run(["node", "--check", module])
    rebuilt, header = repack_archive(data, spec["module"], patched)
    _, _, previous_header = unpack_archive(data)
    info_path = output / FILES[1]
    info = info_path.read_bytes()
    previous_hash = digest(previous_header).encode()
    if info.count(previous_hash) != 1:
        raise Refused("Could not safely update the application ASAR integrity declaration.")
    archive_path.write_bytes(rebuilt)
    info_path.write_bytes(info.replace(previous_hash, digest(header).encode(), 1))
    entitlements = plistlib.loads(run(["codesign", "-d", "--entitlements", ":-", app]).stdout)
    entitlements["com.apple.security.cs.disable-library-validation"] = True
    with tempfile.TemporaryDirectory(prefix="conductor-tweaks-sign-") as temp:
        path = Path(temp) / "entitlements.plist"
        path.write_bytes(plistlib.dumps(entitlements))
        run(["codesign", "--force", "--sign", "-", "--options", "runtime", "--entitlements", path, output])
    run(["codesign", "--verify", "--deep", "--strict", output])
    if signatures(app) != source_hashes:
        raise Refused("The source application changed during preparation. Refusing installation.")
    return source_hashes


def atomic_copy(source: Path, destination: Path):
    destination.parent.mkdir(parents=True, exist_ok=True)
    temporary = destination.with_name(destination.name + ".conductor-tweaks-" + uuid.uuid4().hex)
    try:
        shutil.copy2(source, temporary)
        os.replace(temporary, destination)
    finally:
        temporary.unlink(missing_ok=True)


def apply_files(source: Path, destination: Path):
    for name in FILES:
        atomic_copy(source / name, destination / name)


def read_backup(path: Path):
    manifest = json.loads((path / "backup.json").read_text())
    if manifest.get("schema") != 1 or set(manifest.get("original", {})) != set(FILES) or set(manifest.get("installed", {})) != set(FILES):
        raise Refused("Unrecognized backup manifest.")
    if signatures(path / "original") != manifest["original"]:
        raise Refused("Backup file checksums do not match. Refusing restoration.")
    return manifest


def install(app: Path, state: Path, keep_free_badge=False):
    if state.resolve().is_relative_to(app.resolve()):
        raise Refused("Backups and build state must be outside the application bundle.")
    require_quit(app)
    state.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="prepare-", dir=state) as temp:
        candidate = Path(temp) / "Conductor.app"
        original = build_candidate(app, candidate, keep_free_badge)
        require_quit(app)
        if signatures(app) != original:
            raise Refused("The installed app changed while preparing the patch.")
        stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        backup = state / "backups" / f"{stamp}-{uuid.uuid4().hex[:8]}"
        apply_files(app, backup / "original")
        if signatures(backup / "original") != original:
            raise Refused("Backup verification failed; the installed app was not modified.")
        manifest = {"schema": 1, "tool_version": VERSION, "app": str(app),
                    "original": original, "installed": signatures(candidate)}
        (backup / "backup.json").write_text(json.dumps(manifest, indent=2) + "\n")
        try:
            apply_files(candidate, app)
            run(["codesign", "--verify", "--deep", "--strict", app])
            if signatures(app) != manifest["installed"]:
                raise Refused("Installed files do not match the verified candidate.")
        except BaseException:
            apply_files(backup / "original", app)
            run(["codesign", "--verify", "--deep", "--strict", app])
            raise
        print(json.dumps({"installed": str(app), "backup": str(backup), "version": VERSION}, indent=2))


def restore(app: Path, backup: Path):
    require_macos(need_node=False)
    require_quit(app)
    manifest = read_backup(backup)
    if manifest["app"] != str(app) or signatures(app) != manifest["installed"]:
        raise Refused("This backup does not match the current app. It may have been updated. Nothing was overwritten.")
    # Keep the patched files temporarily so failed restoration is reversible too.
    with tempfile.TemporaryDirectory(prefix="restore-", dir=backup) as temp:
        current = Path(temp)
        apply_files(app, current)
        try:
            apply_files(backup / "original", app)
            run(["codesign", "--verify", "--deep", "--strict", app])
            if signatures(app) != manifest["original"]:
                raise Refused("Restored file verification failed.")
        except BaseException:
            apply_files(current, app)
            raise
    print("Restored the exact original signed application files. Your app data was not modified.")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    for name in ("plan", "build", "install", "restore"):
        command = sub.add_parser(name)
        command.add_argument("--app", type=Path, default=Path("/Applications/Conductor.app"))
        if name in ("build", "install"):
            command.add_argument("--accept-signing-changes", action="store_true", help="Acknowledge ad-hoc signing, the per-app library-validation entitlement, and possible Keychain prompts")
            command.add_argument("--keep-free-badge", action="store_true")
        if name == "build":
            command.add_argument("--output", type=Path, required=True)
        if name == "install":
            command.add_argument("--state-dir", type=Path, default=STATE)
        if name == "restore":
            command.add_argument("--backup", type=Path, required=True)
    args = parser.parse_args(argv)
    app = args.app.expanduser().resolve()
    if args.command == "plan":
        print(json.dumps(inspect_app(app), indent=2))
    elif args.command == "restore":
        restore(app, args.backup.expanduser().resolve())
    else:
        if not args.accept_signing_changes:
            raise Refused("Read INSTALL.md first. Building/installing requires explicit --accept-signing-changes consent. No application files were modified.")
        if args.command == "build":
            build_candidate(app, args.output.expanduser().resolve(), args.keep_free_badge)
            print(f"Verified candidate: {args.output}. The installed app was not modified.")
        else:
            require_macos()
            install(app, args.state_dir.expanduser().resolve(), args.keep_free_badge)


if __name__ == "__main__":
    try:
        main()
    except (Refused, OSError, ValueError, subprocess.CalledProcessError) as error:
        print(f"Stopped: {error}", file=sys.stderr)
        if isinstance(error, subprocess.CalledProcessError) and error.stderr:
            print(error.stderr.decode(errors="replace"), file=sys.stderr)
        sys.exit(1)
