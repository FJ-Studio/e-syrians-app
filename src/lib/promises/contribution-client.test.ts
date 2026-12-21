import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resubmitTimelineUpdate } from "./contribution-client";

vi.mock("@/lib/recaptcha", () => ({ generateToken: vi.fn(async (action: string) => action) }));

const revision = {
  id: "82cf1a1d-2870-46a1-9d4a-d18c9382c509",
  state: "changes_requested" as const,
  version: 1,
  submitted_at: "2026-01-01",
  updated_at: null,
};
const saved = { ...revision, version: 2, submitted_at: null };
const pending = { ...saved, state: "pending_review", submitted_at: "2026-01-02" };
const changes = { body: "The fictional library reopened on Tuesday." };
const fetchMock = vi.fn<typeof fetch>();
const ok = (data: unknown) => Response.json({ success: true, data });
const calls = () => fetchMock.mock.calls.map(([url, init]) => [url, JSON.parse(String(init?.body))]);

beforeEach(() => vi.stubGlobal("fetch", fetchMock));
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe("resubmit timeline update", () => {
  it("saves and then resubmits the exact returned version with separate reCAPTCHA requests", async () => {
    fetchMock.mockResolvedValueOnce(ok(saved)).mockResolvedValueOnce(ok(pending));
    expect(await resubmitTimelineUpdate("en", revision, changes)).toEqual({ ok: true, receipt: pending });
    expect(calls()).toEqual([
      [
        "/api/promises/submissions",
        {
          action: "save",
          kind: "timeline_update",
          id: revision.id,
          version: 1,
          payload: changes,
          recaptcha_token: "promise_draft_save",
        },
      ],
      [
        "/api/promises/submissions",
        {
          action: "submit",
          kind: "timeline_update",
          id: revision.id,
          version: 2,
          recaptcha_token: "promise_draft_submit",
        },
      ],
    ]);
  });

  it("returns the saved version when submission fails so a retry does not save it twice", async () => {
    fetchMock
      .mockResolvedValueOnce(ok(saved))
      .mockResolvedValueOnce(Response.json({ success: false }, { status: 503 }))
      .mockResolvedValueOnce(ok(pending));
    expect(await resubmitTimelineUpdate("en", revision, changes)).toMatchObject({ ok: false, status: 503, saved });
    expect(await resubmitTimelineUpdate("en", saved, {})).toEqual({ ok: true, receipt: pending });
    expect(calls().map(([, body]) => [body.action, body.version])).toEqual([
      ["save", 1],
      ["submit", 2],
      ["submit", 2],
    ]);
  });

  it("never resubmits an unchanged reviewed version", async () => {
    expect(await resubmitTimelineUpdate("en", revision, {})).toMatchObject({
      ok: false,
      code: "timeline_revision_unchanged",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
