import { getPathname, Link } from "@/i18n/routing";
import type { DirectoryEntry, DirectoryProfile, OfficeTerm, Page } from "@/lib/promises/api";
import { formatCivil } from "@/lib/promises/browse";
import {
  DIRECTORY_PATH,
  directoryHref,
  directoryKinds,
  directoryProfileHref,
  type DirectorySearch,
} from "@/lib/promises/directory";
import { directoryProposalHref } from "@/lib/promises/directory-contributions";
import type { Locale } from "@/lib/types/locale";
import { useLocale, useTranslations } from "next-intl";
import { control, Pager, primaryButton, PromiseIcon, quietButton, RetryNotice, surface } from "./presentation";

export function PromiseDirectory({
  locale,
  search,
  page,
}: {
  locale: Locale;
  search: DirectorySearch;
  page: Page<DirectoryEntry, "entries"> | null;
}) {
  const t = useTranslations("promise_tracker");
  const label = t(search.kind === "officials" ? "searchOfficials" : "searchInstitutions");
  const icon = search.kind === "officials" ? "user" : "institution";
  const proposal = search.kind === "officials" ? "official" : "institution";

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          <h1 className="text-foreground text-2xl font-bold sm:text-3xl">{t("directory")}</h1>
          <p className="text-default-600 max-w-2xl text-sm sm:text-base">{t("directoryIntro")}</p>
        </div>
        <Link href={directoryProposalHref(proposal)} prefetch={false} className={primaryButton}>
          {t(`directory_proposals.actions.${proposal}`)}
        </Link>
      </header>
      <div className="flex flex-wrap gap-3">
        <nav aria-label={t("directory")} className="bg-default-100 rounded-medium flex w-full gap-1 p-1 sm:w-auto">
          {directoryKinds.map((kind) => (
            <Link
              key={kind}
              href={directoryHref({ ...search, kind, page: 1 })}
              prefetch={false}
              aria-current={kind === search.kind ? "page" : undefined}
              className={`rounded-small flex flex-1 items-center justify-center gap-2 px-4 py-2 text-sm font-semibold sm:flex-initial ${kind === search.kind ? "bg-content1 text-foreground shadow-small" : "text-default-700 hover:bg-default-200"}`}
            >
              <PromiseIcon name={kind === "officials" ? "user" : "institution"} />
              {t(kind === "officials" ? "directoryOfficials" : "directoryInstitutions")}
            </Link>
          ))}
        </nav>
        <form
          role="search"
          action={getPathname({ href: DIRECTORY_PATH, locale })}
          className="flex min-w-0 flex-[1_1_18rem] flex-wrap items-center gap-2 sm:max-w-lg"
        >
          {search.kind !== "officials" && <input type="hidden" name="kind" value={search.kind} />}
          <label className="min-w-0 flex-[1_1_9rem]">
            <span className="sr-only">{label}</span>
            <input
              key={search.kind + search.q}
              type="search"
              name="q"
              maxLength={120}
              defaultValue={search.q}
              placeholder={label}
              className={control}
            />
          </label>
          <button className={primaryButton} type="submit">
            {t("search")}
          </button>
          {search.q && (
            <Link
              href={directoryHref({ ...search, q: "", page: 1 })}
              prefetch={false}
              className="text-primary px-2 text-sm hover:underline"
            >
              {t("directoryClearSearch")}
            </Link>
          )}
        </form>
      </div>

      {page ? (
        <section aria-labelledby="directory-results" className={`${surface} shadow-small`}>
          <h2
            id="directory-results"
            className="text-foreground border-default-200 border-b px-4 py-3 font-semibold sm:px-6"
          >
            {t(search.kind === "officials" ? "directoryOfficialCount" : "directoryInstitutionCount", {
              count: page.total,
            })}
          </h2>
          {page.entries.length > 0 ? (
            <ul className="divide-default-200 divide-y">
              {page.entries.map((entry) => (
                <li key={entry.id}>
                  <Link
                    href={directoryProfileHref(search.kind, entry.id, search)}
                    prefetch={false}
                    className="text-foreground hover:bg-default-100/60 hover:text-primary focus-visible:outline-primary flex items-center gap-3 px-4 py-3 font-medium break-words focus-visible:outline-2 focus-visible:-outline-offset-2 sm:px-6"
                  >
                    <span className="bg-primary/10 text-primary rounded-medium grid size-10 shrink-0 place-items-center">
                      <PromiseIcon name={icon} className="size-5" />
                    </span>
                    <bdi lang={entry.language} className="min-w-0 flex-1">
                      {entry.name}
                    </bdi>
                    <PromiseIcon name="forward" className="text-default-500 rtl:rotate-180" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-default-600 px-4 py-5 sm:px-6">
              {t(page.total ? "directoryEmptyPage" : search.q ? "directoryNoMatches" : "directoryEmpty")}
            </p>
          )}
          {(page.current_page > 1 || page.last_page > 1) && (
            <div className="border-default-200 border-t px-4 py-3 sm:px-6">
              <Pager
                current={page.current_page}
                last={page.last_page}
                label={t("directoryPages")}
                href={(page) => directoryHref({ ...search, page })}
              />
            </div>
          )}
        </section>
      ) : (
        <RetryNotice />
      )}
    </div>
  );
}

export function PromiseDirectoryProfile({
  profile,
  list,
}: {
  profile: DirectoryProfile | null;
  list: DirectorySearch;
}) {
  const t = useTranslations("promise_tracker");
  const official = list.kind === "officials";
  const promises =
    profile && new URLSearchParams({ view: "list", [official ? "official_id" : "institution_id"]: profile.id });
  return (
    <div className="space-y-5">
      <Link
        href={directoryHref(list)}
        prefetch={false}
        className="text-primary inline-flex min-h-8 items-center gap-2 text-sm font-medium hover:underline"
      >
        <PromiseIcon name="back" className="rtl:rotate-180" />
        {t("directoryBack")}
      </Link>
      {profile && promises ? (
        <>
          <header className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 flex-[1_1_16rem] items-start gap-3">
              <span className="bg-primary/10 text-primary rounded-large grid size-12 shrink-0 place-items-center">
                <PromiseIcon name={official ? "user" : "institution"} className="size-6" />
              </span>
              <div className="min-w-0">
                <p className="text-default-600 text-sm">{t(official ? "official" : "institution")}</p>
                <h1 className="text-foreground text-2xl font-bold break-words sm:text-3xl">
                  <bdi lang={profile.language}>{profile.name}</bdi>
                </h1>
                {profile.original_name && profile.original_name !== profile.name && (
                  <p className="text-default-600 text-sm break-words">
                    {t("directory_proposals.originalName")}{" "}
                    <bdi lang={profile.original_language}>{profile.original_name}</bdi>
                  </p>
                )}
              </div>
            </div>
            <Link href={`/promises?${promises}`} prefetch={false} className={quietButton}>
              {t("directoryViewPromises")}
            </Link>
          </header>
          <section aria-labelledby="directory-terms" className={`${surface} shadow-small`}>
            <div className="border-default-200 flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 sm:px-6">
              <h2 id="directory-terms" className="text-foreground text-lg font-semibold">
                {t(official ? "directoryPositions" : "directoryOfficeholders")}
              </h2>
              <Link
                href={directoryProposalHref(
                  "office_term",
                  official ? { official: profile.id } : { institution: profile.id },
                )}
                prefetch={false}
                className={quietButton}
              >
                {t("directory_proposals.actions.office_term")}
              </Link>
            </div>
            {profile.office_terms.length ? (
              <ul className="divide-default-200 divide-y">
                {profile.office_terms.map((term) => (
                  <TermRow key={term.id} term={term} ownKind={list.kind} />
                ))}
              </ul>
            ) : (
              <p className="text-default-600 px-4 py-5 sm:px-6">
                {t(profile.total ? "directoryEmptyPage" : "directoryNoTerms")}
              </p>
            )}
            {(profile.current_page > 1 || profile.last_page > 1) && (
              <div className="border-default-200 border-t px-4 py-3 sm:px-6">
                <Pager
                  current={profile.current_page}
                  last={profile.last_page}
                  label={t("directoryTermPages")}
                  href={(page) => directoryProfileHref(list.kind, profile.id, list, page)}
                />
              </div>
            )}
          </section>
        </>
      ) : (
        <>
          <h1 className="text-foreground text-2xl font-bold">{t("directory")}</h1>
          <RetryNotice />
        </>
      )}
    </div>
  );
}

function TermRow({ term, ownKind }: { term: OfficeTerm; ownKind: DirectorySearch["kind"] }) {
  const t = useTranslations("promise_tracker");
  const locale = useLocale();
  const counterpart = ownKind === "officials" ? term.institution : term.official;
  const counterpartKind = ownKind === "officials" ? "institutions" : "officials";
  const dates = [
    ["directoryTermStart", term.starts_on],
    ["directoryTermEnd", term.ends_on],
  ] as const;

  return (
    <li className="grid gap-3 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(15rem,auto)] sm:px-6">
      <div className="min-w-0 space-y-1 break-words">
        <h3 className="text-foreground font-semibold">
          <bdi lang={term.language}>{term.role}</bdi>
        </h3>
        <Link
          href={directoryProfileHref(counterpartKind, counterpart.id)}
          prefetch={false}
          className="text-primary text-sm hover:underline"
        >
          <bdi lang={counterpart.language}>{counterpart.name}</bdi>
        </Link>
      </div>
      <dl className="grid grid-cols-2 gap-3 text-sm">
        {dates.map(([label, value]) => (
          <div key={label}>
            <dt className="text-default-600 text-xs">{t(label)}</dt>
            <dd className={value ? "text-foreground font-medium" : "text-default-600"}>
              {value ? <time dateTime={value}>{formatCivil(value, locale)}</time> : t("directoryDateUnknown")}
            </dd>
          </div>
        ))}
      </dl>
    </li>
  );
}
