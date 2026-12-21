import { getPathname, Link } from "@/i18n/routing";
import {
  deadlineGroup,
  deadlineMonth,
  dueDay,
  groupBy,
  isComplete,
  nextDueDay,
  overlapsDay,
} from "@/lib/promises/agenda";
import type { ApiResult, CardsPage, DirectoryEntry, Page, PromiseCard, PromiseOptions } from "@/lib/promises/api";
import {
  assessments,
  browseLink,
  browseQuery,
  deadlineStates,
  formatCivil,
  monthDays,
  PROMISES_PATH,
  shiftMonth,
  type Browse,
} from "@/lib/promises/browse";
import type { Locale } from "@/lib/types/locale";
import { useTranslations } from "next-intl";
import {
  control,
  Pager,
  primaryButton,
  PromiseIcon,
  PublicPromiseRow,
  quietButton,
  RetryNotice,
  surface,
} from "./presentation";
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
  ...directory
}: {
  browse: Browse;
  locale: Locale;
  result: ApiResult<CardsPage>;
  deadlineOrder?: boolean;
  monthResult: ApiResult<CardsPage> | null;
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
  const monthItems = monthResult?.kind === "ok" && isComplete(monthResult.data) ? monthResult.data.cards : null;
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
  const next = calendar && monthItems && nextDueDay(monthItems, browse.day || browse.today);
  const elsewhere =
    browse.day && monthItems ? monthItems.filter(({ deadline }) => !overlapsDay(deadline, browse.day)) : [];

  return (
    <div className="space-y-5">
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-foreground text-2xl font-bold sm:text-3xl">{t("title")}</h1>
          <p className="text-default-600 mt-2 max-w-3xl text-sm leading-relaxed sm:text-base">{t("intro")}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Filters key={returnQuery} browse={browse} locale={locale} {...directory} />
          <RecordPromiseLink />
        </div>
      </div>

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
                (browse.view === view
                  ? "bg-content1 text-foreground shadow-small"
                  : "text-default-700 hover:bg-default-200")
              }
            >
              <PromiseIcon name={view === "calendar" ? "calendar" : "list"} />
              {view === "calendar" ? t("calendar") : t("list")}
            </Link>
          ))}
        </nav>
        <SearchForm browse={browse} locale={locale} />
        <FilterChips browse={browse} {...directory} />
      </div>
      {!calendar && <ListControls browse={browse} deadlineOrder={deadlineOrder} />}

      <div className={`${surface} shadow-small ${calendar ? "grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]" : ""}`}>
        {calendar && <Calendar browse={browse} locale={locale} items={monthItems} />}
        <section
          aria-labelledby="promise-results"
          className={`min-w-0 space-y-4 p-4 sm:p-6 ${calendar ? "border-default-200 border-t lg:border-s lg:border-t-0" : ""}`}
        >
          <header className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="promise-results" className="text-foreground text-xl font-semibold">
              {resultsTitle}
            </h2>
            {next && (
              <Link
                href={browseLink(browse, { day: next, page: null })}
                prefetch={false}
                className="bg-default-100 hover:bg-default-200 text-default-700 rounded-medium inline-flex min-h-9 items-center gap-1 px-2.5 text-xs font-semibold"
              >
                {t("nextDeadline")} <PromiseIcon name="forward" className="size-3 rtl:rotate-180" />
              </Link>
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
          {calendar && page && <p className="text-default-600 text-sm">{t("resultCount", { count: page.total })}</p>}
          {browse.invalidWindow ? (
            <p role="status">{t("invalidWindow")}</p>
          ) : !page ? (
            <RetryNotice />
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
              <p className="text-default-600">{calendar ? t("emptyCalendar") : t("emptyList")}</p>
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
            <details className="border-default-200 group border-t pt-3">
              <summary className="text-foreground flex min-h-9 cursor-pointer list-none items-center gap-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
                <PromiseIcon name="down" className="group-open:rotate-180" />
                {t("elsewhere")}{" "}
                <span className="text-default-600 font-normal">
                  ({new Intl.NumberFormat(locale).format(elsewhere.length)})
                </span>
              </summary>
              <Rows items={elsewhere} returnQuery={returnQuery} />
            </details>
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
    <div className="border-default-200 border-t pt-3">
      <h3 className="text-default-700 text-sm font-semibold">{title}</h3>
      <Rows items={items} returnQuery={returnQuery} list={list} />
    </div>
  );
}

function ListControls({ browse, deadlineOrder }: { browse: Browse; deadlineOrder?: boolean }) {
  const t = useTranslations("promise_tracker");
  const selectedSort = browse.sort === "deadline" && !deadlineOrder ? "newest" : browse.sort;
  const groups = [
    {
      label: t("deadlineDates"),
      value: browse.window
        ? t("deadlineDates")
        : browse.deadlineState
          ? t(`deadlineStates.${browse.deadlineState}`)
          : t("anyDate"),
      options: [null, ...deadlineStates].map((state) => ({
        value: state ? t(`deadlineStates.${state}`) : t("anyDate"),
        href: browseLink(browse, { deadline_state: state, from: null, to: null, page: null, directory: null }),
        current: !browse.window && !browse.invalidWindow && (browse.deadlineState ?? null) === state,
      })),
    },
    {
      label: t("sort"),
      value: t(selectedSort === "deadline" ? "deadlineOrder" : selectedSort),
      options: (["deadline", "newest", "oldest"] as const).map((sort) => ({
        value: t(sort === "deadline" ? "deadlineOrder" : sort),
        href: browseLink(browse, { sort: sort === "deadline" ? null : sort, page: null, directory: null }),
        current: selectedSort === sort,
      })),
    },
  ];
  return (
    <div className="grid gap-2 sm:flex sm:gap-3">
      {groups.map(({ label, value, options }) => (
        <details key={label + value} className="group relative grow sm:max-w-72">
          <summary className="bg-default-100 hover:bg-default-200 focus-visible:outline-primary rounded-medium flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-3 py-1.5 text-sm focus-visible:outline-2 [&::-webkit-details-marker]:hidden">
            <span>
              <span className="text-default-600 block text-xs">{label}</span>
              {value}
            </span>
            <PromiseIcon name="down" className="group-open:rotate-180" />
          </summary>
          <ul className={`${surface} shadow-medium absolute inset-x-0 top-full z-10 mt-1 p-1 text-sm`}>
            {options.map((option) => (
              <li key={option.value}>
                <Link
                  href={option.href}
                  prefetch={false}
                  aria-current={option.current ? "true" : undefined}
                  className="rounded-small hover:bg-default-100 aria-[current=true]:bg-primary/10 aria-[current=true]:text-primary block px-3 py-2"
                >
                  {option.value}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      ))}
    </div>
  );
}

function SearchForm({ browse, locale }: { browse: Browse; locale: Locale }) {
  const t = useTranslations("promise_tracker");
  const rest = [...browseQuery(browse)].filter(([key]) => key !== "q" && key !== "page");
  return (
    <form
      role="search"
      action={getPathname({ href: PROMISES_PATH, locale })}
      className="relative flex min-w-0 flex-[1_1_15rem] items-center sm:max-w-[22.5rem]"
    >
      {rest.map(([name, value]) => (
        <input key={name} name={name} type="hidden" value={value} />
      ))}
      <label className="min-w-0 flex-1">
        <span className="sr-only">{t("searchPlaceholder")}</span>
        <input
          name="q"
          type="search"
          maxLength={120}
          defaultValue={browse.q}
          placeholder={t("searchPlaceholder")}
          className={`${control} bg-default-100 border-transparent ps-10`}
        />
      </label>
      <button
        className="text-default-600 hover:text-primary focus-visible:outline-primary rounded-small absolute inset-s-1 grid size-8 place-items-center focus-visible:outline-2"
        aria-label={t("search")}
      >
        <PromiseIcon name="search" />
      </button>
    </form>
  );
}

function Filters({ browse, locale, options, officials, institutions }: { browse: Browse; locale: Locale } & Directory) {
  const t = useTranslations("promise_tracker");
  const calendar = browse.view === "calendar";
  const optionData = options.kind === "ok" ? options.data : null;
  const officialData = officials.kind === "ok" ? officials.data : null;
  const institutionData = institutions.kind === "ok" ? institutions.data : null;
  const active =
    Object.values(browse.ids).filter(Boolean).length +
    Number(Boolean(browse.assessment)) +
    Number(Boolean(browse.deadlineState)) +
    Number(!calendar && Boolean(browse.window || browse.invalidWindow));
  const formAction = getPathname({ href: PROMISES_PATH, locale });

  return (
    <details id="promise-filters" open={browse.directory || undefined} className="group scroll-mt-32">
      <summary
        aria-label={active ? t("activeFilters", { count: active }) : t("filters")}
        className="bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:outline-primary rounded-medium grid size-10 cursor-pointer list-none place-items-center focus-visible:outline-2 focus-visible:outline-offset-2 [&::-webkit-details-marker]:hidden"
      >
        <PromiseIcon name="filter" className="size-5" />
      </summary>
      <form
        action={formAction}
        className={`${surface} shadow-medium absolute inset-x-0 top-full z-20 mt-2 max-h-[min(65dvh,36rem)] space-y-4 overflow-auto overscroll-contain p-4`}
      >
        <h2 className="text-foreground font-semibold">{browse.directory ? t("directory") : t("filters")}</h2>
        {!calendar && <input type="hidden" name="view" value="list" />}
        {calendar && <input type="hidden" name="month" value={browse.month} />}
        {calendar && browse.day && <input type="hidden" name="day" value={browse.day} />}
        {browse.q && <input type="hidden" name="q" value={browse.q} />}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1 text-sm font-medium">
            <span>{t("assessment")}</span>
            <select name="assessment" defaultValue={browse.assessment ?? ""} className={control}>
              <option value="">{t("anyAssessment")}</option>
              {assessments.map((value) => (
                <option key={value} value={value}>
                  {t(`assessments.${value}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium">
            <span>{t("deadlineStatus")}</span>
            <select name="deadline_state" defaultValue={browse.deadlineState ?? ""} className={control}>
              <option value="">{t("anyDeadline")}</option>
              {deadlineStates
                .filter((value) => !calendar || value !== "undated")
                .map((value) => (
                  <option key={value} value={value}>
                    {t(`deadlineStates.${value}`)}
                  </option>
                ))}
            </select>
          </label>
          <FilterSelect
            label={t("subject")}
            name="subject_id"
            items={optionData?.subjects.items.map((item) => ({ id: item.id, label: item.label }))}
            selected={browse.ids.subject_id}
          />
          <FilterSelect
            label={t("area")}
            name="area_id"
            items={optionData?.areas.items.map((item) => ({ id: item.id, label: item.label }))}
            selected={browse.ids.area_id}
          />
          <FilterSelect
            label={t("official")}
            name="official_id"
            items={officialData?.officials.map((item) => ({ id: item.id, label: item.name }))}
            selected={browse.ids.official_id}
          />
          <FilterSelect
            label={t("institution")}
            name="institution_id"
            items={institutionData?.institutions.map((item) => ({ id: item.id, label: item.name }))}
            selected={browse.ids.institution_id}
          />
          <label className="space-y-1 text-sm font-medium">
            <span>{t("findOfficial")}</span>
            <input
              name="official_q"
              type="search"
              className={control}
              defaultValue={browse.officialQuery}
              maxLength={120}
            />
          </label>
          <label className="space-y-1 text-sm font-medium">
            <span>{t("findInstitution")}</span>
            <input
              name="institution_q"
              type="search"
              className={control}
              defaultValue={browse.institutionQuery}
              maxLength={120}
            />
          </label>
          {!calendar && (
            <>
              <label className="space-y-1 text-sm font-medium">
                <span>{t("fromDate")}</span>
                <input
                  type="date"
                  name="from"
                  max="9999-12-31"
                  min="1000-01-01"
                  className={control}
                  defaultValue={browse.window?.from}
                />
              </label>
              <label className="space-y-1 text-sm font-medium">
                <span>{t("toDate")}</span>
                <input
                  type="date"
                  name="to"
                  max="9999-12-31"
                  min="1000-01-01"
                  className={control}
                  defaultValue={browse.window?.to}
                />
              </label>
              <label className="space-y-1 text-sm font-medium">
                <span>{t("sort")}</span>
                <select name="sort" defaultValue={browse.sort} className={control}>
                  <option value="deadline">{t("deadlineOrder")}</option>
                  <option value="newest">{t("newest")}</option>
                  <option value="oldest">{t("oldest")}</option>
                </select>
              </label>
            </>
          )}
        </div>
        {(!optionData || !officialData || !institutionData) && (
          <p role="status" className="text-default-600 text-sm">
            {t("filterError")}
          </p>
        )}
        <p className="text-default-600 text-sm">{t("directorySearchHint")}</p>
        <div className="flex flex-wrap items-center gap-2">
          <button className={primaryButton}>{t("applyFilters")}</button>
          <Link
            href={calendar ? `${PROMISES_PATH}?month=${browse.month}` : `${PROMISES_PATH}?view=list`}
            prefetch={false}
            className={quietButton}
          >
            {t("clearFilters")}
          </Link>
        </div>
      </form>
    </details>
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
            className="bg-primary/10 text-primary hover:bg-primary/15 inline-flex min-h-8 items-center gap-2 rounded-full px-3 text-sm"
          >
            <bdi>{label}</bdi> <PromiseIcon name="close" className="size-3" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function FilterSelect({
  label,
  name,
  items = [],
  selected,
}: {
  label: string;
  name: string;
  items?: { id: string; label: string }[];
  selected: string;
}) {
  const t = useTranslations("promise_tracker");
  return (
    <label className="space-y-1 text-sm font-medium">
      <span>{label}</span>
      <select name={name} defaultValue={selected} className={control}>
        <option value="">{t("any")}</option>
        {selected && !items.some((item) => item.id === selected) && <option value={selected}>{t("selected")}</option>}
        {items.map((item) => (
          <option key={item.id} value={item.id}>
            {item.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function Calendar({ browse, locale, items }: { browse: Browse; locale: Locale; items: PromiseCard[] | null }) {
  const t = useTranslations("promise_tracker");
  const title = formatCivil(`${browse.month}-01`, locale, { month: "long", year: "numeric" });
  const { firstDay, days } = monthDays(browse.month, 0);
  const linkToMonth = (amount: number) => {
    const month = shiftMonth(browse.month, amount);
    return month ? browseLink(browse, { month, day: null, page: null }) : null;
  };
  const prev = linkToMonth(-1);
  const next = linkToMonth(1);
  const number = new Intl.NumberFormat(locale);
  return (
    <section aria-label={t("calendar")} className="min-w-0 space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-foreground text-xl font-semibold">{title}</h2>
        <div className="flex gap-2">
          {prev && (
            <Link href={prev} prefetch={false} className={quietButton} aria-label={t("previousMonth")}>
              <PromiseIcon name="back" className="rtl:rotate-180" />
            </Link>
          )}
          {next && (
            <Link href={next} prefetch={false} className={quietButton} aria-label={t("nextMonth")}>
              <PromiseIcon name="forward" className="rtl:rotate-180" />
            </Link>
          )}
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center sm:gap-2">
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} aria-hidden="true" className="text-default-600 py-1 text-xs font-medium">
            {formatCivil(`2024-01-0${i + 1}`, locale, { weekday: "short" }).replace(/\.$/, "") === ""
              ? ""
              : formatCivil(i === 0 ? "2023-12-31" : `2024-01-0${i}`, locale, { weekday: "short" })}
          </span>
        ))}
        {Array.from({ length: firstDay }, (_, i) => (
          <span key={`gap-${i}`} aria-hidden="true" />
        ))}
        {days.map((day) => {
          const count = items?.filter(({ deadline }) => dueDay(deadline) === day).length ?? 0;
          const inWindow = items?.some(({ deadline }) => deadline.type === "range" && overlapsDay(deadline, day));
          const date = formatCivil(day, locale, { dateStyle: "full" });
          return (
            <Link
              key={day}
              href={browseLink(browse, { day, page: null })}
              prefetch={false}
              aria-current={browse.day === day ? "date" : undefined}
              aria-label={
                count ? `${date} · ${t("resultCount", { count })}` : inWindow ? `${date} · ${t("duringWindow")}` : date
              }
              className={
                "rounded-medium focus-visible:outline-primary relative flex min-h-10 items-center justify-center border pb-1 text-sm font-medium focus-visible:outline-2 sm:min-h-11 " +
                (browse.day === day
                  ? "bg-primary text-primary-foreground border-transparent"
                  : day === browse.today
                    ? "border-primary text-primary hover:bg-primary/10"
                    : inWindow
                      ? "border-primary/35 bg-primary/5 text-foreground hover:bg-primary/10 border-dashed"
                      : count
                        ? "bg-primary/10 text-primary hover:bg-primary/15 border-transparent"
                        : "text-foreground hover:bg-default-100 border-transparent")
              }
            >
              {number.format(Number(day.slice(-2)))}
              {count > 0 && (
                <span aria-hidden="true" className="absolute bottom-1.5 size-1.5 rounded-full bg-current" />
              )}
            </Link>
          );
        })}
      </div>
      {items === null && <p className="text-default-600 text-xs">{t("calendarMarkersUnavailable")}</p>}
      {items?.some(({ deadline }) => deadline.type === "month") && (
        <p className="bg-primary/5 text-primary rounded-medium border-primary/20 border px-3 py-2 text-xs">
          {t("monthPrecision", { month: formatCivil(`${browse.month}-01`, locale, { month: "long" }) })}
        </p>
      )}
      <div className="border-default-200 flex flex-wrap gap-2 border-t pt-3">
        <Link
          href={browseLink(browse, { day: null, page: null })}
          prefetch={false}
          aria-current={!browse.day ? "true" : undefined}
          className={quietButton}
        >
          {t("wholeMonth")}
        </Link>
        <Link
          href={browseLink(browse, { month: browse.today.slice(0, 7), day: browse.today, page: null })}
          prefetch={false}
          className={quietButton}
        >
          {t("today")}
        </Link>
      </div>
    </section>
  );
}
