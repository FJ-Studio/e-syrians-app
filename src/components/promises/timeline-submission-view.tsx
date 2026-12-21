import { Link } from "@/i18n/routing";
import { isPromiseId } from "@/lib/promises/browse";
import { contributionListHref } from "@/lib/promises/submission-kinds";
import type { TimelineSubmission } from "@/lib/promises/timeline-contributions";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { panel, quietButton, Sources } from "./presentation";
import { ReviewFeedback, SubmissionStatus } from "./submission-view";

export function TimelineSubmissionView({
  submission,
  editor,
  gate,
}: {
  submission: TimelineSubmission;
  editor?: ReactNode;
  gate?: ReactNode;
}) {
  const t = useTranslations("promise_tracker.timeline_submission");
  const record = useTranslations("promise_tracker.record");
  const { payload } = submission;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-foreground text-2xl font-bold sm:text-3xl">{t("privateTitle")}</h1>
        <Link href={contributionListHref("timeline_update")} prefetch={false} className={quietButton}>
          {record("mySubmissions")}
        </Link>
      </header>
      {gate}
      {editor ? (
        <section className={`${panel} space-y-4`}>{editor}</section>
      ) : (
        <section className={`${panel} space-y-4`}>
          <div className="flex flex-wrap items-center gap-3">
            <SubmissionStatus state={submission.state} />
            {submission.state === "pending_review" && <p className="text-default-700 text-sm">{t("sent")}</p>}
          </div>
          <p lang={payload.original_language} dir="auto" className="break-words whitespace-pre-wrap">
            {payload.body}
          </p>
          {payload.source && <Sources items={[payload.source]} />}
          <ReviewFeedback submission={submission} />
          {submission.promise_id && isPromiseId(submission.promise_id) && (
            <Link href={`/promises/${submission.promise_id}#updates`} prefetch={false} className={quietButton}>
              {t("openTimeline")}
            </Link>
          )}
        </section>
      )}
    </div>
  );
}
