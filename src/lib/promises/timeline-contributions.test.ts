import { describe, expect, it } from "vitest";
import { buildTimelinePayload, timelineRevisionChanges } from "./timeline-contributions";

const payload = { body: "  Work on the library has started.  ", original_language: "ku" };

describe("timeline update validation", () => {
  it("trims original text and omits the source unless one is provided", () => {
    expect(buildTimelinePayload({ ...payload, state: "approved" })).toEqual({
      ok: true,
      payload: { ...payload, body: payload.body.trim() },
    });
  });

  it("uses the update language for a source without a separate language", () => {
    const source = { url: "https://example.test/notice", publisher: "Library notice" };
    expect(buildTimelinePayload({ ...payload, source })).toEqual({
      ok: true,
      payload: { ...payload, body: payload.body.trim(), source: { ...source, source_language: "ku" } },
    });
  });

  it("rejects oversized text, missing publishers and non-web links", () => {
    expect(
      buildTimelinePayload({ ...payload, body: "أ".repeat(4001), source: { url: "ftp://example.test/notice" } }),
    ).toEqual({ ok: false, issues: ["body", "source.url", "source.publisher"] });
  });

  it("preserves the existing source when untouched and explicitly clears a removed source", () => {
    const source = {
      url: "https://example.test/notice",
      publisher: "Library notice",
      source_language: "ku",
      excerpt: "Legacy excerpt",
    };
    const previous = { ...payload, source };
    expect(timelineRevisionChanges(previous, { ...previous, body: "Revised wording" })).toEqual({
      body: "Revised wording",
    });
    expect(timelineRevisionChanges(previous, payload)).toEqual({ source: null });
    expect(timelineRevisionChanges({ ...payload, source: null }, payload)).toEqual({});
  });
});
