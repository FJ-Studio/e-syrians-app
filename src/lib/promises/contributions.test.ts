import { generateToken } from "@/lib/recaptcha";
import { afterEach, describe, expect, it, vi } from "vitest";
import { submissionFieldIssues, writePromiseDraft } from "./contribution-client";
import { buildDraftPayload, draftValues } from "./contributions";

vi.mock("@/lib/recaptcha", () => ({ generateToken: vi.fn() }));
const promiseId = "82cf1a1d-2870-46a1-9d4a-d18c9382c509";
const values = {
  ...draftValues(),
  title: "  Reopen the reading room ",
  text: "The director said the room would reopen after the repairs.",
  sources: [{ url: "https://example.test/bulletin", publisher: " Library Bulletin ", source_language: "" }],
  responsibles: [{ official_id: "82cf1a1d-2870-46a1-9d4a-d18c9382c505" }],
};

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe("record promise draft validation", () => {
  it("allows incomplete private drafts but requires the full submission fields for review", () => {
    const empty = draftValues();
    expect(buildDraftPayload(empty, false)).toEqual({
      ok: true,
      payload: {
        original_language: "und",
        statement_on: null,
        deadline: { type: "none" },
        sources: [],
        responsibles: [],
      },
    });
    expect(buildDraftPayload(empty, true)).toEqual({
      ok: false,
      issues: ["title", "text", "source", "responsibles"],
    });
  });

  it("uses the original language, exact source syntax, and relative deadline values expected by Laravel", () => {
    expect(
      buildDraftPayload(
        {
          ...values,
          deadlineType: "relative",
          deadlineValue: "2028-02-29",
          relativeAmount: "3",
          relativeUnit: "week",
          deadlineQuote: "dans les trois semaines",
        },
        true,
        { original_language: "fr" },
      ),
    ).toEqual({
      ok: true,
      payload: {
        original_title: "Reopen the reading room",
        original_text: values.text,
        original_language: "fr",
        statement_on: null,
        deadline: {
          type: "relative",
          value: { amount: 3, unit: "week", anchor_on: "2028-02-29" },
          source_text: "dans les trois semaines",
          source_language: "fr",
        },
        sources: [{ url: "https://example.test/bulletin", publisher: "Library Bulletin", source_language: "fr" }],
        responsibles: values.responsibles,
      },
    });
  });

  it("does not invent dates, silently ignore incomplete citations, or clear a saved title", () => {
    expect(
      buildDraftPayload(
        {
          ...values,
          title: "",
          deadlineType: "range",
          deadlineValue: "2028-03-02",
          deadlineEnd: "2028-02-30",
          sources: [{ url: "", publisher: "Only the publisher", source_language: "" }],
        },
        false,
        { original_title: "Previously saved title" },
      ),
    ).toEqual({ ok: false, issues: ["title", "deadline", "source"] });
  });

  it("maps API validation paths to form hints without repeating the same field", () => {
    expect(
      submissionFieldIssues([
        "deadline.value.from",
        "sources.0.url",
        "sources.1.publisher",
        "internal",
        "original_language",
      ]),
    ).toEqual(["deadline", "source"]);
  });

  it("does not guess the original or source language before detection", () => {
    expect(
      buildDraftPayload({ ...values, text: "ستبقى قاعة القراءة مفتوحة لمدة أطول أيام الأسبوع." }, true),
    ).toMatchObject({ ok: true, payload: { original_language: "und", sources: [{ source_language: "und" }] } });
  });

  it.each([
    ["month", "2028-03"],
    ["year", "2028"],
    ["exact", "2028-02-29"],
  ] as const)("preserves the precision of a %s deadline without adding a day or timezone", (type, value) => {
    expect(buildDraftPayload({ ...values, deadlineType: type, deadlineValue: value }, true)).toMatchObject({
      ok: true,
      payload: { deadline: { type, value } },
    });
  });
});

describe("web contribution writes", () => {
  it("requests a fresh anti-spam token for each write and submits only the saved ID and version", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);
    vi.mocked(generateToken).mockResolvedValueOnce("mock-save").mockResolvedValueOnce("mock-submit");
    const draft = { id: promiseId, state: "draft" as const, version: 3, updated_at: null, submitted_at: null };
    fetchMock.mockResolvedValueOnce(Response.json({ success: true, data: draft }));
    fetchMock.mockResolvedValueOnce(Response.json({ success: true, data: { ...draft, state: "pending_review" } }));
    const saved = await writePromiseDraft("ar", { action: "save", payload: { original_language: "fr" } });
    expect(saved.ok).toBe(true);
    const submitted = await writePromiseDraft("ar", { action: "submit", draft });
    expect(submitted).toMatchObject({ ok: true, receipt: { state: "pending_review" } });
    expect(vi.mocked(generateToken).mock.calls.map(([action]) => action)).toEqual([
      "promise_draft_save",
      "promise_draft_submit",
    ]);
    expect(fetchMock.mock.calls.map(([, init]) => JSON.parse(String(init?.body)))).toEqual([
      { action: "save", payload: { original_language: "fr" }, recaptcha_token: "mock-save" },
      { action: "submit", id: promiseId, version: 3, recaptcha_token: "mock-submit" },
    ]);
  });

  it("does not send a write when the anti-spam token could not be generated", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    vi.mocked(generateToken).mockRejectedValue(new Error("Unavailable"));
    expect(await writePromiseDraft("en", { action: "save", payload: {} })).toMatchObject({
      ok: false,
      code: "recaptcha_token_required",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
