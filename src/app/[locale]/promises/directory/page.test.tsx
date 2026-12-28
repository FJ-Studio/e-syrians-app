import type { DirectoryProfile, OfficeTerm } from "@/lib/promises/api";
import type { SearchParams } from "@/lib/promises/browse";
import type { Locale } from "@/lib/types/locale";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ar from "../../../../../messages/ar.json";
import en from "../../../../../messages/en.json";
import ku from "../../../../../messages/ku.json";
import DirectoryProfilePage from "./[kind]/[id]/page";
import DirectoryPage from "./page";

const api = "https://api.example.test";
const official = { id: "b268270d-f34d-4b10-969e-55ec0613bcd1", name: "سلمى المثال", language: "ar" };
const institution = { id: "b268270d-f34d-4b10-969e-55ec0613bcd2", name: "Fictional Library", language: "en" };
const fetchMock = vi.fn<typeof fetch>();
const messages = { en, ar, ku };
const officeTerm: OfficeTerm = {
  id: "b268270d-f34d-4b10-969e-55ec0613bcd3",
  role: "مديرة المكتبة",
  language: "ar",
  starts_on: "2025-03-12",
  ends_on: "2026-09-30",
  official,
  institution,
};
const officeTermWithoutEnd: OfficeTerm = {
  ...officeTerm,
  id: "b268270d-f34d-4b10-969e-55ec0613bcd4",
  role: "منسّقة الأنشطة",
  starts_on: "2026-10-01",
  ends_on: null,
};
const officialProfile: DirectoryProfile = {
  ...official,
  office_terms: [officeTermWithoutEnd, officeTerm],
  current_page: 1,
  last_page: 1,
  per_page: 8,
  total: 2,
};

const ok = (data: unknown) => Response.json({ success: true, data });
const render = (node: ReactNode, locale: Locale) =>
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

const list = async (searchParams: SearchParams = {}, locale: Locale = "en") =>
  render(
    await DirectoryPage({ params: Promise.resolve({ locale }), searchParams: Promise.resolve(searchParams) }),
    locale,
  );

const profile = (kind: string, id: string, searchParams: SearchParams = {}, locale: Locale = "en") =>
  DirectoryProfilePage({ params: Promise.resolve({ kind, id, locale }), searchParams: Promise.resolve(searchParams) });

const request = () => {
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [url] = fetchMock.mock.calls[0];
  return new URL(String(url));
};

beforeEach(() => {
  vi.stubEnv("API_URL", api);
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe("public directory listing", () => {
  it("searches officials by name, preserves the search on profile and paging links, and does not fetch every profile", async () => {
    fetchMock.mockResolvedValue(ok({ officials: [official], current_page: 2, last_page: 2, per_page: 24, total: 25 }));

    const html = await list({ q: "  سلمى  ", page: "2" }, "ar");
    const url = request();
    expect(url.origin + url.pathname).toBe(`${api}/promises/officials`);
    expect(Object.fromEntries(url.searchParams)).toEqual({ q: "سلمى", page: "2", per_page: "24" });
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      cache: "no-store",
      headers: { Accept: "application/json", "Accept-Language": "ar" },
    });
    const q = encodeURIComponent("سلمى");
    expect(html).toContain(`href="/ar/promises/directory/officials/${official.id}?q=${q}&amp;directoryPage=2"`);
    expect(html).toContain(`href="/ar/promises/directory?q=${q}"`);
    expect(html).toContain(`href="/ar/promises/directory?kind=institutions&amp;q=${q}"`);
    expect(html).toContain(`<bdi lang="ar" class="min-w-0 flex-1">${official.name}</bdi>`);
    expect(html).toContain('href="/ar/promises/directory/propose/official"');
    expect(html).not.toContain(api);
  });

  it("switches the API and search form to institutions while keeping the results localized", async () => {
    fetchMock.mockResolvedValue(
      ok({ institutions: [institution], current_page: 1, last_page: 1, per_page: 24, total: 1 }),
    );

    const html = await list({ kind: "institutions", q: "library" }, "ku");
    expect(request().pathname).toBe("/promises/institutions");
    expect(html).toContain('action="/ku/promises/directory"');
    expect(html).toMatch(/<input[^>]*type="hidden"[^>]*name="kind"[^>]*value="institutions"/);
    expect(html).toContain(ku.promise_tracker.searchInstitutions);
    expect(html).toContain(`href="/ku/promises/directory/institutions/${institution.id}?q=library"`);
    expect(html).toContain('href="/ku/promises/directory/propose/institution"');
  });

  it("shows a no-match state after a successful empty search", async () => {
    fetchMock.mockResolvedValue(ok({ officials: [], current_page: 1, last_page: 1, per_page: 24, total: 0 }));

    const html = await list({ q: "nothing" });
    expect(html).toContain(en.promise_tracker.directoryNoMatches);
    expect(html).not.toContain(en.promise_tracker.loadError);
  });

  it("offers retry, not an empty result, if the directory search failed", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 503 }));

    const html = await list({ q: "library" });
    expect(html).toContain(en.promise_tracker.retry);
    expect(html).not.toContain(en.promise_tracker.directoryNoMatches);
  });
});

describe("public directory profiles", () => {
  it("shows the localized name with the source spelling and its language on the profile", async () => {
    fetchMock.mockResolvedValue(
      ok({
        ...officialProfile,
        name: "Selma Mînak",
        language: "ku",
        original_name: official.name,
        original_language: "ar",
      }),
    );
    const html = render(await profile("officials", official.id, {}, "ku"), "ku");
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ headers: { "Accept-Language": "ku" } });
    expect(html).toContain('<bdi lang="ku">Selma Mînak</bdi>');
    expect(html).toContain(ku.promise_tracker.directory_proposals.originalName);
    expect(html).toContain(`<bdi lang="ar">${official.name}</bdi>`);
  });

  it("shows each position with its institution and published term dates, without guessing an end date", async () => {
    fetchMock.mockResolvedValue(ok(officialProfile));

    const html = render(await profile("officials", official.id, { q: "Salma", directoryPage: "2" }, "ar"), "ar");
    const url = request();
    expect(url.pathname).toBe(`/promises/officials/${official.id}`);
    expect(Object.fromEntries(url.searchParams)).toEqual({ page: "1", per_page: "8" });
    expect(html).toContain(official.name);
    expect(html).toContain(ar.promise_tracker.directoryPositions);
    expect(html).toContain(officeTermWithoutEnd.role);
    expect(html).toContain(officeTerm.role);
    expect(html).toContain('dateTime="2025-03-12">12 آذار 2025</time>');
    expect(html).toContain('dateTime="2026-09-30">30 أيلول 2026</time>');
    expect(html).toContain(ar.promise_tracker.directoryDateUnknown);
    expect(html).toContain(`href="/ar/promises/directory/institutions/${institution.id}"`);
    expect(html).toContain('href="/ar/promises/directory?q=Salma&amp;page=2"');
    expect(html).toContain(`href="/ar/promises?view=list&amp;official_id=${official.id}"`);
    expect(html).toContain(`href="/ar/promises/directory/propose/office-term?official=${official.id}"`);
  });

  it("lists officeholders on an institution profile and keeps profile pagination distinct from directory pagination", async () => {
    fetchMock.mockResolvedValue(
      ok({
        ...institution,
        office_terms: [officeTerm],
        current_page: 2,
        last_page: 3,
        per_page: 8,
        total: 17,
      }),
    );
    const html = render(
      await profile("institutions", institution.id, { q: "library", directoryPage: "4", page: "2" }),
      "en",
    );

    const url = request();
    expect(url.pathname).toBe(`/promises/institutions/${institution.id}`);
    expect(Object.fromEntries(url.searchParams)).toEqual({ page: "2", per_page: "8" });
    expect(html).toContain(en.promise_tracker.directoryOfficeholders);
    expect(html).toContain(`href="/en/promises/directory/officials/${official.id}"`);
    expect(html).toContain('href="/en/promises/directory?kind=institutions&amp;q=library&amp;page=4"');
    expect(html).toContain(
      `href="/en/promises/directory/institutions/${institution.id}?q=library&amp;directoryPage=4&amp;page=3"`,
    );
    expect(html).toContain(`href="/en/promises?view=list&amp;institution_id=${institution.id}"`);
    expect(html).toContain(`href="/en/promises/directory/propose/office-term?institution=${institution.id}"`);
  });

  it("shows a profile with no published terms", async () => {
    fetchMock.mockResolvedValue(ok({ ...officialProfile, office_terms: [], total: 0 }));
    const html = render(await profile("officials", official.id), "en");
    expect(html).toContain(official.name);
    expect(html).toContain(en.promise_tracker.directoryNoTerms);
  });

  it("returns not found when the API has no public record", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 404 }));
    await expect(profile("officials", official.id)).rejects.toMatchObject({ digest: expect.stringMatching(/;404$/) });
  });

  it("keeps a transient profile error distinct from a missing public record", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 503 }));
    const html = render(await profile("officials", official.id), "en");
    expect(html).toContain(en.promise_tracker.retry);
    expect(html).not.toContain(en.promise_tracker.directoryNoTerms);
  });

  it.each([
    ["people", official.id],
    ["officials", "not-a-uuid"],
  ])("rejects invalid routes before fetching (%s)", async (kind, id) => {
    await expect(profile(kind, id)).rejects.toMatchObject({ digest: expect.stringMatching(/;404$/) });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
