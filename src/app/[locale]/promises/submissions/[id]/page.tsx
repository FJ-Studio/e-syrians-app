import { DirectoryProposalForm } from "@/components/promises/directory-proposal-form";
import { DirectoryProposalHeading, DirectorySubmissionSummary } from "@/components/promises/directory-submission-view";
import { RetryNotice } from "@/components/promises/presentation";
import { PromiseRecordForm } from "@/components/promises/record-form";
import { ContributionGate, PrivateSubmissionSummary, RecordHeading } from "@/components/promises/submission-view";
import { TimelineSubmissionView } from "@/components/promises/timeline-submission-view";
import { TimelineUpdateForm } from "@/components/promises/timeline-update-form";
import { getPromiseDirectoryProfile } from "@/lib/promises/api";
import { isPromiseId } from "@/lib/promises/browse";
import {
  getContributionAccess,
  getDirectoryProposalParty,
  getPromiseSubmission,
} from "@/lib/promises/contribution-api";
import { isDraftDetail, isEditableDraft } from "@/lib/promises/contributions";
import type { DirectoryKind } from "@/lib/promises/directory";
import { isDirectoryDraft, type DirectoryDraft } from "@/lib/promises/directory-contributions";
import { isTimelineSubmission } from "@/lib/promises/timeline-contributions";
import type { Locale } from "@/lib/types/locale";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { auth } from "../../../../../../auth";

export async function generateMetadata() {
  const t = await getTranslations("promise_tracker.record");
  return { title: t("mySubmissions"), robots: { index: false, follow: false } };
}

export default async function PromiseSubmissionPage({ params }: { params: Promise<{ locale: Locale; id: string }> }) {
  const [{ locale, id }, session] = await Promise.all([params, auth()]);
  if (!isPromiseId(id)) notFound();
  const actor = session?.user;
  const result = actor?.accessToken ? await getPromiseSubmission(id, actor.accessToken, locale) : null;
  if (
    result &&
    ((!result.ok && result.status === 404) ||
      (result.ok &&
        ((!isDraftDetail(result.data) && !isDirectoryDraft(result.data) && !isTimelineSubmission(result.data)) ||
          !result.data.author ||
          result.data.author.id !== actor?.uuid)))
  )
    notFound();

  if (result?.ok && isDirectoryDraft(result.data)) return directoryContent(result.data);
  if (result?.ok && isTimelineSubmission(result.data)) {
    const update = result.data;
    const access =
      update.state === "changes_requested" && actor?.accessToken
        ? await getContributionAccess(actor.accessToken, locale)
        : null;
    return (
      <TimelineSubmissionView
        submission={update}
        editor={
          access === "allowed" ? (
            <TimelineUpdateForm key={`${update.id}:${update.version}`} initial={update} locale={locale} />
          ) : undefined
        }
        gate={access && access !== "allowed" ? <ContributionGate access={access} variant="update" /> : undefined}
      />
    );
  }

  return (
    <div className="space-y-5">
      <RecordHeading edit />
      <div className="max-w-4xl">{await content()}</div>
    </div>
  );

  async function content() {
    if (!result || (!result.ok && result.status === 401)) return <ContributionGate access="guest" />;
    if (!result.ok) return <RetryNotice />;
    const draft = result.data;
    if (!isDraftDetail(draft)) notFound();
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

  async function directoryContent(draft: DirectoryDraft) {
    const [official, institution] =
      draft.kind === "office_term" || (draft.kind === "official" && draft.payload.office_term)
        ? await Promise.all([
            getDirectoryProposalParty(
              "officials",
              draft.kind === "office_term" ? draft.payload.official_id : undefined,
              locale,
            ),
            getDirectoryProposalParty(
              "institutions",
              draft.kind === "office_term" ? draft.payload.institution_id : draft.payload.office_term?.institution_id,
              locale,
            ),
          ])
        : [];
    const access =
      isEditableDraft(draft) && actor?.accessToken ? await getContributionAccess(actor.accessToken, locale) : null;
    return (
      <div className="space-y-5">
        <DirectoryProposalHeading kind={draft.kind} edit official={official} institution={institution} />
        <div className="max-w-3xl">
          {access === "allowed" ? (
            <DirectoryProposalForm
              key={`${draft.id}:${draft.version}`}
              locale={locale}
              kind={draft.kind}
              initial={draft}
              official={official}
              institution={institution}
            />
          ) : (
            <>
              {access && <ContributionGate access={access} variant="directory" />}
              <DirectorySubmissionSummary submission={draft} official={official} institution={institution} />
            </>
          )}
        </div>
      </div>
    );
  }
}
