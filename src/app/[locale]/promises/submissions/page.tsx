import { RetryNotice } from "@/components/promises/presentation";
import { ContributionGate, RecordPromiseLink, SubmissionList } from "@/components/promises/submission-view";
import { pageNumber, type SearchParams } from "@/lib/promises/browse";
import { getMyPromiseSubmissions } from "@/lib/promises/contribution-api";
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
  const result = token ? await getMyPromiseSubmissions(token, locale, pageNumber(raw.page)) : null;
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-foreground text-2xl font-bold sm:text-3xl">{t("mySubmissions")}</h1>
        <RecordPromiseLink />
      </header>
      {!result || (!result.ok && result.status === 401) ? (
        <ContributionGate access="guest" />
      ) : result.ok ? (
        <SubmissionList page={result.data} />
      ) : (
        <RetryNotice />
      )}
    </div>
  );
}
