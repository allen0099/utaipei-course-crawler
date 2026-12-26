# utaipei-course-crawler

抓取臺北市立大學公開的課程、教師、場地、行事曆與公告，整理成 JSON 發布到 GitHub Pages，供 [北市大選課小幫手](https://utc.allen0099.tw/)（[前端原始碼](https://github.com/allen0099/utaipei-course-web)）使用。

> 這是非官方專案，與臺北市立大學沒有隸屬關係。資料僅供參考，請以學校公告為準。

![選課小幫手的課程查詢頁，資料來自本專案](docs/screenshots/web-search.png)

## 運作方式

```
學校課程系統 → GitHub Actions 定期執行 fetch*.ts → gh-pages 分支 → GitHub Pages → 前端網站
```

爬蟲不需要伺服器或資料庫，也不需要任何帳號設定。每支腳本由各自的 workflow 執行，結果寫進 `dist/`，再部署到 `gh-pages` 分支。

![GitHub Actions 上 fetchCourses 的執行紀錄](docs/screenshots/actions.png)

| Workflow | 腳本 | 排程（UTC） | 產出 |
| --- | --- | --- | --- |
| `fetchCourses` | `fetchCourses.ts` | 每週一 06:00 | `courses.json`、`classes.json`、`classes/`、`meta.json` |
| `fetchTeachers` | `fetchTeacherClasses.ts` | 每週日 00:00 | `teachers.json` |
| `fetchLocations` | `fetchLocations.ts` | 單數月 3 日 00:00 | `locations.json` |
| `fetchDepartments` | `fetchDepartments.ts` | 每月 3 日 00:00 | `departments.json`、`levels.json` |
| `fetchCategories` | `fetchStandards.ts` | 約每 4 天 | `categories.json`、`standards.json` |
| `fetchCalendar` | `fetchCalendar.ts` | 每週一 03:00 | `calendar.json`、`calendar/` |
| `fetchAnnouncement` | `fetchAnnouncement.ts` | 每月 1 日 00:00 | `announcement.json` |
| `refreshYear` | 課程、教師、場地三支依序執行 | 只能手動 | 重抓一整個學年度 |

GitHub 的排程可能延後數小時才執行。

學校系統偶爾會正常回應卻給出空資料。課程、教師、場地的結果如果比已發布的少一半以上，會保留舊資料並讓 job 失敗；其他學期照常更新。如果學校的資料真的變少了，請刪除 `gh-pages` 上的那個檔案再重跑。

`fetchCourses` 每次會更新目前學年度，再往回補一個還沒抓過的舊學年期。要一次補齊或重抓某一年，請用 `refreshYear`。

## 使用資料

所有檔案都可以直接讀取，不需要金鑰：

```
https://allen0099.github.io/utaipei-course-crawler/<路徑>
```

例如 [`115/1/courses.json`](https://allen0099.github.io/utaipei-course-crawler/115/1/courses.json) 是 115 學年度第 1 學期的課程。也可以切到 [`gh-pages` 分支](https://github.com/allen0099/utaipei-course-crawler/tree/gh-pages) 瀏覽或下載全部檔案。

| 路徑 | 內容 |
| --- | --- |
| `yms.json` | 學年期清單，`default` 為學校目前的學年期 |
| `{學年}/{學期}/courses.json` | 該學期的課程，以選課代碼 `code` 識別 |
| `{學年}/{學期}/meta.json` | 課程的抓取時間與筆數 |
| `{學年}/{學期}/classes.json` | 學院 → 系所 → 班級 |
| `{學年}/{學期}/classes/{班級代碼}.json` | 該班的選課代碼 |
| `{學年}/{學期}/teachers.json` | 系級 → 教師 → 選課代碼 |
| `{學年}/{學期}/locations.json` | 場地 → 選課代碼 |
| `{學年}/{學期}/departments.json` | 學院 → 系所 |
| `{學年}/{學期}/categories.json` | 課程類別 |
| `calendar.json` | 各學期行事曆的 PDF 連結，`parsed` 表示是否解析成功 |
| `calendar/{學年}/{學期}.json`、`.ics` | 解析後的行事曆；`.ics` 可直接訂閱 |
| `announcement.json` | 校務系統首頁公告 |
| `standards.json`、`levels.json` | 有課程類別的學年期、學制 |

使用時請注意：

- **教師、場地、班級檔只存選課代碼**，課程內容要到 `courses.json` 查。`teachers.json` 與 `locations.json` 的 `extraCourses` 補上 `courses.json` 沒有的課；代碼重複時以 `courses.json` 為準。
- **部分欄位不一定存在**，例如 `nameEn`、`capacity`、`note`。沒有這個欄位代表來源沒提供，不代表內容是空的。
- **較舊學年期的 `teachers.json`、`locations.json` 是舊格式**，最外層是陣列，不是 `{ entries, extraCourses }`。
- **105 學年度的行事曆只有 PDF**，因為原始檔的中文是圖片，無法抽出文字。

課程範例（節錄）：

```json
{
  "code": "0874",
  "name": "演算法",
  "class": "資科系二",
  "credits": "3.0",
  "required": "必修",
  "time": "(三) 2-4",
  "classroom": "博愛 G512 電腦教室",
  "nameEn": "Algorithms",
  "capacity": { "max": "55", "min": "15" }
}
```

完整欄位說明在 [`interfaces/globals.ts`](interfaces/globals.ts)。

## 開發

需要 Node.js 26 以上與 [pnpm](https://pnpm.io/)（版本鎖定在 `package.json` 的 `packageManager`）。

```bash
pnpm install
pnpm lint       # ESLint 檢查並自動修正
pnpm compile    # 型別檢查
pnpm test       # 單元測試，使用 tests/fixtures，不會連到學校
```

### 執行爬蟲

**請在 GitHub Actions 上執行，不要在開發機跑完整爬取。** 一個學期約需 2,200 個請求。

到 Actions 頁面選擇 workflow，按 **Run workflow** 並選擇分支：

- **`main`**：執行成功後直接更新 `gh-pages`，也就是網站正在使用的資料。
- **其他分支**：不會發布，結果存成該次執行的 artifact，保留供下載檢查。

`refreshYear` 可以填學年度（`114`）或單一學期（`114#1`），留空則抓目前學年度。要驗證爬蟲改動，請推送分支後在該分支執行 `refreshYear`，先填一個很小的學期（例如 `115#5`）確認流程，再視需要跑完整學期並比對結果。

`fetchCourses.ts`、`fetchTeacherClasses.ts`、`fetchLocations.ts` 接受範圍參數：`114` 是整個學年度，`114#1` 是單一學期。

### 目錄

```
fetch*.ts            各類資料的進入點
utils/
├── fetcher.ts       發送請求、重試、下載
├── authFetcher.ts   以訪客身分取得 session
├── common.ts        學年期清單與範圍參數
├── courses.ts       找出 courses.json 沒有的課
├── guard.ts         擋下異常變少的結果
├── text.ts          文字正規化，拆解教師、時間、教室
├── pdfCalendar.ts   解析行事曆 PDF
└── calendarIcs.ts   產生 .ics
interfaces/          輸出資料的型別
tests/               單元測試與行事曆 PDF 樣本
```

更改輸出格式前，請先確認前端的 `src/interfaces/globals.ts` 與 `src/hooks/useCourseCatalog.ts` 能讀取新格式。

## 授權

[MIT License](./LICENSE)
