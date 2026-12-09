# Installation and restore

Read this before changing an installed app. Commands assume a checkout of this repository and `/Applications/Conductor.app`.

## 1. Inspect without changing the app

```sh
python3 conductor_tweaks.py plan
```

Continue only if `supported_pristine_build` is `true`. A false result or an error means stop. This release supports the exact pristine Conductor 0.104.3 module on macOS Apple Silicon. Get Conductor from its official source yourself; this repository does not download or redistribute it.

Prerequisites: Python 3.10+, Node.js 18+, and macOS `codesign`. No Python packages or API credentials are required. Do not use `sudo` automatically. If the app is not writable, resolve its ownership with the computer's owner instead of changing system permissions broadly.

## 2. Understand and approve the signing changes

Installing changes these four files only:

```text
Contents/Resources/app.asar
Contents/Info.plist
Contents/MacOS/Conductor
Contents/_CodeSignature/CodeResources
```

The modified app uses a local ad-hoc signature in place of the vendor signature. It retains the original main-app entitlements and adds `com.apple.security.cs.disable-library-validation` for this app, because the unchanged vendor Electron frameworks have a different signing identity. System-wide security settings are not changed. The main app keeps hardened runtime enabled; frameworks are not recursively re-signed.

This has a security cost: library validation for this modified app is relaxed. Keychain may ask again for access to **Conductor Safe Storage** because the signed identity changes. Passwords must be entered by the user in the macOS system dialog, never supplied to an assistant, script, issue, or repository. Do not disable SIP, Gatekeeper, or Keychain protection to suppress the prompt.

An AI assistant must explain this and obtain the user's explicit approval if it has not already been given. Passing the flag below is an acknowledgement, not a replacement for user consent.

## 3. Quit Conductor normally and install

Finish or pause agents yourself, then quit Conductor through its menu. The installer refuses to run while the app is open. It never force-quits the app or stops agents.

After approving the changes above:

```sh
python3 conductor_tweaks.py install --accept-signing-changes
```

To keep the FREE label visible:

```sh
python3 conductor_tweaks.py install --accept-signing-changes --keep-free-badge
```

The installer builds and verifies a separate candidate first. It verifies that only the intended frontend module changed inside ASAR, checks JavaScript syntax, updates integrity metadata, signs the candidate, backs up the original four files, rechecks the installed app, and then installs. A failed install restores the original files.

Successful output includes the absolute `backup` path. **Save that path.** Backups stay on your computer under `~/Library/Application Support/Conductor Tweaks/backups/`. They contain proprietary app files and must never be committed or shared. Chat databases and credentials are not read, copied, or edited by the installer.

For another installation location, pass the same explicit path to every command:

```sh
python3 conductor_tweaks.py plan --app "/path/to/Conductor.app"
```

## 4. Open and verify

Open Conductor normally. Complete any legitimate Keychain prompt yourself. Verify:

1. Workspaces / Activity switches views, and a closed chat can be reopened.
2. Vertical chat tabs occupy their own opaque column at both wide and narrow widths.
3. The selected chat has a rounded highlight, and switching layouts preserves your draft.
4. On an idle test chat, close the tab and select Undo. Repeat and test Ctrl+Z outside the composer.
5. On a disposable workspace, archive and undo. Confirm its original chats return. Do not use a running or important workspace as a test.
6. In a text field, Ctrl+Z / Cmd+Z continues to undo text rather than reopening a chat.

Record what was actually tested. Do not call automated or simulated tests a native end-to-end result.

## Restore the exact original files

Quit Conductor normally, then use the backup path printed by your install:

```sh
python3 conductor_tweaks.py restore --backup "/absolute/path/printed/by/the/installer"
```

Restoration verifies both the backup and the currently installed files. It refuses if Conductor has since been updated or otherwise modified. It does not overwrite a newer vendor version or touch your chat data. It restores the original signed files, including their original entitlements.

For a vendor update, restore first when possible, update normally, and wait for explicit support for the new build. Never force old anchors into a new version. An existing locally modified copy from another patch tool is not a valid starting point; use that tool's matching restore procedure or a fresh official app copy.

## Build without installing

After approving the same signing changes, a developer can create a candidate outside the source app:

```sh
python3 conductor_tweaks.py build \
  --app "/path/to/pristine/Conductor.app" \
  --output "/path/to/new-candidate/Conductor.app" \
  --accept-signing-changes
```

The output must not exist and must be outside the source application bundle. This command does not modify or launch the installed app. Do not publish the candidate app or its extracted module.
