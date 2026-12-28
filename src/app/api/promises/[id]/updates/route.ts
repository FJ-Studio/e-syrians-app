import { LOCALES } from "@/lib/constants/misc";
import { isPromiseId } from "@/lib/promises/browse";
import { promisePrivateRequest } from "@/lib/promises/contribution-api";
import { buildTimelinePayload, isTimelineIssue, isTimelineSubmission } from "@/lib/promises/timeline-contributions";
import type { Locale } from "@/lib/types/locale";
import { NextResponse } from "next/server";
import { auth } from "../../../../../../auth";

const maxBytes = 64 * 1024;
const knownCodes = ["you_are_not_verified", "recaptcha_token_required", "recaptcha_verification_failed"];
const reply = (body: object, status: number) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const fail = (status: number, code?: string, fields?: string[]) => reply({ success: false, code, fields }, status);

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const [{ id }, session] = await Promise.all([params, auth()]);
  const actor = session?.user;
  if (!actor?.accessToken) return fail(401);
  if (!isPromiseId(id)) return fail(404);
  if (request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== "application/json") return fail(415);
  if (Number(request.headers.get("Content-Length")) > maxBytes) return fail(413);

  let raw: unknown;
  try {
    const text = await request.text();
    if (new TextEncoder().encode(text).length > maxBytes) return fail(413);
    raw = JSON.parse(text);
  } catch {
    return fail(400);
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return fail(400);
  const { recaptcha_token, payload } = raw as Record<string, unknown>;
  if (typeof recaptcha_token !== "string" || !recaptcha_token.trim() || recaptcha_token.length > 4096)
    return fail(400, "recaptcha_token_required");
  const built = buildTimelinePayload(payload);
  if (!built.ok) return fail(422, undefined, built.issues);

  const requestedLocale = request.headers.get("Accept-Language");
  const locale = LOCALES.includes(requestedLocale as Locale) ? (requestedLocale as Locale) : "ar";
  const result = await promisePrivateRequest<unknown>(`/promises/${id}/updates`, actor.accessToken, locale, "POST", {
    ...built.payload,
    recaptcha_token,
  });
  if (!result.ok)
    return fail(
      result.status,
      knownCodes.find((code) => code === result.code),
      result.fields?.filter(isTimelineIssue),
    );
  if (
    result.status !== 201 ||
    !isTimelineSubmission(result.data) ||
    result.data.state !== "pending_review" ||
    result.data.promise_id !== id.toLowerCase() ||
    !actor.uuid ||
    result.data.author?.id !== actor.uuid
  )
    return fail(502);

  return reply({ success: true, data: { id: result.data.id, state: result.data.state } }, 201);
}
