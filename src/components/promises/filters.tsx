"use client";

import { useRouter } from "@/i18n/routing";
import type { ApiResult, DirectoryEntry, Page, PromiseOptions } from "@/lib/promises/api";
import { assessments, browseLink, deadlineStates, isDay, type Browse } from "@/lib/promises/browse";
import { applyFilterHref, filterValues } from "@/lib/promises/filters";
import type { Locale } from "@/lib/types/locale";
import {
  Autocomplete,
  AutocompleteItem,
  Button,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem,
} from "@heroui/react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import useSWR from "swr";
import { PromiseIcon } from "./presentation";
import { RecordDate } from "./record-fields";

export type FilterDirectory = {
  options: ApiResult<PromiseOptions>;
  officials: ApiResult<Page<DirectoryEntry, "officials">>;
  institutions: ApiResult<Page<DirectoryEntry, "institutions">>;
};

export function PromiseFilters({
  browse,
  locale,
  options,
  officials,
  institutions,
}: { browse: Browse; locale: Locale } & FilterDirectory) {
  const t = useTranslations("promise_tracker");
  const router = useRouter();
  const [open, setOpen] = useState(browse.directory);
  const [values, setValues] = useState(() => filterValues(browse));
  const [invalid, setInvalid] = useState(false);
  const [reset, setReset] = useState(0);
  const calendar = browse.view === "calendar";
  const active =
    Object.values(browse.ids).filter(Boolean).length +
    Number(Boolean(browse.assessment)) +
    Number(Boolean(browse.deadlineState)) +
    Number(!calendar && Boolean(browse.window || browse.invalidWindow));
  const change = (key: keyof typeof values, value: string) => {
    setValues((previous) => ({ ...previous, [key]: value }));
    setInvalid(false);
  };
  function launch() {
    setValues(filterValues(browse));
    setInvalid(false);
    setOpen(true);
  }
  function apply() {
    if (
      !calendar &&
      (values.from || values.to) &&
      (!isDay(values.from) ||
        !isDay(values.to) ||
        values.to < values.from ||
        Date.parse(values.to) - Date.parse(values.from) > 365 * 86400000)
    ) {
      setInvalid(true);
      return;
    }
    router.push(applyFilterHref(browse, values));
    setOpen(false);
  }
  return (
    <>
      <Button
        isIconOnly
        color="primary"
        aria-label={active ? t("activeFilters", { count: active }) : t("filters")}
        onPress={launch}
      >
        <PromiseIcon name="filter" className="size-5" />
      </Button>
      <Modal isOpen={open} onOpenChange={setOpen} scrollBehavior="inside" size="2xl">
        <ModalContent>
          {(close) => (
            <>
              <ModalHeader>{t("filters")}</ModalHeader>
              <ModalBody className="gap-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Select
                    classNames={{ trigger: "shadow-none" }}
                    label={t("assessment")}
                    selectedKeys={values.assessment ? [values.assessment] : []}
                    placeholder={t("anyAssessment")}
                    onChange={(e) => change("assessment", e.target.value)}
                  >
                    {assessments.map((status) => (
                      <SelectItem key={status}>{t(`assessments.${status}`)}</SelectItem>
                    ))}
                  </Select>
                  <Select
                    classNames={{ trigger: "shadow-none" }}
                    label={t("deadlineStatus")}
                    selectedKeys={values.deadline_state ? [values.deadline_state] : []}
                    placeholder={t("anyDeadline")}
                    onChange={(e) => change("deadline_state", e.target.value)}
                  >
                    {deadlineStates
                      .filter((state) => !calendar || state !== "undated")
                      .map((state) => (
                        <SelectItem key={state}>{t(`deadlineStates.${state}`)}</SelectItem>
                      ))}
                  </Select>
                  {(["subject", "area"] as const).map((kind) => (
                    <Select
                      key={kind}
                      classNames={{ trigger: "shadow-none" }}
                      label={t(kind)}
                      selectedKeys={values[`${kind}_id`] ? [values[`${kind}_id`]] : []}
                      placeholder={t("any")}
                      onChange={(e) => change(`${kind}_id`, e.target.value)}
                    >
                      {(options.kind === "ok" ? options.data[kind === "subject" ? "subjects" : "areas"].items : []).map(
                        (item) => (
                          <SelectItem key={item.id}>{item.label}</SelectItem>
                        ),
                      )}
                    </Select>
                  ))}
                  <FilterParty
                    key={`officials:${reset}`}
                    kind="officials"
                    locale={locale}
                    initial={officials.kind === "ok" ? officials.data.officials : []}
                    value={values.official_id}
                    onChange={(id) => change("official_id", id)}
                  />
                  <FilterParty
                    key={`institutions:${reset}`}
                    kind="institutions"
                    locale={locale}
                    initial={institutions.kind === "ok" ? institutions.data.institutions : []}
                    value={values.institution_id}
                    onChange={(id) => change("institution_id", id)}
                  />
                  {!calendar && (
                    <>
                      <RecordDate
                        label={t("fromDate")}
                        value={values.from}
                        change={(value) => change("from", value)}
                        disabled={false}
                        invalid={invalid}
                      />
                      <RecordDate
                        label={t("toDate")}
                        value={values.to}
                        change={(value) => change("to", value)}
                        disabled={false}
                        invalid={invalid}
                        min={values.from}
                      />
                    </>
                  )}
                </div>
                {invalid && (
                  <p role="alert" className="text-danger text-sm">
                    {t("invalidWindow")}
                  </p>
                )}
                {[options, officials, institutions].some((result) => result.kind !== "ok") && (
                  <p role="status" className="text-default-600 text-sm">
                    {t("filterError")}
                  </p>
                )}
              </ModalBody>
              <ModalFooter>
                <Button
                  variant="flat"
                  onPress={() => {
                    setValues({
                      ...values,
                      assessment: "",
                      deadline_state: "",
                      subject_id: "",
                      area_id: "",
                      official_id: "",
                      institution_id: "",
                      from: "",
                      to: "",
                    });
                    setReset((key) => key + 1);
                    setInvalid(false);
                  }}
                >
                  {t("clearFilters")}
                </Button>
                <Button variant="flat" onPress={close}>
                  {t("cancelFilters")}
                </Button>
                <Button color="primary" onPress={apply}>
                  {t("applyFilters")}
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>
    </>
  );
}

function FilterParty({
  kind,
  locale,
  initial,
  value,
  onChange,
}: {
  kind: "officials" | "institutions";
  locale: Locale;
  initial: DirectoryEntry[];
  value: string;
  onChange: (id: string) => void;
}) {
  const t = useTranslations("promise_tracker");
  const [selected, setSelected] = useState(initial.find((item) => item.id === value));
  const [query, setQuery] = useState(selected?.name ?? (value ? t("selected") : ""));
  const [settled, setSettled] = useState("");
  const [page, setPage] = useState(1);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(query), 250);
    return () => clearTimeout(timer);
  }, [query]);
  const params = new URLSearchParams({ kind, q: settled, page: String(page) });
  const { data, error, isLoading } = useSWR(
    !value && query === settled ? [`/api/promises/parties?${params}`, locale] : null,
    async ([url, language]) => {
      const response = await fetch(url, { headers: { "Accept-Language": language } });
      const body = await response.json();
      if (!response.ok || body.success !== true || !Array.isArray(body.data?.entries))
        throw new Error("Directory unavailable");
      return body.data as { entries: DirectoryEntry[]; last_page: number };
    },
    { revalidateOnFocus: false, shouldRetryOnError: false },
  );
  const entries = value
    ? [selected ?? { id: value, name: t("selected"), language: locale }]
    : error || query !== settled
      ? []
      : (data?.entries ?? initial);
  return (
    <div className="space-y-2">
      <Autocomplete
        label={t(kind === "officials" ? "official" : "institution")}
        placeholder={t(kind === "officials" ? "findOfficial" : "findInstitution")}
        selectedKey={value || null}
        inputValue={query}
        isLoading={isLoading || query !== settled}
        items={entries}
        inputProps={{ maxLength: 120 }}
        onInputChange={(text) => {
          setQuery(text);
          setPage(1);
          if (text !== selected?.name) onChange("");
        }}
        onSelectionChange={(key) => {
          const entry = entries.find((item) => item.id === key);
          if (entry) {
            setSelected(entry);
            setQuery(entry.name);
            onChange(entry.id);
          } else if (!key) {
            onChange("");
          }
        }}
        listboxProps={{ emptyContent: error ? t("filterError") : t("directoryNoMatches") }}
      >
        {(entry) => (
          <AutocompleteItem key={entry.id} textValue={entry.name}>
            <bdi lang={entry.language}>{entry.name}</bdi>
          </AutocompleteItem>
        )}
      </Autocomplete>
      {!value && data && data.last_page > 1 && (
        <div className="flex gap-2">
          {page > 1 && (
            <Button size="sm" variant="flat" onPress={() => setPage(page - 1)}>
              {t("previousPage")}
            </Button>
          )}
          {page < data.last_page && (
            <Button size="sm" variant="flat" onPress={() => setPage(page + 1)}>
              {t("nextPage")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

export function PromiseListControls({ browse, deadlineOrder }: { browse: Browse; deadlineOrder?: boolean }) {
  const t = useTranslations("promise_tracker");
  const router = useRouter();
  const sort = browse.sort === "deadline" && !deadlineOrder ? "newest" : browse.sort;
  return (
    <div className="grid gap-3 sm:flex">
      <Select
        className="sm:max-w-72"
        classNames={{ trigger: "shadow-none" }}
        label={t("deadlineDates")}
        selectedKeys={browse.deadlineState ? [browse.deadlineState] : []}
        placeholder={t("anyDate")}
        onChange={(e) =>
          router.push(
            browseLink(browse, {
              deadline_state: e.target.value || null,
              from: null,
              to: null,
              page: null,
              directory: null,
            }),
          )
        }
      >
        {deadlineStates.map((state) => (
          <SelectItem key={state}>{t(`deadlineStates.${state}`)}</SelectItem>
        ))}
      </Select>
      <Select
        className="sm:max-w-72"
        classNames={{ trigger: "shadow-none" }}
        label={t("sort")}
        selectedKeys={[sort]}
        disallowEmptySelection
        onChange={(e) =>
          router.push(
            browseLink(browse, {
              sort: e.target.value === "deadline" ? null : e.target.value,
              page: null,
              directory: null,
            }),
          )
        }
      >
        {(["deadline", "newest", "oldest"] as const).map((sort) => (
          <SelectItem key={sort}>{t(sort === "deadline" ? "deadlineOrder" : sort)}</SelectItem>
        ))}
      </Select>
    </div>
  );
}
