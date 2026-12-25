import fs from "fs";

import { CourseIndex } from "@/interfaces/globals";

// 筆數太少的學期（暑修、校際選課常只有一兩門）本來就會大幅變動，不檢查。
const MIN_PREVIOUS = 10;
const MIN_RATIO = 0.5;

/** 新結果是否少到不像正常變動。歷史上正常更新從未一次少掉超過 30%。 */
export const hasCollapsed = (previous: number, current: number): boolean =>
  previous >= MIN_PREVIOUS && current < previous * MIN_RATIO;

/**
 * 新結果比 `file` 裡已發佈的少太多時回傳 true，呼叫端應跳過寫檔、保留舊資料。
 *
 * 學校的系統會在 HTTP 200 的情況下回傳空的查詢結果（2026-12-21 就這樣把 115#2
 * 的 2609 門課清成 []），所以不能只靠請求有沒有失敗判斷。
 *
 * 這裡不直接丟例外：其他學期的資料是好的，應該照常發佈。改成設定
 * CRAWL_REJECTED，由 workflow 在部署之後讓 job 失敗，維護者才會收到通知。
 *
 * 如果學校的資料真的變少了，刪掉 gh-pages 上的那個檔案再重跑即可。
 */
export const rejectCollapsed = <T>(
  file: string,
  current: number,
  count: (published: T) => number,
  unit = "筆",
): boolean => {
  if (!fs.existsSync(file)) return false;

  const previous = count(JSON.parse(fs.readFileSync(file, "utf-8")) as T);

  if (!hasCollapsed(previous, current)) return false;

  console.log(`::error::${file} 從 ${previous} ${unit}變成 ${current} ${unit}，保留舊資料`);
  if (process.env.GITHUB_ENV) {
    fs.appendFileSync(process.env.GITHUB_ENV, "CRAWL_REJECTED=true\n");
  }

  return true;
};

/**
 * 索引檔的 entries。統一格式前的舊檔（112 學年度以前）頂層是陣列，當成沒有內容、
 * 不檢查。不能寫 `index.entries ?? []`：陣列自己就有 entries 這個方法。
 */
export const publishedEntries = <T>(index: CourseIndex<T> | unknown[]): T[] =>
  Array.isArray(index) ? [] : index.entries;

/** 給一定會有內容的清單用：抓到 0 筆就中止，讓後面的部署步驟不會執行。 */
export const assertNotEmpty = (label: string, items: unknown[]): void => {
  if (items.length === 0) throw new Error(`${label} 抓到 0 筆，保留舊資料`);
};
