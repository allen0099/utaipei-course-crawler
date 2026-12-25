import fs from "fs";
import os from "os";
import path from "path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { assertNotEmpty, hasCollapsed, publishedEntries, rejectCollapsed } from "@/utils/guard";

describe("hasCollapsed", () => {
  it.each([
    [2609, 0, true], // 2026-12-21 的 115#2
    [2609, 1304, true],
    [2609, 1305, false],
    [3514, 3223, false],
    [1, 0, false], // 只有一門課的學期，停開是正常的
    [0, 0, false],
  ])("%d -> %d: %s", (previous, current, expected) => {
    expect(hasCollapsed(previous, current)).toBe(expected);
  });
});

describe("rejectCollapsed", () => {
  let dir: string;
  const count = (items: unknown[]) => items.length;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "guard-"));
    vi.stubEnv("GITHUB_ENV", path.join(dir, "env"));
    vi.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    fs.rmSync(dir, { recursive: true });
  });

  it("rejects a collapse and flags it for the workflow", () => {
    const file = path.join(dir, "courses.json");

    fs.writeFileSync(file, JSON.stringify(Array(100).fill(0)));

    expect(rejectCollapsed(file, 0, count)).toBe(true);
    expect(fs.readFileSync(path.join(dir, "env"), "utf-8")).toBe("CRAWL_REJECTED=true\n");
  });

  it("accepts normal changes and first-time crawls", () => {
    const file = path.join(dir, "courses.json");

    expect(rejectCollapsed(file, 0, count)).toBe(false);
    fs.writeFileSync(file, JSON.stringify(Array(100).fill(0)));
    expect(rejectCollapsed(file, 90, count)).toBe(false);
    expect(fs.existsSync(path.join(dir, "env"))).toBe(false);
  });
});

it("treats the pre-unification array format as having no entries", () => {
  expect(publishedEntries([{ code: "1" }]).flatMap((entry) => entry)).toEqual([]);
  expect(publishedEntries({ entries: [1, 2], extraCourses: [] })).toEqual([1, 2]);
});

it("assertNotEmpty throws only on empty lists", () => {
  expect(() => assertNotEmpty("x", [])).toThrow("0 筆");
  expect(() => assertNotEmpty("x", [1])).not.toThrow();
});
