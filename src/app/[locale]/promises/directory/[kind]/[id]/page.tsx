import { PromiseDirectoryProfile } from "@/components/promises/directory";
import { getPromiseDirectoryProfile } from "@/lib/promises/api";
import { isPromiseId, pageNumber, searchText, type SearchParams } from "@/lib/promises/browse";
import { isDirectoryKind } from "@/lib/promises/directory";
import type { Locale } from "@/lib/types/locale";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

export async function generateMetadata() {
  const t = await getTranslations("promise_tracker");
  return { title: t("directory") };
}

export default async function DirectoryProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: Locale; kind: string; id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ locale, kind, id }, raw] = await Promise.all([params, searchParams]);
  if (!isDirectoryKind(kind) || !isPromiseId(id)) notFound();

  const page = pageNumber(raw.page);
  const result = await getPromiseDirectoryProfile(kind, id, locale, page);
  if (result.kind === "missing") notFound();

  return (
    <PromiseDirectoryProfile
      profile={result.kind === "ok" ? result.data : null}
      list={{ kind, q: searchText(raw.q), page: pageNumber(raw.directoryPage) }}
    />
  );
}
