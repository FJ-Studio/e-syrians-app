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
  office_term?: InstitutionalRolePayload | null;
};

export type InstitutionalRolePayload = {
  institution_id: string;
  role: string;
  language: string;
  starts_on?: string | null;
  ends_on?: string | null;
};
export const institutionalRoleFields = ["institution_id", "role", "language", "starts_on", "ends_on"] as const;

function isInstitutionalRole(value: unknown): value is InstitutionalRolePayload {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const role = value as Partial<InstitutionalRolePayload>;
  return (
    Object.keys(role).every((key) => institutionalRoleFields.some((field) => field === key)) &&
    typeof role.institution_id === "string" &&
    isPromiseId(role.institution_id) &&
    typeof role.role === "string" &&
    typeof role.language === "string" &&
    [role.starts_on, role.ends_on].every((day) => day == null || (typeof day === "string" && isDay(day)))
  );
}

export type DirectoryDraft = Submission & {
  kind: DirectoryProposalKind;
  payload: DirectoryProposalPayload;
  review: { outcome: string; reason: string | null } | null;
  resolved_directory?: { entry?: string; office_term?: string };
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
    Boolean(
      item.payload &&
      !Array.isArray(item.payload) &&
      item.payload.type === item.kind &&
      typeof item.payload.language === "string",
    ) &&
    (item.kind === "official"
      ? item.payload?.office_term == null || isInstitutionalRole(item.payload.office_term)
      : item.payload?.office_term === undefined) &&
    // Laravel serializes an empty translation map as []; a non-empty list is not a map.
    (item.payload?.name_translations === undefined ||
      (Array.isArray(item.payload.name_translations)
        ? item.payload.name_translations.length === 0
        : item.payload.name_translations !== null &&
          typeof item.payload.name_translations === "object" &&
          Object.entries(item.payload.name_translations).every(
            ([language, name]) => directoryNameLocales.some((known) => known === language) && typeof name === "string",
          )))
  );
}

export const directoryProposalFields = {
  official: ["name", "language", "name_translations", "office_term"],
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
  officeTerm: {
    enabled: boolean;
    label: string;
    language: string;
    institution: string;
    start: string;
    end: string;
  };
};
export type DirectoryTextField = Exclude<keyof DirectoryValues, "nameTranslations" | "officeTerm">;
export type RoleTextField = Exclude<keyof DirectoryValues["officeTerm"], "enabled">;
export type DirectoryIssue =
  | DirectoryTextField
  | "name_translations"
  | `name_translations.${DirectoryNameLocale}`
  | "officeTerm"
  | `officeTerm.${RoleTextField}`;

export function directoryValues(
  payload?: DirectoryProposalPayload,
  defaultLanguage = UNDETERMINED_LANGUAGE,
): DirectoryValues {
  return {
    label: payload?.role ?? payload?.name ?? "",
    language: payload?.language ?? defaultLanguage,
    nameTranslations: Array.isArray(payload?.name_translations) ? {} : (payload?.name_translations ?? {}),
    official: payload?.official_id ?? "",
    institution: payload?.institution_id ?? "",
    start: payload?.starts_on ?? "",
    end: payload?.ends_on ?? "",
    officeTerm: {
      enabled: payload?.office_term != null,
      label: payload?.office_term?.role ?? "",
      language: payload?.office_term?.language ?? defaultLanguage,
      institution: payload?.office_term?.institution_id ?? "",
      start: payload?.office_term?.starts_on ?? "",
      end: payload?.office_term?.ends_on ?? "",
    },
  };
}

const plainLabel = (value: string) =>
  value.length > 0 && [...value].length <= 160 && !/<(?:\/?[a-z]|[!?])[^>]*>/i.test(value);
const languageTag = (value: string) => /^[a-z]{2,8}(?:-[a-z0-9]{1,8})*$/i.test(value) && value.length <= 63;

export function buildDirectoryPayload(kind: DirectoryProposalKind, values: DirectoryValues) {
  const issues: DirectoryIssue[] = [];
  const label = values.label.trim();
  const language = values.language.trim();
  if (!plainLabel(label)) issues.push("label");
  if (!languageTag(language)) issues.push("language");
  const payload: DirectoryProposalPayload = { type: kind, language };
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
    // Include an empty map so editing can remove earlier translation suggestions.
    const names: DirectoryTranslations = {};
    for (const locale of directoryNameLocales) {
      if (locale === directoryPrimaryLanguage(language)) continue;
      const name = values.nameTranslations[locale]?.trim();
      if (name && !plainLabel(name)) issues.push(`name_translations.${locale}`);
      else if (name) names[locale] = name;
    }
    payload.name_translations = names;
    if (kind === "official") {
      // Explicit null removes the proposed role from an existing draft, not a published role.
      payload.office_term = null;
      if (values.officeTerm.enabled) {
        const role = values.officeTerm;
        if (!plainLabel(role.label.trim())) issues.push("officeTerm.label");
        if (!languageTag(role.language.trim())) issues.push("officeTerm.language");
        if (!isPromiseId(role.institution)) issues.push("officeTerm.institution");
        if (role.start && !isDay(role.start)) issues.push("officeTerm.start");
        if (role.end && (!isDay(role.end) || (role.start && role.end < role.start))) issues.push("officeTerm.end");
        payload.office_term = {
          role: role.label.trim(),
          language: role.language.trim(),
          institution_id: role.institution,
          starts_on: role.start || null,
          ends_on: role.end || null,
        };
      }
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
  office_term: "officeTerm",
  "office_term.role": "officeTerm.label",
  "office_term.language": "officeTerm.language",
  "office_term.institution_id": "officeTerm.institution",
  "office_term.starts_on": "officeTerm.start",
  "office_term.ends_on": "officeTerm.end",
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
