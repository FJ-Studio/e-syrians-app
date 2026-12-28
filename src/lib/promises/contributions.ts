import { isDay, isPromiseId, safeSourceUrl } from "./browse";

export const RECORD_PROMISE = "/promises/record";
export const MY_PROMISE_SUBMISSIONS = "/promises/submissions";
export const promiseSubmissionHref = (id: string) => `${MY_PROMISE_SUBMISSIONS}/${id}`;
export const MAX_PROMISE_ITEMS = 20;
// The current API requires a tag on submission. Do not guess from the reader's locale.
export const UNDETERMINED_LANGUAGE = "und";
export const deadlineTypes = ["none", "exact", "month", "year", "range", "relative"] as const;
export const relativeUnits = ["day", "week", "month", "year"] as const;
export const submissionStates = ["draft", "pending_review", "changes_requested", "approved", "rejected"] as const;
type SubmissionState = (typeof submissionStates)[number];
type DeadlineType = (typeof deadlineTypes)[number];
type RelativeUnit = (typeof relativeUnits)[number];

export type DraftSource = {
  url: string;
  publisher: string;
  source_language: string;
  published_on?: string | null;
  excerpt?: string | null;
  video_offset_seconds?: number | null;
};
export type DraftResponsibility = Partial<
  Record<
    | "official_id"
    | "institution_id"
    | "office_term_id"
    | "official_proposal_ref"
    | "institution_proposal_ref"
    | "office_term_proposal_ref",
    string | null
  >
>;
export type DraftDeadline = {
  type: DeadlineType;
  value?: string | { from: string; to: string } | { amount: number; unit: RelativeUnit; anchor_on: string } | null;
  source_text?: string | null;
  source_language?: string | null;
};
export type DraftPayload = {
  original_title?: string;
  original_text?: string;
  original_language?: string;
  statement_on?: string | null;
  sources?: DraftSource[];
  responsibles?: DraftResponsibility[];
  deadline?: DraftDeadline;
};

export type Submission = {
  id: string;
  kind: string;
  state: SubmissionState;
  version: number;
  promise_id: string | null;
  updated_at: string | null;
  submitted_at: string | null;
  author: { id: string } | null;
};
export type DraftDetail = Submission & {
  payload: DraftPayload;
  responsibility_labels?: { reference: DraftResponsibility; label: string | null }[];
  review: { outcome: string; reason: string | null } | null;
};

/** Bind display-only API labels to exact references, not their position in an edited list. */
export function savedResponsibilityLabel(
  reference: DraftResponsibility,
  labels: DraftDetail["responsibility_labels"] = [],
): string | undefined {
  const entries = Object.entries(reference).filter(([, value]) => value != null);
  if (!entries.length || !Array.isArray(labels)) return undefined;
  const found = labels.find((entry) => {
    if (!entry?.reference || typeof entry.reference !== "object" || Array.isArray(entry.reference)) return false;
    const candidate = Object.entries(entry.reference).filter(([, value]) => value != null);
    return (
      candidate.length === entries.length &&
      entries.every(([key, value]) =>
        candidate.some(
          ([field, other]) =>
            field === key &&
            typeof value === "string" &&
            typeof other === "string" &&
            (key.endsWith("_id") ? value.toLowerCase() === other.toLowerCase() : value === other),
        ),
      )
    );
  });
  return typeof found?.label === "string" && found.label.trim() ? found.label : undefined;
}

export const isEditableDraft = (draft: Pick<Submission, "state">) =>
  draft.state === "draft" || draft.state === "changes_requested";

export function isDraftDetail(value: unknown): value is DraftDetail {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<DraftDetail>;
  return (
    row.kind === "promise" &&
    typeof row.id === "string" &&
    isPromiseId(row.id) &&
    Number.isInteger(row.version) &&
    (row.version ?? 0) >= 1 &&
    submissionStates.some((state) => state === row.state) &&
    Boolean(row.payload && typeof row.payload === "object" && !Array.isArray(row.payload))
  );
}

export type DraftValues = {
  title: string;
  text: string;
  statementOn: string;
  deadlineType: DeadlineType;
  deadlineValue: string;
  deadlineEnd: string;
  relativeAmount: string;
  relativeUnit: RelativeUnit;
  deadlineQuote: string;
  deadlineLanguage: string;
  sources: DraftSource[];
  responsibles: DraftResponsibility[];
};

export function draftValues(previous: DraftPayload = {}): DraftValues {
  const { deadline } = previous;
  const value = deadline?.value;
  const range = value && typeof value === "object" && "from" in value ? value : null;
  const relative = value && typeof value === "object" && "amount" in value ? value : null;
  return {
    title: previous.original_title ?? "",
    text: previous.original_text ?? "",
    statementOn: previous.statement_on ?? "",
    deadlineType: deadline?.type ?? "none",
    deadlineValue: typeof value === "string" ? value : (range?.from ?? relative?.anchor_on ?? ""),
    deadlineEnd: range?.to ?? "",
    relativeAmount: relative ? String(relative.amount) : "",
    relativeUnit: relative?.unit ?? "month",
    deadlineQuote: deadline?.source_text ?? "",
    deadlineLanguage: deadline?.source_language ?? "",
    sources: previous.sources?.length ? previous.sources : [{ url: "", publisher: "", source_language: "" }],
    responsibles: previous.responsibles ?? [],
  };
}

const languageTag = /^[a-z]{2,8}(?:-[a-z0-9]{1,8})*$/i;
const isLanguage = (text: string) => text.length <= 63 && languageTag.test(text);
const length = (text: string) => [...text].length;
export type DraftIssue = "title" | "text" | "statementOn" | "deadline" | "source" | "responsibles";

export function buildDraftPayload(values: DraftValues, complete: boolean, previous: DraftPayload = {}) {
  const issues = new Set<DraftIssue>();
  const title = values.title.trim();
  const text = values.text.trim();
  const language = previous.original_language || UNDETERMINED_LANGUAGE;
  if ((complete || title || previous.original_title) && (length(title) < 5 || length(title) > 160)) issues.add("title");
  if ((complete || text || previous.original_text) && (length(text) < 20 || length(text) > 10_000)) issues.add("text");
  if (values.statementOn && !isDay(values.statementOn)) issues.add("statementOn");

  const deadline: DraftDeadline = { type: values.deadlineType };
  const { deadlineValue: date, deadlineEnd: end, relativeUnit: unit } = values;
  switch (deadline.type) {
    case "exact":
      if (!isDay(date)) issues.add("deadline");
      deadline.value = date;
      break;
    case "month":
      if (!/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(date)) issues.add("deadline");
      deadline.value = date;
      break;
    case "year":
      if (!/^[1-9]\d{3}$/.test(date)) issues.add("deadline");
      deadline.value = date;
      break;
    case "range":
      if (!isDay(date) || !isDay(end) || date > end) issues.add("deadline");
      deadline.value = { from: date, to: end };
      break;
    case "relative": {
      const amount = Number(values.relativeAmount);
      if (!isDay(date) || !/^[0-9]+$/.test(values.relativeAmount) || amount < 1 || amount > 10_000) {
        issues.add("deadline");
      }
      deadline.value = { amount, unit, anchor_on: date };
      break;
    }
  }
  const quote = values.deadlineQuote.trim();
  const quoteLanguage = values.deadlineLanguage.trim();
  if (length(quote) > 2000 || (quoteLanguage && !isLanguage(quoteLanguage))) issues.add("deadline");
  if (quote) {
    deadline.source_text = quote;
    deadline.source_language = quoteLanguage || language;
  }

  const sources = values.sources.flatMap((source) => {
    const url = source.url.trim();
    const publisher = source.publisher.trim();
    const explicitLanguage = source.source_language.trim();
    if (
      !url &&
      !publisher &&
      !explicitLanguage &&
      !source.published_on &&
      !source.excerpt &&
      source.video_offset_seconds == null
    )
      return [];
    if (
      !/^https?:\/\//i.test(url) ||
      !safeSourceUrl(url) ||
      length(url) > 2048 ||
      !publisher ||
      length(publisher) > 160 ||
      (explicitLanguage && !isLanguage(explicitLanguage)) ||
      (source.published_on && !isDay(source.published_on))
    )
      issues.add("source");
    return [{ ...source, url, publisher, source_language: explicitLanguage || language }];
  });
  if (sources.length > MAX_PROMISE_ITEMS || (complete && sources.length === 0)) issues.add("source");
  if (values.responsibles.length > MAX_PROMISE_ITEMS || (complete && values.responsibles.length === 0))
    issues.add("responsibles");

  const payload: DraftPayload = {
    ...(title ? { original_title: title } : {}),
    ...(text ? { original_text: text } : {}),
    original_language: language,
    statement_on: values.statementOn || null,
    deadline,
    sources,
    responsibles: values.responsibles,
  };
  return issues.size ? { ok: false as const, issues: [...issues] } : { ok: true as const, payload };
}
