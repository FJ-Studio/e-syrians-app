import { describe, expect, it } from "vitest";
import {
  buildDirectoryPayload,
  directoryFieldIssues,
  directoryProposalHref,
  directoryValues,
  isDirectoryDraft,
  type DirectoryProposalPayload,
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
        payload: {
          type: kind,
          name: "Fictional entry",
          language: "und",
          name_translations: {},
          ...(kind === "official" ? { office_term: null } : {}),
        },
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
        office_term: null,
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

describe("combined person and role drafts", () => {
  const role = {
    institution_id: institution,
    role: "Library director",
    language: "en",
    starts_on: "2028-02-29",
    ends_on: null,
  };
  const payload: DirectoryProposalPayload = {
    type: "official",
    name: "سلمى المثال",
    language: "ar",
    office_term: role,
  };
  const receipt = { id: official, version: 1, state: "draft", kind: "official", payload };

  it.each(["ar", "en", "ku"])(
    "defaults new name and role languages to %s without requiring an affiliation",
    (locale) => {
      const values = directoryValues(undefined, locale);
      expect(values.language).toBe(locale);
      expect(values.officeTerm).toMatchObject({ enabled: false, language: locale });
      expect(buildDirectoryPayload("official", { ...values, label: "Independent fictional person" })).toMatchObject({
        ok: true,
        payload: { language: locale, office_term: null },
      });
    },
  );

  it.each(["und", "fr", "ar"])("does not overwrite a saved %s language with the UI locale", (language) => {
    const values = directoryValues({ ...payload, language, office_term: { ...role, language: "ku" } }, "en");
    expect(values.language).toBe(language);
    expect(values.officeTerm.language).toBe("ku");
    expect(values.officeTerm.enabled).toBe(true);
  });

  it("round-trips the complete child role and trims labels without sending a person ID or classification", () => {
    const values = directoryValues(payload, "ku");
    expect(
      buildDirectoryPayload("official", {
        ...values,
        label: ` ${values.label} `,
        officeTerm: { ...values.officeTerm, label: " Library director " },
      }),
    ).toEqual({
      ok: true,
      payload: { ...payload, name_translations: {} },
    });
    expect(isDirectoryDraft(receipt)).toBe(true);
  });

  it("clears a previously saved role explicitly while retaining the unsent form values", () => {
    const values = directoryValues(payload, "ar");
    const disabled = { ...values, officeTerm: { ...values.officeTerm, enabled: false, start: "not-a-date" } };
    expect(buildDirectoryPayload("official", disabled)).toMatchObject({ ok: true, payload: { office_term: null } });
    expect(disabled.officeTerm.label).toBe(role.role);
    expect(buildDirectoryPayload("institution", values)).toEqual({
      ok: true,
      payload: { type: "institution", language: "ar", name: payload.name, name_translations: {} },
    });
  });

  it("validates child fields only when enabled, including leap dates and chronological order", () => {
    const values = directoryValues(payload);
    expect(
      buildDirectoryPayload("official", {
        ...values,
        officeTerm: {
          ...values.officeTerm,
          institution: "proposal-ref",
          label: "<b>Not plain text</b>",
          language: "",
          start: "2027-02-29",
          end: "2026-01-01",
        },
      }),
    ).toEqual({
      ok: false,
      issues: [
        "officeTerm.label",
        "officeTerm.language",
        "officeTerm.institution",
        "officeTerm.start",
        "officeTerm.end",
      ],
    });
    expect(
      buildDirectoryPayload("official", { ...values, officeTerm: { ...values.officeTerm, start: "", end: "" } }),
    ).toMatchObject({ ok: true, payload: { office_term: { starts_on: null, ends_on: null } } });
  });

  it("maps nested API errors to the correct child fields without exposing unknown fields", () => {
    expect(
      directoryFieldIssues([
        "office_term",
        "office_term.role",
        "office_term.institution_id",
        "office_term.language",
        "office_term.starts_on",
        "office_term.ends_on",
        "office_term.ref",
        "office_term.role",
      ]),
    ).toEqual([
      "officeTerm",
      "officeTerm.label",
      "officeTerm.institution",
      "officeTerm.language",
      "officeTerm.start",
      "officeTerm.end",
    ]);
  });

  it("accepts Laravel's empty name map and normalizes it to an object for editing", () => {
    const encoded = { ...receipt, payload: { ...payload, name_translations: [] } };
    expect(isDirectoryDraft(encoded)).toBe(true);
    expect(directoryValues(encoded.payload as unknown as DirectoryProposalPayload).nameTranslations).toEqual({});
    expect(isDirectoryDraft({ ...receipt, payload: { ...payload, name_translations: ["not a map"] } })).toBe(false);
    expect(isDirectoryDraft({ ...receipt, payload: { ...payload, name_translations: null } })).toBe(false);
  });

  it.each([
    [],
    "invalid",
    { ...role, official_id: official },
    { ...role, institution_id: "pending" },
    { ...role, starts_on: "invalid" },
  ])("rejects a malformed child in an API receipt (%o)", (office_term) => {
    expect(isDirectoryDraft({ ...receipt, payload: { ...payload, office_term } })).toBe(false);
  });

  it("accepts older person-only receipts and refuses child roles on other contribution kinds", () => {
    expect(isDirectoryDraft({ ...receipt, payload: { ...payload, office_term: undefined } })).toBe(true);
    expect(isDirectoryDraft({ ...receipt, kind: "institution", payload: { ...payload, type: "institution" } })).toBe(
      false,
    );
  });
});
