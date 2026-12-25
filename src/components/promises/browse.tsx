import { getPathname, Link } from "@/i18n/routing";
import {
  deadlineGroup,
  deadlineMonth,
  dueDay,
  groupBy,
  isComplete,
  overlapsDay,
  type DeadlineTarget,
} from "@/lib/promises/agenda";
import type { ApiResult, CardsPage, DirectoryEntry, Page, PromiseCard, PromiseOptions } from "@/lib/promises/api";
import {
  browseLink,
  browseQuery,
  formatCivil,
  monthDays,
  PROMISES_PATH,
  shiftMonth,
  type Browse,
} from "@/lib/promises/browse";
import type { Locale } from "@/lib/types/locale";
import { useTranslations } from "next-intl";
import { PromiseFilters, PromiseListControls } from "./filters";
import { masthead, Pager, PromiseIcon, PublicPromiseRow, quietButton, RetryNotice, surface } from "./presentation";
import { ResponsiveDisclosure } from "./responsive-disclosure";
import { PromiseSearch } from "./search";
import { RecordPromiseLink } from "./submission-view";

type Directory = {
  options: ApiResult<PromiseOptions>;
  officials: ApiResult<Page<DirectoryEntry, "officials">>;
  institutions: ApiResult<Page<DirectoryEntry, "institutions">>;
};

export function PromiseBrowse({
  browse,
  locale,
  result,
  deadlineOrder,
  monthResult,
  next,
  ...directory
}: {
  browse: Browse;
  locale: Locale;
  result: ApiResult<CardsPage>;
  deadlineOrder?: boolean;
  monthResult: ApiResult<CardsPage> | null;
  next: DeadlineTarget | null;
} & Directory) {
  const t = useTranslations("promise_tracker");
  const calendar = browse.view === "calendar";
  const listHref = browseLink(browse, { view: "list", month: null, day: null, page: null });
  const calendarHref = browseLink(browse, {
    view: null,
    sort: null,
    from: null,
    to: null,
    month: browse.window?.from.slice(0, 7) ?? browse.month,
    page: null,
    ...(browse.deadlineState === "undated" ? { deadline_state: null } : {}),
  });
  const returnQuery = browseQuery(browse).toString();
  const page = result.kind === "ok" ? result.data : null;
  const monthItems = monthResult?.kind === "ok" ? monthResult.data.cards : null;
  const completeMonth = monthResult?.kind === "ok" && isComplete(monthResult.data);
  const date = browse.day
    ? formatCivil(browse.day, locale, { dateStyle: "full" })
    : formatCivil(`${browse.month}-01`, locale, { month: "long", year: "numeric" });
  const resultsTitle = calendar
    ? browse.day
      ? date
      : t("agendaFor", { month: date })
    : page
      ? t("resultCount", { count: page.total })
      : t("list");
  const elsewhere =
    browse.day && monthItems ? monthItems.filter(({ deadline }) => !overlapsDay(deadline, browse.day)) : [];

  return (
    <div className="space-y-6">
      <header
        className={`${masthead} relative flex flex-col items-start justify-between gap-5 lg:flex-row lg:items-center`}
      >
        <div className="min-w-0 flex-1 space-y-3">
          <h1 className="text-default-700 text-3xl font-bold sm:text-4xl">{t("title")}</h1>
          <p className="text-foreground max-w-2xl text-sm leading-relaxed sm:text-base">{t("intro")}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <PromiseFilters key={returnQuery} browse={browse} locale={locale} {...directory} />
          <RecordPromiseLink />
        </div>
      </header>

      <div className="relative flex flex-wrap items-center gap-2 sm:gap-3">
        <nav aria-label={t("view")} className="bg-default-100 rounded-medium flex w-full shrink-0 gap-1 p-1 sm:w-auto">
          {[
            ["calendar", calendarHref],
            ["list", listHref],
          ].map(([view, href]) => (
            <Link
              key={view}
              href={href}
              prefetch={false}
              aria-current={browse.view === view ? "page" : undefined}
              className={
                "rounded-small flex flex-1 items-center justify-center gap-2 px-4 py-2 text-sm font-semibold sm:flex-initial " +
                (browse.view === view ? "bg-content1 text-foreground" : "text-default-700 hover:bg-default-200")
              }
            >
              <PromiseIcon name={view === "calendar" ? "calendar" : "list"} />
              {view === "calendar" ? t("calendar") : t("list")}
            </Link>
          ))}
        </nav>
        <PromiseSearch
          action={getPathname({ href: PROMISES_PATH, locale })}
          label={t("searchPlaceholder")}
          value={browse.q}
          hidden={[...browseQuery(browse)].filter(([key]) => key !== "q" && key !== "page")}
        />
        <FilterChips browse={browse} {...directory} />
      </div>
      {!calendar && <PromiseListControls browse={browse} deadlineOrder={deadlineOrder} />}

      <div className={calendar ? "grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]" : surface}>
        {calendar && <Calendar browse={browse} locale={locale} items={monthItems} complete={completeMonth} />}
        <section
          aria-labelledby="promise-results"
          className={`min-w-0 space-y-5 p-4 sm:p-6 ${calendar ? surface : ""}`}
        >
          <header className="border-default-200 flex flex-wrap items-center justify-between gap-3 border-b pb-5">
            <div className="flex min-w-0 items-center gap-3">
              {calendar && browse.day && (
                <span
                  aria-hidden="true"
                  className="bg-primary text-primary-foreground rounded-medium grid min-h-14 w-14 shrink-0 content-center gap-0.5 py-1 text-center text-xs tabular-nums"
                >
                  <span>{formatCivil(browse.day, locale, { month: "short" })}</span>
                  <strong className="text-xl">{formatCivil(browse.day, locale, { day: "numeric" })}</strong>
                </span>
              )}
              <div className="space-y-1">
                <h2
                  id="promise-results"
                  className={!calendar && !page ? "sr-only" : "text-default-700 text-xl font-semibold"}
                >
                  {resultsTitle}
                </h2>
                {calendar && page && (
                  <p className="text-default-600 text-sm">
                    {browse.day
                      ? t("dayResultCount", { shown: page.cards.length, total: page.total })
                      : t("resultCount", { count: page.total })}
                  </p>
                )}
              </div>
            </div>
            {calendar && (
              <div className="flex flex-wrap gap-2">
                {browse.day && (
                  <Link href={browseLink(browse, { day: null, page: null })} prefetch={false} className={quietButton}>
                    {t("clearSelectedDate")}
                  </Link>
                )}
                {next && (
                  <Link
                    href={browseLink(browse, { month: next.month, day: next.day, page: null })}
                    prefetch={false}
                    className={quietButton}
                  >
                    {t("nextDeadline")} <PromiseIcon name="forward" className="size-3 rtl:rotate-180" />
                  </Link>
                )}
              </div>
            )}
            {!calendar && page && page.cards.length > 0 && (
              <p className="text-default-600 text-sm">
                {t("showingResults", {
                  first: (page.current_page - 1) * page.per_page + 1,
                  last: (page.current_page - 1) * page.per_page + page.cards.length,
                  total: page.total,
                })}
              </p>
            )}
          </header>
          {browse.invalidWindow ? (
            <p role="status">{t("invalidWindow")}</p>
          ) : !page ? (
            <RetryNotice framed={false} />
          ) : page.cards.length ? (
            <ResultRows
              items={page.cards}
              returnQuery={returnQuery}
              browse={browse}
              locale={locale}
              deadlineOrder={deadlineOrder}
            />
          ) : (
            <div className="border-default-200 space-y-3 border-t pt-4">
              <p className="text-default-600">
                {calendar
                  ? t(
                      browse.day
                        ? "emptyDay"
                        : browse.q ||
                            browse.assessment ||
                            browse.deadlineState ||
                            Object.values(browse.ids).some(Boolean)
                          ? "emptyFilteredMonth"
                          : "emptyMonth",
                    )
                  : t("emptyList")}
              </p>
              {calendar && (
                <Link href={listHref} prefetch={false} className={quietButton}>
                  {t("viewList")}
                </Link>
              )}
            </div>
          )}
          {page && (
            <Pager
              current={page.current_page}
              last={page.last_page}
              href={(page) => browseLink(browse, { page: String(page) })}
            />
          )}
          {page && elsewhere.length > 0 && (
            <ResponsiveDisclosure
              title={`${t("elsewhere")} (${new Intl.NumberFormat(locale).format(elsewhere.length)})`}
              note={t("loadedMonthNote")}
            >
              <Rows items={elsewhere} returnQuery={returnQuery} />
            </ResponsiveDisclosure>
          )}
        </section>
      </div>
    </div>
  );
}

function Rows({ items, returnQuery, list }: { items: PromiseCard[]; returnQuery: string; list?: Browse }) {
  return (
    <ul className="divide-default-200 divide-y">
      {items.map((item) => {
        const day = dueDay(item.deadline);
        const periodMonth = item.deadline.type !== "year" && item.deadline.period?.start_on.slice(0, 7);
        const month = day?.slice(0, 7) || periodMonth;
        const calendarHref =
          list && month
            ? browseLink(list, {
                month,
                day,
                page: null,
                view: null,
                sort: null,
                from: null,
                to: null,
                directory: null,
                ...(list.deadlineState === "undated" ? { deadline_state: null } : {}),
              })
            : undefined;
        return (
          <li key={item.id}>
            <PublicPromiseRow item={item} returnQuery={returnQuery} calendarHref={calendarHref} />
          </li>
        );
      })}
    </ul>
  );
}

function ResultRows({
  items,
  returnQuery,
  browse,
  locale,
  deadlineOrder,
}: {
  items: PromiseCard[];
  returnQuery: string;
  browse: Browse;
  locale: Locale;
  deadlineOrder?: boolean;
}) {
  const t = useTranslations("promise_tracker");
  if (browse.view === "calendar" && browse.day) {
    const groups = groupBy(items, (item) => deadlineGroup(item.deadline, browse.day));
    return (["dueOn", "duringWindow", "monthPrecision", "yearPrecision"] as const).map((key) => {
      const rows = groups.get(key);
      if (!rows?.length) return null;
      const date = formatCivil(browse.day, locale, { day: "numeric", month: "long" });
      const month = formatCivil(browse.day, locale, { month: "long" });
      return (
        <RowGroup
          key={key}
          title={key === "dueOn" ? t(key, { date }) : key === "monthPrecision" ? t(key, { month }) : t(key)}
          items={rows}
          returnQuery={returnQuery}
        />
      );
    });
  }
  if (deadlineOrder) {
    return [...groupBy(items, deadlineMonth)].map(([month, rows]) => (
      <RowGroup
        key={month}
        title={month ? formatCivil(`${month}-01`, locale, { month: "long", year: "numeric" }) : t("undated")}
        items={rows}
        returnQuery={returnQuery}
        list={browse}
      />
    ));
  }
  return (
    <div className="border-default-200 border-t">
      <Rows items={items} returnQuery={returnQuery} list={browse.view === "list" ? browse : undefined} />
    </div>
  );
}

function RowGroup({
  title,
  items,
  returnQuery,
  list,
}: {
  title: string;
  items: PromiseCard[];
  returnQuery: string;
  list?: Browse;
}) {
  return (
    <div className="space-y-1">
      <h3 className="bg-primary/5 text-primary dark:text-foreground rounded-medium px-3 py-2.5 text-sm font-semibold">
        {title}
      </h3>
      <Rows items={items} returnQuery={returnQuery} list={list} />
    </div>
  );
}

function FilterChips({ browse, options, officials, institutions }: { browse: Browse } & Directory) {
  const t = useTranslations("promise_tracker");
  const optionData = options.kind === "ok" ? options.data : null;
  const chips: [string, string, Record<string, null>?][] = [];
  if (browse.assessment) chips.push(["assessment", t(`assessments.${browse.assessment}`)]);
  if (browse.deadlineState) chips.push(["deadline_state", t(`deadlineStates.${browse.deadlineState}`)]);
  if (browse.view === "list" && (browse.window || browse.invalidWindow))
    chips.push(["from", t("deadlineDates"), { to: null }]);
  if (browse.ids.official_id)
    chips.push([
      "official_id",
      officials.kind === "ok"
        ? (officials.data.officials.find(({ id }) => id === browse.ids.official_id)?.name ?? t("official"))
        : t("official"),
    ]);
  if (browse.ids.institution_id)
    chips.push([
      "institution_id",
      institutions.kind === "ok"
        ? (institutions.data.institutions.find(({ id }) => id === browse.ids.institution_id)?.name ?? t("institution"))
        : t("institution"),
    ]);
  if (browse.ids.subject_id)
    chips.push([
      "subject_id",
      optionData?.subjects.items.find(({ id }) => id === browse.ids.subject_id)?.label ?? t("subject"),
    ]);
  if (browse.ids.area_id)
    chips.push(["area_id", optionData?.areas.items.find(({ id }) => id === browse.ids.area_id)?.label ?? t("area")]);
  if (!chips.length) return null;
  return (
    <ul className="flex flex-wrap gap-2">
      {chips.map(([key, label, extra]) => (
        <li key={key}>
          <Link
            href={browseLink(browse, { [key]: null, ...extra, page: null })}
            aria-label={t("removeFilter", { label })}
            prefetch={false}
            className="bg-primary/10 text-primary dark:text-foreground hover:bg-primary/15 inline-flex min-h-8 items-center gap-2 rounded-full px-3 text-sm"
          >
            <bdi>{label}</bdi> <PromiseIcon name="close" className="size-3" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Calendar({
  browse,
  locale,
  items,
  complete,
}: {
  browse: Browse;
  locale: Locale;
  items: PromiseCard[] | null;
  complete: boolean;
}) {
  const t = useTranslations("promise_tracker");
  const title = formatCivil(browse.month + "-01", locale, { month: "long", year: "numeric" });
  const { firstDay, days } = monthDays(browse.month, 0);
  const number = new Intl.NumberFormat(locale);
  const monthOnly = items?.filter(({ deadline }) => deadline.type === "month").length ?? 0;
  const rangeDays = new Set(
    days.filter((day) => items?.some(({ deadline }) => deadline.type === "range" && overlapsDay(deadline, day))),
  );
  const calendarControl =
    "inline-flex min-h-8 items-center justify-center rounded-full bg-default/40 px-3 text-sm font-medium text-default-700 hover:bg-default/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
  return (
    <section aria-label={t("calendar")} className={`${surface} bg-default-50/60 min-w-0 space-y-5 p-4 sm:p-6`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-default-700 text-lg font-semibold sm:text-xl">{title}</h2>
        <div className="flex items-center gap-1">
          <Link
            href={browseLink(browse, { month: browse.today.slice(0, 7), day: browse.today, page: null })}
            prefetch={false}
            className={calendarControl}
          >
            {t("today")}
          </Link>
          {([-1, 1] as const).map((amount) => {
            const month = shiftMonth(browse.month, amount);
            return (
              month && (
                <Link
                  key={amount}
                  href={browseLink(browse, { month, day: null, page: null })}
                  prefetch={false}
                  className="bg-default/40 text-default-700 hover:bg-default/60 focus-visible:outline-primary inline-grid size-8 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2"
                  aria-label={t(amount < 0 ? "previousMonth" : "nextMonth")}
                >
                  <PromiseIcon name={amount < 0 ? "back" : "forward"} className="rtl:rotate-180" />
                </Link>
              )
            );
          })}
        </div>
      </div>
      <div className="grid grid-cols-7 gap-x-0 gap-y-1 text-center tabular-nums" data-calendar-rows="6">
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} aria-hidden="true" className="text-default-500 pb-2 text-xs font-medium">
            <span className="sm:hidden">
              {formatCivil(i === 0 ? "2023-12-31" : "2024-01-0" + i, locale, {
                weekday: locale === "ar" ? "narrow" : "short",
              })}
            </span>
            <span className="hidden sm:inline">
              {formatCivil(i === 0 ? "2023-12-31" : "2024-01-0" + i, locale, { weekday: "short" })}
            </span>
          </span>
        ))}
        {Array.from({ length: 42 }, (_, index) => {
          const day = days[index - firstDay];
          if (!day) return <span key={"gap-" + index} aria-hidden="true" className="min-h-10" />;
          const count = items?.filter(({ deadline }) => dueDay(deadline) === day).length ?? 0;
          const inWindow = rangeDays.has(day);
          const rangeStart = inWindow && (index % 7 === 0 || !rangeDays.has(days[index - firstDay - 1] ?? ""));
          const rangeEnd = inWindow && (index % 7 === 6 || !rangeDays.has(days[index - firstDay + 1] ?? ""));
          const date = formatCivil(day, locale, { dateStyle: "full" });
          const selected = browse.day === day;
          const today = browse.today === day;
          return (
            <Link
              key={day}
              href={browseLink(browse, { day, page: null })}
              prefetch={false}
              aria-current={selected ? "date" : undefined}
              data-calendar-day={day}
              aria-label={
                count ? date + " · " + t("resultCount", { count }) : inWindow ? date + " · " + t("duringWindow") : date
              }
              className="group relative flex min-h-10 items-center justify-center rounded-full text-sm focus-visible:outline-none"
            >
              {inWindow && (
                <span
                  aria-hidden="true"
                  data-range-start={rangeStart ? day : undefined}
                  data-range-end={rangeEnd ? day : undefined}
                  className={`bg-primary/10 absolute inset-x-0 top-0.5 h-9 ${rangeStart ? "rounded-s-full" : ""} ${rangeEnd ? "rounded-e-full" : ""}`}
                />
              )}
              <span
                className={
                  "group-focus-visible:outline-primary relative z-10 grid size-9 place-items-center rounded-full font-medium group-focus-visible:outline-2 group-focus-visible:outline-offset-2 " +
                  (selected
                    ? "bg-primary text-primary-foreground font-semibold"
                    : count
                      ? "bg-primary/10 text-primary dark:text-foreground group-hover:bg-primary/15 font-semibold"
                      : "text-foreground group-hover:bg-default/50") +
                  (today && !selected ? " ring-primary ring-1 ring-inset" : "")
                }
              >
                {number.format(Number(day.slice(-2)))}
                {count > 0 && (
                  <span aria-hidden="true" className="absolute bottom-0.5 size-1 rounded-full bg-current" />
                )}
              </span>
            </Link>
          );
        })}
      </div>
      {items === null && <p className="text-default-600 text-xs">{t("calendarMarkersUnavailable")}</p>}
      {items && !complete && <p className="text-default-600 text-xs">{t("loadedMonthNote")}</p>}
      {monthOnly > 0 && (
        <div className="border-default-200 text-default-700 flex items-center justify-between gap-3 border-t pt-3 text-xs sm:text-sm">
          <span>{t("monthPrecision", { month: formatCivil(browse.month + "-01", locale, { month: "long" }) })}</span>
          <span className="bg-default/40 inline-grid min-w-6 shrink-0 place-items-center rounded-full px-1.5 py-0.5 text-xs font-semibold">
            {number.format(monthOnly)}
          </span>
        </div>
      )}
      <ul aria-label={t("calendarLegend")} className="text-default-600 flex flex-wrap gap-x-4 gap-y-2 text-xs">
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="bg-primary size-1.5 rounded-full" />
          {t("exactMarker")}
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="bg-primary/15 h-2.5 w-5 rounded-full" />
          {t("windowMarker")}
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="border-primary size-3 rounded-full border" />
          {t("today")}
        </li>
      </ul>
      <div className="border-default-200 flex flex-wrap gap-2 border-t pt-3">
        <Link
          href={browseLink(browse, { day: null, page: null })}
          prefetch={false}
          aria-current={!browse.day ? "true" : undefined}
          className={quietButton}
        >
          {t("wholeMonth")}
        </Link>
      </div>
    </section>
  );
}
