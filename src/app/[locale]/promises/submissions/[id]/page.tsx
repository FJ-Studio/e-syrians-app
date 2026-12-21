import { RetryNotice } from "@/components/promises/presentation";
import { PromiseRecordForm } from "@/components/promises/record-form";
import { ContributionGate, PrivateSubmissionSummary, RecordHeading } from "@/components/promises/submission-view";
import { getPromiseDirectoryProfile } from "@/lib/promises/api";
import { isPromiseId } from "@/lib/promises/browse";
import { getContributionAccess, getPromiseSubmission } from "@/lib/promises/contribution-api";
import { isDraftDetail, isEditableDraft } from "@/lib/promises/contributions";
import type { DirectoryKind } from "@/lib/promises/directory";
import type { Locale } from "@/lib/types/locale";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { auth } from "../../../../../../auth";

export async function generateMetadata() {
  const t = await getTranslations("promise_tracker.record");
  return { title: t("privateSubmission"), robots: { index: false, follow: false } };
}

export default async function PromiseSubmissionPage({ params }: { params: Promise<{ locale: Locale; id: string }> }) {
  const [{ locale, id }, session] = await Promise.all([params, auth()]);
  if (!isPromiseId(id)) notFound();
  const actor = session?.user;
  const result = actor?.accessToken ? await getPromiseSubmission(id, actor.accessToken, locale) : null;
  if (
    result &&
    ((!result.ok && result.status === 404) ||
      (result.ok && (!isDraftDetail(result.data) || !result.data.author || result.data.author.id !== actor?.uuid)))
  )
    notFound();

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <RecordHeading edit />
      {await content()}
    </div>
  );

  async function content() {
    if (!result || (!result.ok && result.status === 401)) return <ContributionGate access="guest" />;
    if (!result.ok) return <RetryNotice />;
    const draft = result.data;
    if (!isEditableDraft(draft) || !actor?.accessToken) return <PrivateSubmissionSummary submission={draft} />;
    const access = await getContributionAccess(actor.accessToken, locale);
    if (access !== "allowed")
      return (
        <>
          <ContributionGate access={access} />
          <PrivateSubmissionSummary submission={draft} />
        </>
      );

    const names = new Map<string, DirectoryKind>();
    for (const { official_id, institution_id } of draft.payload.responsibles ?? []) {
      if (official_id) names.set(official_id, "officials");
      if (institution_id) names.set(institution_id, "institutions");
    }
    const parties = await Promise.all(
      [...names].map(async ([id, kind]) => {
        if (!isPromiseId(id)) return null;
        const profile = await getPromiseDirectoryProfile(kind, id, locale, 1);
        return profile.kind === "ok" ? { id, name: profile.data.name, language: profile.data.language } : null;
      }),
    );
    return <PromiseRecordForm locale={locale} initial={draft} parties={parties.filter((party) => party !== null)} />;
  }
}
