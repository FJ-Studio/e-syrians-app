import { PromiseDirectory } from "@/components/promises/directory";
import { getPromiseDirectory } from "@/lib/promises/api";
import type { SearchParams } from "@/lib/promises/browse";
import { parseDirectorySearch } from "@/lib/promises/directory";
import type { Locale } from "@/lib/types/locale";
import { getTranslations } from "next-intl/server";

export async function generateMetadata() {
  const t = await getTranslations("promise_tracker");
  return { title: t("directory"), description: t("directoryIntro") };
}

export default async function DirectoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: Locale }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ locale }, raw] = await Promise.all([params, searchParams]);
  const search = parseDirectorySearch(raw);
  const { kind, page, q } = search;
  const result = await getPromiseDirectory(kind, locale, q, { page, perPage: 24 });
  return (
    <PromiseDirectory
      locale={locale}
      search={search}
      page={result.kind === "ok" ? { ...result.data, entries: result.data[kind] } : null}
    />
  );
}
