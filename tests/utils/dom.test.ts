import { load } from "cheerio";
import { describe, expect, it } from "vitest";

import { isRefusedAsTooBroad, parseOptions } from "@/utils/dom";

describe("isRefusedAsTooBroad", () => {
  it("recognises the school's refusal page", () => {
    const $ = load(
      '<script>alert("您所篩選的條件過大，請縮減搜尋條件");window.history.go(-1);</script>',
    );

    expect(isRefusedAsTooBroad($)).toBe(true);
  });

  it("ignores the same words in a course note", () => {
    const $ = load("<table><tr><td>篩選的條件過大者請洽系辦</td></tr></table>");

    expect(isRefusedAsTooBroad($)).toBe(false);
  });
});

describe("parseOptions", () => {
  it("finds a select by name, once each, without the aggregate entries", () => {
    const $ = load(
      '<select id="sel_crk" name="sel_crk"><option value="">請選擇</option><option value="%">所有類別</option><option value="aa">國文類</option></select>' +
        '<select name="other"><option value="x">其他</option></select>',
    );

    expect(parseOptions($, "sel_crk")).toEqual([{ code: "aa", name: "國文類" }]);
    expect(parseOptions($, "other")).toEqual([{ code: "x", name: "其他" }]);
  });
});
