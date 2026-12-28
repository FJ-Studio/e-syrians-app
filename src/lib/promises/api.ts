import type { Locale } from "@/lib/types/locale";
import { isComplete, nextDeadlineTarget } from "./agenda";
import { apiBrowseQuery, type Assessment, type Browse, type DeadlineState } from "./browse";
import type { DirectoryKind } from "./directory";
import { promisePublicReadHeaders } from "./public-read-headers";

export type ApiResult<T> = { kind: "ok"; data: T } | { kind: "missing" } | { kind: "error" };
export type Page<T, Key extends string> = Record<Key, T[]> & {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
};

type CivilPeriod = { start_on: string; end_on: string };
export type Deadline = {
  type: "none" | "exact" | "month" | "year" | "range" | "relative";
  value: string | { from: string; to: string } | { amount: number; unit: string; anchor_on: string } | null;
  source_text: string | null;
  source_language: string | null;
  period: CivilPeriod | null;
};

export type Responsibility = {
  official_id?: string;
  official_name?: string;
  official_language?: string;
  institution_id?: string;
  institution_name?: string;
  institution_language?: string;
  role?: string;
  role_language?: string;
  starts_on?: string;
  ends_on?: string;
};
export type Person = { id: string | null; name: string | null; surname: string | null; is_deleted: boolean };
export type Attribution = {
  contributor: Person;
  editor: Person | null;
  approver: Person;
  submitted_at: string | null;
  edited_at: string | null;
};
export type Source = {
  id?: string;
  url: string;
  publisher: string;
  language?: string;
  source_language?: string;
  published_on?: string | null;
  excerpt?: string | null;
  video_offset_seconds?: number | null;
};
type Finding = { status: Assessment; rationale?: string; assessed_at?: string; assessor?: Person; evidence?: Source[] };
type Classification = {
  id: string;
  label: string;
  code: string;
  kind: "subject" | "area";
  label_language: string | null;
};

export type PromiseCard = {
  id: string;
  version: number;
  published_at: string;
  updated_at: string;
  statement_on: string | null;
  original: { language: string; title: string; excerpt: string };
  deadline: Deadline;
  deadline_state: Exclude<DeadlineState, "dated">;
  assessment_status: Assessment;
  responsibilities: Responsibility[];
  update_count: number;
};
export type PromiseDetail = Omit<PromiseCard, "deadline" | "original"> & {
  original: { language: string; title: string; text: string };
  deadlines: { original: Deadline; current: Deadline };
  classifications: Classification[];
  sources: Source[];
  attribution: Attribution;
  assessment: Finding;
  current_summary: {
    language: string;
    text: string | null;
    is_ai_generated: boolean;
    is_preview: boolean;
    state: "pending" | "current" | "stale" | "failed" | "unavailable";
    based_on_version: number | null;
    generated_at: string | null;
    fallback: "original" | null;
    coverage: { updates_total: number; updates_included: number } | null;
  };
};
export type Update = {
  id: string;
  version: number;
  body: string;
  original_language: string;
  published_at: string;
  source: Source | null;
  attribution: Attribution;
};
export type History = {
  version: number;
  event: "promise_published" | "deadline_corrected" | "deadline_extended" | "assessment_published";
  published_at: string;
  original: PromiseDetail["original"];
  deadline: Deadline;
  deadline_change: { kind: "extension" | "correction"; announced_on: string | null; evidence: Source | null } | null;
  assessment: Finding | null;
  attribution: Attribution;
};

export type DirectoryEntry = {
  id: string;
  name: string;
  language: string;
  original_name?: string;
  original_language?: string;
};
export type OfficeTerm = {
  id: string;
  role: string;
  language: string;
  starts_on: string | null;
  ends_on: string | null;
  official: DirectoryEntry;
  institution: DirectoryEntry;
};
export type DirectoryProfile = DirectoryEntry & Page<OfficeTerm, "office_terms">;
export type PromiseOptions = { subjects: Page<Classification, "items">; areas: Page<Classification, "items"> };
export type CardsPage = Page<PromiseCard, "cards">;
export type CardsResponse = Page<PromiseCard, "promises"> | Page<PromiseCard, "entries">;

/** Guest data only: no session credentials and no cross-visit cache after takedowns. */
async function read<T>(path: string, locale: Locale, params?: URLSearchParams): Promise<ApiResult<T>> {
  const base = process.env.API_URL?.replace(/\/+$/, "");
  if (!base) return { kind: "error" };
  try {
    const url = new URL(base + path);
    if (params) url.search = params.toString();
    const response = await fetch(url, {
      cache: "no-store",
      redirect: "error",
      headers: { Accept: "application/json", "Accept-Language": locale, ...(await promisePublicReadHeaders(url)) },
      signal: AbortSignal.timeout(8_000),
    });
    if (response.status === 404) return { kind: "missing" };
    if (!response.ok) return { kind: "error" };
    const envelope = (await response.json()) as { success?: boolean; data?: T };
    return envelope.success === true && envelope.data != null ? { kind: "ok", data: envelope.data } : { kind: "error" };
  } catch {
    return { kind: "error" };
  }
}

export async function getPromiseCards(browse: Browse, locale: Locale, perPage = 12): Promise<ApiResult<CardsPage>> {
  const response = await read<CardsResponse>(
    browse.view === "calendar" ? "/promises/calendar" : "/promises",
    locale,
    apiBrowseQuery(browse, perPage),
  );
  if (response.kind !== "ok") return response;
  const cards = "entries" in response.data ? response.data.entries : response.data.promises;
  return Array.isArray(cards) ? { kind: "ok", data: { ...response.data, cards } } : { kind: "error" };
}

/** Bounded lookahead for an empty month. Never infer a nearest deadline from an incomplete page. */
export async function getNextPromiseDeadline(browse: Browse, locale: Locale, after: string) {
  const start = new Date(`${after}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() + 1);
  if (start.getUTCFullYear() > 9999) return null;
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 365);
  const result = await getPromiseCards(
    {
      ...browse,
      view: "calendar",
      day: "",
      page: 1,
      window: {
        from: start.toISOString().slice(0, 10),
        to: end.getUTCFullYear() > 9999 ? "9999-12-31" : end.toISOString().slice(0, 10),
      },
    },
    locale,
    100,
  );
  return result.kind === "ok" && isComplete(result.data) ? nextDeadlineTarget(result.data.cards, after) : null;
}

export const getPromiseDetail = (id: string, locale: Locale) => read<PromiseDetail>(`/promises/${id}`, locale);
const detailPage = (page: number) => new URLSearchParams({ page: String(page), per_page: "8" });
export const getPromiseUpdates = (id: string, locale: Locale, page: number) =>
  read<Page<Update, "updates">>(`/promises/${id}/updates`, locale, detailPage(page));
export const getPromiseHistory = (id: string, locale: Locale, page: number) =>
  read<Page<History, "history">>(`/promises/${id}/history`, locale, detailPage(page));
export const getPromiseOptions = (locale: Locale) =>
  read<PromiseOptions>("/promises/options", locale, new URLSearchParams({ per_page: "100" }));

export async function getPromiseDirectory<K extends DirectoryKind>(
  kind: K,
  locale: Locale,
  search: string,
  { page = 1, perPage = 100 }: { page?: number; perPage?: number } = {},
) {
  const params = new URLSearchParams({ per_page: String(perPage) });
  if (page > 1) params.set("page", String(page));
  if (search) params.set("q", search);
  return read<Page<DirectoryEntry, K>>(`/promises/${kind}`, locale, params);
}

export const getPromiseDirectoryProfile = (kind: DirectoryKind, id: string, locale: Locale, page: number) =>
  read<DirectoryProfile>(`/promises/${kind}/${id}`, locale, detailPage(page));
