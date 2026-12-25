import { masthead } from "@/components/promises/presentation";
import type { Attribution, Deadline, History, PromiseCard, PromiseDetail, Update } from "@/lib/promises/api";
import type { SearchParams } from "@/lib/promises/browse";
import type { Locale } from "@/lib/types/locale";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ar from "../../../../messages/ar.json";
import en from "../../../../messages/en.json";
import ku from "../../../../messages/ku.json";
import PromiseDetailPage, { generateMetadata } from "./[id]/page";
import PromisesPage from "./page";

const authMock = vi.hoisted(() => vi.fn());
vi.mock("../../../../auth", () => ({ auth: authMock }));
vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");
  const translations = {
    en: (await import("../../../../messages/en.json")).default,
    ar: (await import("../../../../messages/ar.json")).default,
    ku: (await import("../../../../messages/ku.json")).default,
  };
  return {
    getTranslations: async ({ locale, namespace }: { locale: Locale; namespace: "promise_tracker" }) =>
      createTranslator({ locale, messages: translations[locale], namespace }),
  };
});
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/en/promises",
}));

const id = "65a99922-7c79-4ea4-b334-84ddf8bb3611";
const month = "2028-03";
const day = "2028-03-12";
const nextDay = "2028-03-22";
const apiOrigin = "https://api.example.test";
const siteOrigin = "https://www.example.test";
const fetchMock = vi.fn<typeof fetch>();
const messages = { en, ar, ku };
const stamp = "2028-03-09T10:00:00Z";

const deadline = (type: Deadline["type"], start?: string, end = start): Deadline => ({
  type,
  value: null,
  source_text: null,
  source_language: null,
  period: start && end ? { start_on: start, end_on: end } : null,
});

const card = (title: string, date: Deadline, suffix = 1): PromiseCard => ({
  id: id.slice(0, -1) + suffix,
  version: 1,
  published_at: stamp,
  updated_at: stamp,
  statement_on: null,
  original: { language: "en", title, excerpt: "" },
  deadline: date,
  deadline_state: date.period ? "upcoming" : "undated",
  assessment_status: "in_progress",
  responsibilities: [],
  update_count: 0,
});
const exact = card("Reopen the community library", deadline("exact", day));
const range = card("Repair the footpath", deadline("range", "2028-03-10", "2028-03-17"), 2);
const monthOnly = card("Publish the library budget", deadline("month", "2028-03-01", "2028-03-31"), 3);
const later = card("Open the new reading room", deadline("exact", nextDay), 4);
const undated = card("Publish the centre timetable", deadline("none"), 5);

const makePage = <T,>(key: string, rows: T[], perPage: number, total = rows.length, current = 1) => ({
  [key]: rows,
  current_page: current,
  last_page: Math.max(1, Math.ceil(total / perPage)),
  per_page: perPage,
  total,
});
const ok = (data: unknown) => Response.json({ success: true, data });
const missing = () => new Response(null, { status: 404 });
const error = () => new Response(null, { status: 503 });

function respondTo(handler: (url: URL) => Response) {
  fetchMock.mockImplementation(async (input) => {
    const url = new URL(String(input));
    if (url.origin !== apiOrigin) throw new Error(`Unexpected API origin: ${url.origin}`);
    if (url.pathname === "/promises/options") {
      return ok({ subjects: makePage("items", [], 100), areas: makePage("items", [], 100) });
    }
    if (url.pathname === "/promises/officials" || url.pathname === "/promises/institutions") {
      return ok(makePage(url.pathname.split("/").at(-1)!, [], 100));
    }
    return handler(url);
  });
}

function render(node: ReactNode, locale: Locale) {
  return renderToStaticMarkup(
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
}

const browse = async (searchParams: SearchParams, locale: Locale = "en") =>
  render(
    await PromisesPage({ params: Promise.resolve({ locale }), searchParams: Promise.resolve(searchParams) }),
    locale,
  );

const detailPage = (searchParams: SearchParams = {}, locale: Locale = "en", promiseId = id) =>
  PromiseDetailPage({
    params: Promise.resolve({ locale, id: promiseId }),
    searchParams: Promise.resolve(searchParams),
  });

function hrefs(html: string) {
  return [...html.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)].map(
    ([, href]) => new URL(href.replaceAll("&amp;", "&"), siteOrigin),
  );
}

const requests = (path: string) =>
  fetchMock.mock.calls.map(([url]) => new URL(String(url))).filter((url) => url.pathname === path);

function appearsInOrder(html: string, ...labels: string[]) {
  let previous = -1;
  for (const label of labels) {
    const index = html.indexOf(label, previous + 1);
    expect(index, `Expected ${label} after preceding content`).toBeGreaterThan(previous);
    previous = index;
  }
}

beforeEach(() => {
  vi.stubEnv("API_URL", apiOrigin);
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  authMock.mockReset();
});

describe("Promise Tracker calendar page", () => {
  it.each(["en", "ar", "ku"] as const)(
    "keeps a spacious branded masthead and independently sized calendar/agenda in %s",
    async (locale) => {
      respondTo(() => ok(makePage("entries", [exact], 100)));
      const html = await browse({ month, day }, locale);
      const header = html.match(/<header\b[\s\S]*?<\/header>/)?.[0] ?? "";
      for (const token of masthead.split(" ")) expect(header).toContain(token);
      expect(header).toContain("flex-col");
      expect(header).toContain("lg:flex-row");
      expect(header).toContain(messages[locale].promise_tracker.title);
      expect(header).toContain("max-w-2xl");
      const calendar =
        html.match(new RegExp(`<section aria-label="${messages[locale].promise_tracker.calendar}"[^>]*>`))?.[0] ?? "";
      const agenda = html.match(/<section aria-labelledby="promise-results"[^>]*>/)?.[0] ?? "";
      expect(calendar).toContain("bg-default-50/60");
      expect(calendar).toContain("rounded-large");
      expect(agenda).toContain("rounded-large");
      expect(calendar).not.toContain("shadow-");
      expect(agenda).not.toContain("shadow-");
      expect(html).toContain("grid items-start gap-6");
      expect(html).toContain('data-calendar-rows="6"');
      expect(html).toContain('aria-current="date"');
      expect(html).toContain(exact.original.title);
      expect(fetchMock.mock.calls.every(([, init]) => !init?.method || init.method === "GET")).toBe(true);
    },
  );
  it("explains an unfiltered empty month plainly and links to a later deadline", async () => {
    respondTo((url) => ok(makePage("entries", url.searchParams.get("from") === "2028-02-01" ? [] : [exact], 100)));
    const html = await browse({ month: "2028-02" });
    expect(html).toContain(en.promise_tracker.emptyMonth);
    expect(html).not.toContain(en.promise_tracker.emptyCalendar);
    const next = hrefs(html).find((url) => url.searchParams.get("day") === day);
    expect(next?.searchParams.get("month")).toBe(month);
    expect(html).toContain(en.promise_tracker.nextDeadline);
  });

  it("keeps a single retry surface instead of nesting another bordered card", async () => {
    respondTo(() => error());
    const html = await browse({ view: "list" });
    const result = html.slice(html.indexOf('aria-labelledby="promise-results"'));
    expect(result).toContain(en.promise_tracker.loadError);
    expect(result).not.toContain("rounded-large");
  });
  it("groups day, window and month-only deadlines and collapses the rest of the month", async () => {
    respondTo((url) =>
      url.searchParams.get("from") === day
        ? ok(makePage("entries", [monthOnly, range, exact], 12))
        : ok(makePage("entries", [range, exact, later, monthOnly], 100)),
    );

    const html = await browse({ month, day, q: "library" });

    expect(html).toContain('aria-current="date"');
    expect(html).toContain('data-calendar-rows="6"');
    expect(html).toContain('data-range-start="2028-03-10"');
    expect(html).toContain('data-range-end="2028-03-11"');
    expect(html).toContain('data-range-start="2028-03-12"');
    expect(html).toContain('data-range-end="2028-03-17"');
    expect(html).not.toContain('data-range-start="2028-03-31"');
    const results = html.slice(html.indexOf('aria-labelledby="promise-results"'));
    appearsInOrder(
      results,
      "Showing 3 of 3 results for this day",
      "Due on March 12",
      exact.original.title,
      "Deadline windows covering this day",
      range.original.title,
      "By the end of March, no set day",
      monthOnly.original.title,
      "Elsewhere this month",
      later.original.title,
    );
    const elsewhere = [...results.matchAll(/<details\b[^>]*>[\s\S]*?<\/details>/g)].find(([block]) =>
      block.includes("Elsewhere this month"),
    );
    expect(elsewhere?.[0]).toContain(later.original.title);
    expect(elsewhere?.[0]).not.toMatch(/^<details\b[^>]*\bopen(?:=|\s|>)/);
    expect(hrefs(results)).toContainEqual(new URL(`/en/promises?month=${month}&day=2028-03-17&q=library`, siteOrigin));
    expect(hrefs(html)).toContainEqual(new URL("/en/promises?q=library&view=list", siteOrigin));
  });

  it("reads the selected day independently and avoids markers or an elsewhere count for a partial month", async () => {
    respondTo((url) =>
      url.searchParams.get("from") === day
        ? ok(makePage("entries", [exact], 12, 13, 2))
        : ok(makePage("entries", [later], 100, 101)),
    );

    const html = await browse({ month, day, page: "2", assessment: "in_progress" }, "ar");

    expect(requests("/promises/calendar").map(({ searchParams }) => Object.fromEntries(searchParams))).toEqual([
      { assessment: "in_progress", from: "2028-03-01", to: "2028-03-31", per_page: "100" },
      { assessment: "in_progress", page: "2", from: day, to: day, per_page: "12" },
    ]);
    expect(html).toContain(messages.ar.promise_tracker.loadedMonthNote);
    expect(html).toContain("آذار");
    expect(html).toContain(exact.original.title);
    expect(html).toContain(later.original.title);
    expect(html).toContain(messages.ar.promise_tracker.elsewhere);
    expect(html).not.toContain(messages.ar.promise_tracker.nextDeadline);
    expect(hrefs(html)).toContainEqual(
      new URL(`/ar/promises?month=${month}&day=${day}&assessment=in_progress&page=1`, siteOrigin),
    );
  });
});

describe("Promise Tracker list page", () => {
  it.each(["en", "ar", "ku"] as const)(
    "shares the branded header and readable flat month groups in %s",
    async (locale) => {
      respondTo(() => ok(makePage("promises", [undated, monthOnly, exact], 100)));
      const html = await browse({ view: "list", q: "library" }, locale);
      const header = html.match(/<header\b[\s\S]*?<\/header>/)?.[0] ?? "";
      for (const token of masthead.split(" ")) expect(header).toContain(token);
      const groups = [...html.matchAll(/<h3 class="([^"]+)"/g)].map(([, classes]) => classes);
      expect(groups).toHaveLength(2);
      expect(groups.every((classes) => classes.includes("bg-primary/5"))).toBe(true);
      const rows = [...html.matchAll(/<article\b[^>]*>/g)].map(([tag]) => tag);
      expect(rows).toHaveLength(3);
      expect(rows.every((tag) => tag.includes("py-5") && !tag.includes("shadow-"))).toBe(true);
      expect(html).toContain("tabular-nums");
      expect(html).not.toContain("shadow-small");
      const selectors = [...html.matchAll(/<button\b(?=[^>]*data-slot="trigger")[^>]*>/g)].map(([tag]) => tag);
      expect(selectors).toHaveLength(2);
      expect(selectors.every((tag) => tag.includes("shadow-none") && !tag.includes("shadow-sm"))).toBe(true);
      expect(hrefs(html)).toContainEqual(
        new URL(`/${locale}/promises?q=library&month=${month}&day=${day}`, siteOrigin),
      );
      const detailLink = hrefs(html).find(({ pathname }) => pathname === `/${locale}/promises/${id}`);
      expect(detailLink?.searchParams.get("back")).toBe("view=list&q=library");
      expect(requests("/promises")).toHaveLength(1);
    },
  );

  it("groups a complete result by deadline and makes precise date tokens link to the calendar", async () => {
    const april = card("Open the archive", deadline("exact", "2028-04-02"), 6);
    respondTo(() => ok(makePage("promises", [undated, april, monthOnly, exact], 100)));

    const html = await browse({ view: "list", q: "library" });
    const results = html.slice(html.indexOf('aria-labelledby="promise-results"'));

    expect(requests("/promises")).toHaveLength(1);
    expect(requests("/promises")[0].searchParams.get("per_page")).toBe("100");
    appearsInOrder(
      results,
      "4 promises",
      "Showing 1–4 of 4",
      "March 2028",
      exact.original.title,
      monthOnly.original.title,
      "April 2028",
      april.original.title,
      "No deadline stated",
      undated.original.title,
    );
    const resultLinks = hrefs(results);
    expect(resultLinks).toContainEqual(new URL(`/en/promises?q=library&month=${month}&day=${day}`, siteOrigin));
    expect(resultLinks).toContainEqual(new URL(`/en/promises?q=library&month=${month}`, siteOrigin));
    const detailLink = resultLinks.find(({ pathname }) => pathname === `/en/promises/${id}`);
    expect(detailLink?.searchParams.get("back")).toBe("view=list&q=library");
    expect(html).toContain(en.promise_tracker.deadlineStates.undated);
  });

  it("keeps API ordering and server pagination when the full list does not fit in one read", async () => {
    respondTo((url) =>
      url.searchParams.get("per_page") === "100"
        ? ok(makePage("promises", [later], 100, 110))
        : ok(makePage("promises", [undated, exact], 12, 110, 10)),
    );

    const html = await browse({ view: "list", page: "10" });
    const results = html.slice(html.indexOf('aria-labelledby="promise-results"'));

    expect(requests("/promises").map(({ searchParams }) => Object.fromEntries(searchParams))).toEqual([
      { per_page: "100" },
      { page: "10", per_page: "12" },
    ]);
    appearsInOrder(results, "110 promises", "Showing 109–110 of 110", undated.original.title, exact.original.title);
    expect(results).not.toContain(later.original.title);
    expect(results).not.toContain("<h3");
    expect(hrefs(results)).toContainEqual(new URL("/en/promises?view=list&page=9", siteOrigin));
    expect(html).toContain("Newest published first");
  });

  it("renders a validation message without requesting promises for an invalid deadline range", async () => {
    respondTo(() => error());
    const html = await browse({ view: "list", from: "2028-03-20", to: "2028-03-01" });

    expect(requests("/promises")).toHaveLength(0);
    expect(html).toContain(en.promise_tracker.invalidWindow);
    expect(html).not.toContain(en.promise_tracker.emptyList);
  });
});

const contributor = { id: null, name: null, surname: null, is_deleted: true };
const editor = { id: "editor", name: "Nour", surname: "Example", is_deleted: false };
const attribution: Attribution = { contributor, editor: null, approver: editor, submitted_at: stamp, edited_at: null };
const sources = [
  { url: "https://library.example.test/statement", publisher: "Library bulletin" },
  { url: "ftp://library.example.test/archived-statement", publisher: "Archived statement" },
];
const detail: PromiseDetail = {
  ...exact,
  original: { language: "ar", title: "إعادة فتح المكتبة", text: "ستُفتح المكتبة بعد انتهاء أعمال الصيانة." },
  deadlines: { original: deadline("exact", day), current: deadline("exact", nextDay) },
  classifications: [],
  sources,
  attribution,
  assessment: { status: "in_progress", rationale: "Maintenance has begun." },
  current_summary: {
    language: "en",
    text: "The library will reopen after maintenance.",
    is_ai_generated: true,
    is_preview: false,
    state: "stale",
    based_on_version: 1,
    generated_at: stamp,
    fallback: null,
    coverage: { updates_total: 2, updates_included: 1 },
  },
};
const update: Update = {
  id: "update",
  version: 1,
  body: "The reading room repairs have started.",
  original_language: "en",
  published_at: stamp,
  source: null,
  attribution,
};
const historyEntry: History = {
  version: 2,
  event: "deadline_extended",
  published_at: stamp,
  original: detail.original,
  deadline: detail.deadlines.current,
  deadline_change: { kind: "extension", announced_on: "2028-03-09", evidence: sources[0] },
  assessment: null,
  attribution,
};

describe("Promise Tracker detail page", () => {
  it("renders the original, saved summary, current and original deadlines, and separate history links", async () => {
    const path = `/promises/${id}`;
    respondTo((url) => {
      if (url.pathname === path) return ok(detail);
      if (url.pathname.endsWith("/updates")) return ok(makePage("updates", [update], 8, 17, 3));
      return ok(makePage("history", [historyEntry], 8, 17, 2));
    });

    const html = render(
      await detailPage({
        back: "view=list&q=library&page=2&unrecognized=ignore-me",
        updatesPage: "3",
        historyPage: "2",
      }),
      "en",
    );

    expect(html).toMatch(/<h1\b[^>]*lang="ar"[^>]*class="[^"]*text-start[^"]*"><bdi dir="auto">إعادة فتح المكتبة/);
    appearsInOrder(
      html,
      "Current deadline",
      "Mar 22, 2028",
      "Original deadline",
      "Mar 12, 2028",
      "Editorial assessment",
      detail.original.text,
      "AI summary",
      detail.current_summary.text!,
      "Community updates",
      update.body,
      "Publication history",
      "Deadline extended",
    );
    expect(html).toContain(en.promise_tracker.summaryStale);
    expect(html).toContain("Includes 1 of 2 approved updates.");
    expect(html).toContain(en.promise_tracker.deletedUser);
    expect(html).toContain("Archived statement");
    expect(html).not.toContain("ignore-me");
    const links = hrefs(html);
    expect(links).toContainEqual(new URL(sources[0].url));
    expect(links).not.toContainEqual(new URL(sources[1].url));
    expect(links).toContainEqual(new URL("/en/promises?view=list&q=library&page=2", siteOrigin));
    const add = links.find((url) => url.hash === "#add-update");
    expect(add?.searchParams.get("addUpdate")).toBe("1");
    expect(add?.searchParams.get("back")).toBe("view=list&q=library&page=2");
    expect(authMock).not.toHaveBeenCalled();
    const pagerLinks = links.filter((url) => url.hash === "#updates" || url.hash === "#history");
    expect(
      pagerLinks.map((url) => [url.hash, url.searchParams.get("updatesPage"), url.searchParams.get("historyPage")]),
    ).toEqual(
      expect.arrayContaining([
        ["#updates", "2", "2"],
        ["#history", "3", null],
        ["#history", "3", "3"],
      ]),
    );
    expect(pagerLinks.every((url) => url.searchParams.get("back") === "view=list&q=library&page=2")).toBe(true);
    expect(requests(`${path}/updates`)[0].searchParams.get("page")).toBe("3");
    expect(requests(`${path}/history`)[0].searchParams.get("page")).toBe("2");
  });

  it.each(["guest", "id-only", "community"])("opens the inline update composer for %s", async (access) => {
    authMock.mockResolvedValue(access === "guest" ? null : { user: { accessToken: "fixture-token" } });
    respondTo((url) => {
      if (url.pathname === "/users/me")
        return ok({ community_verified_at: access === "community" ? stamp : null, id_verification_approved: true });
      if (url.pathname.endsWith("/updates")) return ok(makePage("updates", [update], 8));
      if (url.pathname.endsWith("/history")) return ok(makePage("history", [], 8));
      return ok(detail);
    });
    const html = render(await detailPage({ addUpdate: "1" }), "en");
    expect(html).toContain('id="add-update"');
    expect(html).toContain(update.body);
    if (access === "guest") expect(html).toContain(en.promise_tracker.timeline_submission.signInRequired);
    if (access === "id-only") expect(html).toContain(en.promise_tracker.record.verificationRequired);
    if (access === "community") {
      expect(html).toContain(en.promise_tracker.timeline_submission.body);
      expect(html).toContain(en.promise_tracker.timeline_submission.includeSource);
      expect(html).toContain(en.promise_tracker.record.submit);
    } else expect(html).not.toContain(en.promise_tracker.record.submit);
    expect(requests("/users/me")).toHaveLength(access === "guest" ? 0 : 1);
    expect(fetchMock.mock.calls.every(([, init]) => !init?.method || init.method === "GET")).toBe(true);
  });

  it("shows a retry for a failed timeline read while keeping the statement and history visible", async () => {
    respondTo((url) => {
      if (url.pathname.endsWith("/updates")) return error();
      if (url.pathname.endsWith("/history")) return ok(makePage("history", [historyEntry], 8));
      return ok(detail);
    });

    const html = render(await detailPage(), "en");
    const updates = html.match(/<section id="updates"[\s\S]*?<\/section>/)?.[0] ?? "";
    expect(updates).toContain(en.promise_tracker.retry);
    expect(updates).not.toContain(en.promise_tracker.noUpdates);
    expect(html).toContain(detail.original.text);
    expect(html).toContain(en.promise_tracker.historyEvents.deadline_extended);
  });

  it("keeps the original statement visible when no translation is saved for the reader", async () => {
    respondTo((url) => {
      if (url.pathname.endsWith("/updates")) return ok(makePage("updates", [], 8));
      if (url.pathname.endsWith("/history")) return ok(makePage("history", [], 8));
      return ok({
        ...detail,
        current_summary: {
          ...detail.current_summary,
          language: "ku",
          state: "unavailable",
          text: detail.original.text,
          is_ai_generated: false,
          fallback: "original",
        },
      });
    });

    const html = render(await detailPage({}, "ku"), "ku");
    appearsInOrder(html, detail.original.text, ku.promise_tracker.noUpdates);
    expect(html).not.toContain(ku.promise_tracker.summaryUnavailable);
    expect(html).not.toContain("border-dashed");
    expect(html.split(detail.original.text)).toHaveLength(2);
    expect(html).not.toContain(ku.promise_tracker.summaryNote);
  });

  it.each(["detail", "updates", "history"])("returns not found if the public %s endpoint returns 404", async (part) => {
    const path = `/promises/${id}`;
    respondTo((url) => (url.pathname === (part === "detail" ? path : `${path}/${part}`) ? missing() : ok(detail)));
    await expect(detailPage()).rejects.toMatchObject({ digest: expect.stringMatching(/;404$/) });
  });

  it("does not query the API for an invalid promise ID", async () => {
    await expect(detailPage({}, "en", "invalid-id")).rejects.toMatchObject({ digest: expect.stringMatching(/;404$/) });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("uses the public promise title and original excerpt for tab and sharing metadata", async () => {
    respondTo(() =>
      ok({
        ...detail,
        original: { ...detail.original, text: "  A fictional statement.\nWith another line. " + "x".repeat(200) },
      }),
    );
    const metadata = await generateMetadata({ params: Promise.resolve({ locale: "en", id }) });
    expect(metadata).toMatchObject({
      title: detail.original.title,
      description: expect.stringMatching(/^A fictional statement\. With another line\. /),
      openGraph: { title: detail.original.title, type: "article", images: [{ alt: detail.original.title }] },
      twitter: { title: detail.original.title, card: "summary_large_image" },
    });
    expect(String(metadata.description)).toHaveLength(180);
    expect(metadata.openGraph?.description).toBe(metadata.description);
    expect(metadata.twitter?.description).toBe(metadata.description);
    expect(authMock).not.toHaveBeenCalled();
    expect(fetchMock.mock.calls).toHaveLength(1);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ cache: "no-store", headers: { "Accept-Language": "en" } });
    expect(fetchMock.mock.calls[0][1]?.headers).not.toHaveProperty("Authorization");
  });

  it.each([404, 503])("does not expose a title or preview after a %s response", async (status) => {
    respondTo(() => new Response(null, { status }));
    expect(await generateMetadata({ params: Promise.resolve({ locale: "ar", id }) })).toEqual({
      title: ar.promise_tracker.notFound,
      robots: { index: false, follow: false },
    });
  });

  it("does not fetch invalid metadata IDs or trust URL values as titles", async () => {
    expect(
      await generateMetadata({ params: Promise.resolve({ locale: "en", id: "private-title?back=secret" }) }),
    ).toEqual({
      title: en.promise_tracker.notFound,
      robots: { index: false, follow: false },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not persist metadata across reads when a promise is taken down", async () => {
    respondTo(() => ok(detail));
    expect(await generateMetadata({ params: Promise.resolve({ locale: "en", id }) })).toMatchObject({
      title: detail.original.title,
    });
    respondTo(() => missing());
    expect(await generateMetadata({ params: Promise.resolve({ locale: "en", id }) })).toEqual({
      title: en.promise_tracker.notFound,
      robots: { index: false, follow: false },
    });
  });
});
