# Contributing

Use English for source, user-facing UI, issues, and primary documentation. Translation documents may use their target language. Preserve user-authored chat titles and content without translating them.

Run `npm ci` and `npm test`. Add synthetic fixtures for new behavior, especially version guards, failed restores, text-editor keyboard behavior, and layout changes. Do not put a real app bundle or transcript in a test fixture.

For another Conductor version, first inspect a legally obtained pristine local installation. Update its fingerprint and minimal integration anchors deliberately. Parse the complete patched module and verify that every other packed ASAR entry is unchanged. Sign and verify a local candidate, then report the exact platform and native UI checks performed. Do not claim compatibility based on matching version strings alone.

Keep source changes and candidate/backup directories separate. Never commit generated app files, local authentication state, chat databases, absolute home paths, or personal screenshots. Public releases contain toolkit source only.

The initial release needs broader native undo validation and more modern split-pane UI coverage. Reproducible, privacy-safe reports in those areas are especially useful.
