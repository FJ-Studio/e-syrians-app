import { Link } from "@/i18n/routing";
import type { Attribution, Deadline, Person, PromiseCard, Responsibility, Source } from "@/lib/promises/api";
import {
  assessments,
  deadlineStates,
  formatCivil,
  formatStamp,
  isPromiseId,
  safeSourceUrl,
} from "@/lib/promises/browse";
import { directoryProfileHref } from "@/lib/promises/directory";
import { useLocale, useTranslations } from "next-intl";

export const panel = "rounded-large border border-default-200 bg-content1 p-4 sm:p-5";
export const surface = "rounded-large border border-default-200 bg-content1";
export const masthead =
  "rounded-large border border-primary/10 bg-primary/5 p-5 sm:p-8 dark:border-primary/25 dark:bg-primary/10";
export const quietButton =
  "inline-flex min-h-10 items-center justify-center rounded-medium bg-default/40 text-default-foreground px-3 py-2 text-sm font-medium hover:bg-default/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
export const primaryButton =
  "inline-flex min-h-10 items-center justify-center rounded-medium bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
export const control =
  "min-h-10 w-full min-w-0 rounded-medium border border-transparent bg-default-100 px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

type Translate = ReturnType<typeof useTranslations<"promise_tracker">>;

export function deadlineLabel(deadline: Deadline, locale: string, t: Translate): string {
  const value = deadline.value;
  if (deadline.type === "none") return t("undated");
  if (!deadline.period) return t("unknownDeadline");
  const { start_on, end_on } = deadline.period;
  switch (deadline.type) {
    case "exact":
      return formatCivil(start_on, locale);
    case "month":
      return t("byMonth", { date: formatCivil(start_on, locale, { year: "numeric", month: "long" }) });
    case "year":
      return t("byYear", { date: formatCivil(start_on, locale, { year: "numeric" }) });
    case "range":
      return t("dateRange", { from: formatCivil(start_on, locale), to: formatCivil(end_on, locale) });
    case "relative":
      if (value && typeof value === "object" && "anchor_on" in value) {
        return t("relativeCutoff", {
          date: formatCivil(end_on, locale),
          anchor: formatCivil(value.anchor_on, locale),
        });
      }
      return t("unknownDeadline");
  }
}

export function DeadlineBadge({ state }: { state: string }) {
  const t = useTranslations("promise_tracker");
  const code = deadlineStates.find((known) => known === state);
  if (!code || code === "undated" || code === "dated") return null;
  return (
    <span
      className={`rounded-small inline-flex items-center gap-1 border px-2 py-0.5 text-xs font-medium ${code === "overdue" || code === "past" ? "border-warning text-default-800" : "border-default-300 text-default-700"}`}
    >
      <PromiseIcon name="clock" className="size-3" />
      {t(`deadlineStates.${code}`)}
    </span>
  );
}

export function AssessmentBadge({ status }: { status: string }) {
  const t = useTranslations("promise_tracker");
  const code = assessments.find((known) => known === status);
  const tone =
    code === "fulfilled"
      ? "bg-success-100 text-success-800"
      : code === "not_fulfilled"
        ? "bg-danger-100 text-danger-800"
        : code === "in_progress" || code === "partially_fulfilled"
          ? "bg-primary/10 text-primary dark:text-foreground"
          : "bg-default-100 text-default-700";
  return code ? (
    <span className={`${tone} inline-flex rounded-full px-2.5 py-1 text-xs font-medium`}>
      {t(`assessments.${code}`)}
    </span>
  ) : null;
}

export function PromiseBadges({ deadline, assessment }: { deadline: string; assessment: string }) {
  return (
    <div className="flex flex-wrap gap-1.5 text-xs font-medium md:flex-col md:items-end">
      <DeadlineBadge state={deadline} />
      <AssessmentBadge status={assessment} />
    </div>
  );
}

export function ResponsibleParties({ parties, linked = false }: { parties: Responsibility[]; linked?: boolean }) {
  const named = parties.filter((party) => party.official_name || party.institution_name || party.role);
  if (!named.length) return null;
  return (
    <ul className="text-default-600 space-y-1 text-sm">
      {named.map((party, index) => (
        <li key={index} className="break-words">
          {[
            {
              value: party.official_name,
              lang: party.official_language,
              href:
                party.official_id && isPromiseId(party.official_id)
                  ? directoryProfileHref("officials", party.official_id)
                  : null,
            },
            { value: party.role, lang: party.role_language, href: null },
            {
              value: party.institution_name,
              lang: party.institution_language,
              href:
                party.institution_id && isPromiseId(party.institution_id)
                  ? directoryProfileHref("institutions", party.institution_id)
                  : null,
            },
          ]
            .filter(({ value }) => Boolean(value))
            .map(({ value, lang, href }, position) => (
              <span key={position}>
                {position > 0 && " · "}
                {linked && href ? (
                  <Link
                    href={href}
                    prefetch={false}
                    className="hover:text-primary dark:hover:text-primary-light decoration-default-300 underline underline-offset-4"
                  >
                    <bdi lang={lang}>{value}</bdi>
                  </Link>
                ) : (
                  <bdi lang={lang}>{value}</bdi>
                )}
              </span>
            ))}
        </li>
      ))}
    </ul>
  );
}

export function PublicPromiseRow({
  item,
  returnQuery,
  calendarHref,
}: {
  item: PromiseCard;
  returnQuery: string;
  calendarHref?: string;
}) {
  const t = useTranslations("promise_tracker");
  const locale = useLocale();
  const detail = `/promises/${item.id}${returnQuery ? `?${new URLSearchParams({ back: returnQuery })}` : ""}`;
  return (
    <article className="group hover:bg-primary/5 rounded-medium relative -mx-2 grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 px-2 py-5 transition-colors sm:gap-4">
      {calendarHref ? (
        <Link
          href={calendarHref}
          prefetch={false}
          className="focus-visible:outline-primary rounded-medium relative z-10 focus-visible:outline-2"
          aria-label={t("showInCalendar", { date: deadlineLabel(item.deadline, locale, t) })}
        >
          <DeadlineToken deadline={item.deadline} />
        </Link>
      ) : (
        <DeadlineToken deadline={item.deadline} />
      )}
      <div className="grid min-w-0 gap-2 md:grid-cols-[minmax(0,1fr)_auto]">
        <div className="min-w-0 space-y-1">
          <Link
            href={detail}
            prefetch={false}
            className="text-foreground group-hover:text-primary dark:group-hover:text-primary-light focus-visible:outline-primary rounded-small block text-base leading-relaxed font-semibold break-words before:absolute before:inset-0 focus-visible:outline-2"
          >
            <bdi lang={item.original.language}>{item.original.title}</bdi>
          </Link>
          <ResponsibleParties parties={item.responsibilities} />
          {item.deadline.type === "relative" && item.deadline.source_text && (
            <p className="text-default-700 text-sm">
              <bdi lang={item.deadline.source_language ?? undefined}>“{item.deadline.source_text}”</bdi>
            </p>
          )}
          {item.deadline.type !== "none" && (
            <p className="text-default-700 text-sm">{deadlineLabel(item.deadline, locale, t)}</p>
          )}
          {item.update_count > 0 && (
            <p className="text-default-600 text-xs">{t("updateCount", { count: item.update_count })}</p>
          )}
        </div>
        <PromiseBadges deadline={item.deadline_state} assessment={item.assessment_status} />
      </div>
    </article>
  );
}

export function DeadlineToken({ deadline, prominent = false }: { deadline: Deadline; prominent?: boolean }) {
  const t = useTranslations("promise_tracker");
  const locale = useLocale();
  const date = deadline.type === "relative" ? deadline.period?.end_on : deadline.period?.start_on;
  const exact = date && (deadline.type === "exact" || deadline.type === "relative");
  const range = deadline.type === "range" && deadline.period;
  const sameMonth = range && range.start_on.slice(0, 7) === range.end_on.slice(0, 7);
  return (
    <span
      className={`rounded-medium grid shrink-0 content-center gap-0.5 border px-1 py-2 text-center text-xs leading-tight tabular-nums ${prominent ? "min-h-16 w-16 sm:w-20" : "min-h-12 w-12 sm:w-14"} ${date ? "border-primary/10 bg-primary/10 text-primary dark:text-foreground" : "border-default-200 bg-default-100 text-default-700"}`}
    >
      <span className="sr-only">{deadlineLabel(deadline, locale, t)}</span>
      {exact && (
        <span aria-hidden="true" className="block text-[11px]">
          {formatCivil(date, locale, { month: "short" })}
        </span>
      )}
      {range && (
        <span aria-hidden="true" className="block text-[11px]">
          {formatCivil(range.start_on, locale, sameMonth ? { month: "short" } : { month: "short", day: "numeric" })}
        </span>
      )}
      <span
        aria-hidden="true"
        dir={range && sameMonth ? "ltr" : undefined}
        className={`block font-semibold ${prominent ? (exact ? "text-2xl" : "text-base") : exact ? "text-lg" : ""}`}
      >
        {exact
          ? formatCivil(date, locale, { day: "numeric" })
          : date && deadline.type === "month"
            ? formatCivil(date, locale, { month: "short" })
            : date && deadline.type === "year"
              ? formatCivil(date, locale, { year: "numeric" })
              : range
                ? sameMonth
                  ? `${formatCivil(range.start_on, locale, { day: "numeric" })}–${formatCivil(range.end_on, locale, { day: "numeric" })}`
                  : `–${formatCivil(range.end_on, locale, { month: "short", day: "numeric" })}`
                : "—"}
      </span>
    </span>
  );
}

const iconPaths = {
  user: "M15.5 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM4.5 20v-1a7.5 5 0 0 1 15 0v1h-15Z",
  institution: "M3 9h18v2H3zm2 2v6m5-6v6m4-6v6m5-6v6M3 21v-3h18v3zM3 9l9-6 9 6",
  calendar: "M7 3v3m10-3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z",
  list: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  search: "m20 20-4-4m2-5a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z",
  filter: "M4 7h10m4 0h2M4 12h2m4 0h10M4 17h8m4 0h4M16 5v4M8 10v4m6 1v4",
  clock: "M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  forward: "m9 5 7 7-7 7",
  back: "m15 5-7 7 7 7",
  down: "m5 9 7 7 7-7",
  close: "m6 6 12 12M18 6 6 18",
  copy: "M9 9h10a1 1 0 0 1 1 1v10H9a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1Zm7 0V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3",
} as const;

export function PromiseIcon({ name, className = "" }: { name: keyof typeof iconPaths; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`size-4 shrink-0 ${className}`}
    >
      <path d={iconPaths[name]} />
    </svg>
  );
}

export function Pager({
  current,
  last,
  href,
  label,
}: {
  current: number;
  last: number;
  href: (page: number) => string;
  label?: string;
}) {
  const t = useTranslations("promise_tracker");
  const max = Math.max(1, Math.min(last, 10_000));
  if (current <= 1 && max <= 1) return null;
  const pages = [
    ...new Set([
      1,
      max,
      ...Array.from({ length: 5 }, (_, i) => current - 2 + i).filter((page) => page > 0 && page <= max),
    ]),
  ].sort((a, b) => a - b);
  return (
    <nav aria-label={label ?? t("pages")} className="flex flex-wrap items-center justify-between gap-3">
      <span className="text-default-600 text-sm">{t("pageOf", { page: current, total: max })}</span>
      <div className="flex flex-wrap gap-1">
        {current > 1 && (
          <Link href={href(Math.min(max, current - 1))} prefetch={false} className={quietButton}>
            {t("previousPage")}
          </Link>
        )}
        {pages.map((page, index) => (
          <span key={page} className="inline-flex items-center gap-1">
            {index > 0 && page > pages[index - 1] + 1 && (
              <span aria-hidden="true" className="text-default-500 px-1">
                …
              </span>
            )}
            <Link
              href={href(page)}
              prefetch={false}
              aria-current={page === current ? "page" : undefined}
              aria-label={t("pageOf", { page, total: max })}
              className={`${page === current ? primaryButton : quietButton} min-h-9 min-w-9 px-2 py-1`}
            >
              {page}
            </Link>
          </span>
        ))}
        {current < max && (
          <Link href={href(current + 1)} prefetch={false} className={quietButton}>
            {t("nextPage")}
          </Link>
        )}
      </div>
    </nav>
  );
}

export function RetryNotice({ framed = true }: { framed?: boolean }) {
  const t = useTranslations("promise_tracker");
  return (
    <div className={`${framed ? panel : ""} space-y-3`}>
      <p role="status">{t("loadError")}</p>
      <a href="" className={quietButton}>
        {t("retry")}
      </a>
    </div>
  );
}

export const personName = (person: Person) => [person.name, person.surname].filter(Boolean).join(" ");

export function PublicAttribution({
  attribution,
  omitMatching,
}: {
  attribution: Attribution;
  omitMatching?: Attribution;
}) {
  const t = useTranslations("promise_tracker");
  const locale = useLocale();
  const people = [
    ["contributor", attribution.contributor],
    ["editor", attribution.editor],
    ["approver", attribution.approver],
  ] as const;
  const visiblePeople = people.filter((pair): pair is typeof pair & [(typeof pair)[0], Person] => {
    const [label, person] = pair;
    return Boolean(
      person &&
      (person.is_deleted || personName(person)) &&
      !(omitMatching && samePersonCredit(person, omitMatching[label])),
    );
  });
  const submitted = attribution.submitted_at && attribution.submitted_at !== omitMatching?.submitted_at;
  const edited = attribution.edited_at && attribution.edited_at !== omitMatching?.edited_at;
  if (!visiblePeople.length && !submitted && !edited) return null;
  return (
    <dl className="text-default-600 grid gap-2 text-sm sm:grid-cols-2">
      {visiblePeople.map(([label, person]) => (
        <div key={label}>
          <dt className="text-default-700 font-medium">{t(label)}</dt>
          <dd>
            <bdi>{person.is_deleted ? t("deletedUser") : personName(person)}</bdi>
          </dd>
        </div>
      ))}
      {submitted && attribution.submitted_at && (
        <div>
          <dt className="text-default-700 font-medium">{t("submittedOn")}</dt>
          <dd>
            <time dateTime={attribution.submitted_at}>{formatStamp(attribution.submitted_at, locale)}</time>
          </dd>
        </div>
      )}
      {edited && attribution.edited_at && (
        <div>
          <dt className="text-default-700 font-medium">{t("editedOn")}</dt>
          <dd>
            <time dateTime={attribution.edited_at}>{formatStamp(attribution.edited_at, locale)}</time>
          </dd>
        </div>
      )}
    </dl>
  );
}

function samePersonCredit(one: Person, other: Person | null) {
  // Two deleted-user placeholders are not evidence that the historical actors were the same person.
  return (
    other &&
    one.id !== null &&
    one.id === other.id &&
    one.is_deleted === other.is_deleted &&
    personName(one) === personName(other)
  );
}

export function Sources({ items }: { items: Source[] }) {
  const locale = useLocale();
  const t = useTranslations("promise_tracker");
  return (
    <ul className="space-y-3">
      {items.map((source, index) => {
        const href = safeSourceUrl(source.url);
        const language = source.language ?? source.source_language;
        return (
          <li key={source.id ?? index} className="border-default-200 border-s-2 ps-3">
            <div className="flex flex-wrap items-baseline gap-x-1.5">
              <span className="text-default-600 text-xs">{t("sourcePublisherLabel")}:</span>
              {href ? (
                <a
                  href={href}
                  className="text-primary dark:text-primary-light font-medium break-words underline underline-offset-2"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <bdi lang={language}>{source.publisher}</bdi>
                  <span className="sr-only"> ({t("opensNewTab")})</span>
                </a>
              ) : (
                <bdi lang={language}>{source.publisher}</bdi>
              )}
            </div>
            {(href || source.published_on) && (
              <p className="text-default-600 flex flex-wrap items-baseline gap-x-2 text-sm">
                {href && <bdi dir="ltr">{new URL(href).hostname}</bdi>}
                {href && source.published_on && <span aria-hidden="true">·</span>}
                {source.published_on && (
                  <time dateTime={source.published_on}>{formatCivil(source.published_on, locale)}</time>
                )}
              </p>
            )}
            {source.excerpt && (
              <p lang={language} dir="auto" className="text-default-700 mt-1 text-sm break-words whitespace-pre-wrap">
                {source.excerpt}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
