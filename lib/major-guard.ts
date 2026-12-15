import semver from "semver";

/**
 * A release branch named after a major: `4-dev`, `4-beta`, `4-stable`…
 */
const BRANCH_MAJOR = /^(\d+)-/;

/**
 * The subset of the semantic-release `verifyRelease` context the guard reads.
 */
export interface MajorGuardContext {
  branch: { name: string };
  nextRelease: { version: string };
  logger: { log: (...message: unknown[]) => void };
}

/**
 * The shape of `@semantic-release/error`, which this package does not depend
 * on: semantic-release reports such an error by its code and details, and
 * hands it to the `fail` step of the plugins (the GitHub failure issue).
 */
export class MajorMismatchError extends Error {
  readonly code = "EMAJORMISMATCH";

  readonly semanticRelease = true;

  readonly details: string;

  constructor(branch: string, version: string, expected: number) {
    super(
      `The release ${version} cannot be published from the branch ${branch}, which only publishes ${expected}.y.z versions.`,
    );
    this.name = "SemanticReleaseError";

    const major = semver.major(version);

    this.details =
      major > expected
        ? aboveBranchMajor(branch, major, expected)
        : belowBranchMajor(branch, major, expected);
  }
}

/**
 * A breaking change bumped the version past the major of the branch.
 */
function aboveBranchMajor(branch: string, major: number, expected: number) {
  const next = expected + 1;

  return [
    `The commits since the last release contain a breaking change, which bumps the major to ${major}.`,
    "",
    `A new major goes through its own branches (\`${next}-dev\`, \`${next}-beta\`, \`${next}-stable\`).`,
    `To release ${branch} again, revert the breaking commit (\`git revert\`) or reword it without the breaking change marker.`,
  ].join("\n");
}

/**
 * The branch opens a major no breaking change has reached yet: a `5-dev` just
 * created from `4-stable` still computes `4.y.z` versions, which would collide
 * with the releases of the previous major.
 */
function belowBranchMajor(branch: string, major: number, expected: number) {
  return [
    `The commits since the last release contain no breaking change that opens the major ${expected}, so the version stays on the major ${major}.`,
    "",
    `Land the breaking change that opens the major ${expected} on ${branch} first: a \`!\` after the commit type (\`feat!:\`) or a \`BREAKING CHANGE:\` footer.`,
  ].join("\n");
}

/**
 * The major a branch is bound to by its name, or `null` for a branch without
 * one (`main`, `develop`, `stable`…).
 */
export function getBranchMajor(branchName: string): number | null {
  const match = BRANCH_MAJOR.exec(branchName);

  return match ? Number(match[1]) : null;
}

/**
 * `verifyRelease` step: refuses a release whose major differs from the one in
 * the branch name. semantic-release bounds neither the main release branch
 * nor the prerelease branches by a range, so a breaking change merged in
 * `4-dev`, `4-beta` or `4-stable` would publish `5.0.0`. The other way round,
 * a `5-dev` created before the breaking change that opens its major would
 * publish `4.y.z-5-dev.n`, beside the releases of the 4.x line. The step runs
 * once the version is known, before anything is written, tagged or published.
 * Branches without a major in their name are left to their `range`, if any.
 */
export async function verifyRelease(
  _pluginConfig: unknown,
  { branch, nextRelease, logger }: MajorGuardContext,
) {
  const expected = getBranchMajor(branch.name);

  if (expected === null) {
    return;
  }

  if (semver.major(nextRelease.version) !== expected) {
    throw new MajorMismatchError(branch.name, nextRelease.version, expected);
  }

  logger.log(
    `Release ${nextRelease.version} matches the major ${expected} of ${branch.name}`,
  );
}
