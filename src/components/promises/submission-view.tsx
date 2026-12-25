import { Link } from "@/i18n/routing";
import type { Page } from "@/lib/promises/api";
import { formatStamp, safeSourceUrl } from "@/lib/promises/browse";
import {
  MY_PROMISE_SUBMISSIONS,
  promiseSubmissionHref,
  RECORD_PROMISE,
  type DraftDetail,
  type Submission,
} from "@/lib/promises/contributions";
import { contributionKinds, contributionListHref, type ContributionKind } from "@/lib/promises/submission-kinds";
import { useLocale, useTranslations } from "next-intl";
import { Pager, panel, primaryButton, quietButton, RetryNotice } from "./presentation";

export function ContributionGate({
  access,
  variant = "promise",
}: {
  access: "guest" | "unavailable" | "unverified";
  variant?: "promise" | "directory" | "update";
}) {
  const t = useTranslations("promise_tracker.record");
  const d = useTranslations("promise_tracker.directory_proposals");
  const update = useTranslations("promise_tracker.timeline_submission");
  if (access === "unavailable") return <RetryNotice />;
  return (
    <section className={`${panel} space-y-3`}>
      <h2 className="text-foreground font-semibold">
        {access === "unverified"
          ? t("verificationRequired")
          : variant === "directory"
            ? d("signInRequired")
            : variant === "update"
              ? update("signInRequired")
              : t("signInRequired")}
      </h2>
      <p className="text-default-600">{t(access === "guest" ? "guestHelp" : "verificationHelp")}</p>
      <Link href={access === "guest" ? "/auth/sign-in" : "/account/verifications"} className={primaryButton}>
        {t(access === "guest" ? "signIn" : "viewVerification")}
      </Link>
    </section>
  );
}

export function RecordHeading({ edit = false }: { edit?: boolean }) {
  const t = useTranslations("promise_tracker.record");
  const browse = useTranslations("promise_tracker");
  return (
    <header className="space-y-3">
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row">
        <div className="max-w-2xl space-y-2">
          <h1 className="text-default-700 text-2xl font-bold sm:text-3xl">{t(edit ? "privateSubmission" : "title")}</h1>
          <p className="text-foreground">{t("intro")}</p>
        </div>
        <Link href={MY_PROMISE_SUBMISSIONS} prefetch={false} className={quietButton}>
          {t("mySubmissions")}
        </Link>
      </div>
      <Link href="/promises" prefetch={false} className="text-primary inline-flex text-sm font-medium hover:underline">
        {browse("backToPromises")}
      </Link>
    </header>
  );
}

export function SubmissionStatus({ state }: { state: Submission["state"] }) {
  const t = useTranslations("promise_tracker.record.states");
  return <span className="bg-primary/10 text-primary rounded-full px-2.5 py-1 text-sm font-medium">{t(state)}</span>;
}

export function SubmissionKinds({ selected }: { selected: ContributionKind }) {
  const t = useTranslations("promise_tracker.directory_proposals");
  return (
    <nav aria-label={t("filter")} className="flex flex-wrap gap-2">
      {contributionKinds.map((kind) => (
        <Link
          key={kind}
          href={contributionListHref(kind)}
          prefetch={false}
          aria-current={kind === selected ? "page" : undefined}
          className={kind === selected ? primaryButton : quietButton}
        >
          {t(`kinds.${kind}`)}
        </Link>
      ))}
    </nav>
  );
}

export function SubmissionList({
  page,
  kind = "promise",
}: {
  page: Page<Submission, "contributions">;
  kind?: ContributionKind;
}) {
  const t = useTranslations("promise_tracker.record");
  const d = useTranslations("promise_tracker.directory_proposals");
  const locale = useLocale();
  return (
    <section className={`${panel} space-y-4`}>
      {page.contributions.length ? (
        <ul className="divide-default-200 divide-y">
          {page.contributions.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="space-y-1">
                <Link
                  href={promiseSubmissionHref(item.id)}
                  prefetch={false}
                  className="text-primary font-semibold hover:underline"
                >
                  {t(item.state === "draft" ? "openDraft" : "openSubmission")} <bdi>#{item.id.slice(-8)}</bdi>
                </Link>
                {item.updated_at && (
                  <p className="text-default-600 text-sm">
                    <time dateTime={item.updated_at}>{formatStamp(item.updated_at, locale)}</time>
                  </p>
                )}
              </div>
              <SubmissionStatus state={item.state} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-default-600">
          {kind !== "promise" && !page.total ? d("noSubmissions") : t(page.total ? "emptyPage" : "noSubmissions")}
        </p>
      )}
      <Pager current={page.current_page} last={page.last_page} href={(page) => contributionListHref(kind, page)} />
    </section>
  );
}

export function PrivateSubmissionSummary({ submission }: { submission: DraftDetail }) {
  const t = useTranslations("promise_tracker.record");
  const { payload } = submission;
  return (
    <section className={`${panel} space-y-4`}>
      <div className="flex flex-wrap items-center gap-3">
        <SubmissionStatus state={submission.state} />
        {submission.state === "pending_review" && <p className="text-default-600">{t("submitted")}</p>}
      </div>
      {payload.original_title && (
        <h2 className="text-foreground text-xl font-semibold" lang={payload.original_language} dir="auto">
          {payload.original_title}
        </h2>
      )}
      {payload.original_text && (
        <p lang={payload.original_language} dir="auto" className="break-words whitespace-pre-wrap">
          {payload.original_text}
        </p>
      )}
      {payload.sources?.length ? (
        <ul className="space-y-2">
          {payload.sources.map((source, i) => {
            const url = safeSourceUrl(source.url);
            return (
              <li key={i}>
                {url ? (
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary underline underline-offset-2"
                  >
                    <bdi lang={source.source_language}>{source.publisher}</bdi>
                  </a>
                ) : (
                  <bdi lang={source.source_language}>{source.publisher}</bdi>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
      {submission.state === "approved" && submission.promise_id && (
        <Link href={`/promises/${submission.promise_id}`} prefetch={false} className={quietButton}>
          {t("viewPublished")}
        </Link>
      )}
      <ReviewFeedback submission={submission} />
    </section>
  );
}

export function ReviewFeedback({ submission }: { submission: Pick<DraftDetail, "state" | "review"> }) {
  const t = useTranslations("promise_tracker.record");
  if (!submission.review?.reason || !["changes_requested", "rejected"].includes(submission.state)) return null;
  return (
    <div className="border-default-300 bg-default-50 rounded-medium space-y-1 border p-3">
      <h2 className="text-foreground font-semibold">{t("feedback")}</h2>
      <p className="text-default-700 break-words whitespace-pre-wrap" dir="auto">
        {submission.review.reason}
      </p>
    </div>
  );
}

export function RecordPromiseLink() {
  const t = useTranslations("promise_tracker.record");
  return (
    <Link href={RECORD_PROMISE} prefetch={false} className={primaryButton}>
      {t("title")}
    </Link>
  );
}
