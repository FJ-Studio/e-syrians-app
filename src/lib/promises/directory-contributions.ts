import { isDay, isPromiseId } from "./browse";
import { submissionStates, UNDETERMINED_LANGUAGE, type Submission } from "./contributions";
import { DIRECTORY_PATH } from "./directory";

export const directoryProposalKinds = ["official", "institution", "office_term"] as const;
export type DirectoryProposalKind = (typeof directoryProposalKinds)[number];
export const directoryNameLocales = ["ar", "en", "ku"] as const;
type DirectoryNameLocale = (typeof directoryNameLocales)[number];
type DirectoryTranslations = Partial<Record<DirectoryNameLocale, string>>;

export const directoryPrimaryLanguage = (language: string) => language.toLowerCase().split("-")[0];

export function isDirectoryProposalKind(value: unknown): value is DirectoryProposalKind {
  return directoryProposalKinds.some((kind) => kind === value);
}

export const directoryProposalHref = (
  kind: DirectoryProposalKind,
  context?: { official?: string; institution?: string },
) => {
  const slug = kind === "office_term" ? "office-term" : kind;
  const query = new URLSearchParams();
  if (context?.official) query.set("official", context.official);
  if (context?.institution) query.set("institution", context.institution);
  return `${DIRECTORY_PATH}/propose/${slug}${query.size ? `?${query}` : ""}`;
};

export type DirectoryProposalPayload = {
  type: DirectoryProposalKind;
  name?: string;
  name_translations?: DirectoryTranslations;
  role?: string;
  language: string;
  official_id?: string;
  institution_id?: string;
  starts_on?: string | null;
  ends_on?: string | null;
};

export type DirectoryDraft = Submission & {
  kind: DirectoryProposalKind;
  payload: DirectoryProposalPayload;
  review: { outcome: string; reason: string | null } | null;
  resolved_directory?: { entry?: string };
};

export function isDirectoryDraft(value: unknown): value is DirectoryDraft {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<DirectoryDraft>;
  return (
    isDirectoryProposalKind(item.kind) &&
    typeof item.id === "string" &&
    isPromiseId(item.id) &&
    Number.isInteger(item.version) &&
    (item.version ?? 0) >= 1 &&
    submissionStates.some((state) => state === item.state) &&
    Boolean(item.payload && item.payload.type === item.kind && typeof item.payload.language === "string")
  );
}

export const directoryProposalFields = {
  official: ["name", "language", "name_translations"],
  institution: ["name", "language", "name_translations"],
  office_term: ["role", "language", "official_id", "institution_id", "starts_on", "ends_on"],
} as const;

export type DirectoryValues = {
  label: string;
  language: string;
  nameTranslations: DirectoryTranslations;
  official: string;
  institution: string;
  start: string;
  end: string;
};
export type DirectoryTextField = Exclude<keyof DirectoryValues, "nameTranslations">;
export type DirectoryIssue = DirectoryTextField | "name_translations" | `name_translations.${DirectoryNameLocale}`;

export function directoryValues(payload?: DirectoryProposalPayload): DirectoryValues {
  return {
    label: payload?.role ?? payload?.name ?? "",
    language: payload?.language ?? UNDETERMINED_LANGUAGE,
    nameTranslations: payload?.name_translations ?? {},
    official: payload?.official_id ?? "",
    institution: payload?.institution_id ?? "",
    start: payload?.starts_on ?? "",
    end: payload?.ends_on ?? "",
  };
}

export function buildDirectoryPayload(kind: DirectoryProposalKind, values: DirectoryValues) {
  const issues: DirectoryIssue[] = [];
  const label = values.label.trim();
  if (!label || [...label].length > 160) issues.push("label");
  if (!/^[a-z]{2,8}(?:-[a-z0-9]{1,8})*$/i.test(values.language) || values.language.length > 63) issues.push("language");
  const payload: DirectoryProposalPayload = { type: kind, language: values.language };
  if (kind === "office_term") {
    if (!isPromiseId(values.official)) issues.push("official");
    if (!isPromiseId(values.institution)) issues.push("institution");
    if (values.start && !isDay(values.start)) issues.push("start");
    if (values.end && (!isDay(values.end) || (values.start && values.end < values.start))) issues.push("end");
    Object.assign(payload, {
      role: label,
      official_id: values.official,
      institution_id: values.institution,
      starts_on: values.start || null,
      ends_on: values.end || null,
    });
  } else {
    payload.name = label;
    if (Object.keys(values.nameTranslations).length > 0) {
      const names: DirectoryTranslations = {};
      for (const locale of directoryNameLocales) {
        if (locale === directoryPrimaryLanguage(values.language)) continue;
        const name = values.nameTranslations[locale]?.trim();
        if (name && [...name].length > 160) issues.push(`name_translations.${locale}`);
        else if (name) names[locale] = name;
      }
      payload.name_translations = names;
    }
  }
  return issues.length ? { ok: false as const, issues } : { ok: true as const, payload };
}

const issueByField = {
  name: "label",
  role: "label",
  language: "language",
  name_translations: "name_translations",
  "name_translations.ar": "name_translations.ar",
  "name_translations.en": "name_translations.en",
  "name_translations.ku": "name_translations.ku",
  official_id: "official",
  institution_id: "institution",
  starts_on: "start",
  ends_on: "end",
} as const;
export function directoryFieldIssues(fields: string[]): DirectoryIssue[] {
  return [
    ...new Set(
      fields.flatMap((field) =>
        Object.hasOwn(issueByField, field) ? [issueByField[field as keyof typeof issueByField]] : [],
      ),
    ),
  ];
}
