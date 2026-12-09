# Conductor Tweaks

Unofficial, reversible UI improvements for the Conductor macOS app.

[简体中文](README.zh-CN.md) · [Installation](INSTALL.md) · [AI instructions](AGENTS.md) · [Security](SECURITY.md)

Conductor Tweaks adds a recent-chat Activity view, vertical chat tabs, and undo for closing chats or archiving workspaces. The added UI and developer documentation use English.

This is a local application patch toolkit, **not an official Conductor plugin or a supported plugin API**. It patches your own installed copy. No Conductor application bundle, chat history, credentials, or vendor JavaScript bundle is distributed here.

## Unofficial project and usage notice

- **Independent community project.** This toolkit is provided free of charge for UI customization. It is not affiliated with, endorsed by, or sponsored by Conductor or its owners. No official authorization for this toolkit is claimed.
- **No paid-feature unlocks.** Hiding the FREE label is a cosmetic change only; it does not change your plan, billing, usage limits, or access rights. Do not use this toolkit to evade payment or access restrictions.
- **Your Conductor license still applies.** This repository does not grant permission to modify or redistribute Conductor. Review the [Conductor terms](https://www.conductor.build/terms) and obtain any required permission before use. Free distribution, noncommercial intent, and these notices do not themselves establish authorization or eliminate legal responsibility.
- **Source-only distribution.** No Conductor app bundle or extracted vendor module is included. Minimal compatibility strings identify local patch locations. Conductor's software, trademarks, and other third-party materials remain subject to their owners' rights; the MIT license covers only this project's original code.
- **Experimental; no warranty.** Local patching and re-signing can affect app security, stability, updates, and Keychain prompts. Review [SECURITY.md](SECURITY.md), keep a verified backup, and use the toolkit at your own risk, subject to applicable law and the [MIT license](LICENSE).

Rights holders with a concern may [open an issue](https://github.com/XuefengKim/conductor-tweaks/issues) identifying the affected material and the basis of the concern. Maintainers will review it and consider appropriate changes or removal. Please do not include confidential information in public issues.

## Features

| Feature | Behavior |
| --- | --- |
| Activity view | Lists chats across the current account's active workspaces, including closed tabs. |
| Stable recency | Sorts by the latest user-turn start, falling back to creation time. Replies and reopening do not move a chat to the top. |
| Reopen chats | Opens the original chat in its original workspace through Conductor's native services. |
| Vertical tabs | Uses an opaque sidebar that occupies real layout width. The conversation uses the remaining column; tabs do not cover it. A button switches back to horizontal tabs. |
| Native-style selection | Rounded selection background using Conductor's sidebar theme color. |
| Undo | A bottom notification offers Undo for successful workspace archives and chat closes. Ctrl+Z and Cmd+Z undo recent actions outside editors. |
| Optional badge cleanup | Hides the FREE label visually. Pass `--keep-free-badge` to keep it. Subscription state and access remain unchanged. |

Undo keeps up to 20 actions in the current application session. Archive feedback appears immediately; choosing Undo while archiving waits for successful completion before restoring. Notifications pause while hovered or focused. Otherwise they last 12 seconds; keyboard undo remains available after they disappear. Text fields, contenteditable editors, and terminals retain their normal undo behavior. Undo reopens/restores existing objects; it does not resume stopped agents, undo external PR changes, or recover permanently deleted objects. A branch or folder conflict stops restoration and keeps the undo action available for retry.

## Compatibility

| Component | Supported in this release |
| --- | --- |
| Conductor | Exact pristine **0.104.3** frontend module recorded in [compatibility.json](compatibility.json) |
| Platform | macOS, Apple Silicon |
| Installer | Python 3.10+ and Node.js 18+; macOS `codesign` |
| Development tests | Python standard library, React, React DOM, and jsdom |

Matching the version number alone is insufficient. The installer checks the module SHA-256 and every patch anchor. Different or already patched builds are refused. Restore the matching backup before reapplying; do not edit the fingerprint to force another version to install.

**Validation status:** automated tests cover activity ordering, tab layout and draft preservation, undo service calls, keyboard/editor isolation, retry behavior, archive conflicts, ASAR integrity, and rollback protections. The complete patched Conductor module has been parsed and a candidate app has been locally signed and verified. The legacy vertical UI has been inspected in the app. Local native smoke checks have covered chat close/reopen, workspace archive/restore, Activity, and English undo/restored labels. Broader native coverage and the modern split-pane UI still need further testing. Treat this initial release as experimental.

## Install with your AI assistant

Give your assistant this repository URL and this prompt:

```text
Please install Conductor Tweaks from https://github.com/XuefengKim/conductor-tweaks.
Read README.md, INSTALL.md, AGENTS.md, and SECURITY.md first.
Inspect my installed Conductor build without changing it. If it is supported,
explain the signing and Keychain effects and obtain my explicit approval for
those changes if I have not already approved them. Ask me to quit Conductor
normally, install with a verified backup, and report the exact restore command.
Do not access my chats or credentials, force-quit agents, or disable system security.
```

An assistant still needs local file and terminal access. A GitHub URL alone cannot install a native app patch through a web-only chat.

For manual installation, start with the read-only check:

```sh
git clone https://github.com/XuefengKim/conductor-tweaks.git
cd conductor-tweaks
python3 conductor_tweaks.py plan
```

Read [INSTALL.md](INSTALL.md) before the install command. There is no `curl | sh` installer and no need to provide a GitHub token, app password, or API key.

## Why macOS may ask for a password

Changing an application invalidates its original signature. This toolkit signs the modified main app locally and adds the app-specific `disable-library-validation` entitlement so it can load its unchanged vendor frameworks. This changes the app's trust identity and can cause a **Conductor Safe Storage** Keychain prompt. An unchanged build may remember “Always Allow”; another newly signed build may prompt again. The toolkit does not change Keychain access controls or enter passwords. See [SECURITY.md](SECURITY.md) and the [Electron safeStorage documentation](https://www.electronjs.org/docs/latest/api/safe-storage/).

## Development

```sh
npm ci
npm test
```

The installer itself uses only Python's standard library. Node is used to parse the complete patched module without executing it. npm dependencies are needed only for development tests.

| File | Purpose |
| --- | --- |
| `conductor_tweaks.py` | Inspection, candidate build, guarded install, and exact-file restore |
| `compatibility.json` / `patches.json` | Pinned module fingerprint and minimal version-specific integration anchors |
| `activity.js` | Account-scoped Activity sidebar and native navigation |
| `tabs.js` | Vertical/horizontal tab layouts |
| `undo.js` | Undo journal, notifications, and keyboard handling |
| `*.test.mjs` / `test_installer.py` | Synthetic tests; no user data or vendor bundle fixtures |

Contributions should include a reproducible synthetic test and an explicit compatibility update when necessary. Report the Conductor version and a redacted error, not your app bundle or chat database. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

The original toolkit code is MIT licensed. Conductor and its trademarks, application, and bundled dependencies belong to their respective owners. Small integration anchors identify supported local code; they do not grant rights to redistribute Conductor.
