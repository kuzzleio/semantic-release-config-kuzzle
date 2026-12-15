import { describe, expect, it, vi } from "vitest";

import {
  MajorGuardContext,
  MajorMismatchError,
  getBranchMajor,
  verifyRelease,
} from "../lib/major-guard";

function context(branch: string, version: string): MajorGuardContext {
  return {
    branch: { name: branch },
    logger: { log: vi.fn() },
    nextRelease: { version },
  };
}

describe("major guard", () => {
  it("reads the major from the branch name", () => {
    expect(getBranchMajor("4-stable")).toBe(4);
    expect(getBranchMajor("4-beta")).toBe(4);
    expect(getBranchMajor("12-dev")).toBe(12);
    expect(getBranchMajor("4-wixli")).toBe(4);
    expect(getBranchMajor("main")).toBeNull();
    expect(getBranchMajor("develop")).toBeNull();
    expect(getBranchMajor("stable")).toBeNull();
    expect(getBranchMajor("1.x")).toBeNull();
    expect(getBranchMajor("v4-stable")).toBeNull();
  });

  it.each([
    ["4-stable", "4.0.0"],
    ["4-stable", "4.3.1"],
    ["4-dev", "4.1.0-4-dev.1"],
    ["4-beta", "4.0.0-4-beta.10"],
    ["3-dev", "3.9.0-dev.1"],
  ])("lets %s publish %s", async (branch, version) => {
    const ctx = context(branch, version);

    await expect(verifyRelease({}, ctx)).resolves.toBeUndefined();
    expect(ctx.logger.log).toHaveBeenCalledWith(
      `Release ${version} matches the major ${version.split(".")[0]} of ${branch}`,
    );
  });

  it.each([
    ["4-stable", "5.0.0"],
    ["4-dev", "5.0.0-4-dev.1"],
    ["4-beta", "5.0.0-4-beta.1"],
    ["3-beta", "4.0.0-beta.1"],
  ])("refuses %s publishing %s", async (branch, version) => {
    const promise = verifyRelease({}, context(branch, version));

    await expect(promise).rejects.toBeInstanceOf(MajorMismatchError);
    await expect(promise).rejects.toMatchObject({
      code: "EMAJORMISMATCH",
      message: `The release ${version} cannot be published from the branch ${branch}, which only publishes ${branch.split("-")[0]}.y.z versions.`,
      name: "SemanticReleaseError",
      semanticRelease: true,
    });
  });

  it("tells how to release a branch whose version went past its major", async () => {
    const error = await verifyRelease({}, context("4-stable", "5.0.0")).catch(
      (e: MajorMismatchError) => e,
    );

    expect((error as MajorMismatchError).details).toBe(
      [
        "The commits since the last release contain a breaking change, which bumps the major to 5.",
        "",
        "A new major goes through its own branches (`5-dev`, `5-beta`, `5-stable`).",
        "To release 4-stable again, revert the breaking commit (`git revert`) or reword it without the breaking change marker.",
      ].join("\n"),
    );
  });

  it("tells to land the breaking change a new major branch waits for", async () => {
    const error = await verifyRelease(
      {},
      context("5-dev", "4.3.0-5-dev.1"),
    ).catch((e: MajorMismatchError) => e);

    expect(error).toMatchObject({
      code: "EMAJORMISMATCH",
      message:
        "The release 4.3.0-5-dev.1 cannot be published from the branch 5-dev, which only publishes 5.y.z versions.",
    });
    expect((error as MajorMismatchError).details).toBe(
      [
        "The commits since the last release contain no breaking change that opens the major 5, so the version stays on the major 4.",
        "",
        "Land the breaking change that opens the major 5 on 5-dev first: a `!` after the commit type (`feat!:`) or a `BREAKING CHANGE:` footer.",
      ].join("\n"),
    );
  });

  it.each(["main", "develop", "stable"])(
    "leaves %s to its range",
    async (branch) => {
      const ctx = context(branch, "5.0.0");

      await expect(verifyRelease({}, ctx)).resolves.toBeUndefined();
      expect(ctx.logger.log).not.toHaveBeenCalled();
    },
  );
});
