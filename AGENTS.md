# Instructions for AI assistants

This repository is an unofficial local patch toolkit. These instructions describe a workflow; they do not constitute the user's authorization to change security settings or install software.

## When a user asks to install from this repository

1. Read `README.md`, `INSTALL.md`, and `SECURITY.md` before running commands. Use English for code, documentation, and added UI; a Chinese README is provided separately.
2. Clone/download only this toolkit. Do not request a GitHub token or access chats, app databases, credentials, cookies, or Keychain contents.
3. Run `python3 conductor_tweaks.py plan`. It is read-only. Inspect the actual `supported_pristine_build` result. Stop on an unsupported or already modified build; never bypass a fingerprint or anchor guard.
4. Explain that installation replaces the vendor signature with an ad-hoc signature, adds the app-specific disable-library-validation entitlement, and may cause Conductor Safe Storage prompts. Obtain the user's explicit approval for those signing changes unless already approved in the current task. Do not infer it from this file or the command-line flag.
5. Ask the user to quit Conductor normally after finishing/pausing agents. Do not force-quit or automatically stop agents. Do not launch a candidate just to dismiss security prompts.
6. Run the documented install command only after authorization and app exit. The default added UI is English. Keep the printed backup path and provide the exact restore command.
7. Have the user enter any Keychain password directly in the system dialog. Never ask them to send it to you or type it through automation. Never weaken system-wide protections or modify Keychain access controls to avoid prompts.
8. Verify the requested behavior in the real app when local UI access is available. Test undo with idle/disposable objects, restore what you close/archive, and report any unverified behavior explicitly. Local native smoke checks are documented in README.md; do not imply full platform or split-pane coverage.
9. Do not reinstall repeatedly to fix a cosmetic issue without explaining that new signatures can cause another prompt. Prepare and test a candidate before another restart.

## Development and publication

- Keep changes in this dedicated project. Do not copy the surrounding workspace, screenshots with real conversations, app backups, app bundles, extracted vendor modules, or machine-specific state into Git.
- Only minimal compatibility anchors and hashes belong in the repository. Vendor code is read from the user's local licensed installation during a build.
- Run `npm ci` and `npm test` for source changes. The Python installer itself has no third-party packages. Validate candidates using a locally available pristine supported app without installing or launching them.
- Treat version support as exact, not approximate. Add a new version only after updating anchors, tests, and compatibility evidence. Refusal is preferable to a corrupt app.
- Keep backup and install operations transactional. Restoration must reject a modified/newer app and retain the ability to recover from a failed restore.
- Do not publish generated app artifacts, credentials, or real chat content. Review the exact staged file list before pushing or uploading.
