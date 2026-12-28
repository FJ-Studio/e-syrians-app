import { RetryNotice } from "@/components/promises/presentation";
import {
  ContributionGate,
  RecordPromiseLink,
  SubmissionKinds,
  SubmissionList,
} from "@/components/promises/submission-view";
import { pageNumber, type SearchParams } from "@/lib/promises/browse";
import { getMyPromiseSubmissions } from "@/lib/promises/contribution-api";
import { parseContributionKind } from "@/lib/promises/submission-kinds";
import type { Locale } from "@/lib/types/locale";
import { getTranslations } from "next-intl/server";
import { auth } from "../../../../../auth";

export async function generateMetadata() {
  const t = await getTranslations("promise_tracker.record");
  return { title: t("mySubmissions"), robots: { index: false, follow: false } };
}

export default async function MyPromiseSubmissions({
  params,
  searchParams,
}: {
  params: Promise<{ locale: Locale }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ locale }, raw, session, t] = await Promise.all([
    params,
    searchParams,
    auth(),
    getTranslations("promise_tracker.record"),
  ]);
  const token = session?.user?.accessToken;
  const kind = parseContributionKind(raw.kind);
  const result = token ? await getMyPromiseSubmissions(token, locale, pageNumber(raw.page), kind) : null;
  return (
    <div className="space-y-5">
      <header className="flex flex-col items-start justify-between gap-3 sm:flex-row">
        <h1 className="text-default-700 text-2xl font-bold sm:text-3xl">{t("mySubmissions")}</h1>
        <RecordPromiseLink />
      </header>
      <div className="max-w-4xl space-y-5">
        {!result || (!result.ok && result.status === 401) ? (
          <ContributionGate
            access="guest"
            variant={kind === "promise" ? "promise" : kind === "timeline_update" ? "update" : "directory"}
          />
        ) : result.ok ? (
          <>
            <SubmissionKinds selected={kind} />
            <SubmissionList page={result.data} kind={kind} />
          </>
        ) : (
          <RetryNotice />
        )}
      </div>
    </div>
  );
}
