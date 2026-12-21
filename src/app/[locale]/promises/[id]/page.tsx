import { PromiseDetailView } from "@/components/promises/detail";
import { RetryNotice } from "@/components/promises/presentation";
import { ContributionGate } from "@/components/promises/submission-view";
import { TimelineUpdateForm } from "@/components/promises/timeline-update-form";
import { getPromiseDetail, getPromiseHistory, getPromiseUpdates } from "@/lib/promises/api";
import {
  browseLink,
  browseQuery,
  isPromiseId,
  pageNumber,
  parseBrowse,
  PROMISES_PATH,
  type SearchParams,
} from "@/lib/promises/browse";
import { getContributionAccess } from "@/lib/promises/contribution-api";
import type { Locale } from "@/lib/types/locale";
import { notFound } from "next/navigation";
import { auth } from "../../../../../auth";

type Props = { params: Promise<{ locale: Locale; id: string }>; searchParams: Promise<SearchParams> };

export default async function PromiseDetailPage({ params, searchParams }: Props) {
  const [{ locale, id }, raw] = await Promise.all([params, searchParams]);
  if (!isPromiseId(id)) notFound();
  const detail = await getPromiseDetail(id, locale);
  if (detail.kind === "missing") notFound();
  if (detail.kind !== "ok") return <RetryNotice />;

  const updatesPage = pageNumber(raw.updatesPage);
  const historyPage = pageNumber(raw.historyPage);
  const [updates, history, updateForm] = await Promise.all([
    getPromiseUpdates(id, locale, updatesPage),
    getPromiseHistory(id, locale, historyPage),
    raw.addUpdate === "1" ? contributionForm() : null,
  ]);
  if (updates.kind === "missing" || history.kind === "missing") notFound();
  const contextual =
    typeof raw.back === "string" && raw.back.length <= 2500
      ? parseBrowse(Object.fromEntries(new URLSearchParams(raw.back)))
      : null;
  return (
    <PromiseDetailView
      detail={detail.data}
      backHref={contextual ? browseLink(contextual) : PROMISES_PATH}
      backQuery={contextual ? browseQuery(contextual).toString() : ""}
      updates={updates}
      history={history}
      updatesPage={updatesPage}
      historyPage={historyPage}
      updateForm={updateForm}
    />
  );

  async function contributionForm() {
    const token = (await auth())?.user?.accessToken;
    const access = token ? await getContributionAccess(token, locale) : "guest";
    return access === "allowed" ? (
      <TimelineUpdateForm promiseId={id} locale={locale} />
    ) : (
      <ContributionGate access={access} variant="update" />
    );
  }
}
