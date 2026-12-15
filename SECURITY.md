# Security policy

## Report an issue privately

[Open a private GitHub security advisory](https://github.com/starryexplorer91-spec/dsh-margin-notes/security/advisories/new). Please do not post security issues in public issues, pull requests or comments. Write in any language.

Include the plugin and DSH versions, which view you used, the expected permission boundary and a minimal example using invented text. Tell us what you observed and who could access it. Do not attach real chats, review data, browser storage, access tokens, logs, files or absolute paths.

## Supported versions

Security fixes target the latest code on `main` and the next release. Older releases are not maintained separately. Check [the changelog](CHANGELOG.md) before updating.

## What to report

- A note or reply going to the wrong recipient or containing unselected material.
- Access that persists after revocation, or a temporary reviewer gaining unrelated tools.
- A rendered quote or document executing code, or a Git comparison changing the working tree.

An existing agent retains its own tool permissions. Revoking a review stops further reads and replies through the plugin, not messages already delivered. To limit access while reporting, revoke the affected batch in the discussion and review each separate follow-up you shared. See [sharing and retention](docs/guide.md#what-gets-shared).
