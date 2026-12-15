# semantic-release-config-kuzzle

Shareable `semantic-release` configuration used by Kuzzle projects.

It provides:
- sensible default branches
- changelogs per release channel
- a `minor` release for `chore(deps):` commits
- a guard refusing a release outside the major of its branch (`4-stable` only publishes `4.y.z`)
- optional GitHub/NPM/Slack integrations
- workspace version bumping when using npm workspaces

## To use it in your project

Install:

```
npm install --save-dev semantic-release semantic-release-config-kuzzle
```

Create or update your release config:

```json
{
  "extends": [
    "semantic-release-config-kuzzle"
  ],
}
```

If you need custom branches, add them alongside `extends`. By default, this config uses:
- `main` as the release branch
- `develop` as the prerelease branch

Override those defaults with environment variables:
- `SEMANTIC_RELEASE_RELEASE_BRANCH` (default: `main`)
- `SEMANTIC_RELEASE_DEVELOP_BRANCH` (default: `develop`)

## Commit convention

Commits are parsed with the [`conventionalcommits`](https://github.com/conventional-changelog/conventional-changelog/tree/master/packages/conventional-changelog-conventionalcommits)
preset, extended so that `chore(deps):` commits land in a `Dependencies`
section of the release notes instead of being hidden with the other chores.

The preset is shipped with this package (`presets/conventionalcommits.mjs`) and
pinned by path, so you do not have to install it in your own project. Earlier
versions named it through the plugins' `preset` option instead, which only
resolved when your package manager happened to hoist it to your root
`node_modules/` and otherwise failed with `Cannot find module
'conventional-changelog-conventionalcommits'`.

## Changelog behavior

Changelogs are written to `changelogs/CHANGELOG_<channel>.md`.
The channel is resolved as:
- `RELEASE_CHANNEL`, if set
- otherwise the current CI branch name
- otherwise the release branch name

## Optional integrations

Enable/disable features via environment variables:
- `GITHUB_TOKEN`: publish GitHub releases via `@semantic-release/github` (released issues and PRs are not commented on)
- `SEMANTIC_RELEASE_NPM_PUBLISH=true`: publish to npm; otherwise npm is configured with `npmPublish: false`
- `SEMANTIC_RELEASE_SLACK_WEBHOOK`: send release notifications to Slack
- `SEMANTIC_RELEASE_DEPENDENCY_NOTES=true`: append what the Kuzzle dependencies bring to the release notes (see below)
- `SEMANTIC_RELEASE_MAJOR_GUARD=false`: turn off the major guard, which is on by default (see below)
- `SEMANTIC_RELEASE_KOURIER_URL` and `SEMANTIC_RELEASE_KOURIER_TOKEN`: push the release to [Kourier](https://github.com/kuzzleio/kourier), which notifies the client organisations subscribed to the project and release channel. Both are organisation secrets on GitHub; a Kourier failure is logged and never fails the release. When the project delivers by hand, the Slack message gets a *Send to clients* button opening Kourier's send confirmation

## Major guard

A branch whose name starts with a major (`4-dev`, `4-beta`, `4-stable`…) only publishes versions of that major. semantic-release bounds neither the main release branch nor the prerelease branches by a range: without the guard, a breaking change merged in one of them would publish the next major (`5.0.0`, `5.0.0-4-dev.1`).

The guard runs in the `verifyRelease` step, once the version is known and before anything is written, tagged or published. A version outside the major of the branch fails the release with `EMAJORMISMATCH`, which `@semantic-release/github` reports in its failure issue. When a breaking change bumped the version past the major of the branch, revert it (`git revert`) to release the branch again: semantic-release ignores a commit and its revert. A new major goes through its own `N-dev`, `N-beta` and `N-stable` branches.

The other way round, a branch created for a new major (`5-dev` from `4-stable`) is refused until it receives the breaking change that opens this major: its versions would otherwise stay on the previous one (`4.y.z-5-dev.n`).

Branches without a major in their name (`main`, `develop`, `stable`, `1.x`…) are left to the `range` semantic-release gives them. Set `SEMANTIC_RELEASE_MAJOR_GUARD=false` to turn the guard off.

## Dependency notes

With `SEMANTIC_RELEASE_DEPENDENCY_NOTES=true`, a *Kuzzle dependencies* section is appended to the release notes, so the changelog, the GitHub release, Slack and Kourier all get it:
- the Kuzzle packages (`kuzzle`, `kuzzle-*`, `@kuzzleio/*`) whose version differs between the `package-lock.json` of the previous tag and the new one, transitive ones included, workspaces excluded;
- for each of them, the features, bug fixes, performance improvements and breaking changes of every release in `(previous, new]`, read from the GitHub releases of the repository named in its installed `package.json` (run the release after `npm ci`). Only the releases on the channel of the new version are kept: a beta range skips the dev releases in between.

The releases are read with `SEMANTIC_RELEASE_DEPENDENCY_NOTES_TOKEN`, or `GITHUB_TOKEN` without it. A token from `actions/create-github-app-token` only reaches the current repository unless the step sets `owner`; private dependencies need a read-only token on the organisation:

```yaml
- uses: actions/create-github-app-token@v3
  id: dependency-notes-token
  with:
    client-id: ${{ vars.KUZZLE_BOT_APP_ID }}
    private-key: ${{ secrets.KUZZLE_BOT_PRIVATE_KEY }}
    owner: ${{ github.repository_owner }}
    permission-contents: read
```

A dependency whose releases cannot be read keeps its version change, without its changelog; any other error leaves the section out. It never fails a release.

## Monorepo workspaces

If your root `package.json` defines `workspaces`, all workspace `package.json` files are detected and:
- versions are updated via `@semantic-release/exec`
- the updated files are committed via `@semantic-release/git`
