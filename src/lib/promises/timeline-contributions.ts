import { isPromiseId, safeSourceUrl } from "./browse";
import { submissionStates, type DraftSource, type Submission } from "./contributions";

export const TIMELINE_UPDATE_MIN = 10;
export const TIMELINE_UPDATE_MAX = 4000;
export const timelineLanguages = ["und", "ar", "en", "ku", "fr", "de", "tr", "es"];

export type TimelinePayload = {
  body: string;
  original_language: string;
  source?: Pick<DraftSource, "url" | "publisher" | "source_language"> | null;
};

export type TimelineSubmission = Submission & {
  kind: "timeline_update";
  payload: TimelinePayload;
  review: { outcome: string; reason: string | null } | null;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));

export function isTimelineSubmission(value: unknown): value is TimelineSubmission {
  if (!isRecord(value)) return false;
  return (
    value.kind === "timeline_update" &&
    typeof value.id === "string" &&
    isPromiseId(value.id) &&
    typeof value.version === "number" &&
    Number.isInteger(value.version) &&
    value.version >= 1 &&
    submissionStates.some((state) => state === value.state) &&
    isRecord(value.payload) &&
    typeof value.payload.body === "string" &&
    typeof value.payload.original_language === "string"
  );
}

export const timelineFields = [
  "body",
  "original_language",
  "source",
  "source.url",
  "source.publisher",
  "source.source_language",
] as const;
export type TimelineIssue = (typeof timelineFields)[number];
export const isTimelineIssue = (field: string): field is TimelineIssue => timelineFields.some((key) => key === field);
const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const languageCode = (value: string) => value.length <= 63 && /^[a-z]{2,8}(?:-[a-z0-9]{1,8})*$/i.test(value);

/** Validate the fields we accept, then rebuild the body so callers cannot set publication or attribution. */
export function buildTimelinePayload(raw: unknown, { allowSourceRemoval = false } = {}) {
  const input = isRecord(raw) ? raw : {};
  const issues: TimelineIssue[] = [];
  const body = text(input.body);
  const language = text(input.original_language);
  const length = [...body].length;
  if (length < TIMELINE_UPDATE_MIN || length > TIMELINE_UPDATE_MAX) issues.push("body");
  if (!languageCode(language)) issues.push("original_language");
  const payload: TimelinePayload = { body, original_language: language };
  if (input.source !== undefined) {
    if (input.source === null && allowSourceRemoval) payload.source = null;
    else if (!isRecord(input.source)) issues.push("source");
    else {
      const url = text(input.source.url);
      const publisher = text(input.source.publisher);
      const sourceLanguage = input.source.source_language === undefined ? language : text(input.source.source_language);
      if (url.length > 2048 || !/^https?:\/\//i.test(url) || !safeSourceUrl(url)) issues.push("source.url");
      if (!publisher || [...publisher].length > 160) issues.push("source.publisher");
      if (!languageCode(sourceLanguage)) issues.push("source.source_language");
      payload.source = { url, publisher, source_language: sourceLanguage };
    }
  }
  return issues.length ? { ok: false as const, issues } : { ok: true as const, payload };
}

export function timelineRevisionChanges(previous: TimelinePayload, next: TimelinePayload): Partial<TimelinePayload> {
  const changes: Partial<TimelinePayload> = {};
  if (previous.body !== next.body) changes.body = next.body;
  if (previous.original_language !== next.original_language) changes.original_language = next.original_language;
  if (
    previous.source?.url !== next.source?.url ||
    previous.source?.publisher !== next.source?.publisher ||
    previous.source?.source_language !== next.source?.source_language
  )
    changes.source = next.source ?? null;
  return changes;
}
