# Contributing to Margin Notes

Questions, bug reports and pull requests are welcome in your own language. Please follow the [code of conduct](CODE_OF_CONDUCT.md).

## Start with a small example

Search existing issues first. For a bug, tell us where you selected text (chat, Markdown or source), what you clicked and what happened. For a new workflow, describe the problem before proposing a UI. A translation correction can go straight to a pull request.

Use made-up text, not real notes, chats, files, local paths, logs or credentials. [Report security vulnerabilities privately](https://github.com/starryexplorer91-spec/dsh-margin-notes/security/advisories/new), not in an issue or pull request.

## Work locally

Use Node.js 24 (minimum 22.13) and run `npm ci` from the repository root. The DSH SDK is optional. Leave `DSH_NOTE_MODULES` unset unless you want the local SDK integration checks.

- Edit sources under `src/`, not the prebuilt `client.js` or generated `NOTICE.md`. After changing bundled code or styles, run `npm run build` and include any changes to `client.js` and `NOTICE.md` in your pull request.
- Keep English as the fallback. For new strings, update all eight languages (`en`, `zh`, `ja`, `es`, `fr`, `de`, `pt`, `ru`) and preserve placeholders. Check that longer labels fit.
- Add a regression test for behavior changes. Use fictional fixtures, especially for note delivery and review recipients.

## Before opening a pull request

1. Run `npm run check` for tests, lint and consistency of the prebuilt client and documentation.
2. For UI changes, set `CHROME_BIN` to a Chrome or Chromium executable and run `npm run test:browser`.
3. Run `npm run pack:check` to verify package contents.

Explain the user-visible change and list checks run or skipped. Submit only original work you can license under 0BSD or compatible third-party material. Preserve third-party licenses and update [NOTICE.md](NOTICE.md) when bundled dependencies change. See [release checks](docs/releasing.md) for how the package is verified.

## Reviewing dependency and CI changes

Dependabot batches routine npm minor and patch updates into one monthly pull request. Security updates do not wait for that batch. Before a release, run `npm outdated` and review major upgrades manually against the minimum Node version and the DSH host. Update `react` and `react-dom` together to match the host, and rebuild the client and notices when the bundler or Markdown dependencies change.

Open the **Checks** tab on the pull request. If **Ready to merge** fails, inspect the first failing platform, package or dependency check in [CI](https://github.com/starryexplorer91-spec/dsh-margin-notes/actions/workflows/ci.yml). Check CodeQL separately. The release job is skipped on pull requests.

For a GitHub Actions update, match the pinned commit SHA to the upstream release and check for changes to permissions or runner requirements. Dependabot groups minor and patch updates but opens separate pull requests for major versions. Keep the version comment next to each SHA up to date.
