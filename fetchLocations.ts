import pLimit from "p-limit";
import { CookieJar } from "tough-cookie";

import { CourseIndex, LocationEntry, PartialCourse } from "@/interfaces/globals";
import { login } from "@/utils/authFetcher";
import { resolveTargets } from "@/utils/common";
import { collectExtraCourses, loadPublishedCourseCodes } from "@/utils/courses";
import { writeJson } from "@/utils/dir";
import { fetcher } from "@/utils/fetcher";
import { rejectCollapsed } from "@/utils/guard";
import { spacing } from "@/utils/text";

interface Location extends LocationEntry {
  /** Kept only long enough to work out which courses courses.json lacks. */
  courses: PartialCourse[];
}

const fetchCourses = async (yms: string, courseId: string, jar: CookieJar) => {
  const [year, semester] = yms.split("#");
  const url = "https://my.utaipei.edu.tw/utaipei/ag_pro/ag302_02.jsp";

  const params = new URLSearchParams({
    yms_yms: yms,
    room_id: courseId,
    ls_year: year,
    ls_sms: semester,
  });

  const $ = await fetcher.authPost(url, params, jar);
  const data = $('body > form > table > tbody > tr[bgcolor="#fffcee"]');

  const results: PartialCourse[] = [];

  data.each((_, el) => {
    const row = $(el).find("td");

    results.push({
      code: row.eq(0).text().trim(),
      name: spacing(row.eq(1).text().trim()),
      class: spacing(row.eq(2).text().trim()),
      time: spacing(row.eq(8).text().trim()),
      teacher: spacing(row.eq(9).text().trim()),
    });
  });

  return results;
};

// 統一格式前的舊檔頂層是陣列，沒有 entries，當成 0 筆（不檢查）。
const countCodes = (index: CourseIndex<LocationEntry>): number =>
  (index.entries ?? []).reduce((sum, location) => sum + location.courseCodes.length, 0);

const fetchLocations = async (yms: string, jar: CookieJar) => {
  const [year, semester] = yms.split("#");
  const url = "https://my.utaipei.edu.tw/utaipei/ag_pro/ag302_01.jsp";

  const params = new URLSearchParams({
    yms_yms: yms,
    ls_year: year,
    ls_sms: semester,
  });

  const $ = await fetcher.authPost(url, params, jar);
  const data = $(
    "body > form > table > tbody > tr:nth-child(2) > td > font > select:nth-child(2) option",
  );

  // Limit concurrent requests to 10, to avoid overwhelming the server
  const limit = pLimit(10);

  const locationPromises = data
    .toArray()
    .map((el) => {
      const value = $(el).val();
      const text = $(el).text().trim();

      if (value && text) {
        if (Array.isArray(value)) throw new Error("Unexpected array value");

        return limit(() =>
          fetchCourses(yms, value, jar).then((courses) => ({
            code: value,
            name: spacing(text),
            courses,
          })),
        );
      }

      return null;
    })
    .filter(Boolean) as Promise<Location>[]; // 過濾掉 null

  const locations = await Promise.all(locationPromises);

  // Publish the index (場地 -> 選課代碼) plus only those courses courses.json
  // does not already carry; everything else is looked up there so a course's
  // fields never differ depending on which file the page happened to read.
  const published = loadPublishedCourseCodes(yms);
  const extraCourses = collectExtraCourses(
    published,
    locations.flatMap((location) => location.courses),
  );

  const index: CourseIndex<LocationEntry> = {
    entries: locations.map(({ code, name, courses }) => ({
      code,
      name,
      courseCodes: [...new Set(courses.map((course) => course.code))],
    })),
    extraCourses,
  };

  console.log(
    `[${year}-${semester}] locations: ${index.entries.length} places, ` +
      `${extraCourses.length} courses not in courses.json`,
  );

  const file = `./dist/${year}/${semester}/locations.json`;

  if (rejectCollapsed(file, countCodes(index), countCodes)) return;

  await writeJson(file, index, true);
};

// `114#1` 只爬那個學年期、`114` 爬整個學年度、省略則爬目前學年度。
const target = process.argv.slice(2)[0]?.trim();

(async () => {
  const targets = await resolveTargets(target);
  const authJar = await login();

  // 一個接一個，不要並行整個學年度 —— 每個學年期本身已經有數百個請求。
  for (const yms of targets) {
    console.log(`Fetch locations for ${yms}...`);
    await fetchLocations(yms, authJar);
  }

  console.log(`All locations fetched (${targets.length} 學年期).`);
})();
