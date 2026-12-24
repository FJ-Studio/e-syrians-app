import { describe, expect, it } from "vitest";
import { parseBrowse } from "./browse";
import { applyFilterHref, filterValues } from "./filters";

const id = "82cf1a1d-2870-46a1-9d4a-d18c9382c510";

describe("staged Promise Tracker filters", () => {
  it("keeps a calendar selection and search while applying one searchable directory selection", () => {
    const browse = parseBrowse({
      month: "2026-12",
      day: "2026-12-09",
      q: "library",
      page: "3",
      official_q: "Old search",
      directory: "1",
    });
    const values = { ...filterValues(browse), official_id: id, assessment: "in_progress" };
    const url = new URL(applyFilterHref(browse, values), "https://example.test");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      month: "2026-12",
      day: "2026-12-09",
      q: "library",
      official_id: id,
      assessment: "in_progress",
    });
    expect(browse.ids.official_id).toBe("");
    expect(browse.page).toBe(3);
  });

  it("retains list sorting and explicit dates, resets pagination, and can clear each selection", () => {
    const browse = parseBrowse({
      view: "list",
      sort: "oldest",
      page: "2",
      assessment: "fulfilled",
      official_id: id,
      from: "2026-12-01",
      to: "2026-12-31",
    });
    const values = filterValues(browse);
    expect(values).toMatchObject({ sort: "oldest", from: "2026-12-01", to: "2026-12-31", official_id: id });
    const url = new URL(
      applyFilterHref(browse, { ...values, official_id: "", assessment: "" }),
      "https://example.test",
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      view: "list",
      sort: "oldest",
      from: "2026-12-01",
      to: "2026-12-31",
    });
  });
});
