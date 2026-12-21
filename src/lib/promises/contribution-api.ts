import { isCommunityVerified, type CommunityVerificationStatus } from "@/lib/community-verification";
import type { Locale } from "@/lib/types/locale";
import { getPromiseDirectoryProfile, type Page } from "./api";
import { isPromiseId } from "./browse";
import type { DraftDetail, Submission } from "./contributions";
import type { DirectoryKind } from "./directory";
import type { DirectoryDraft } from "./directory-contributions";
import type { ContributionKind } from "./submission-kinds";
import type { TimelineSubmission } from "./timeline-contributions";

type Failure = { status: number; code?: string; fields?: string[] };
export type PrivateResult<T> = { ok: true; status: number; data: T } | ({ ok: false } & Failure);

export async function promisePrivateRequest<T>(
  path: string,
  token: string,
  locale: Locale,
  method: "GET" | "POST" | "PATCH" = "GET",
  body?: unknown,
): Promise<PrivateResult<T>> {
  const root = process.env.API_URL?.replace(/\/+$/, "");
  if (!root) return { ok: false, status: 503 };
  try {
    const response = await fetch(root + path, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        "Accept-Language": locale,
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    const result = (await response.json().catch(() => null)) as {
      success?: boolean;
      data?: T;
      messages?: string[] | Record<string, unknown>;
    } | null;
    if (response.ok && result?.success === true && result.data != null) {
      return { ok: true, status: response.status, data: result.data };
    }
    const data = result?.data as { code?: unknown } | null | undefined;
    return {
      ok: false,
      status: response.ok ? 502 : response.status,
      code:
        response.status === 409 && typeof data?.code === "string"
          ? data.code
          : Array.isArray(result?.messages) && typeof result.messages[0] === "string"
            ? result.messages[0]
            : undefined,
      fields:
        response.status === 422 && result?.messages && !Array.isArray(result.messages)
          ? Object.keys(result.messages)
          : undefined,
    };
  } catch {
    return { ok: false, status: 503 };
  }
}

export const getMyPromiseSubmissions = (
  token: string,
  locale: Locale,
  page: number,
  kind: ContributionKind = "promise",
) =>
  promisePrivateRequest<Page<Submission, "contributions">>(
    `/users/promise-contributions?kind=${kind}&page=${page}&per_page=12`,
    token,
    locale,
  );

export const getPromiseSubmission = (id: string, token: string, locale: Locale) =>
  promisePrivateRequest<DraftDetail | DirectoryDraft | TimelineSubmission>(
    `/promise-contributions/${id}`,
    token,
    locale,
  );

export async function getDirectoryProposalParty(kind: DirectoryKind, id: unknown, locale: Locale) {
  if (typeof id !== "string" || !isPromiseId(id)) return undefined;
  const profile = await getPromiseDirectoryProfile(kind, id, locale, 1);
  if (profile.kind !== "ok") return undefined;
  return { id, name: profile.data.name, language: profile.data.language };
}

type PromiseContributor = CommunityVerificationStatus & { roles?: string[] };
export async function getContributionAccess(token: string, locale: Locale) {
  const result = await promisePrivateRequest<PromiseContributor>("/users/me", token, locale);
  // JWT profile fields are not an authority for writes — use the API's fresh user record.
  if (!result.ok) return result.status === 401 ? "guest" : "unavailable";
  return isCommunityVerified(result.data) || result.data.roles?.includes("admin") ? "allowed" : "unverified";
}
