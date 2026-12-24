import { describe, expect, it } from "vitest";
import {
  deadlineGroup,
  deadlineMonth,
  dueDay,
  isComplete,
  monthBrowse,
  nextDeadlineTarget,
  nextDueDay,
  overlapsDay,
  paginate,
  sortByDeadline,
} from "./agenda";
import type { CardsPage, Deadline, PromiseCard } from "./api";
import { apiBrowseQuery, formatCivil, formatStamp, monthDays, parseBrowse } from "./browse";

const makeDeadline = (type: Deadline["type"], start?: string, end = start): Deadline => ({
  type,
  period: start && end ? { start_on: start, end_on: end } : null,
  value: null,
  source_text: null,
  source_language: null,
});
const card = (id: string, deadline: Deadline): PromiseCard => ({
  id,
  deadline,
  version: 1,
  published_at: "",
  updated_at: "",
  statement_on: null,
  original: { language: "en", title: id, excerpt: "" },
  deadline_state: deadline.period ? "upcoming" : "undated",
  assessment_status: "not_assessed",
  responsibilities: [],
  update_count: 0,
});

describe("web calendar and list presentation", () => {
  it("links the next deadline window without assigning month-only or year-only deadlines to a day", () => {
    expect(
      nextDeadlineTarget([card("month", makeDeadline("month", "2026-12-01", "2026-12-31"))], "2026-12-09"),
    ).toEqual({ month: "2026-12", day: null });
    expect(nextDeadlineTarget([card("year", makeDeadline("year", "2027-01-01", "2027-12-31"))], "2026-12-31")).toEqual({
      month: "2027-12",
      day: null,
    });
    expect(
      nextDeadlineTarget(
        [
          card("range", makeDeadline("range", "2026-12-08", "2026-12-12")),
          card("exact", makeDeadline("exact", "2026-12-25")),
        ],
        "2026-12-09",
      ),
    ).toEqual({ month: "2026-12", day: "2026-12-12" });
    expect(nextDeadlineTarget([card("none", makeDeadline("none"))], "2026-12-09")).toBeNull();
  });
  it("formats Arabic calendar dates with Syrian month names and the site's digits", () => {
    expect(formatCivil("2028-03-12", "ar")).toBe("12 آذار 2028");
  });

  it("formats Arabic publication times with the same written months, retaining Damascus time and explicit formats", () => {
    expect(formatStamp("2026-12-23T22:30:00Z", "ar")).toContain("24 كانون الأول 2026");
    expect(formatStamp("2026-12-23T22:30:00Z", "ar")).not.toContain("/");
    expect(formatStamp("2026-12-23T22:30:00Z", "en")).toContain("Dec 24, 2026");
    expect(formatStamp("2026-12-23T22:30:00Z", "ar", { day: "numeric", month: "short" })).toBe("24 كانون الأول");
    expect(formatStamp("not-a-stamp", "ar")).toBe("not-a-stamp");
  });

  it("requests the complete month separately without losing day filters", () => {
    const browse = parseBrowse({ day: "2028-03-12", page: "3", q: "library", assessment: "in_progress" }, "2028-03-12");
    expect(apiBrowseQuery(browse).get("from")).toBe("2028-03-12");
    const month = apiBrowseQuery(monthBrowse(browse), 100);
    expect(Object.fromEntries(month)).toEqual({
      q: "library",
      assessment: "in_progress",
      from: "2028-03-01",
      to: "2028-03-31",
      per_page: "100",
    });
    expect(monthDays("2028-03", 0).firstDay).toBe(3);
  });

  it("separates exact dates and relative cutoffs from windows and imprecise deadlines", () => {
    const range = makeDeadline("range", "2028-03-10", "2028-03-17");
    const month = makeDeadline("month", "2028-03-01", "2028-03-31");
    const relative = makeDeadline("relative", "2028-03-01", "2028-03-12");
    expect(overlapsDay(range, "2028-03-10")).toBe(true);
    expect(overlapsDay(range, "2028-03-18")).toBe(false);
    expect(deadlineGroup(range, "2028-03-12")).toBe("duringWindow");
    expect(deadlineGroup(month, "2028-03-12")).toBe("monthPrecision");
    expect(deadlineGroup(relative, "2028-03-12")).toBe("dueOn");
    expect(dueDay(month)).toBeUndefined();
    expect(nextDueDay([card("window", range), card("month", month), card("relative", relative)], "2028-03-11")).toBe(
      "2028-03-12",
    );
  });

  it("orders a complete list by deadline with undated entries last, even when an exact date is in year 9999", () => {
    const undated = card("a", makeDeadline("none"));
    const july = card("b", makeDeadline("month", "2028-07-01", "2028-07-31"));
    const june = card("c", makeDeadline("exact", "2028-06-12"));
    const farFuture = card("d", makeDeadline("exact", "9999-12-31"));
    expect(sortByDeadline([undated, july, farFuture, june]).map(deadlineMonth)).toEqual([
      "2028-06",
      "2028-07",
      "9999-12",
      "",
    ]);
    expect(apiBrowseQuery(parseBrowse({ view: "list", sort: "deadline", directory: "1" })).has("sort")).toBe(false);
  });

  it("requires a complete first page before treating counts as exhaustive and paginates locally afterwards", () => {
    const entry = card("entry", makeDeadline("none"));
    const total = 13;
    const page: CardsPage = {
      cards: Array.from({ length: total }, () => entry),
      current_page: 1,
      last_page: 1,
      per_page: 100,
      total,
    };
    expect(isComplete(page)).toBe(true);
    expect(isComplete({ ...page, total: 101 })).toBe(false);
    expect(isComplete({ ...page, current_page: 2 })).toBe(false);
    expect(paginate(page, 2)).toMatchObject({ cards: [entry], current_page: 2, last_page: 2, per_page: 12 });
  });
});
