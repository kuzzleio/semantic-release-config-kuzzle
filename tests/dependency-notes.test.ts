import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { Mock, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  GitHubRelease,
  Lockfile,
  channelOf,
  clientSections,
  diffLockfiles,
  generateNotes,
  getDependencyNotes,
  renderDependencyNotes,
  selectReleases,
  versionOfTag,
} from "../lib/dependency-notes";

const fixtures = path.join(__dirname, "fixtures");
const readJson = <T>(file: string) =>
  JSON.parse(fs.readFileSync(path.join(fixtures, file), "utf8")) as T;

const kuzzleReleases = readJson<GitHubRelease[]>("kuzzle-releases.json");
const multiTenancyReleases = readJson<GitHubRelease[]>(
  "multi-tenancy-releases.json",
);

const versions = (releases: GitHubRelease[]) =>
  releases.map(({ tag_name }) => versionOfTag(tag_name));

describe("diffLockfiles", () => {
  it("finds what really moved between IoT 4-beta.5 and 4-beta.6", () => {
    // The notes of v4.0.0-4-beta.6 name kuzzle-prometheus 1.0.1: it did not move.
    const changes = diffLockfiles(
      readJson<Lockfile>("iot-4-beta.5.package-lock.json"),
      readJson<Lockfile>("iot-4-beta.6.package-lock.json"),
    );

    expect(changes).toEqual([
      {
        from: "7.17.1",
        location: "node_modules/kuzzle-sdk",
        name: "kuzzle-sdk",
        to: "7.19.0",
      },
    ]);
  });

  it("reports added and removed packages, and ignores workspaces and third-party ones", () => {
    const previous: Lockfile = {
      name: "iot",
      packages: {
        "": { name: "iot" },
        "node_modules/@kuzzleio/iot-backend": { link: true },
        "node_modules/kuzzle-logger": { version: "1.7.0" },
        "node_modules/ws": { version: "8.0.0" },
        "packages/backend": { name: "@kuzzleio/iot-backend", version: "4.0.0" },
      },
    };
    const next: Lockfile = {
      name: "iot",
      packages: {
        "": { name: "iot" },
        "node_modules/@kuzzleio/iot-backend": { link: true },
        "node_modules/@kuzzleio/plugin-workflows": { version: "1.9.0-beta.2" },
        "node_modules/ws": { version: "8.1.0" },
        "packages/backend": { name: "@kuzzleio/iot-backend", version: "4.1.0" },
      },
    };

    expect(diffLockfiles(previous, next)).toEqual([
      {
        from: null,
        location: "node_modules/@kuzzleio/plugin-workflows",
        name: "@kuzzleio/plugin-workflows",
        to: "1.9.0-beta.2",
      },
      { from: "1.7.0", location: null, name: "kuzzle-logger", to: null },
    ]);
  });

  it("follows the hoisted copy, not a nested one", () => {
    const lockfile = (hoisted: string): Lockfile => ({
      packages: {
        "node_modules/kuzzle-device-manager/node_modules/kuzzle-sdk": {
          version: "7.15.1",
        },
        "node_modules/kuzzle-sdk": { version: hoisted },
        "packages/backend/node_modules/kuzzle-sdk/node_modules/x": {
          version: "1.0.0",
        },
      },
    });

    expect(diffLockfiles(lockfile("7.19.0"), lockfile("7.19.1"))).toEqual([
      expect.objectContaining({ from: "7.19.0", to: "7.19.1" }),
    ]);
  });
});

describe("channelOf / versionOfTag", () => {
  it("names the channel of a version", () => {
    expect(channelOf("2.63.1")).toBe("");
    expect(channelOf("1.13.0-beta.4")).toBe("beta");
    expect(channelOf("3.0.0-3-beta.3")).toBe("3-beta");
    expect(channelOf("4.0.0-4-dev.229")).toBe("4-dev");
  });

  it("reads the version of a tag", () => {
    expect(versionOfTag("v2.63.1")).toBe("2.63.1");
    expect(versionOfTag("@kuzzleio/x@1.0.0-beta.2")).toBe("1.0.0-beta.2");
    expect(versionOfTag("nightly")).toBeNull();
  });
});

describe("selectReleases", () => {
  it("lists the kuzzle stables from 2.60.0 to 2.63.1, without their betas", () => {
    expect(
      versions(selectReleases(kuzzleReleases, "2.60.0", "2.63.1")),
    ).toEqual([
      "2.60.1",
      "2.61.0",
      "2.61.1",
      "2.61.2",
      "2.61.3",
      "2.62.0",
      "2.63.0",
      "2.63.1",
    ]);
  });

  it("skips the dev releases between two multi-tenancy betas", () => {
    expect(
      versions(
        selectReleases(multiTenancyReleases, "1.13.0-beta.1", "1.13.0-beta.4"),
      ),
    ).toEqual(["1.13.0-beta.2", "1.13.0-beta.3", "1.13.0-beta.4"]);
  });

  it("orders by date when the previous version is on another channel", () => {
    // semver sorts every beta before dev.4: dates say beta.1 came after it.
    expect(
      versions(
        selectReleases(multiTenancyReleases, "1.13.0-dev.4", "1.13.0-beta.2"),
      ),
    ).toEqual(["1.13.0-beta.1", "1.13.0-beta.2"]);
  });

  it("lists nothing for a downgrade or an unknown version", () => {
    expect(selectReleases(kuzzleReleases, "2.63.1", "2.60.0")).toEqual([]);
    expect(selectReleases(kuzzleReleases, "latest", "2.63.1")).toEqual([]);
  });
});

describe("renderDependencyNotes", () => {
  it("renders nothing when no Kuzzle package moved", () => {
    expect(renderDependencyNotes([])).toBe("");
  });

  it("lists each change under its dependency release, references qualified", () => {
    const markdown = renderDependencyNotes([
      {
        from: "2.63.0",
        location: "node_modules/kuzzle",
        name: "kuzzle",
        releases: [
          {
            publishedAt: "2026-11-30T12:52:27Z",
            sections: [
              {
                items: [
                  {
                    commit: {
                      hash: "1e7159f",
                      url: "https://github.com/kuzzleio/kuzzle/commit/1e7159f",
                    },
                    references: [
                      {
                        label: "#3269",
                        url: "https://github.com/kuzzleio/kuzzle/issues/3269",
                      },
                    ],
                    scope: "security",
                    subject: "authenticate API keys beyond a user's first 10",
                  },
                ],
                title: "Bug Fixes",
              },
              {
                items: [{ references: [], subject: "drop Node 18" }],
                title: "⚠ BREAKING CHANGES",
              },
            ],
            url: "https://github.com/kuzzleio/kuzzle/releases/tag/v2.63.1",
            version: "2.63.1",
          },
        ],
        repositoryUrl: "https://github.com/kuzzleio/kuzzle",
        to: "2.63.1",
      },
      {
        from: null,
        location: "node_modules/kuzzle-vault",
        name: "kuzzle-vault",
        releases: [],
        repositoryUrl: null,
        to: "2.2.0",
      },
    ]);

    expect(markdown).toBe(
      [
        "### Kuzzle dependencies",
        "",
        "* **kuzzle:** 2.63.0 → 2.63.1 ([2.63.1](https://github.com/kuzzleio/kuzzle/releases/tag/v2.63.1))",
        "* **kuzzle-vault:** added (2.2.0)",
        "* **kuzzle 2.63.1:** fix(security): authenticate API keys beyond a user's first 10 ([1e7159f](https://github.com/kuzzleio/kuzzle/commit/1e7159f)), closes [kuzzleio/kuzzle#3269](https://github.com/kuzzleio/kuzzle/issues/3269)",
        "* **kuzzle 2.63.1:** ⚠ BREAKING: drop Node 18",
        "",
      ].join("\n"),
    );
  });
});

describe("renderDependencyNotes, packages of one repository", () => {
  const release = (version: string) => ({
    publishedAt: null,
    sections: [
      {
        items: [
          {
            commit: {
              hash: "e768f1d",
              url: "https://github.com/kuzzleio/iot-platform/commit/e768f1d",
            },
            references: [],
            scope: "actions",
            subject: "give encoders the metadata of the target device",
          },
        ],
        title: "Features",
      },
    ],
    url: `https://github.com/kuzzleio/iot-platform/releases/tag/v${version}`,
    version,
  });
  const iot = (name: string) => ({
    from: "4.0.0-4-dev.229",
    location: `node_modules/${name}`,
    name,
    releases: [release("4.0.0-4-beta.7")],
    repositoryUrl: "https://github.com/kuzzleio/iot-platform",
    to: "4.0.0-4-beta.7",
  });

  it("lists a shared release once, under the repository name", () => {
    const markdown = renderDependencyNotes([
      iot("@kuzzleio/iot-platform-backend"),
      iot("@kuzzleio/iot-platform-frontend"),
    ]);

    expect(markdown.match(/give encoders/g)).toHaveLength(1);
    expect(markdown).toContain(
      "* **iot-platform 4.0.0-4-beta.7:** feat(actions): give encoders",
    );
    expect(markdown).toContain(
      "* **@kuzzleio/iot-platform-backend:** 4.0.0-4-dev.229 → 4.0.0-4-beta.7",
    );
    expect(markdown).toContain(
      "* **@kuzzleio/iot-platform-frontend:** 4.0.0-4-dev.229 → 4.0.0-4-beta.7",
    );
  });

  it("keeps the package name when only one package of the repository moved", () => {
    expect(
      renderDependencyNotes([iot("@kuzzleio/iot-platform-backend")]),
    ).toContain(
      "* **@kuzzleio/iot-platform-backend 4.0.0-4-beta.7:** feat(actions)",
    );
  });
});

describe("clientSections", () => {
  it("drops the changes scoped to the dependency's own tooling", () => {
    const sections = clientSections(
      [
        "## 1.9.0-beta.2",
        "",
        "### Features",
        "",
        "* **templating:** obj() in templates ([68af57b](https://github.com/kuzzleio/kuzzle-plugin-workflows/commit/68af57b))",
        "",
        "### Bug Fixes",
        "",
        "* **ci:** publish scoped package to GitHub Packages ([a34581d](https://github.com/kuzzleio/kuzzle-plugin-workflows/commit/a34581d))",
        "* **vite:** fix vite config due to upgrade ([e34581d](https://github.com/kuzzleio/kuzzle-plugin-workflows/commit/e34581d))",
        "* **build:** emit declarations ([b34581d](https://github.com/kuzzleio/kuzzle-plugin-workflows/commit/b34581d))",
        "",
        "### Performance Improvements",
        "",
        "* **engine:** cache the compiled templates ([c34581d](https://github.com/kuzzleio/kuzzle-plugin-workflows/commit/c34581d))",
        "* **CI:** faster pipeline ([d34581d](https://github.com/kuzzleio/kuzzle-plugin-workflows/commit/d34581d))",
        "",
      ].join("\n"),
    );

    expect(
      sections.map(({ items, title }) => [
        title,
        items.map(({ subject }) => subject),
      ]),
    ).toEqual([
      ["Features", ["obj() in templates"]],
      ["Performance Improvements", ["cache the compiled templates"]],
    ]);
  });
});

describe("generateNotes", () => {
  let cwd: string;
  type Log = (...message: unknown[]) => void;
  let logger: { error: Mock<Log>; log: Mock<Log> };

  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd, stdio: "ignore" });

  const writeLockfile = (packages: Lockfile["packages"]) =>
    fs.writeFileSync(
      path.join(cwd, "package-lock.json"),
      JSON.stringify({ lockfileVersion: 3, name: "product", packages }),
    );

  const install = (name: string, repository: unknown) => {
    fs.mkdirSync(path.join(cwd, "node_modules", name), { recursive: true });
    fs.writeFileSync(
      path.join(cwd, "node_modules", name, "package.json"),
      JSON.stringify({ name, repository }),
    );
  };

  const context = (lastTag: string | null = "v1.0.0") => ({
    cwd,
    env: { GITHUB_TOKEN: "app-token" },
    lastRelease: lastTag ? { gitTag: lastTag, version: "1.0.0" } : {},
    logger,
    nextRelease: { gitTag: "v1.1.0", version: "1.1.0" },
  });

  beforeEach(() => {
    cwd = fs.mkdtempSync(path.join(os.tmpdir(), "dependency-notes-"));
    logger = { error: vi.fn<Log>(), log: vi.fn<Log>() };
    git("init", "-q");
    git("config", "user.email", "ci@example.test");
    git("config", "user.name", "CI");
    writeLockfile({
      "node_modules/@kuzzleio/plugin-multi-tenancy": {
        version: "1.13.0-beta.1",
      },
      "node_modules/kuzzle": { version: "2.60.0" },
    });
    git("add", "package-lock.json");
    git("commit", "-q", "-m", "chore: release");
    git("tag", "v1.0.0");
    writeLockfile({
      "node_modules/@kuzzleio/plugin-multi-tenancy": {
        version: "1.13.0-beta.4",
      },
      "node_modules/kuzzle": { version: "2.63.1" },
    });
    install("kuzzle", "git://github.com/kuzzleio/kuzzle.git");
    install("@kuzzleio/plugin-multi-tenancy", {
      type: "git",
      url: "git+https://github.com/kuzzleio/kuzzle-plugin-multi-tenancy.git",
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fs.rmSync(cwd, { force: true, recursive: true });
  });

  it("appends the notes of every dependency release in range", async () => {
    const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
      expect((init.headers as Record<string, string>).Authorization).toBe(
        "Bearer app-token",
      );

      return url.includes("/repos/kuzzleio/kuzzle/")
        ? Response.json(
            kuzzleReleases.map((release) => ({
              ...release,
              body: `## ${release.tag_name}\n\n### Features\n\n* feature of ${release.tag_name} ([abcdef1](https://github.com/kuzzleio/kuzzle/commit/abcdef1))\n\n### Dependencies\n\n* **deps:** hidden\n`,
            })),
          )
        : new Response("Not Found", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const markdown = await generateNotes({}, context());

    expect(
      markdown.match(/^\* \*\*kuzzle 2\.\d+\.\d+:\*\* feat: /gm),
    ).toHaveLength(8);
    expect(markdown).toContain("* **kuzzle:** 2.60.0 → 2.63.1 ([2.60.1]");
    expect(markdown).not.toContain("hidden");
    // The private plugin is out of the token's reach: its bump stays, logged.
    expect(markdown).toContain(
      "* **@kuzzleio/plugin-multi-tenancy:** 1.13.0-beta.1 → 1.13.0-beta.4\n",
    );
    expect(logger.error).toHaveBeenCalledWith(
      expect.stringContaining(
        "no changelog for @kuzzleio/plugin-multi-tenancy",
      ),
    );
    expect(
      getDependencyNotes().map(({ name, releases }) => [name, releases.length]),
    ).toEqual([
      ["@kuzzleio/plugin-multi-tenancy", 0],
      ["kuzzle", 8],
    ]);
  });

  it("adds nothing when no Kuzzle package moved", async () => {
    git("add", "package-lock.json");
    git("commit", "-q", "-m", "feat: something");
    git("tag", "v1.0.1");
    vi.stubGlobal("fetch", vi.fn());

    expect(await generateNotes({}, context("v1.0.1"))).toBe("");
    expect(fetch).not.toHaveBeenCalled();
    expect(getDependencyNotes()).toEqual([]);
  });

  it("adds nothing on a first release", async () => {
    expect(await generateNotes({}, context(null))).toBe("");
  });

  it("never fails the release", async () => {
    const markdown = await generateNotes({}, context("v0.0.0-missing"));

    expect(markdown).toBe("");
    expect(logger.error).toHaveBeenCalledWith(
      expect.stringMatching(/^Dependency notes left out: /),
    );
  });
});
