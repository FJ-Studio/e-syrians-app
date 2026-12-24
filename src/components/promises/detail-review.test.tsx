import type { Deadline, History, PromiseDetail } from "@/lib/promises/api";
import type { Locale } from "@/lib/types/locale";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import ar from "../../../messages/ar.json";
import en from "../../../messages/en.json";
import ku from "../../../messages/ku.json";
import { PromiseDetailView } from "./detail";
import {
  AssessmentBadge,
  DeadlineBadge,
  DeadlineToken,
  masthead,
  PublicAttribution,
  ResponsibleParties,
  Sources,
} from "./presentation";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => "/en/promises/example",
}));

const officialId = "01a2a885-acde-7180-b721-0112157a28b0";
const institutionId = "01a2a885-acbe-72b6-900b-990bb47af209";
const stamp = "2026-12-24T10:30:00Z";
const person = { id: "fictional-member", name: "Salma", surname: "Example", is_deleted: false };
const attribution = { contributor: person, editor: null, approver: person, submitted_at: stamp, edited_at: null };
const deadline = (type: Deadline["type"], start?: string, end = start): Deadline => ({
  type,
  value: null,
  period: start && end ? { start_on: start, end_on: end } : null,
  source_text: null,
  source_language: null,
});
const range = deadline("range", "2026-12-08", "2026-12-12");
const detail: PromiseDetail = {
  id: "01a2a885-ad42-7188-9b3f-475c8ccf0c96",
  version: 1,
  published_at: stamp,
  updated_at: stamp,
  statement_on: "2026-11-01",
  original: {
    language: "en",
    title: "A fictional library window",
    text: "A fictional promise to repair the reading room.",
  },
  deadlines: { original: range, current: range },
  deadline_state: "overdue",
  assessment_status: "not_assessed",
  assessment: { status: "not_assessed" },
  update_count: 0,
  responsibilities: [
    {
      official_id: officialId,
      official_name: "Fictional Salma",
      institution_id: institutionId,
      institution_name: "Fictional library",
      role: "Director",
    },
  ],
  classifications: [
    { id: "subject", code: "library", label: "Libraries", label_language: "en", kind: "subject" },
    { id: "area", code: "example", label: "Fictional area", label_language: "en", kind: "area" },
  ],
  sources: [
    {
      url: "https://example.org/fictional-promises/window",
      publisher: "Fictional library bulletin",
      published_on: "2026-11-01",
    },
  ],
  attribution,
  current_summary: {
    language: "en",
    text: null,
    state: "pending",
    is_ai_generated: false,
    is_preview: false,
    based_on_version: null,
    generated_at: null,
    fallback: null,
    coverage: null,
  },
};
const historyEntry: History = {
  version: 1,
  event: "promise_published",
  published_at: stamp,
  original: detail.original,
  deadline: range,
  deadline_change: null,
  assessment: null,
  attribution,
};
const messages = { ar, en, ku };
const render = (node: ReactNode, locale: Locale = "en") =>
  renderToStaticMarkup(
    <NextIntlClientProvider
      locale={locale}
      messages={messages[locale]}
      timeZone="UTC"
      onError={(error) => {
        throw error;
      }}
    >
      {node}
    </NextIntlClientProvider>,
  );
function page(overrides: Partial<PromiseDetail> = {}, locale: Locale = "en", history: History[] = []) {
  return render(
    <PromiseDetailView
      detail={{ ...detail, ...overrides }}
      backHref="/promises"
      backQuery=""
      updatesPage={1}
      historyPage={1}
      updates={{ kind: "ok", data: { updates: [], current_page: 1, last_page: 1, per_page: 8, total: 0 } }}
      history={{ kind: "ok", data: { history, current_page: 1, last_page: 1, per_page: 8, total: history.length } }}
    />,
    locale,
  );
}

describe("promise detail design review", () => {
  it("uses the shared brand masthead and gives secondary audit information a lighter treatment", () => {
    const html = page({}, "en", [historyEntry]);
    const header = html.match(/<header\b[\s\S]*?<\/header>/)?.[0] ?? "";
    for (const token of masthead.split(" ")) expect(header).toContain(token);
    expect(header).toContain('lang="en"');
    expect(header).toContain(en.promise_tracker.copyLink);
    const quote = html.match(/<blockquote\b[^>]*>/)?.[0] ?? "";
    expect(quote).toContain("border-s-2");
    expect(quote).toContain("ps-4");
    expect(quote).toContain("text-xl");
    const history = html.match(/<section id="history"[^>]*>/)?.[0] ?? "";
    expect(history).not.toContain("rounded-large");
    expect(history).not.toContain("shadow-");
    const surfaces = [...html.matchAll(/<(?:div|section)\b[^>]*class="([^"]*bg-content1[^"]*)"/g)];
    expect(surfaces.length).toBeGreaterThan(2);
    expect(surfaces.every(([, classes]) => !classes.includes("shadow-"))).toBe(true);
    expect(html).toContain('aria-labelledby="promise-deadline-title"');
    expect(html).toContain('id="promise-deadline-title"');
    expect(html).toContain('aria-labelledby="promise-assessment-title"');
    expect(html).toContain('id="promise-assessment-title"');
    expect(html).toMatch(/<a\b[^>]*class="[^"]*dark:text-primary-light[^>]*>[^]*?Back to promises/);
  });

  it.each(["en", "ar", "ku"] as const)(
    "enlarges a detail date without changing its accessible precision in %s",
    (locale) => {
      const compact = render(<DeadlineToken deadline={range} />, locale);
      const prominent = render(<DeadlineToken deadline={range} prominent />, locale);
      expect(prominent).toContain("min-h-16");
      expect(prominent).toContain("sm:w-20");
      expect(prominent).toContain("tabular-nums");
      expect(prominent.match(/<span class="sr-only">(.*?)<\/span>/)?.[1]).toBe(
        compact.match(/<span class="sr-only">(.*?)<\/span>/)?.[1],
      );
      expect(prominent).toContain('dir="ltr"');
    },
  );

  it.each([
    ["not_assessed", "bg-default-100"],
    ["in_progress", "bg-primary/10"],
    ["partially_fulfilled", "bg-primary/10"],
    ["fulfilled", "bg-success-100"],
    ["not_fulfilled", "bg-danger-100"],
    ["withdrawn", "bg-default-100"],
  ] as const)(
    "uses semantic assessment accents for %s without turning a past deadline into failure",
    (status, tone) => {
      const badge = render(<AssessmentBadge status={status} />);
      expect(badge).toContain(tone);
      expect(badge).toContain(en.promise_tracker.assessments[status]);
      const deadlineBadge = render(<DeadlineBadge state="overdue" />);
      expect(deadlineBadge).not.toContain("danger");
      expect(deadlineBadge).toContain(en.promise_tracker.deadlineStates.overdue);
    },
  );

  it.each(["overdue", "upcoming"] as const)("separates %s deadline status from the editorial finding", (state) => {
    const html = page({ deadline_state: state });
    expect(html).toMatch(
      new RegExp(`<span class="[^"]*border[^"]*">[\\s\\S]*?${en.promise_tracker.deadlineStates[state]}</span>`),
    );
    expect(html).toMatch(/<span class="[^"]*rounded-full[^"]*">Not assessed<\/span>/);
    expect(html).toContain(en.promise_tracker.deadlineAssessmentNote);
    expect(html).toContain(en.promise_tracker.assessmentTimingNote);
    expect(html).not.toMatch(/<a[^>]*>Not assessed<\/a>/);
  });

  it("moves the statement date to the header and labels both classification kinds", () => {
    const html = page();
    const header = html.match(/<header\b[\s\S]*?<\/header>/)?.[0] ?? "";
    expect(header).toContain('dateTime="2026-11-01"');
    expect(header).toContain("Stated on Nov 1, 2026");
    expect(header).toContain("Subject: ");
    expect(header).toContain("Area: ");
    const deadlineCard = html.match(/<section\b[\s\S]*?<\/section>/)?.[0] ?? "";
    expect(deadlineCard).not.toContain('dateTime="2026-11-01"');
  });

  it.each([
    [deadline("exact", "2026-12-25"), "month=2026-12&amp;day=2026-12-25"],
    [
      {
        ...deadline("relative", "2026-11-01", "2026-12-25"),
        value: { amount: 54, unit: "day", anchor_on: "2026-11-01" },
      },
      "month=2026-12&amp;day=2026-12-25",
    ],
    [range, "month=2026-12"],
    [deadline("month", "2026-12-01", "2026-12-31"), "month=2026-12"],
  ] satisfies [Deadline, string][])("links a %j deadline at its real precision", (date, query) => {
    const html = page({ deadlines: { original: date, current: date } });
    const link = html.match(/<a\b[^>]*>Show in the calendar<\/a>/)?.[0];
    expect(link).toContain(`href="/en/promises?${query}"`);
    if (date.type === "range" || date.type === "month") expect(link).not.toContain("day=");
  });

  it.each([deadline("none"), deadline("year", "2027-01-01", "2027-12-31"), deadline("exact")])(
    "does not invent a calendar target for %j",
    (date) => {
      const html = page({ deadlines: { original: date, current: date } });
      expect(html).not.toContain(en.promise_tracker.showDeadlineInCalendar);
    },
  );

  it.each(["en", "en-US", "und"])("does not repeat an original-language label for %s", (language) => {
    const html = page({ original: { ...detail.original, language } });
    expect(html).not.toContain(en.promise_tracker.originalTitle);
    expect(html).toContain(`>${en.promise_tracker.original}</h2>`);
    expect(html).not.toContain(`${en.promise_tracker.original} ·`);
  });

  it("isolates a Latin title but inherits Arabic page alignment and written publication months", () => {
    const html = page({}, "ar", [historyEntry]);
    const title = html.match(/<h1\b[\s\S]*?<\/h1>/)?.[0] ?? "";
    expect(title).toContain("text-start");
    expect(title).not.toMatch(/<h1\b[^>]*dir=/);
    expect(title).toContain(`<bdi dir="auto">${detail.original.title}</bdi>`);
    expect(html).toContain(`${ar.promise_tracker.originalTitle} · الإنجليزية`);
    expect(html).toContain("1 تشرين الثاني 2026");
    expect(html).toContain("24 كانون الأول 2026");
    expect(html).not.toContain("2026/12/24");
  });

  it.each([
    detail.current_summary,
    {
      ...detail.current_summary,
      text: detail.original.text,
      fallback: "original" as const,
      state: "unavailable" as const,
    },
    { ...detail.current_summary, text: "   ", is_ai_generated: true },
    { ...detail.current_summary, state: "failed" as const },
  ])("does not render an empty or original-fallback summary surface for %j", (summary) => {
    const html = page({ current_summary: summary });
    expect(html).not.toContain("border-dashed");
    expect(html.split(detail.original.text)).toHaveLength(2);
  });

  it.each(["current", "stale"] as const)("retains a saved %s summary, AI label, and coverage", (state) => {
    const html = page({
      current_summary: {
        ...detail.current_summary,
        state,
        text: "A saved fictional summary.",
        is_ai_generated: true,
        coverage: { updates_total: 2, updates_included: 1 },
      },
    });
    expect(html).toContain("border-dashed");
    expect(html).toContain("A saved fictional summary.");
    expect(html).toContain(en.promise_tracker.summaryNote);
    expect(html).toContain("Includes 1 of 2 approved updates.");
    expect(html.includes(en.promise_tracker.summaryStale)).toBe(state === "stale");
  });

  it("links the responsible people and institutions to locale-aware directory profiles", () => {
    const html = page({}, "ar");
    expect(html).toContain(`href="/ar/promises/directory/officials/${officialId}"`);
    expect(html).toContain(`href="/ar/promises/directory/institutions/${institutionId}"`);
    expect(html).toContain("Director");
    expect(render(<ResponsibleParties parties={detail.responsibilities} />)).not.toContain("<a ");
    const invalid = render(
      <ResponsibleParties
        linked
        parties={[{ official_id: "../bad", official_name: "Missing profile", institution_name: "No ID" }]}
      />,
    );
    expect(invalid).toContain("Missing profile");
    expect(invalid).not.toContain("<a ");
  });

  it("retains a real preview summary without mistaking an original fallback for one", () => {
    const html = page({
      current_summary: { ...detail.current_summary, text: "A fictional preview.", is_preview: true },
    });
    expect(html).toContain("border-dashed");
    expect(html).toContain(en.promise_tracker.summaryPreview);
    expect(html).toContain("A fictional preview.");
  });

  it("keeps numeric range endpoints in chronological order in Arabic", () => {
    const html = render(<DeadlineToken deadline={range} />, "ar");
    expect(html).toMatch(/<span aria-hidden="true" dir="ltr"[^>]*>8–12<\/span>/);
    expect(html).toContain("كانون الأول");
  });

  it("shows publisher, actual link domain and a safe external source; unsafe schemes remain plain text", () => {
    const html = render(
      <Sources items={[...detail.sources, { url: "javascript:alert(1)", publisher: "Unsafe source" }]} />,
    );
    expect(html).toContain("Publisher:");
    expect(html).toContain("Fictional library bulletin");
    expect(html).toContain('<bdi dir="ltr">example.org</bdi>');
    expect(html).toContain('target="_blank" rel="noopener noreferrer"');
    expect(html).toContain("dark:text-primary-light");
    expect(html).toContain('dateTime="2026-11-01"');
    expect(html).toContain("Unsafe source");
    expect(html).not.toContain("javascript:");
  });

  it("does not repeat the same history credits and keeps genuinely different event actors", () => {
    const same = page({}, "en", [historyEntry]);
    expect(same.match(/>Contributed by<\/dt>/g)).toHaveLength(1);
    expect(same.match(/>Approved by<\/dt>/g)).toHaveLength(1);
    expect(same.match(/>Submitted<\/dt>/g)).toHaveLength(1);
    expect(render(<PublicAttribution attribution={attribution} omitMatching={attribution} />)).toBe("");
    const changed = page({}, "en", [
      {
        ...historyEntry,
        attribution: {
          ...attribution,
          approver: { ...person, id: "another-reviewer", name: "Another" },
          submitted_at: "2026-11-03T10:00:00Z",
        },
      },
    ]);
    expect(changed).toContain("Another Example");
    expect(changed.match(/>Approved by<\/dt>/g)).toHaveLength(2);
    expect(changed.match(/>Contributed by<\/dt>/g)).toHaveLength(1);
    expect(changed).toContain('dateTime="2026-11-03T10:00:00Z"');
  });

  it("does not treat unrelated deleted-user placeholders as an identical actor", () => {
    const unknown = { ...attribution, contributor: { id: null, name: null, surname: null, is_deleted: true } };
    const html = render(<PublicAttribution attribution={unknown} omitMatching={unknown} />);
    expect(html).toContain(en.promise_tracker.contributor);
    expect(html).toContain(en.promise_tracker.deletedUser);
    expect(html).not.toContain(en.promise_tracker.approver);
  });

  it.each([
    [range, "Dec", "8–12"],
    [deadline("range", "2026-11-30", "2026-12-02"), "Nov 30", "–Dec 2"],
    [deadline("range", "2026-12-31", "2027-01-02"), "Dec 31", "–Jan 2"],
  ] satisfies [Deadline, string, string][])("renders a readable range token for %j", (date, from, to) => {
    const html = render(<DeadlineToken deadline={date} />);
    expect(html).toContain(from);
    expect(html).toContain(to);
    expect(html).toContain("sr-only");
    expect(html).not.toContain("<svg");
  });
});
