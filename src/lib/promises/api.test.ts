import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getPromiseCards, getPromiseDetail, getPromiseHistory, getPromiseUpdates } from "./api";
import { parseBrowse } from "./browse";

const id = "01a29506-0390-706d-a89e-7f19779e9212";
const base = "http://127.0.0.1:8097";
const response = (data: unknown) => Response.json({ success: true, data });
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubEnv("API_URL", base + "/");
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe("public Promise Tracker API reads", () => {
  it("requests localized, uncached calendar data as a guest", async () => {
    const browse = parseBrowse({ day: "2028-02-29" }, "2028-02-29");
    fetchMock.mockResolvedValue(response({ entries: [], total: 0 }));
    expect(await getPromiseCards(browse, "ar")).toMatchObject({ kind: "ok", data: { cards: [], total: 0 } });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe(`${base}/promises/calendar?from=2028-02-29&to=2028-02-29&per_page=12`);
    expect(init?.cache).toBe("no-store");
    expect(init?.headers).toEqual({ Accept: "application/json", "Accept-Language": "ar" });
  });

  it("requests list, timeline and publication history as separate paginated reads", async () => {
    fetchMock.mockImplementation(async () => response({ promises: [] }));
    await getPromiseCards(parseBrowse({ view: "list", deadline_state: "undated", page: "2" }), "en");
    await getPromiseUpdates(id, "en", 3);
    await getPromiseHistory(id, "en", 2);
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
      `${base}/promises?deadline_state=undated&page=2&per_page=12`,
      `${base}/promises/${id}/updates?page=3&per_page=8`,
      `${base}/promises/${id}/history?page=2&per_page=8`,
    ]);
  });

  it("distinguishes missing and failed requests from a successful empty page", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 }));
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }));
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    expect(await getPromiseDetail(id, "en")).toEqual({ kind: "missing" });
    expect(await getPromiseDetail(id, "en")).toEqual({ kind: "error" });
    expect(await getPromiseDetail(id, "en")).toEqual({ kind: "error" });
  });
});
