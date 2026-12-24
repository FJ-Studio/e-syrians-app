import type { DirectoryDraft } from "@/lib/promises/directory-contributions";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import en from "../../../messages/en.json";
import { DirectoryProposalForm } from "./directory-proposal-form";
import { Pager, panel, surface } from "./presentation";
import { PromiseRecordForm } from "./record-form";
import { PromiseSearch } from "./search";
import { PromiseSectionNav } from "./section-nav";
import { RecordHeading } from "./submission-view";

const route = vi.hoisted(() => ({ path: "/en/promises" }));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => route.path,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));
const render = (node: ReactNode) =>
  renderToStaticMarkup(
    <NextIntlClientProvider
      locale="en"
      messages={en}
      timeZone="UTC"
      onError={(error) => {
        throw error;
      }}
    >
      {node}
    </NextIntlClientProvider>,
  );

describe("web review regressions", () => {
  it("keeps shared Promise Tracker panels flat, including contribution forms", () => {
    expect(panel).not.toContain("shadow");
    expect(surface).not.toContain("shadow");
    const html = render(<RecordHeading />);
    expect(html).not.toContain("shadow-small");
  });
  it.each(["/promises/directory", "/promises/directory/propose/official", "/promises/directory/institutions/example"])(
    "marks the directory section current on %s",
    (path) => {
      route.path = `/en${path}`;
      const current = [...render(<PromiseSectionNav />).matchAll(/<a\b[^>]*>/g)]
        .map(([tag]) => tag)
        .filter((tag) => tag.includes('aria-current="page"'));
      expect(current).toHaveLength(1);
      expect(current[0]).toContain('href="/en/promises/directory"');
    },
  );

  it("marks All promises current on the calendar and list", () => {
    route.path = "/en/promises";
    const current = [...render(<PromiseSectionNav />).matchAll(/<a\b[^>]*>/g)]
      .map(([tag]) => tag)
      .find((tag) => tag.includes('aria-current="page"'));
    expect(current).toContain('href="/en/promises"');
  });

  it("uses one record surface, required fields, language selection, both actions and one submissions link", () => {
    const html = render(
      <>
        <RecordHeading />
        <PromiseRecordForm locale="en" />
      </>,
    );
    expect(html.match(/<fieldset\b/g)).toHaveLength(1);
    const sections = [...html.matchAll(/<section\b[^>]*>/g)].map(([tag]) => tag);
    expect(sections).toHaveLength(4);
    expect(sections.every((tag) => !tag.includes("rounded-large"))).toBe(true);
    expect((html.match(/<(?:input|textarea)\b[^>]*\brequired=""/g) ?? []).length).toBe(4);
    expect(html).toContain(en.promise_tracker.record.sourceLanguage);
    expect(html).not.toContain(en.promise_tracker.record.languageExample);
    expect(html).toContain('data-intent="save"');
    expect(html).toContain('data-intent="submit"');
    expect(html.match(/href="\/en\/promises\/submissions"/g)).toHaveLength(1);
  });

  it("shows the complete optional role directly and retains saved languages while editing", () => {
    const initial = {
      id: "82cf1a1d-2870-46a1-9d4a-d18c9382c509",
      kind: "official",
      version: 1,
      state: "draft",
      review: null,
      payload: {
        type: "official",
        name: "Fictional Salma",
        language: "ar",
        office_term: {
          institution_id: "82cf1a1d-2870-46a1-9d4a-d18c9382c510",
          role: "Fictional director",
          language: "ku",
          starts_on: null,
          ends_on: null,
        },
      },
    } as DirectoryDraft;
    const html = render(<DirectoryProposalForm kind="official" locale="en" initial={initial} />);
    for (const label of ["roleLanguage", "start", "end"] as const)
      expect(html).toContain(en.promise_tracker.directory_proposals[label]);
    expect(html).not.toContain(en.promise_tracker.directory_proposals.roleDetails);
    expect(html).toContain("Fictional director");
    expect(html).toContain('value="ar"');
    expect(html).toContain('value="ku"');
  });

  it("offers numbered site pagination with a current-page indication and preserved query strings", () => {
    const html = render(<Pager current={3} last={8} href={(page) => `/promises?view=list&q=library&page=${page}`} />);
    expect(html).toContain('aria-current="page"');
    expect(html).toContain('href="/en/promises?view=list&amp;q=library&amp;page=3"');
    expect(html).toContain('href="/en/promises?view=list&amp;q=library&amp;page=8"');
  });

  it("reuses the same flat search pattern in both the index and directory", () => {
    const one = render(<PromiseSearch action="/en/promises" label="Search promises" value="" />);
    const two = render(
      <PromiseSearch
        action="/en/promises/directory"
        label="Search officials"
        value=""
        hidden={[["kind", "officials"]]}
      />,
    );
    const classes = (html: string) => html.match(/<input(?=[^>]*type="search")[^>]*class="([^"]+)"/)?.[1];
    expect(classes(one)).toContain("bg-default-100");
    expect(classes(two)).toBe(classes(one));
    expect(two).toContain('name="kind"');
  });
});
