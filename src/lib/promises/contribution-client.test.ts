import { generateToken } from "@/lib/recaptcha";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resubmitTimelineUpdate, saveDirectoryProposal } from "./contribution-client";
import type { DirectoryProposalPayload } from "./directory-contributions";

vi.mock("@/lib/recaptcha", () => ({ generateToken: vi.fn(async (action: string) => action) }));

const revision = {
  id: "82cf1a1d-2870-46a1-9d4a-d18c9382c509",
  state: "changes_requested" as const,
  version: 1,
  submitted_at: "2026-01-01",
  updated_at: null,
};
const saved = { ...revision, version: 2, submitted_at: null };
const pending = { ...saved, state: "pending_review" as const, submitted_at: "2026-01-02" };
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

describe("combined directory submission lifecycle", () => {
  const payload: DirectoryProposalPayload = {
    type: "official",
    name: "Fictional Salma",
    language: "en",
    name_translations: {},
    office_term: {
      institution_id: "82cf1a1d-2870-46a1-9d4a-d18c9382c510",
      role: "Library director",
      language: "ar",
      starts_on: null,
      ends_on: null,
    },
  };

  it("creates one person-and-role draft, then submits its returned version with fresh CAPTCHA", async () => {
    const created = { ...saved, state: "draft" };
    fetchMock.mockResolvedValueOnce(ok(created)).mockResolvedValueOnce(ok(pending));
    expect(await saveDirectoryProposal("ar", { kind: "official", payload, submit: true })).toEqual({
      ok: true,
      receipt: pending,
      saved: created,
    });
    expect(calls()).toEqual([
      [
        "/api/promises/submissions",
        { action: "save", kind: "official", payload, recaptcha_token: "promise_draft_save" },
      ],
      [
        "/api/promises/submissions",
        {
          action: "submit",
          kind: "official",
          id: created.id,
          version: created.version,
          recaptcha_token: "promise_draft_submit",
        },
      ],
    ]);
    expect(vi.mocked(generateToken).mock.calls.map(([action]) => action)).toEqual([
      "promise_draft_save",
      "promise_draft_submit",
    ]);
  });

  it("edits and resubmits the existing changes-requested contribution without creating a second person", async () => {
    fetchMock.mockResolvedValueOnce(ok(saved)).mockResolvedValueOnce(ok(pending));
    expect(
      await saveDirectoryProposal("ku", { kind: "official", draft: revision, payload, submit: true }),
    ).toMatchObject({ ok: true, receipt: pending });
    expect(calls().map(([, body]) => [body.action, body.id, body.version])).toEqual([
      ["save", revision.id, 1],
      ["submit", revision.id, 2],
    ]);
  });

  it("saves without submitting and does not write again when an unchanged draft is saved", async () => {
    fetchMock.mockResolvedValueOnce(ok(saved));
    expect(
      await saveDirectoryProposal("en", { kind: "official", draft: revision, payload, submit: false }),
    ).toMatchObject({ ok: true, receipt: saved });
    expect(await saveDirectoryProposal("en", { kind: "official", draft: saved, submit: false })).toMatchObject({
      ok: true,
      receipt: saved,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("keeps a successful save after a submission failure and retries only submit", async () => {
    fetchMock
      .mockResolvedValueOnce(ok(saved))
      .mockResolvedValueOnce(Response.json({ success: false }, { status: 503 }))
      .mockResolvedValueOnce(ok(pending));
    expect(await saveDirectoryProposal("en", { kind: "official", payload, submit: true })).toMatchObject({
      ok: false,
      status: 503,
      saved,
    });
    expect(await saveDirectoryProposal("en", { kind: "official", draft: saved, submit: true })).toMatchObject({
      ok: true,
      receipt: pending,
    });
    expect(calls().map(([, body]) => body.action)).toEqual(["save", "submit", "submit"]);
  });

  it.each([401, 403, 409, 422, 429, 503])("preserves edit failures (%i) without trying to submit", async (status) => {
    fetchMock.mockResolvedValueOnce(
      Response.json({ success: false, fields: ["office_term.institution_id"] }, { status }),
    );
    expect(
      await saveDirectoryProposal("ar", { kind: "official", draft: revision, payload, submit: true }),
    ).toMatchObject({ ok: false, status });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not submit unchanged reviewed revisions or edit locked ones", async () => {
    expect(await saveDirectoryProposal("en", { kind: "official", draft: revision, submit: true })).toMatchObject({
      ok: false,
      code: "directory_revision_unchanged",
    });
    expect(
      await saveDirectoryProposal("en", { kind: "official", draft: pending, payload, submit: true }),
    ).toMatchObject({ ok: false, code: "promise_invalid_review_transition" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
