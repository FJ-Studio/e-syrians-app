import { describe, expect, it } from "vitest";
import {
  apiBrowseQuery,
  browseLink,
  formatCivil,
  monthDays,
  monthWindow,
  pageNumber,
  parseBrowse,
  safeSourceUrl,
  shiftMonth,
  todayInDamascus,
} from "./browse";

const fakeToday = "2028-02-29";
const id = "01a29506-0390-706d-a89e-7f19779e9212";

describe("Promise Tracker date windows", () => {
  it("uses Damascus civil dates rather than the visitor’s UTC day", () => {
    expect(todayInDamascus(new Date("2028-02-28T21:30:00Z"))).toBe("2028-02-29");
    expect(formatCivil(fakeToday, "en")).toBe("Feb 29, 2028");
  });

  it("computes inclusive month windows, leap days and Monday-based offsets", () => {
    expect(monthWindow("2028-02")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(monthWindow("2027-02").to).toBe("2027-02-28");
    expect(monthWindow("9999-12").to).toBe("9999-12-31");
    expect(monthDays("2028-02").firstDay).toBe(1);
    expect(monthDays("2028-02").days.at(-1)).toBe("2028-02-29");
    expect(shiftMonth("2028-12", 1)).toBe("2029-01");
    expect(shiftMonth("9999-12", 1)).toBeNull();
    expect(shiftMonth("1000-01", -1)).toBeNull();
  });

  it("queries a month or a single day, dropping invalid and out-of-month days", () => {
    expect(parseBrowse({ month: "2028-02", day: "2028-03-01" }, fakeToday).window).toEqual({
      from: "2028-02-01",
      to: "2028-02-29",
    });
    expect(parseBrowse({ month: "2028-02", day: "2028-02-30" }, fakeToday).day).toBe("");
    expect(parseBrowse({ day: "2028-02-29" }, fakeToday).window).toEqual({ from: fakeToday, to: fakeToday });
  });

  it("leaves the list unbounded by default and validates paired custom windows", () => {
    expect(parseBrowse({ view: "list" }, fakeToday).window).toBeNull();
    expect(parseBrowse({ view: "list", from: "2028-01-01", to: "2028-12-31" }, fakeToday).invalidWindow).toBe(false);
    for (const window of [
      { from: "2028-02-05" },
      { to: "2028-02-05" },
      { from: "2028-02-05", to: "2028-02-04" },
      { from: "2028-01-01", to: "2029-01-01" },
      { from: "2027-02-29", to: "2027-03-04" },
    ]) {
      expect(parseBrowse({ view: "list", ...window }, fakeToday).invalidWindow).toBe(true);
    }
  });
});

describe("Promise Tracker browse links", () => {
  it("only forwards supported, bounded filters to the appropriate endpoint", () => {
    const browse = parseBrowse(
      {
        view: "list",
        official_id: id,
        institution_id: "wrong",
        sort: ["oldest", "newest"],
        q: "  وعد  ",
        deadline_state: "undated",
        assessment: "in_progress",
        official_q: "Directory search",
        institution_q: "Another lookup",
        page: "10001",
      },
      fakeToday,
    );
    expect(Object.fromEntries(apiBrowseQuery(browse))).toEqual({
      q: "وعد",
      official_id: id,
      sort: "oldest",
      deadline_state: "undated",
      assessment: "in_progress",
      page: "10000",
      per_page: "12",
    });
    expect(pageNumber("-1")).toBe(1);
    expect(pageNumber("1.8")).toBe(1);
    expect(apiBrowseQuery(parseBrowse({ deadline_state: "undated", sort: "oldest" }, fakeToday)).toString()).toBe(
      "from=2028-02-01&to=2028-02-29&per_page=12",
    );
  });

  it("keeps filters but clears the page and selected day when moving months", () => {
    const browse = parseBrowse({ q: "library", day: fakeToday, page: "4", official_id: id }, fakeToday);
    const href = browseLink(browse, { month: "2028-03", day: null, page: null });
    expect(href.startsWith("/promises?")).toBe(true);
    expect(Object.fromEntries(new URL(href, "https://site.test").searchParams)).toEqual({
      q: "library",
      month: "2028-03",
      official_id: id,
    });
  });

  it("only links to HTTP and HTTPS evidence URLs", () => {
    expect(safeSourceUrl("https://example.test/source")).toBe("https://example.test/source");
    for (const url of [
      "javascript:alert(1)",
      "data:text/html,content",
      "mailto:mail@example.test",
      "/not-an-evidence-url",
    ]) {
      expect(safeSourceUrl(url)).toBeUndefined();
    }
  });
});
