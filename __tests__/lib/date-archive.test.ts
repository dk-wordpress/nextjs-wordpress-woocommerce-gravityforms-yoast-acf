import { describe, expect, it } from "vitest";

import { dateArchivePath, dateArchiveRange, dateArchiveTitle, parseDateArchive } from "@/lib/wp/date-archive";

describe("parseDateArchive", () => {
  it("year / month / day + page", () => {
    expect(parseDateArchive(["2023"])).toEqual({ date: { year: 2023 }, page: 1 });
    expect(parseDateArchive(["2023", "01"])).toEqual({ date: { year: 2023, month: 1 }, page: 1 });
    expect(parseDateArchive(["2023", "01", "13", "page", "2"])).toEqual({ date: { year: 2023, month: 1, day: 13 }, page: 2 });
  });
  it("not a date archive or an impossible date → null", () => {
    for (const s of [["hello"], ["2023", "13"], ["2023", "1"], ["2023", "02", "30"], ["2023", "01", "13", "x"], ["23"]]) {
      expect(parseDateArchive(s)).toBeNull();
    }
  });
});

describe("dateArchivePath / title / range", () => {
  it("path", () => {
    expect(dateArchivePath("blog", { year: 2023, month: 1 })).toBe("/blog/2023/01");
    expect(dateArchivePath("blog", { year: 2023, month: 1, day: 5 }, 3)).toBe("/blog/2023/01/05/page/3");
  });
  it("title like get_the_archive_title()", () => {
    expect(dateArchiveTitle({ year: 2023 })).toBe("Year: 2023");
    expect(dateArchiveTitle({ year: 2023, month: 1 })).toBe("Month: January 2023");
    expect(dateArchiveTitle({ year: 2023, month: 1, day: 13 })).toBe("Day: January 13, 2023");
  });
  it("exclusive REST range", () => {
    expect(dateArchiveRange({ year: 2023, month: 12 })).toEqual({ after: "2023-11-30T23:59:59", before: "2024-01-01T00:00:00" });
    expect(dateArchiveRange({ year: 2023, month: 1, day: 31 })).toEqual({ after: "2023-01-30T23:59:59", before: "2023-02-01T00:00:00" });
  });
});
