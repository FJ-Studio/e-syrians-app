import { generateToken } from "@/lib/recaptcha";
import type { Locale } from "@/lib/types/locale";
import { isPromiseId } from "./browse";
import {
  type DraftIssue,
  type DraftPayload,
  type Submission,
  isEditableDraft,
  submissionStates,
} from "./contributions";
import type { DirectoryProposalKind, DirectoryProposalPayload } from "./directory-contributions";
import type { TimelinePayload } from "./timeline-contributions";

export type DraftReceipt = Pick<Submission, "id" | "state" | "version" | "submitted_at" | "updated_at">;
type WriteResult =
  | { ok: true; receipt: DraftReceipt }
  | { ok: false; status: number; code?: string; fields?: string[] };

// Save and submit are separate, versioned writes with independent CAPTCHA tokens.
// Preserve a successful save even if submission fails, so retry never creates a second person.
export async function saveDirectoryProposal(
  locale: Locale,
  command: { kind: DirectoryProposalKind; draft?: DraftReceipt; payload?: DirectoryProposalPayload; submit: boolean },
): Promise<WriteResult & { saved?: DraftReceipt }> {
  if (command.draft && !isEditableDraft(command.draft))
    return { ok: false, status: 409, code: "promise_invalid_review_transition" };
  let current = command.draft;
  let saved: DraftReceipt | undefined;
  if (command.payload) {
    const result = await writePromiseDraft(locale, {
      action: "save",
      kind: command.kind,
      draft: current,
      payload: command.payload,
    });
    if (!result.ok) return result;
    current = saved = result.receipt;
  }
  if (!current) return { ok: false, status: 400 };
  if (!command.submit) return { ok: true, receipt: current, saved };
  if (!isEditableDraft(current) || (current.state === "changes_requested" && current.submitted_at))
    return { ok: false, status: 409, code: "directory_revision_unchanged", saved };
  return { ...(await writePromiseDraft(locale, { action: "submit", kind: command.kind, draft: current })), saved };
}

export async function writePromiseDraft(
  locale: Locale,
  command:
    | {
        action: "save";
        draft?: DraftReceipt;
        payload: DraftPayload | DirectoryProposalPayload;
        kind?: DirectoryProposalKind;
      }
    | { action: "save"; draft: DraftReceipt; kind: "timeline_update"; payload: Partial<TimelinePayload> }
    | { action: "submit"; draft: DraftReceipt; kind?: DirectoryProposalKind | "timeline_update" },
): Promise<WriteResult> {
  let recaptcha_token: string;
  try {
    recaptcha_token = await generateToken(command.action === "submit" ? "promise_draft_submit" : "promise_draft_save");
  } catch {
    return { ok: false, status: 400, code: "recaptcha_token_required" };
  }
  try {
    const { draft, action } = command;
    const response = await fetch("/api/promises/submissions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept-Language": locale },
      body: JSON.stringify({
        action,
        ...(command.kind ? { kind: command.kind } : {}),
        ...(draft ? { id: draft.id, version: draft.version } : {}),
        ...(action === "save" ? { payload: command.payload } : {}),
        recaptcha_token,
      }),
    });
    const result = await response.json();
    if (!response.ok) return { ok: false, status: response.status, code: result.code, fields: result.fields };
    const receipt = result?.data as DraftReceipt | undefined;
    if (
      result?.success !== true ||
      !receipt ||
      !isPromiseId(receipt.id) ||
      !Number.isInteger(receipt.version) ||
      !submissionStates.some((state) => state === receipt.state)
    )
      return { ok: false, status: 502 };
    return { ok: true, receipt };
  } catch {
    return { ok: false, status: 503 };
  }
}

export async function resubmitTimelineUpdate(
  locale: Locale,
  draft: DraftReceipt,
  changes: Partial<TimelinePayload>,
): Promise<WriteResult | (Extract<WriteResult, { ok: false }> & { saved?: DraftReceipt })> {
  let saved: DraftReceipt | undefined;
  if (Object.keys(changes).length > 0) {
    const result = await writePromiseDraft(locale, {
      action: "save",
      kind: "timeline_update",
      draft,
      payload: changes,
    });
    if (!result.ok) return result;
    saved = result.receipt;
    if (saved.state === "pending_review") return result;
  }
  const current = saved ?? draft;
  if (current.submitted_at !== null) return { ok: false as const, status: 409, code: "timeline_revision_unchanged" };
  const submitted = await writePromiseDraft(locale, { action: "submit", kind: "timeline_update", draft: current });
  return submitted.ok ? submitted : { ...submitted, saved };
}

export function submissionFieldIssues(fields: string[]): DraftIssue[] {
  const names: Record<string, DraftIssue> = {
    original_title: "title",
    original_text: "text",
    statement_on: "statementOn",
    deadline: "deadline",
    sources: "source",
    responsibles: "responsibles",
  };
  return [
    ...new Set(
      fields.flatMap((field) => {
        const key = field.split(".")[0];
        return Object.hasOwn(names, key) ? [names[key]] : [];
      }),
    ),
  ];
}
