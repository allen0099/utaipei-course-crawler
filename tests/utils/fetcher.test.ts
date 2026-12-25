import { afterEach, expect, it, vi } from "vitest";

import { fetchSinglePage } from "@/utils/fetcher";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("never has more than 10 requests in flight, however many are started", async () => {
  let active = 0;
  let peak = 0;

  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(Math, "random").mockReturnValue(0);
  vi.stubGlobal("fetch", async () => {
    peak = Math.max(peak, ++active);
    await new Promise((resolve) => setTimeout(resolve, 5));
    active -= 1;

    return new Response("<p>ok</p>");
  });

  const pages = await Promise.all(
    Array.from({ length: 35 }, () => fetchSinglePage("http://test.invalid/")),
  );

  expect(pages).toHaveLength(35);
  expect(peak).toBe(10);
});
