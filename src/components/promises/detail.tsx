import { Link } from "@/i18n/routing";
import { dueDay } from "@/lib/promises/agenda";
import type { ApiResult, Deadline, History, Page, PromiseDetail, Update } from "@/lib/promises/api";
import { assessments, formatCivil, formatStamp } from "@/lib/promises/browse";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { CopyPromiseLink } from "./copy-link";
import {
  AssessmentBadge,
  DeadlineBadge,
  deadlineLabel,
  DeadlineToken,
  masthead,
  Pager,
  personName,
  PromiseIcon,
  PublicAttribution,
  quietButton,
  ResponsibleParties,
  RetryNotice,
  Sources,
  surface,
} from "./presentation";

export function PromiseDetailView({
  detail,
  backHref,
  backQuery,
  updates,
  history,
  updatesPage,
  historyPage,
  updateForm,
}: {
  detail: PromiseDetail;
  backHref: string;
  backQuery: string;
  updates: ApiResult<Page<Update, "updates">>;
  history: ApiResult<Page<History, "history">>;
  updatesPage: number;
  historyPage: number;
  updateForm?: ReactNode;
}) {
  const t = useTranslations("promise_tracker");
  const locale = useLocale();
  const titleLanguage = detail.original.language;
  const pastDeadline = detail.deadlines.original;
  const current = detail.deadlines.current;
  const calendarDay = dueDay(current);
  const calendarMonth =
    calendarDay?.slice(0, 7) ?? (current.type !== "year" ? current.period?.start_on.slice(0, 7) : undefined);
  const calendarHref = calendarMonth
    ? `/promises?${new URLSearchParams({ month: calendarMonth, ...(calendarDay ? { day: calendarDay } : {}) })}`
    : null;
  const differentDeadline =
    pastDeadline.type !== current.type ||
    pastDeadline.source_text !== current.source_text ||
    pastDeadline.period?.start_on !== current.period?.start_on ||
    pastDeadline.period?.end_on !== current.period?.end_on;
  const detailHref = (kind: "updates" | "history" | "add-update", page: number) => {
    const query = new URLSearchParams();
    if (backQuery) query.set("back", backQuery);
    const nextUpdates = kind === "updates" ? page : updatesPage;
    const nextHistory = kind === "history" ? page : historyPage;
    if (nextUpdates > 1) query.set("updatesPage", String(nextUpdates));
    if (nextHistory > 1) query.set("historyPage", String(nextHistory));
    if (kind === "add-update") query.set("addUpdate", "1");
    return `/promises/${detail.id}${query.size ? `?${query}` : ""}#${kind}`;
  };

  return (
    <div className="space-y-6">
      <Link
        href={backHref}
        prefetch={false}
        className="text-primary dark:text-primary-light inline-flex min-h-8 items-center gap-2 text-sm font-medium hover:underline"
      >
        <PromiseIcon name="back" className="rtl:rotate-180" />
        {t("backToPromises")}
      </Link>
      <header className={`${masthead} flex flex-wrap items-start justify-between gap-5`}>
        <div className="min-w-0 flex-[1_1_30rem] space-y-3">
          {differentLanguage(titleLanguage, locale) && (
            <p className="text-default-600 text-sm">{languageHeading(t("originalTitle"), titleLanguage, locale)}</p>
          )}
          <h1
            lang={titleLanguage}
            className="text-default-700 max-w-4xl text-start text-2xl leading-snug font-bold break-words sm:text-3xl"
          >
            <bdi dir="auto">{detail.original.title}</bdi>
          </h1>
          {detail.statement_on && (
            <p className="text-default-600 text-sm">
              <time dateTime={detail.statement_on}>
                {t("statedOn", { date: formatCivil(detail.statement_on, locale) })}
              </time>
            </p>
          )}
          <ResponsibleParties parties={detail.responsibilities} linked />
          {detail.classifications.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {detail.classifications.map((item) => (
                <li
                  key={item.id}
                  className="bg-background/70 text-default-700 rounded-full px-2.5 py-1 text-xs font-medium"
                >
                  <span className="font-medium">{t(item.kind)}: </span>
                  <bdi lang={item.label_language ?? undefined}>{item.label}</bdi>
                </li>
              ))}
            </ul>
          )}
        </div>
        <CopyPromiseLink />
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(17rem,1fr)] lg:grid-rows-[auto_1fr]">
        <div className={`${surface} min-w-0 lg:col-start-2 lg:row-start-1`}>
          <section
            aria-labelledby="promise-deadline-title"
            className="bg-primary/5 rounded-t-large space-y-4 p-4 sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="promise-deadline-title" className="text-default-700 text-sm font-semibold">
                {t("deadline")}
              </h2>
              <DeadlineBadge state={detail.deadline_state} />
            </div>
            <div className="flex items-start gap-3">
              <DeadlineToken deadline={current} prominent />
              <dl>
                <RecordedDeadline
                  label={differentDeadline ? t("currentDeadline") : t("deadline")}
                  deadline={current}
                  inList
                  visuallyHiddenLabel={!differentDeadline}
                />
              </dl>
            </div>
            <dl className="space-y-3">
              {differentDeadline && <RecordedDeadline label={t("originalDeadline")} deadline={pastDeadline} inList />}
            </dl>
            {calendarHref && (
              <Link href={calendarHref} prefetch={false} className={quietButton}>
                {t("showDeadlineInCalendar")}
              </Link>
            )}
            {current.period && <p className="text-default-600 text-xs">{t("deadlineAssessmentNote")}</p>}
          </section>
          <section
            aria-labelledby="promise-assessment-title"
            className="border-default-200 space-y-3 border-t p-4 sm:p-5"
          >
            <h2 id="promise-assessment-title" className="text-default-700 text-sm font-semibold">
              {t("assessment")}
            </h2>
            <Finding finding={detail.assessment} />
            <p className="text-default-600 text-xs">{t("assessmentTimingNote")}</p>
          </section>
        </div>
        <div className="min-w-0 space-y-6 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <div className={surface}>
            <section className="space-y-5 p-5 sm:p-8">
              <h2 className="text-default-700 text-sm font-semibold">
                {languageHeading(t("original"), titleLanguage, locale)}
              </h2>
              <blockquote
                lang={titleLanguage}
                dir="auto"
                className="border-primary/30 text-foreground border-s-2 ps-4 text-xl leading-relaxed break-words whitespace-pre-wrap sm:ps-5 sm:text-2xl"
              >
                {detail.original.text}
              </blockquote>
              <p className="text-default-600 text-sm">{t("originalNote")}</p>
              <SavedSummary summary={detail.current_summary} />
            </section>
            {detail.sources.length > 0 && (
              <section className="border-default-200 bg-default-50/60 rounded-b-large space-y-3 border-t p-5 sm:px-8 sm:py-5">
                <h2 className="text-default-700 text-sm font-semibold">{t("sources")}</h2>
                <Sources items={detail.sources} />
              </section>
            )}
          </div>
          <section id="updates" className={`${surface} scroll-mt-24 space-y-4 p-5 sm:p-6`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-foreground flex flex-wrap items-center gap-2 text-xl font-semibold">
                {t("timeline")}
                {updates.kind === "ok" && (
                  <span className="bg-default-100 text-default-700 rounded-full px-2 py-1 text-xs">
                    {t("updateCount", { count: updates.data.total })}
                  </span>
                )}
              </h2>
              {!updateForm && (
                <Link href={detailHref("add-update", 1)} prefetch={false} className={quietButton}>
                  {t("timeline_submission.add")}
                </Link>
              )}
            </div>
            <p className="text-default-600 text-sm">{t("timelineNote")}</p>
            {updateForm && (
              <section
                id="add-update"
                aria-labelledby="add-update-title"
                className="border-default-200 scroll-mt-24 space-y-3 rounded-xl border p-3 sm:p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 id="add-update-title" className="text-foreground text-lg font-semibold">
                    {t("timeline_submission.add")}
                  </h3>
                  <Link href={detailHref("updates", updatesPage)} prefetch={false} className={quietButton}>
                    {t("timeline_submission.close")}
                  </Link>
                </div>
                {updateForm}
              </section>
            )}
            {updates.kind !== "ok" ? (
              <RetryNotice />
            ) : (
              <>
                {updates.data.updates.length ? (
                  <ol className="divide-default-200 border-default-200 divide-y border-t">
                    {updates.data.updates.map((update) => (
                      <li key={update.id} className="flex items-start gap-3 py-4">
                        <time
                          dateTime={update.published_at}
                          className="bg-primary/10 text-primary dark:text-foreground rounded-medium w-14 shrink-0 px-1 py-2 text-center text-xs font-semibold tabular-nums"
                        >
                          <span className="sr-only">{formatStamp(update.published_at, locale)}</span>
                          <span aria-hidden="true">
                            {formatStamp(update.published_at, locale, { month: "short", day: "numeric" })}
                          </span>
                        </time>
                        <div className="min-w-0 space-y-2">
                          <p lang={update.original_language} dir="auto" className="break-words whitespace-pre-wrap">
                            {update.body}
                          </p>
                          {update.source && <Sources items={[update.source]} />}
                          <PublicAttribution attribution={update.attribution} />
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-default-600">{t("noUpdates")}</p>
                )}
                <Pager
                  current={updates.data.current_page}
                  last={updates.data.last_page}
                  label={t("timelinePages")}
                  href={(page) => detailHref("updates", page)}
                />
              </>
            )}
          </section>
        </div>
        <div className="min-w-0 space-y-6 px-1 lg:col-start-2 lg:row-start-2">
          <section id="history" className="scroll-mt-24 space-y-4">
            <h2 className="text-default-700 text-sm font-semibold">{t("history")}</h2>
            {history.kind !== "ok" ? (
              <RetryNotice />
            ) : (
              <>
                <ol className="border-default-200 space-y-4 border-s ps-4">
                  {history.data.history.map((event) => (
                    <li
                      key={event.version}
                      className="before:bg-primary relative space-y-2 before:absolute before:inset-s-[-1.25rem] before:top-2 before:size-[7px] before:rounded-full"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="font-semibold">{t(`historyEvents.${event.event}`)}</h3>
                        <p className="text-default-600 text-sm">
                          <time dateTime={event.published_at}>{formatStamp(event.published_at, locale)}</time>
                        </p>
                      </div>
                      {event.deadline_change && (
                        <>
                          <RecordedDeadline label={t("deadline")} deadline={event.deadline} />
                          {event.deadline_change.announced_on && (
                            <p className="text-default-600 text-sm">
                              {t("announcedOn", { date: formatCivil(event.deadline_change.announced_on, locale) })}
                            </p>
                          )}
                          {event.deadline_change.evidence && <Sources items={[event.deadline_change.evidence]} />}
                        </>
                      )}
                      {event.assessment && <Finding finding={event.assessment} />}
                      <PublicAttribution attribution={event.attribution} omitMatching={detail.attribution} />
                    </li>
                  ))}
                </ol>
                <Pager
                  current={history.data.current_page}
                  last={history.data.last_page}
                  label={t("historyPages")}
                  href={(page) => detailHref("history", page)}
                />
              </>
            )}
          </section>
          <section className="border-default-200 space-y-3 border-t pt-5">
            <h2 className="text-default-700 text-sm font-semibold">{t("attribution")}</h2>
            <PublicAttribution attribution={detail.attribution} />
          </section>
        </div>
      </div>
    </div>
  );
}

function languageHeading(title: string, language: string, locale: string) {
  if (!differentLanguage(language, locale)) return title;
  try {
    const name =
      language !== "und" && new Intl.DisplayNames(locale, { type: "language", fallback: "none" }).of(language);
    return name ? `${title} · ${name}` : title;
  } catch {
    return title;
  }
}

function differentLanguage(language: string, locale: string) {
  return language !== "und" && language.toLowerCase().split("-")[0] !== locale.toLowerCase().split("-")[0];
}

function RecordedDeadline({
  label,
  deadline,
  inList,
  visuallyHiddenLabel,
}: {
  label: string;
  deadline: Deadline;
  inList?: boolean;
  visuallyHiddenLabel?: boolean;
}) {
  const t = useTranslations("promise_tracker");
  const locale = useLocale();
  const Label = inList ? "dt" : "p";
  const Value = inList ? "dd" : "div";
  return (
    <div>
      <Label className={visuallyHiddenLabel ? "sr-only" : "text-default-600 text-sm"}>{label}</Label>
      <Value>
        <p className="font-medium">{deadlineLabel(deadline, locale, t)}</p>
        {deadline.source_text && (
          <p
            lang={deadline.source_language ?? undefined}
            dir="auto"
            className="text-default-600 mt-1 text-sm break-words"
          >
            {deadline.source_text}
          </p>
        )}
      </Value>
    </div>
  );
}

function Finding({ finding }: { finding: PromiseDetail["assessment"] }) {
  const t = useTranslations("promise_tracker");
  const locale = useLocale();
  const status = assessments.find((code) => code === finding.status) ?? "not_assessed";
  return (
    <div className="space-y-2">
      <AssessmentBadge status={status} />
      {finding.rationale && (
        <p dir="auto" className="break-words whitespace-pre-wrap">
          {finding.rationale}
        </p>
      )}
      {finding.assessor && (
        <p className="text-default-600 text-sm">
          {t("assessor")}: <bdi>{finding.assessor.is_deleted ? t("deletedUser") : personName(finding.assessor)}</bdi>
        </p>
      )}
      {finding.assessed_at && (
        <p className="text-default-600 text-sm">
          <time dateTime={finding.assessed_at}>{formatStamp(finding.assessed_at, locale)}</time>
        </p>
      )}
      {finding.evidence?.length ? <Sources items={finding.evidence} /> : null}
    </div>
  );
}

function SavedSummary({ summary }: { summary: PromiseDetail["current_summary"] }) {
  const t = useTranslations("promise_tracker");
  const locale = useLocale();
  const hasSummary = Boolean(summary.text?.trim() && (summary.is_ai_generated || summary.is_preview));
  if (!hasSummary) return null;
  return (
    <section className="border-default-400 bg-default-50 rounded-medium space-y-2 border border-dashed p-3 sm:p-4">
      <h2 className="text-default-700 text-sm font-semibold">
        {languageHeading(summary.is_preview ? t("summaryPreview") : t("summary"), summary.language, locale)}
      </h2>
      {summary.state === "stale" && <p className="text-default-600 text-sm">{t("summaryStale")}</p>}
      <p lang={summary.language} dir="auto" className="break-words whitespace-pre-wrap">
        {summary.text}
      </p>
      {summary.is_ai_generated && <p className="text-default-600 text-xs">{t("summaryNote")}</p>}
      {summary.coverage && summary.coverage.updates_included < summary.coverage.updates_total && (
        <p className="text-default-600 text-sm">
          {t("summaryCoverage", {
            included: summary.coverage.updates_included,
            total: summary.coverage.updates_total,
          })}
        </p>
      )}
    </section>
  );
}
