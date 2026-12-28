import { Link } from "@/i18n/routing";
import type { DirectoryEntry } from "@/lib/promises/api";
import { formatCivil, isPromiseId } from "@/lib/promises/browse";
import { directoryHref, directoryProfileHref } from "@/lib/promises/directory";
import {
  directoryNameLocales,
  type DirectoryDraft,
  type DirectoryProposalKind,
} from "@/lib/promises/directory-contributions";
import { contributionListHref } from "@/lib/promises/submission-kinds";
import { useLocale, useTranslations } from "next-intl";
import { panel, quietButton } from "./presentation";
import { ReviewFeedback, SubmissionStatus } from "./submission-view";

export function DirectoryProposalHeading({
  kind,
  edit = false,
  official,
  institution,
}: {
  kind: DirectoryProposalKind;
  edit?: boolean;
  official?: DirectoryEntry;
  institution?: DirectoryEntry;
}) {
  const t = useTranslations("promise_tracker");
  const back =
    kind === "office_term" && official
      ? directoryProfileHref("officials", official.id)
      : kind === "office_term" && institution
        ? directoryProfileHref("institutions", institution.id)
        : directoryHref({ kind: kind === "institution" ? "institutions" : "officials", q: "", page: 1 });
  return (
    <header className="space-y-3">
      <div className="flex flex-col items-start justify-between gap-3 sm:flex-row">
        <div className="max-w-xl space-y-2">
          <h1 className="text-default-700 text-2xl font-bold sm:text-3xl">
            {t(edit ? "directory_proposals.submission" : `directory_proposals.actions.${kind}`)}
          </h1>
          <p className="text-foreground">{t("directory_proposals.intro")}</p>
        </div>
        <Link href={contributionListHref(kind)} className={quietButton} prefetch={false}>
          {t("record.mySubmissions")}
        </Link>
      </div>
      <Link href={back} prefetch={false} className="text-primary inline-flex text-sm font-medium hover:underline">
        {t("directoryBack")}
      </Link>
    </header>
  );
}

export function DirectorySubmissionSummary({
  submission,
  official,
  institution,
}: {
  submission: DirectoryDraft;
  official?: DirectoryEntry;
  institution?: DirectoryEntry;
}) {
  const t = useTranslations("promise_tracker");
  const locale = useLocale();
  const { payload, kind } = submission;
  const proposedRole = kind === "official" ? payload.office_term : null;
  const entry = submission.resolved_directory?.entry;
  const resultHref =
    kind === "office_term"
      ? official && directoryProfileHref("officials", official.id)
      : entry && isPromiseId(entry)
        ? directoryProfileHref(kind === "official" ? "officials" : "institutions", entry)
        : null;
  return (
    <section className={`${panel} space-y-3`}>
      <div className="flex flex-wrap items-center gap-3">
        <SubmissionStatus state={submission.state} />
        {submission.state === "pending_review" && (
          <p className="text-default-600">{t("directory_proposals.submitted")}</p>
        )}
      </div>
      <h2 className="text-foreground text-xl font-semibold" lang={payload.language} dir="auto">
        {payload.name ?? payload.role}
      </h2>
      {kind !== "office_term" && payload.name_translations && (
        <dl className="text-default-700 space-y-2 text-sm">
          {directoryNameLocales
            .filter((language) => payload.name_translations?.[language])
            .map((language) => (
              <div key={language}>
                <dt className="font-medium">{t(`directory_proposals.translationLocales.${language}`)}</dt>
                <dd>
                  <bdi lang={language}>{payload.name_translations?.[language]}</bdi>
                </dd>
              </div>
            ))}
        </dl>
      )}
      {kind === "office_term" && (
        <dl className="text-default-700 space-y-2 text-sm">
          <dt className="font-medium">{t("official")}</dt>
          <dd>{official?.name ?? t("record.existingReference")}</dd>
          <dt className="font-medium">{t("institution")}</dt>
          <dd>{institution?.name ?? t("record.existingReference")}</dd>
          {payload.starts_on && (
            <>
              <dt className="font-medium">{t("directoryTermStart")}</dt>
              <dd>{formatCivil(payload.starts_on, locale)}</dd>
            </>
          )}
          {payload.ends_on && (
            <>
              <dt className="font-medium">{t("directoryTermEnd")}</dt>
              <dd>{formatCivil(payload.ends_on, locale)}</dd>
            </>
          )}
        </dl>
      )}
      {proposedRole && (
        <section
          className="border-default-200 space-y-3 border-t pt-4"
          aria-label={t("directory_proposals.optionalRole")}
        >
          <h3 className="text-foreground font-semibold">{t("directory_proposals.optionalRole")}</h3>
          <dl className="text-default-700 space-y-2 text-sm">
            <dt className="font-medium">{t("institution")}</dt>
            <dd>
              <bdi lang={institution?.language}>{institution?.name ?? t("record.existingReference")}</bdi>
            </dd>
            <dt className="font-medium">{t("directory_proposals.role")}</dt>
            <dd>
              <bdi lang={proposedRole.language}>{proposedRole.role}</bdi>
            </dd>
            {proposedRole.starts_on && (
              <>
                <dt className="font-medium">{t("directoryTermStart")}</dt>
                <dd>{formatCivil(proposedRole.starts_on, locale)}</dd>
              </>
            )}
            {proposedRole.ends_on && (
              <>
                <dt className="font-medium">{t("directoryTermEnd")}</dt>
                <dd>{formatCivil(proposedRole.ends_on, locale)}</dd>
              </>
            )}
          </dl>
        </section>
      )}
      {submission.state === "approved" && resultHref && (
        <Link href={resultHref} prefetch={false} className={quietButton}>
          {t("directory_proposals.viewEntry")}
        </Link>
      )}
      <ReviewFeedback submission={submission} />
    </section>
  );
}
