import { PromiseBrowse } from "@/components/promises/browse";
import {
  isComplete,
  monthBrowse,
  nextDeadlineTarget,
  paginate,
  SNAPSHOT_LIMIT,
  sortByDeadline,
} from "@/lib/promises/agenda";
import {
  getNextPromiseDeadline,
  getPromiseCards,
  getPromiseDirectory,
  getPromiseOptions,
  type ApiResult,
  type CardsPage,
} from "@/lib/promises/api";
import { monthWindow, parseBrowse, type SearchParams } from "@/lib/promises/browse";
import type { Locale } from "@/lib/types/locale";
import { getTranslations } from "next-intl/server";

export async function generateMetadata() {
  const t = await getTranslations("promise_tracker");
  return { title: t("title"), description: t("intro") };
}

export default async function PromisesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: Locale }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ locale }, raw] = await Promise.all([params, searchParams]);
  const browse = parseBrowse(raw);
  const calendar = browse.view === "calendar";
  const monthRequest = calendar ? getPromiseCards(monthBrowse(browse), locale, SNAPSHOT_LIMIT) : null;
  const [result, monthResult, options, officials, institutions] = await Promise.all([
    readResults(),
    monthRequest,
    getPromiseOptions(locale),
    getPromiseDirectory("officials", locale, browse.officialQuery),
    getPromiseDirectory("institutions", locale, browse.institutionQuery),
  ]);
  let next = null;
  if (calendar && monthResult?.kind === "ok" && isComplete(monthResult.data)) {
    next = nextDeadlineTarget(monthResult.data.cards, browse.day || `${browse.month}-00`);
    if (!next) next = await getNextPromiseDeadline(browse, locale, browse.day || monthWindow(browse.month).to);
  }
  return (
    <PromiseBrowse
      browse={browse}
      locale={locale}
      result={result.page}
      deadlineOrder={result.deadlineOrder}
      monthResult={monthResult}
      next={next}
      options={options}
      officials={officials}
      institutions={institutions}
    />
  );

  async function readResults(): Promise<{ page: ApiResult<CardsPage>; deadlineOrder?: boolean }> {
    if (browse.invalidWindow) return { page: { kind: "error" } };
    if (monthRequest && !browse.day) {
      const month = await monthRequest;
      if (month.kind === "ok" && isComplete(month.data)) {
        return { page: { kind: "ok", data: paginate(month.data, browse.page) } };
      }
    }
    if (!calendar && browse.sort === "deadline") {
      // The API sorts by publication date only. Do not sort a partial page by deadline.
      const list = await getPromiseCards({ ...browse, page: 1 }, locale, SNAPSHOT_LIMIT);
      if (list.kind === "ok" && isComplete(list.data)) {
        return {
          page: { kind: "ok", data: paginate(list.data, browse.page, sortByDeadline(list.data.cards)) },
          deadlineOrder: true,
        };
      }
    }
    return { page: await getPromiseCards(browse, locale) };
  }
}
