# Security and privacy

This project changes a local app bundle. It is not an official extension mechanism and has no vendor support guarantee.

## Signing and Keychain

The main app is signed locally with an ad-hoc identity and hardened runtime. The original main-app entitlements are retained; `com.apple.security.cs.disable-library-validation` is added for this app so its unchanged vendor frameworks can load. This relaxes library validation for the modified app. Framework signatures, SIP, Gatekeeper, and Keychain settings are not changed.

Ad-hoc signatures identify builds by content. A new build can therefore trigger another Keychain prompt for Conductor Safe Storage. The toolkit does not retrieve, display, transmit, or store the Keychain password. The user must handle system prompts themselves. [Electron documents why consistent signing matters for safeStorage](https://www.electronjs.org/docs/latest/api/safe-storage/).

## Data boundaries

The installer reads the selected app bundle and writes only its four documented files plus a local candidate and backup. It does not read the Conductor database, browser profiles, environment secrets, or API credentials. It makes no network requests.

The injected UI runs inside Conductor and uses its existing in-process session, workspace, and navigation services. Activity is scoped through the app's existing account-scoped workspace hook. Undo uses existing unhide/unarchive APIs. There is no added telemetry endpoint or external data service.

Do not upload app bundles, backups, extracted modules, databases, credentials, private workspace names, or screenshots of private chats when reporting issues. A version number and redacted error are usually sufficient.

## Limits and failure handling

Installation is restricted to the pinned pristine module. Unknown anchors, checksum mismatches, active app processes, failed syntax checks, and failed signatures stop installation. Restore refuses to overwrite an app that no longer matches the installed patch snapshot.

Undo records successful UI close/archive actions in memory. It cannot recover permanent deletion, restore an external PR's state, resume stopped agents, or guarantee restoration when a branch/folder conflict exists. It does not delete conflicting paths to make restoration succeed.

If you discover a vulnerability, avoid posting sensitive reproduction data publicly. Use GitHub's private reporting feature if it is enabled; otherwise open a minimal issue requesting a private contact route.
