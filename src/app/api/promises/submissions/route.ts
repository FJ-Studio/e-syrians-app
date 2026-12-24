import { LOCALES } from "@/lib/constants/misc";
import { isPromiseId } from "@/lib/promises/browse";
import { getPromiseSubmission, promisePrivateRequest } from "@/lib/promises/contribution-api";
import { isDraftDetail, isEditableDraft, UNDETERMINED_LANGUAGE, type DraftDetail } from "@/lib/promises/contributions";
import {
  directoryProposalFields,
  institutionalRoleFields,
  isDirectoryDraft,
  isDirectoryProposalKind,
  type DirectoryDraft,
  type DirectoryProposalKind,
} from "@/lib/promises/directory-contributions";
import {
  buildTimelinePayload,
  isTimelineIssue,
  isTimelineSubmission,
  type TimelineSubmission,
} from "@/lib/promises/timeline-contributions";
import type { Locale } from "@/lib/types/locale";
import { NextResponse } from "next/server";
import { auth } from "../../../../../auth";

const fields = ["original_title", "original_text", "statement_on", "deadline", "sources", "responsibles"];
const timelineFields = ["body", "original_language", "source"];
const MAX_BYTES = 512 * 1024;
const reply = (body: object, status: number) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const fail = (status: number, code?: string, errors?: string[]) =>
  reply({ success: false, code, fields: errors }, status);

export async function POST(request: Request) {
  const actor = (await auth())?.user;
  if (!actor?.accessToken) return fail(401);
  if (!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json")) return fail(415);
  const length = Number(request.headers.get("Content-Length"));
  if (length > MAX_BYTES) return fail(413);

  let raw: unknown;
  try {
    const text = await request.text();
    if (new TextEncoder().encode(text).length > MAX_BYTES) return fail(413);
    raw = JSON.parse(text);
  } catch {
    return fail(400);
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return fail(400);
  const { action, id, version, payload, recaptcha_token, kind = "promise" } = raw as Record<string, unknown>;
  if (action !== "save" && action !== "submit") return fail(400);
  if (kind !== "promise" && kind !== "timeline_update" && !isDirectoryProposalKind(kind)) return fail(400);
  if (typeof recaptcha_token !== "string" || !recaptcha_token || recaptcha_token.length > 4096) {
    return fail(400, "recaptcha_token_required");
  }
  const existing = id !== undefined;
  if (
    existing &&
    (typeof id !== "string" ||
      !isPromiseId(id) ||
      typeof version !== "number" ||
      !Number.isInteger(version) ||
      version < 1 ||
      version > 4294967295)
  )
    return fail(400);
  if (!existing && (action === "submit" || kind === "timeline_update")) return fail(400);
  if (action === "save" && (!payload || typeof payload !== "object" || Array.isArray(payload))) return fail(400);

  const requestedLocale = request.headers.get("Accept-Language");
  const locale = LOCALES.includes(requestedLocale as Locale) ? (requestedLocale as Locale) : "ar";
  const path = existing
    ? `/promise-contributions/${id}`
    : kind === "promise"
      ? "/promise-submissions"
      : "/promise-directory-submissions";
  let languageMissing = !existing;
  let timeline: TimelineSubmission | undefined;
  if (typeof id === "string") {
    const entry = await getPromiseSubmission(id, actor.accessToken, locale);
    if (!entry.ok) return fail(entry.status);
    if (!matchesKind(entry.data, kind) || !entry.data.author || entry.data.author.id !== actor.uuid) return fail(404);
    if (entry.data.version !== version) return fail(409, "promise_revision_conflict");
    if (isTimelineSubmission(entry.data)) {
      timeline = entry.data;
      if (timeline.state !== "changes_requested" || (action === "submit" && timeline.submitted_at !== null))
        return fail(409, "promise_invalid_review_transition");
    } else if (!isEditableDraft(entry.data)) return fail(409, "promise_invalid_review_transition");
    languageMissing = isDraftDetail(entry.data) && !entry.data.payload.original_language;
  }
  const allowed: readonly string[] =
    kind === "promise" ? fields : kind === "timeline_update" ? timelineFields : directoryProposalFields[kind];
  let changes =
    action === "save"
      ? Object.fromEntries(Object.entries(payload as object).filter(([key]) => allowed.includes(key)))
      : {};
  if (
    kind === "official" &&
    changes.office_term &&
    typeof changes.office_term === "object" &&
    !Array.isArray(changes.office_term)
  ) {
    changes.office_term = Object.fromEntries(
      Object.entries(changes.office_term).filter(([key]) => institutionalRoleFields.some((field) => field === key)),
    );
  }
  if (action === "save" && timeline) {
    const built = buildTimelinePayload({ ...timeline.payload, ...changes }, { allowSourceRemoval: true });
    if (!built.ok) return fail(422, undefined, built.issues);
    changes = Object.fromEntries(Object.entries(built.payload).filter(([key]) => Object.hasOwn(changes, key)));
  }
  const result = await promisePrivateRequest<unknown>(
    action === "submit" ? `${path}/submit` : path,
    actor.accessToken,
    locale,
    action === "save" && existing ? "PATCH" : "POST",
    {
      ...changes,
      ...(action === "save" && kind === "promise" && languageMissing
        ? { original_language: UNDETERMINED_LANGUAGE }
        : {}),
      ...(action === "save" && isDirectoryProposalKind(kind) ? { type: kind } : {}),
      ...(existing ? { expected_version: version } : {}),
      recaptcha_token,
    },
  );
  if (!result.ok) {
    // Return known codes and field names, not arbitrary upstream text or private error details.
    const codes = [
      "you_are_not_verified",
      "recaptcha_token_required",
      "recaptcha_verification_failed",
      "promise_revision_conflict",
      "promise_invalid_review_transition",
    ];
    return fail(
      result.status,
      codes.find((code) => code === result.code),
      result.fields?.filter((field) => (timeline ? isTimelineIssue(field) : allowed.includes(field.split(".")[0]))),
    );
  }
  if (!matchesKind(result.data, kind)) return fail(502);
  const { id: savedId, state, version: savedVersion, submitted_at, updated_at } = result.data;
  if ((existing && savedId !== id) || (action === "submit" && state !== "pending_review")) return fail(502);
  return reply(
    { success: true, data: { id: savedId, state, version: savedVersion, submitted_at, updated_at } },
    result.status,
  );
}

function matchesKind(
  value: unknown,
  kind: "promise" | "timeline_update" | DirectoryProposalKind,
): value is DraftDetail | DirectoryDraft | TimelineSubmission {
  return kind === "promise"
    ? isDraftDetail(value)
    : kind === "timeline_update"
      ? isTimelineSubmission(value)
      : isDirectoryDraft(value) && value.kind === kind;
}
