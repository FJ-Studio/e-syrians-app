export const PROMISES_PATH = "/promises";
export const DAMASCUS = "Asia/Damascus";
export const assessments = [
  "not_assessed",
  "in_progress",
  "partially_fulfilled",
  "fulfilled",
  "not_fulfilled",
  "withdrawn",
] as const;
export const deadlineStates = ["dated", "undated", "upcoming", "in_window", "overdue", "past"] as const;
export const directoryFilters = ["official_id", "institution_id", "subject_id", "area_id"] as const;
export type Assessment = (typeof assessments)[number];
export type DeadlineState = (typeof deadlineStates)[number];
export type SearchParams = Record<string, string | string[] | undefined>;

const DAYS = 86_400_000;
const DAY = /^[1-9]\d{3}-\d{2}-\d{2}$/;
const MONTH = /^[1-9]\d{3}-(0[1-9]|1[0-2])$/;
const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

const first = (value: SearchParams[string]) => (Array.isArray(value) ? value[0] : value) ?? "";
export const searchText = (value: SearchParams[string]) => [...first(value).trim()].slice(0, 120).join("");
const choice = <T extends string>(value: string, allowed: readonly T[]): T | undefined =>
  allowed.find((item) => item === value);
const utc = (value: string) => new Date(`${value}T00:00:00Z`);
const civil = (date: Date) => date.toISOString().slice(0, 10);

export const isPromiseId = (value: string) => UUID.test(value);

export function pageNumber(value: SearchParams[string]): number {
  const raw = first(value);
  return /^\d{1,5}$/.test(raw) ? Math.max(1, Math.min(10_000, Number(raw))) : 1;
}

export function isDay(value: string) {
  return DAY.test(value) && !Number.isNaN(utc(value).valueOf()) && civil(utc(value)) === value;
}

export function todayInDamascus(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: DAMASCUS,
    calendar: "gregory",
    numberingSystem: "latn",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  return ["year", "month", "day"].map((field) => parts.find(({ type }) => type === field)?.value).join("-");
}

export function monthWindow(month: string) {
  const end = utc(`${month}-01`);
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  return { from: `${month}-01`, to: civil(end) };
}

export function shiftMonth(month: string, amount: number): string | null {
  const shifted = utc(`${month}-01`);
  shifted.setUTCMonth(shifted.getUTCMonth() + amount);
  return shifted.getUTCFullYear() >= 1000 && shifted.getUTCFullYear() <= 9999 ? civil(shifted).slice(0, 7) : null;
}

export function monthDays(month: string, startOfWeek = 1) {
  const { from, to } = monthWindow(month);
  const firstDay = (utc(from).getUTCDay() + 7 - startOfWeek) % 7;
  return {
    firstDay,
    days: Array.from({ length: Number(to.slice(-2)) }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`),
  };
}

export function parseBrowse(params: SearchParams, today = todayInDamascus()) {
  const view = first(params.view) === "list" ? "list" : "calendar";
  const requestedMonth = first(params.month);
  const month = MONTH.test(requestedMonth) ? requestedMonth : today.slice(0, 7);
  const requestedDay = first(params.day);
  const day = requestedDay.startsWith(month + "-") && isDay(requestedDay) ? requestedDay : "";
  const from = first(params.from);
  const to = first(params.to);
  const span = (utc(to).valueOf() - utc(from).valueOf()) / DAYS;
  const validWindow = isDay(from) && isDay(to) && span >= 0 && span < 366;
  const ids = Object.fromEntries(
    directoryFilters.map((filter) => {
      const value = first(params[filter]);
      return [filter, isPromiseId(value) ? value.toLowerCase() : ""];
    }),
  ) as Record<(typeof directoryFilters)[number], string>;
  const state = choice(first(params.deadline_state), deadlineStates);
  return {
    view,
    today,
    month,
    day,
    page: pageNumber(params.page),
    q: searchText(params.q),
    sort: choice(first(params.sort), ["oldest", "newest"] as const) ?? "deadline",
    directory: first(params.directory) === "1",
    assessment: choice(first(params.assessment), assessments),
    deadlineState: view === "calendar" && state === "undated" ? undefined : state,
    ids,
    officialQuery: searchText(params.official_q),
    institutionQuery: searchText(params.institution_q),
    window:
      view === "calendar" ? (day ? { from: day, to: day } : monthWindow(month)) : validWindow ? { from, to } : null,
    invalidWindow: view === "list" && Boolean(from || to) && !validWindow,
  } as const;
}

export type Browse = ReturnType<typeof parseBrowse>;

export function browseQuery(browse: Browse) {
  const out = new URLSearchParams();
  if (browse.view === "list") out.set("view", "list");
  if (browse.view === "calendar") {
    out.set("month", browse.month);
    if (browse.day) out.set("day", browse.day);
  } else {
    if (browse.window) {
      out.set("from", browse.window.from);
      out.set("to", browse.window.to);
    }
    if (browse.sort !== "deadline") out.set("sort", browse.sort);
  }
  if (browse.q) out.set("q", browse.q);
  if (browse.assessment) out.set("assessment", browse.assessment);
  if (browse.deadlineState) out.set("deadline_state", browse.deadlineState);
  for (const id of directoryFilters) if (browse.ids[id]) out.set(id, browse.ids[id]);
  if (browse.officialQuery) out.set("official_q", browse.officialQuery);
  if (browse.institutionQuery) out.set("institution_q", browse.institutionQuery);
  if (browse.directory) out.set("directory", "1");
  if (browse.page > 1) out.set("page", String(browse.page));
  return out;
}

export function apiBrowseQuery(browse: Browse, perPage = 12) {
  const query = browseQuery(browse);
  for (const key of ["view", "month", "day", "official_q", "institution_q", "directory"]) query.delete(key);
  if (browse.window) {
    query.set("from", browse.window.from);
    query.set("to", browse.window.to);
  }
  query.set("per_page", String(perPage));
  return query;
}

export function browseLink(browse: Browse, changes: Record<string, string | null | undefined> = {}) {
  const query = browseQuery(browse);
  for (const [key, value] of Object.entries(changes)) {
    if (value) query.set(key, value);
    else query.delete(key);
  }
  const suffix = query.toString();
  return suffix ? `${PROMISES_PATH}?${suffix}` : PROMISES_PATH;
}

export function formatCivil(value: string, locale: string, options?: Intl.DateTimeFormatOptions) {
  const date = utc(value);
  if (!isDay(value)) return value;
  const display =
    options ?? (locale === "ar" ? { day: "numeric", month: "long", year: "numeric" } : { dateStyle: "medium" });
  return new Intl.DateTimeFormat(dateLocale(locale), { ...display, calendar: "gregory", timeZone: "UTC" }).format(date);
}

// Keep the site's Western digits and use the Syrian month names from the Arabic designs.
const dateLocale = (locale: string) => (locale === "ar" ? "ar-SY-u-nu-latn" : locale);

export function formatStamp(value: string, locale: string, options?: Intl.DateTimeFormatOptions) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const display =
    options ??
    (locale === "ar"
      ? ({ day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit" } as const)
      : ({ dateStyle: "medium", timeStyle: "short" } as const));
  return new Intl.DateTimeFormat(dateLocale(locale), { ...display, calendar: "gregory", timeZone: DAMASCUS }).format(
    date,
  );
}

export function safeSourceUrl(value: string): string | undefined {
  try {
    const url = new URL(value);
    if (url.protocol === "http:" || url.protocol === "https:") return url.href;
  } catch {
    return undefined;
  }
}
