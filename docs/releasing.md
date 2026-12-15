# Releasing Margin Notes

Releases are deliberate. A pull request, a push to `main` or a manual Actions run must never publish a release. `private: true` also prevents an accidental `npm publish`. The plugin installs from GitHub or a local folder, not the npm registry.

## Before tagging

1. Update the [changelog](../CHANGELOG.md) and bump the stable version with `npm version patch --no-git-tag-version` (or choose the appropriate increment). Commit the manifest and lockfile together. Do not reuse an existing version.
2. On Node 24, run the checks below from a clean checkout. Use the local DSH SDK checks described in the [guide](guide.md#development-and-testing) where available. Smoke-test a short review in DSH before releasing UI changes.
3. Review changes to the dependency lock, the generated client, license notices, and the release workflow. Merge to `main` and wait for **Ready to merge** and CodeQL to pass.

```sh
npm ci --ignore-scripts
npm run check
npm audit --audit-level=high
CHROME_BIN="/path/to/chrome" npm run test:browser
npm run dist
(cd dist && shasum -a 256 -c SHA256SUMS)
```

`npm run check` and `npm run dist` do not rewrite tracked files. If the client or notices are stale, run `npm run build`, inspect the changes, commit both generated files, and check again. The package check compares the real tar entries with a separate allowlist, extracts into a fresh directory and points the host integration tests at the extracted files. Only the archive and `SHA256SUMS` belong in a release.

## Automation

In [Actions](https://github.com/starryexplorer91-spec/dsh-margin-notes/actions), check that **CI** is registered on the default branch before tagging. If it is missing, stop; a local check is not a release gate. Use **Run workflow** on `main` to rehearse without publishing. Normal runs use a read-only token. They check Linux on the minimum Node version, 24 and 26, and macOS and Windows on 24. The Chrome smoke test uses an isolated fixture, not a live DSH installation. PRs also check new development and runtime dependencies.

Inspect the artifact from the exact commit. With repository write access, tag the checked commit only when ready to publish:

```sh
git switch main
git pull --ff-only
test -z "$(git status --porcelain)" || exit 1
version=$(node -p "require('./package.json').version")
tag="v$version"
git tag -a "$tag" -m "Margin Notes $tag"
git push origin "refs/tags/$tag"
```

Only a newly pushed stable `vX.Y.Z` tag in the upstream repository can publish. Its version must match the manifest and its commit must be on `main`. The release job downloads the checked artifact by ID, verifies the SHA-256 checksum, requests GitHub build provenance and creates a GitHub Release. It never checks out or runs project code with its write token. No long-lived secret is needed.

If a job fails, inspect the run. Rerun a transient failure only when no release exists. Never move a published tag or replace existing assets. Fix code with a new version; inspect any partial draft before proceeding.

## Verify a download

Download the `.tgz` and `SHA256SUMS` from the same release into an empty directory. Check the digest before extraction. To additionally verify provenance, use the GitHub CLI as shown (substitute the downloaded file name if needed).

```sh
shasum -a 256 -c SHA256SUMS
gh attestation verify dsh-margin-notes-*.tgz --repo starryexplorer91-spec/dsh-margin-notes
```

Extract the archive, then choose its `package` folder in DSH. Do not upload local screenshots, chats, logs, test output or the development dependency tree.
