import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import semver from "semver";

import {
  ReleaseNoteItem,
  ReleaseNoteSection,
  getRepositoryWebUrl,
  parseReleaseNotes,
} from "./release-notes";

/**
 * What the Kuzzle dependencies of a project bring between two of its releases
 * (kuzzleio/kourier, ADR-0001 step 09, KZLPRD-1462).
 *
 * A `chore(deps)` commit leaves one line in the notes, written by hand, which
 * can name the wrong package. The lockfiles of the previous and the new tag
 * say what really moved; the GitHub Releases of each dependency, produced by
 * this same config, say what each version brought. This `generateNotes` step
 * appends that to the notes, so the CHANGELOG, the GitHub Release, Slack and
 * Kourier all get it, and keeps the structured result for Kourier's event.
 *
 * Opt-in (`SEMANTIC_RELEASE_DEPENDENCY_NOTES=true`), and it never fails a
 * release: any error is logged and the section is left out.
 */

/** Kuzzle packages only: no third-party dependency. */
const KUZZLE_PACKAGE = /^(?:kuzzle|kuzzle-.+|@kuzzleio\/.+)$/;

/** The sections of a dependency release a client cares about. */
const KEPT_SECTIONS: Record<string, string> = {
  "Bug Fixes": "fix",
  Features: "feat",
  "Performance Improvements": "perf",
};
const BREAKING_SECTION = /BREAKING CHANGES/;

/**
 * Scopes of the dependency's own tooling: a `fix(ci)` changes nothing for
 * whoever installs the package.
 */
const INTERNAL_SCOPES = new Set([
  "build",
  "ci",
  "deps-dev",
  "lint",
  "release",
  "test",
  "tests",
  "vite",
]);

export const SECTION_TITLE = "Kuzzle dependencies";

const TIMEOUT = 10_000;
const MAX_PAGES = 5;
const PER_PAGE = 100;
/** Past that, the dependency release links carry the rest. */
const MAX_CHANGES = 150;

interface LockPackage {
  name?: string;
  version?: string;
  link?: boolean;
}

export interface Lockfile {
  name?: string;
  packages?: Record<string, LockPackage>;
}

export interface DependencyChange {
  name: string;
  /** null when the package was added. */
  from: string | null;
  /** null when the package was removed. */
  to: string | null;
  /** Lockfile key of the package, e.g. `node_modules/kuzzle`. */
  location: string | null;
}

export interface DependencyRelease {
  version: string;
  url: string;
  publishedAt: string | null;
  sections: ReleaseNoteSection[];
}

export interface DependencyNote extends DependencyChange {
  repositoryUrl: string | null;
  releases: DependencyRelease[];
}

export interface GitHubRelease {
  tag_name: string;
  html_url: string;
  body?: string | null;
  draft?: boolean;
  published_at?: string | null;
}

interface Logger {
  log: (...message: unknown[]) => void;
  error: (...message: unknown[]) => void;
}

export interface DependencyNotesContext {
  cwd?: string;
  env: Record<string, string | undefined>;
  logger: Logger;
  lastRelease?: { gitTag?: string; version?: string };
  nextRelease: { gitTag: string; version: string };
}

/**
 * Handed to the Kourier `success` step, which runs later in the same process
 * (`lib/plugins.ts`). On `globalThis` for the same reason as
 * `lib/kourier-send-url.ts`: this module may be evaluated twice.
 */
const KEY = Symbol.for("semantic-release-config-kuzzle.dependencyNotes");

type Holder = { [KEY]?: DependencyNote[] };

export function setDependencyNotes(notes: DependencyNote[]) {
  (globalThis as Holder)[KEY] = notes;
}

export function getDependencyNotes(): DependencyNote[] {
  return (globalThis as Holder)[KEY] ?? [];
}

/** Nesting depth of a lockfile key: the hoisted copy has the fewest. */
function depth(location: string) {
  return location.split("node_modules/").length;
}

/**
 * The Kuzzle packages of a lockfile (v2 or v3), with the version of their
 * least nested copy. Workspaces (links, and the root package) are left out:
 * they are the project itself.
 */
export function kuzzlePackages(lockfile: Lockfile) {
  const packages = new Map<string, { location: string; version: string }>();

  for (const [location, entry] of Object.entries(lockfile.packages ?? {})) {
    if (!location.includes("node_modules/") || entry.link || !entry.version) {
      continue;
    }

    const name =
      entry.name ??
      location.slice(
        location.lastIndexOf("node_modules/") + "node_modules/".length,
      );

    if (!KUZZLE_PACKAGE.test(name) || name === lockfile.name) {
      continue;
    }

    const known = packages.get(name);
    if (!known || depth(location) < depth(known.location)) {
      packages.set(name, { location, version: entry.version });
    }
  }

  return packages;
}

export function diffLockfiles(
  previous: Lockfile,
  next: Lockfile,
): DependencyChange[] {
  const before = kuzzlePackages(previous);
  const after = kuzzlePackages(next);
  const changes: DependencyChange[] = [];

  for (const name of new Set([...before.keys(), ...after.keys()])) {
    const from = before.get(name)?.version ?? null;
    const to = after.get(name)?.version ?? null;

    if (from !== to) {
      changes.push({
        from,
        location: after.get(name)?.location ?? null,
        name,
        to,
      });
    }
  }

  return changes.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * The release channel of a version: `""` for a stable one, otherwise its
 * prerelease identifiers without the counter (`beta`, `dev`, `3-beta`).
 */
export function channelOf(version: string) {
  const prerelease = semver.prerelease(version);

  return prerelease
    ? prerelease.filter((id) => typeof id === "string").join(".")
    : "";
}

/** `v2.63.1`, `2.63.1` or `name@2.63.1` → `2.63.1`. */
export function versionOfTag(tag: string) {
  const match = /(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/.exec(tag);

  return match ? semver.valid(match[1]) : null;
}

/**
 * The releases of a dependency in `(from, to]`, on the channel of `to` only:
 * a beta range of a plugin has dev releases in between, which the betas
 * already carry. When `from` is on another channel, semver cannot order the
 * two (`beta` sorts before `dev`), so publication dates do.
 */
export function selectReleases(
  releases: GitHubRelease[],
  from: string,
  to: string,
): GitHubRelease[] {
  if (!semver.valid(from) || !semver.valid(to)) {
    return [];
  }

  const channel = channelOf(to);
  const sameChannel = channelOf(from) === channel;

  if (sameChannel && semver.lte(to, from)) {
    return [];
  }

  const fromDate = sameChannel
    ? null
    : (releases.find(({ tag_name }) => versionOfTag(tag_name) === from)
        ?.published_at ?? null);

  const inRange = (release: GitHubRelease, version: string) => {
    if (fromDate && release.published_at) {
      return release.published_at > fromDate;
    }

    return semver.gt(version, from);
  };

  return releases
    .flatMap((release) => {
      const version = versionOfTag(release.tag_name);

      return !release.draft &&
        version &&
        channelOf(version) === channel &&
        semver.lte(version, to) &&
        inRange(release, version)
        ? [{ release, version }]
        : [];
    })
    .sort((a, b) => semver.compare(a.version, b.version))
    .map(({ release }) => release);
}

/**
 * Features, fixes, performance and breaking changes of a dependency release,
 * without the ones scoped to its own tooling.
 */
export function clientSections(body: string): ReleaseNoteSection[] {
  return parseReleaseNotes(body)
    .sections.filter(
      ({ title }) => title in KEPT_SECTIONS || BREAKING_SECTION.test(title),
    )
    .map((section) => ({
      ...section,
      items: section.items.filter(
        ({ scope }) => !scope || !INTERNAL_SCOPES.has(scope.toLowerCase()),
      ),
    }))
    .filter(({ items }) => items.length > 0);
}

/** `https://github.com/kuzzleio/kuzzle` → `kuzzleio/kuzzle`. */
function githubSlug(repositoryUrl: string | null) {
  const match = repositoryUrl
    ? /^https:\/\/github\.com\/([^/]+\/[^/]+)$/.exec(repositoryUrl)
    : null;

  return match ? match[1] : null;
}

/**
 * The repository a dependency comes from, read from its installed
 * `package.json` (the release job runs after `npm ci`): package names do not
 * follow repository names (`kuzzle-sdk` lives in `sdk-javascript`).
 */
export function installedRepositoryUrl(cwd: string, location: string | null) {
  if (!location) {
    return null;
  }

  try {
    const { repository } = JSON.parse(
      fs.readFileSync(path.join(cwd, location, "package.json"), "utf8"),
    ) as { repository?: string | { url?: string } };
    const url = typeof repository === "string" ? repository : repository?.url;

    if (url && /^[\w.-]+\/[\w.-]+$/.test(url)) {
      return `https://github.com/${url}`;
    }

    return (
      getRepositoryWebUrl(url?.replace(/^github:/, "https://github.com/")) ??
      null
    );
  } catch {
    return null;
  }
}

async function fetchReleases(
  slug: string,
  token: string | undefined,
  stopAt: string | null,
): Promise<GitHubRelease[]> {
  const releases: GitHubRelease[] = [];

  for (let page = 1; page <= MAX_PAGES; page++) {
    const response = await fetch(
      `https://api.github.com/repos/${slug}/releases?per_page=${PER_PAGE}&page=${page}`,
      {
        headers: {
          Accept: "application/vnd.github+json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          "X-GitHub-Api-Version": "2022-11-28",
        },
        signal: AbortSignal.timeout(TIMEOUT),
      },
    );

    if (!response.ok) {
      throw new Error(
        `GitHub answered ${response.status} for the releases of ${slug}${
          response.status === 404
            ? " (private repository out of the token's reach?)"
            : ""
        }`,
      );
    }

    const batch = (await response.json()) as GitHubRelease[];
    releases.push(...batch);

    // Newest first: once the previous version is listed, older pages are useless.
    if (
      batch.length < PER_PAGE ||
      (stopAt &&
        batch.some(({ tag_name }) => versionOfTag(tag_name) === stopAt))
    ) {
      break;
    }
  }

  return releases;
}

const TYPE_OF_SECTION = (title: string) =>
  BREAKING_SECTION.test(title) ? "⚠ BREAKING" : KEPT_SECTIONS[title];

function renderChange(
  name: string,
  release: DependencyRelease,
  section: ReleaseNoteSection,
  item: ReleaseNoteItem,
  slug: string | null,
) {
  const type = TYPE_OF_SECTION(section.title);
  const prefix = item.scope ? `${type}(${item.scope})` : type;
  const commit = item.commit
    ? ` ([${item.commit.hash}](${item.commit.url}))`
    : "";
  const references = item.references.length
    ? `, closes ${item.references
        .map(
          ({ label, url }) =>
            `[${slug && label.startsWith("#") ? slug + label : label}](${url})`,
        )
        .join(" ")}`
    : "";

  return `* **${name} ${release.version}:** ${prefix}: ${item.subject}${commit}${references}`;
}

function renderSummary(note: DependencyNote) {
  if (note.from === null) {
    return `* **${note.name}:** added (${note.to})`;
  }

  if (note.to === null) {
    return `* **${note.name}:** removed (was ${note.from})`;
  }

  const links = note.releases.map(({ url, version }) => `[${version}](${url})`);

  return `* **${note.name}:** ${note.from} → ${note.to}${
    links.length ? ` (${links.join(", ")})` : ""
  }`;
}

/** The Markdown section appended to the release notes; empty when nothing moved. */
export function renderDependencyNotes(notes: DependencyNote[]) {
  if (notes.length === 0) {
    return "";
  }

  const lines = notes.map(renderSummary);
  const changes: string[] = [];

  /*
   * Packages of one repository (the backend and the frontend of IoT Platform)
   * share their releases: each release is listed once, under the repository's
   * name when several of its packages moved.
   */
  const groups = new Map<string, DependencyNote[]>();
  for (const note of notes) {
    const key = note.repositoryUrl ?? `package:${note.name}`;
    groups.set(key, [...(groups.get(key) ?? []), note]);
  }

  for (const group of groups.values()) {
    const slug = githubSlug(group[0].repositoryUrl);
    const named = group.filter(({ releases }) => releases.length > 0);
    const name =
      named.length > 1 && slug
        ? slug.split("/")[1]
        : (named[0] ?? group[0]).name;
    const releases = new Map<string, DependencyRelease>();

    for (const note of group) {
      for (const release of note.releases) {
        if (!releases.has(release.version)) {
          releases.set(release.version, release);
        }
      }
    }

    for (const release of [...releases.values()].sort((a, b) =>
      semver.compare(a.version, b.version),
    )) {
      for (const section of release.sections) {
        for (const item of section.items) {
          changes.push(renderChange(name, release, section, item, slug));
        }
      }
    }
  }

  if (changes.length > MAX_CHANGES) {
    const hidden = changes.length - MAX_CHANGES;
    changes.length = MAX_CHANGES;
    changes.push(
      `* ${hidden} more change(s) in the dependency releases linked above`,
    );
  }

  return `### ${SECTION_TITLE}\n\n${[...lines, ...changes].join("\n")}\n`;
}

function readPreviousLockfile(cwd: string, gitTag: string): Lockfile {
  return JSON.parse(
    execFileSync("git", ["show", `${gitTag}:package-lock.json`], {
      cwd,
      encoding: "utf8",
      maxBuffer: 256 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"],
    }),
  ) as Lockfile;
}

/**
 * Resolves the notes of every dependency change. A dependency whose releases
 * cannot be read keeps its version change, without its changelog.
 */
export async function resolveDependencyNotes(
  changes: DependencyChange[],
  { cwd, logger, token }: { cwd: string; logger: Logger; token?: string },
): Promise<DependencyNote[]> {
  const cache = new Map<string, Promise<GitHubRelease[]>>();

  return Promise.all(
    changes.map(async (change): Promise<DependencyNote> => {
      const repositoryUrl = installedRepositoryUrl(cwd, change.location);
      const slug = githubSlug(repositoryUrl);
      const note: DependencyNote = { ...change, releases: [], repositoryUrl };

      if (!slug || !change.from || !change.to) {
        return note;
      }

      try {
        if (!cache.has(slug)) {
          cache.set(slug, fetchReleases(slug, token, change.from));
        }

        note.releases = selectReleases(
          await (cache.get(slug) as Promise<GitHubRelease[]>),
          change.from,
          change.to,
        ).map((release) => ({
          publishedAt: release.published_at ?? null,
          sections: clientSections(release.body ?? ""),
          url: release.html_url,
          version: versionOfTag(release.tag_name) as string,
        }));
      } catch (error) {
        logger.error(
          `Dependency notes: no changelog for ${change.name}: ${(error as Error).message}`,
        );
      }

      return note;
    }),
  );
}

/**
 * `generateNotes` step, after `@semantic-release/release-notes-generator`:
 * semantic-release appends what it returns to the notes.
 */
export async function generateNotes(
  _pluginConfig: unknown,
  context: DependencyNotesContext,
): Promise<string> {
  const { env, lastRelease, logger } = context;
  const cwd = context.cwd ?? process.cwd();

  setDependencyNotes([]);

  if (!lastRelease?.gitTag) {
    return "";
  }

  try {
    const changes = diffLockfiles(
      readPreviousLockfile(cwd, lastRelease.gitTag),
      JSON.parse(
        fs.readFileSync(path.join(cwd, "package-lock.json"), "utf8"),
      ) as Lockfile,
    );

    const notes = await resolveDependencyNotes(changes, {
      cwd,
      logger,
      token:
        env.SEMANTIC_RELEASE_DEPENDENCY_NOTES_TOKEN ||
        env.GITHUB_TOKEN ||
        env.GH_TOKEN,
    });

    setDependencyNotes(notes);
    logger.log(
      `Dependency notes: ${notes.length} Kuzzle package(s) changed since ${lastRelease.gitTag}`,
    );

    return renderDependencyNotes(notes);
  } catch (error) {
    logger.error(`Dependency notes left out: ${(error as Error).message}`);

    return "";
  }
}
