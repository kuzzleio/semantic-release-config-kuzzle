import path from "node:path";

import { PluginSpec } from "semantic-release";

import { releaseBranchName } from "./branches";
import { releaseChannel } from "./release-channel";
import { onSlackSuccess } from "./slack";
import { getWorkspacePackageJsonFiles } from "./workspaces";

const workspacePkgFiles = getWorkspacePackageJsonFiles();

/**
 * Absolute path to the pre-configured `conventionalcommits` preset shipped with
 * this package. Passing it through the plugins' `config` option, rather than
 * naming the preset through `preset`, keeps the preset resolvable from this
 * package instead of from the consumer's `node_modules/` layout. See
 * `presets/conventionalcommits.mjs` for the full reasoning.
 *
 * `lib/` and `dist/` both sit one level below the package root, so the same
 * relative path works from the sources and from the build.
 */
const conventionalCommitsPreset = path.join(
  __dirname,
  "..",
  "presets",
  "conventionalcommits.mjs",
);

/**
 * Default plugins configuration.
 * Main thing here is to use a different changelog file depending on the release channel.
 */
const plugins: PluginSpec[] = [
  [
    "@semantic-release/commit-analyzer",
    {
      config: conventionalCommitsPreset,
      releaseRules: [{ type: "chore", scope: "deps", release: "minor" }],
    },
  ],
  [
    "@semantic-release/release-notes-generator",
    {
      config: conventionalCommitsPreset,
    },
  ],
];

/**
 * Refuses a release whose major differs from the one in the branch name
 * (`lib/major-guard.ts`): `4-stable` only publishes 4.y.z. On by default, as it
 * needs no secret; `SEMANTIC_RELEASE_MAJOR_GUARD=false` turns it off.
 * semantic-release runs the `verifyRelease` step of every plugin and reports
 * all their errors together (`settleAll`), so the position of the guard does
 * not change what is refused: first, its verdict only opens the step's log.
 */
if (process.env.SEMANTIC_RELEASE_MAJOR_GUARD !== "false") {
  plugins.unshift(path.join(__dirname, "major-guard"));
}

/**
 * Appends what the Kuzzle dependencies bring to the notes, before the
 * changelog and the GitHub release are written from them
 * (`lib/dependency-notes.ts`). Opt-in; reads the dependency releases with
 * `SEMANTIC_RELEASE_DEPENDENCY_NOTES_TOKEN`, or `GITHUB_TOKEN` without it.
 */
if (process.env.SEMANTIC_RELEASE_DEPENDENCY_NOTES === "true") {
  plugins.push(path.join(__dirname, "dependency-notes"));
}

plugins.push([
  "@semantic-release/changelog",
  {
    changelogFile: `changelogs/CHANGELOG_${releaseChannel}.md`,
  },
]);

if (process.env.GITHUB_TOKEN) {
  // Commenting on (and labelling) the issues and PRs of a release makes the
  // "success" step query the associated PRs of every commit through GraphQL.
  // On large releases that query comes back empty and the step throws
  // ("Cannot destructure property 'repository'") after everything was
  // published, failing the job. We don't rely on those comments, so skip them.
  plugins.push([
    "@semantic-release/github",
    {
      successCommentCondition: false,
    },
  ]);
}

const shouldPublishToNpm = process.env.SEMANTIC_RELEASE_NPM_PUBLISH === "true";

if (shouldPublishToNpm && workspacePkgFiles.length === 0) {
  plugins.push("@semantic-release/npm");
} else {
  plugins.push([
    "@semantic-release/npm",
    {
      npmPublish: false,
    },
  ]);
}

/**
 * Add the exec plugin to update the version of workspaces
 * only if there are actual workspaces to update.
 */
if (workspacePkgFiles.length > 0) {
  const shouldBuildPkg = process.env.SEMANTIC_RELEASE_NPM_BUILD === "true";

  /**
   * Sometimes we want to build the package after the version bump
   * So the only way we can do that is by executing the build command
   * After the npm version happened
   */
  let prepareCmdString =
    "npm version ${nextRelease.version} --workspaces --no-git-tag-version";

  if (shouldBuildPkg) {
    prepareCmdString += " && npm run build";
  }

  /**
   * The stable channel has to land on npm's default tag. Publishing it under
   * the branch name instead would leave `npm install <pkg>` on the previous
   * release, which is what the plain @semantic-release/npm path already gets
   * right for non-workspace repositories.
   */
  const npmTag =
    releaseChannel === releaseBranchName ? "latest" : releaseChannel;
  plugins.push([
    "@semantic-release/exec",
    {
      prepareCmd: prepareCmdString,
      publishCmd: shouldPublishToNpm
        ? `npm publish --workspaces --if-present --tag ${npmTag}`
        : undefined,
    },
  ]);
}

/**
 * Pushes the release event to Kourier (kuzzleio/kourier), which notifies the
 * client organisations subscribed to this project. Both variables are needed:
 * the URL of the Kourier backend and the `release-emitter` API key. Before
 * the Slack notifier: its message links to Kourier's page sending the release
 * (`lib/kourier-send-url.ts`), and `success` steps run in plugin order.
 */
if (
  process.env.SEMANTIC_RELEASE_KOURIER_URL &&
  process.env.SEMANTIC_RELEASE_KOURIER_TOKEN
) {
  // A path, so semantic-release loads it like any plugin and names it in its
  // logs; `lib/` and `dist/` both hold `kourier`.
  plugins.push(path.join(__dirname, "kourier"));
}

if (process.env.SEMANTIC_RELEASE_SLACK_WEBHOOK) {
  plugins.push([
    "semantic-release-slack-bot",
    {
      notifyOnFail: false,
      notifyOnSuccess: true,
      onSuccessFunction: onSlackSuccess,
      slackWebhook: process.env.SEMANTIC_RELEASE_SLACK_WEBHOOK,
    },
  ]);
}

/**
 * Git plugin must be in last position because it looks for files changed by
 * previous plugins and commits them.
 */
plugins.push([
  "@semantic-release/git",
  {
    assets: [
      `changelogs/CHANGELOG_${releaseChannel}.md`,
      "package.json",
      "package-lock.json",
      "pnpm-lock.yaml",
      "yarn.lock",
      ...workspacePkgFiles,
    ],
  },
]);

export { plugins };
