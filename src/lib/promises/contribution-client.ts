import { generateToken } from "@/lib/recaptcha";
import type { Locale } from "@/lib/types/locale";
import { isPromiseId } from "./browse";
import { type DraftIssue, type DraftPayload, type Submission, submissionStates } from "./contributions";
import type { DirectoryProposalKind, DirectoryProposalPayload } from "./directory-contributions";

export type DraftReceipt = Pick<Submission, "id" | "state" | "version" | "submitted_at" | "updated_at">;
type WriteResult =
  | { ok: true; receipt: DraftReceipt }
  | { ok: false; status: number; code?: string; fields?: string[] };

export async function writePromiseDraft(
  locale: Locale,
  command:
    | {
        action: "save";
        draft?: DraftReceipt;
        payload: DraftPayload | DirectoryProposalPayload;
        kind?: DirectoryProposalKind;
      }
    | { action: "submit"; draft: DraftReceipt; kind?: DirectoryProposalKind },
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
