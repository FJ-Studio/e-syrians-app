import { describe, expect, it } from "vitest";
import {
  buildDirectoryPayload,
  directoryFieldIssues,
  directoryProposalHref,
  directoryValues,
} from "./directory-contributions";
import { contributionListHref } from "./submission-kinds";

const official = "82cf1a1d-2870-46a1-9d4a-d18c9382c509";
const institution = "82cf1a1d-2870-46a1-9d4a-d18c9382c510";

describe("directory proposal payloads", () => {
  it.each(["official", "institution"] as const)(
    "requires a name for a %s draft and does not send office fields",
    (kind) => {
      expect(buildDirectoryPayload(kind, directoryValues())).toEqual({ ok: false, issues: ["label"] });
      expect(buildDirectoryPayload(kind, { ...directoryValues(), label: "   Fictional entry   ", official })).toEqual({
        ok: true,
        payload: { type: kind, name: "Fictional entry", language: "und" },
      });
    },
  );

  it("keeps suggested names editable without making them required or replacing the original", () => {
    const values = directoryValues({
      type: "official",
      name: "Salma Example",
      language: "en-US",
      name_translations: { ar: " سلمى مثال ", en: "Do not replace the original", ku: "Selma Mînak" },
    });
    expect(buildDirectoryPayload("official", values)).toEqual({
      ok: true,
      payload: {
        type: "official",
        name: "Salma Example",
        language: "en-US",
        name_translations: { ar: "سلمى مثال", ku: "Selma Mînak" },
      },
    });
    expect(buildDirectoryPayload("official", { ...values, nameTranslations: { ar: "", ku: " " } })).toMatchObject({
      ok: true,
      payload: { name_translations: {} },
    });
    expect(buildDirectoryPayload("official", { ...values, nameTranslations: { ku: "a".repeat(161) } })).toEqual({
      ok: false,
      issues: ["name_translations.ku"],
    });
    expect(directoryFieldIssues(["name_translations.ar", "name_translations.de"])).toEqual(["name_translations.ar"]);
  });

  it("requires both selected directory entries and validates dates without requiring them", () => {
    const base = { ...directoryValues(), label: "Library director" };
    expect(buildDirectoryPayload("office_term", base)).toEqual({ ok: false, issues: ["official", "institution"] });
    expect(
      buildDirectoryPayload("office_term", { ...base, official, institution, start: "2025-06-01", end: "2025-01-01" }),
    ).toEqual({ ok: false, issues: ["end"] });
    expect(buildDirectoryPayload("office_term", { ...base, official, institution })).toEqual({
      ok: true,
      payload: {
        type: "office_term",
        role: "Library director",
        language: "und",
        official_id: official,
        institution_id: institution,
        starts_on: null,
        ends_on: null,
      },
    });
  });

  it("keeps proposal context and draft type in links and maps API issues to known fields", () => {
    expect(directoryProposalHref("office_term", { official })).toBe(
      `/promises/directory/propose/office-term?official=${official}`,
    );
    expect(contributionListHref("institution", 2)).toBe("/promises/submissions?kind=institution&page=2");
    expect(directoryFieldIssues(["role", "ends_on", "unexpected"])).toEqual(["label", "end"]);
  });
});
