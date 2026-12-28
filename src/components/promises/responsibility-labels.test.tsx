import {
  buildDraftPayload,
  draftValues,
  savedResponsibilityLabel,
  type DraftDetail,
} from "@/lib/promises/contributions";
import { NextIntlClientProvider } from "next-intl";
import { type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import ar from "../../../messages/ar.json";
import en from "../../../messages/en.json";
import ku from "../../../messages/ku.json";
import { PromiseRecordForm } from "./record-form";

vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  usePathname: () => "/en/promises/submissions/example",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

const term = "82cf1a1d-2870-46a1-9d4a-d18c9382c501";
const otherTerm = "82cf1a1d-2870-46a1-9d4a-d18c9382c502";
const official = "82cf1a1d-2870-46a1-9d4a-d18c9382c503";
const institution = "82cf1a1d-2870-46a1-9d4a-d18c9382c504";
const reference = { office_term_id: term };
const label = "Shadi Fictional · Director · Fictional Library";
const labels = [{ reference, label }];
const draft = (state: "draft" | "changes_requested" = "draft"): DraftDetail => ({
  id: "82cf1a1d-2870-46a1-9d4a-d18c9382c509",
  kind: "promise",
  state,
  version: 3,
  author: { id: "82cf1a1d-2870-46a1-9d4a-d18c9382c510" },
  promise_id: null,
  submitted_at: state === "draft" ? null : "2026-12-01T10:00:00Z",
  updated_at: null,
  review: state === "draft" ? null : { outcome: "request_changes", reason: "Fictional review feedback." },
  payload: { original_title: "Fictional commitment", responsibles: [reference] },
  responsibility_labels: labels,
});
const render = (node: ReactNode, locale: "ar" | "en" | "ku" = "en") =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={{ ar, en, ku }[locale]} timeZone="UTC">
      {node}
    </NextIntlClientProvider>,
  );

describe("saved responsibility labels", () => {
  it.each([
    ["en", label],
    ["ar", "شادي الخيالي · مدير · المكتبة الخيالية"],
    ["ku", "Şadî Xeyalî · Director · Pirtûkxaneya Xeyalî"],
  ] as const)("reopens a term-only draft with its API label in %s", (locale, text) => {
    const initial = { ...draft(), responsibility_labels: [{ reference, label: text }] };
    const html = render(<PromiseRecordForm locale={locale} initial={initial} />, locale);
    expect(html).toContain(`<bdi dir="auto">${text}</bdi>`);
    expect(html).not.toContain({ ar, en, ku }[locale].promise_tracker.record.existingReference);
    expect(initial.payload.responsibles).toEqual([reference]);
  });

  it("retains the full person role and institution when changes are requested", () => {
    const html = render(<PromiseRecordForm locale="en" initial={draft("changes_requested")} />);
    expect(html).toContain(label);
    expect(html).toContain("Fictional review feedback.");
    expect(html).toContain('data-intent="submit"');
  });

  it("uses the full role label for a composite reference too", () => {
    const composite = { office_term_id: term, official_id: official, institution_id: institution };
    const initial = {
      ...draft(),
      payload: { responsibles: [composite] },
      responsibility_labels: [{ reference: composite, label }],
    };
    expect(render(<PromiseRecordForm locale="en" initial={initial} />)).toContain(label);
  });

  it("binds by exact references after a row is removed or reordered, never by array index", () => {
    const other = { office_term_id: otherTerm };
    const collection = [{ reference: other, label: "Other fictional role" }, ...labels];
    expect(savedResponsibilityLabel(reference, collection)).toBe(label);
    expect(savedResponsibilityLabel(other, collection)).toBe("Other fictional role");
    expect(savedResponsibilityLabel({ office_term_id: term.toUpperCase() }, labels)).toBe(label);
    expect(savedResponsibilityLabel({ office_term_id: otherTerm }, labels)).toBeUndefined();
    expect(savedResponsibilityLabel({ ...reference, official_id: official }, labels)).toBeUndefined();
  });

  it("keeps a safe fallback for older APIs, unapproved entries, or malformed label metadata", () => {
    const initial = { ...draft(), responsibility_labels: [{ reference, label: null }] };
    const html = render(<PromiseRecordForm locale="en" initial={initial} />);
    expect(html).toContain(en.promise_tracker.record.existingReference);
    expect(html).not.toContain(label);
    expect(savedResponsibilityLabel(reference)).toBeUndefined();
    for (const invalid of [null, {}, [null], [{ reference: null, label }], [{ reference, label: 42 }]]) {
      expect(savedResponsibilityLabel(reference, invalid as DraftDetail["responsibility_labels"])).toBeUndefined();
    }
  });

  it("preserves legacy official profile links when the API has no label metadata", () => {
    const initial = {
      ...draft(),
      payload: { responsibles: [{ official_id: official }] },
      responsibility_labels: undefined,
    };
    const html = render(
      <PromiseRecordForm
        locale="en"
        initial={initial}
        parties={[{ id: official, name: "Fictional Feras", language: "en" }]}
      />,
    );
    expect(html).toContain("Fictional Feras");
    expect(html).toContain(`/en/promises/directory/officials/${official}`);
  });

  it("escapes label text rather than rendering HTML", () => {
    const initial = { ...draft(), responsibility_labels: [{ reference, label: "<script>not markup</script>" }] };
    const html = render(<PromiseRecordForm locale="en" initial={initial} />);
    expect(html).toContain("&lt;script&gt;not markup&lt;/script&gt;");
    expect(html).not.toContain("<script>");
  });

  it("preserves exact IDs through save/resubmission payloads without sending display metadata", () => {
    const initial = draft("changes_requested");
    const result = buildDraftPayload(
      { ...draftValues(initial.payload), text: "The fictional director clarified the commitment." },
      false,
      initial.payload,
    );
    expect(result).toMatchObject({ ok: true, payload: { responsibles: [reference] } });
    expect(result).not.toHaveProperty("payload.responsibility_labels");
    expect(JSON.stringify(result)).not.toContain(label);
  });
});
