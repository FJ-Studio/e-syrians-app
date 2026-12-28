"use client";

import { Link } from "@/i18n/routing";
import type { DirectoryEntry } from "@/lib/promises/api";
import {
  MAX_PROMISE_ITEMS,
  savedResponsibilityLabel,
  type DraftDetail,
  type DraftResponsibility,
} from "@/lib/promises/contributions";
import { directoryKinds, directoryProfileHref, type DirectoryKind } from "@/lib/promises/directory";
import { directoryProposalHref } from "@/lib/promises/directory-contributions";
import type { Locale } from "@/lib/types/locale";
import { Autocomplete, AutocompleteItem, Button, Chip, Select, SelectItem } from "@heroui/react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import useSWR from "swr";
import { PromiseIcon } from "./presentation";

type Matches = { entries: DirectoryEntry[]; current_page: number; last_page: number };
type Search = { kind: DirectoryKind; q: string; page: number };
const refKey = (kind: DirectoryKind) => (kind === "officials" ? "official_id" : "institution_id");
const emptyEntries: DirectoryEntry[] = [];

async function readMatches([url, locale]: [string, Locale]): Promise<Matches> {
  const response = await fetch(url, { headers: { "Accept-Language": locale } });
  const body = await response.json();
  if (!response.ok || body.success !== true || !Array.isArray(body.data?.entries)) {
    throw new Error("Directory unavailable");
  }
  return body.data;
}

export function PromisePartyPicker({
  locale,
  selected,
  change,
  parties,
  responsibilityLabels,
  disabled,
  invalid,
}: {
  locale: Locale;
  selected: DraftResponsibility[];
  change: (selected: DraftResponsibility[]) => void;
  parties: DirectoryEntry[];
  responsibilityLabels?: DraftDetail["responsibility_labels"];
  disabled: boolean;
  invalid?: boolean;
}) {
  const t = useTranslations("promise_tracker");
  const [search, setSearch] = useState<Search>({ kind: "officials", q: "", page: 1 });
  const [settled, setSettled] = useState(search);
  const [opened, setOpened] = useState(false);
  const [known, setKnown] = useState(() => new Map(parties.map((item) => [item.id, item])));

  useEffect(() => {
    const timer = setTimeout(() => setSettled(search), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const params = new URLSearchParams({ kind: settled.kind, q: settled.q.trim(), page: String(settled.page) });
  const { data, error, isLoading, mutate } = useSWR(
    opened && !disabled && search === settled ? ([`/api/promises/parties?${params}`, locale] as const) : null,
    ([url, language]) => readMatches([url, language]),
    { revalidateOnFocus: false, shouldRetryOnError: false },
  );
  const pending = opened && !disabled && (search !== settled || isLoading);
  const matches = !error && search === settled ? data : undefined;
  const entries = matches?.entries ?? emptyEntries;
  const key = refKey(search.kind);
  const atLimit = selected.length >= MAX_PROMISE_ITEMS;

  return (
    <div className="space-y-3">
      <p className="text-default-600 text-sm">{t("record.partyHelp")}</p>
      {selected.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {selected.map((item, index) => {
            const references = (
              [
                ["officials", item.official_id],
                ["institutions", item.institution_id],
              ] as const
            ).flatMap(([kind, id]) =>
              id
                ? [
                    {
                      kind,
                      id,
                      name: known.get(id)?.name ?? t(kind === "officials" ? "official" : "institution"),
                      language: known.get(id)?.language,
                    },
                  ]
                : [],
            );
            const savedLabel = savedResponsibilityLabel(item, responsibilityLabels);
            const name = savedLabel ?? (references.map((ref) => ref.name).join(" · ") || t("record.existingReference"));
            return (
              <li key={index} className="max-w-full min-w-0">
                <Chip
                  color="primary"
                  variant="flat"
                  className="h-auto max-w-full py-1.5"
                  classNames={{ content: "flex flex-wrap gap-2 break-words" }}
                  endContent={
                    disabled ? undefined : (
                      <Button
                        isIconOnly
                        type="button"
                        variant="light"
                        size="sm"
                        className="size-6 min-w-6"
                        aria-label={t("record.removeParty", { name })}
                        onPress={() => change(selected.filter((_, i) => i !== index))}
                      >
                        <PromiseIcon name="close" className="size-3" />
                      </Button>
                    )
                  }
                >
                  {savedLabel && item.office_term_id ? (
                    <bdi dir="auto">{savedLabel}</bdi>
                  ) : references.length ? (
                    references.map((ref) => (
                      <Link
                        key={ref.kind}
                        href={directoryProfileHref(ref.kind, ref.id)}
                        prefetch={false}
                        className="underline underline-offset-2"
                      >
                        <bdi lang={ref.language}>{ref.name}</bdi>
                      </Link>
                    ))
                  ) : (
                    name
                  )}
                </Chip>
              </li>
            );
          })}
        </ul>
      )}
      <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(9rem,1fr)_minmax(0,2fr)]">
        <Select
          label={t("record.partyKind")}
          selectedKeys={[search.kind]}
          disallowEmptySelection
          isDisabled={disabled || atLimit}
          onChange={(event) => {
            const kind = directoryKinds.find((entry) => entry === event.target.value);
            if (kind && kind !== search.kind) setSearch({ kind, q: "", page: 1 });
          }}
        >
          {directoryKinds.map((option) => (
            <SelectItem key={option}>
              {t(option === "officials" ? "directoryOfficials" : "directoryInstitutions")}
            </SelectItem>
          ))}
        </Select>
        <Autocomplete
          key={search.kind}
          label={t(search.kind === "officials" ? "searchOfficials" : "searchInstitutions")}
          items={entries}
          menuTrigger="focus"
          isLoading={pending}
          isDisabled={disabled || atLimit}
          isInvalid={invalid}
          inputProps={{ maxLength: 120 }}
          inputValue={search.q}
          selectedKey={null}
          disabledKeys={selected.flatMap((item) => (item[key] ? [item[key]!] : []))}
          onOpenChange={(open) => {
            if (open) setOpened(true);
          }}
          onInputChange={(q) => {
            setOpened(true);
            setSearch((current) => (current.q === q ? current : { ...current, q, page: 1 }));
          }}
          listboxProps={{
            emptyContent: pending ? t("record.searching") : error ? t("filterError") : t("directoryNoMatches"),
          }}
          onSelectionChange={(id) => {
            const entry = entries.find((result) => result.id === id);
            if (!entry || atLimit || disabled || selected.some((item) => item[key] === entry.id)) return;
            setKnown((current) => new Map(current).set(entry.id, entry));
            change([...selected, { [key]: entry.id }]);
            setSearch((current) => ({ ...current, q: "", page: 1 }));
          }}
        >
          {(entry) => (
            <AutocompleteItem key={entry.id} textValue={entry.name}>
              <bdi lang={entry.language}>{entry.name}</bdi>
            </AutocompleteItem>
          )}
        </Autocomplete>
      </div>
      {!disabled && (
        <Link
          href={directoryProposalHref(search.kind === "officials" ? "official" : "institution")}
          target="_blank"
          rel="noopener noreferrer"
          prefetch={false}
          className="text-primary inline-flex text-sm font-medium hover:underline"
        >
          {t("directory_proposals.missingEntry")}
        </Link>
      )}
      {error && !disabled && (
        <div className="flex items-center gap-2">
          <p role="alert" className="text-default-700 text-sm">
            {t("filterError")}
          </p>
          <Button type="button" size="sm" variant="light" onPress={() => void mutate()}>
            {t("retry")}
          </Button>
        </div>
      )}
      {matches && !disabled && !atLimit && (matches.current_page > 1 || matches.last_page > 1) && (
        <div className="flex flex-wrap items-center gap-2">
          {matches.current_page > 1 && (
            <Button
              type="button"
              size="sm"
              variant="flat"
              onPress={() => setSearch({ ...search, page: matches.current_page - 1 })}
            >
              {t("previousPage")}
            </Button>
          )}
          <p className="text-default-600 text-sm">
            {t("pageOf", { page: matches.current_page, total: matches.last_page })}
          </p>
          {matches.current_page < Math.min(10_000, matches.last_page) && (
            <Button
              type="button"
              size="sm"
              variant="flat"
              onPress={() => setSearch({ ...search, page: matches.current_page + 1 })}
            >
              {t("nextPage")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
