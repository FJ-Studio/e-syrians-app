"use client";

import { Link } from "@/i18n/routing";
import type { DirectoryEntry } from "@/lib/promises/api";
import { saveDirectoryProposal, type DraftReceipt } from "@/lib/promises/contribution-client";
import { isEditableDraft, promiseSubmissionHref } from "@/lib/promises/contributions";
import type { DirectoryKind } from "@/lib/promises/directory";
import {
  buildDirectoryPayload,
  directoryFieldIssues,
  directoryNameLocales,
  directoryPrimaryLanguage,
  directoryValues,
  type DirectoryDraft,
  type DirectoryIssue,
  type DirectoryProposalKind,
  type DirectoryTextField,
  type RoleTextField,
} from "@/lib/promises/directory-contributions";
import type { Locale } from "@/lib/types/locale";
import { Autocomplete, AutocompleteItem, Button, Input, Select, SelectItem, Switch } from "@heroui/react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type FormEvent } from "react";
import useSWR from "swr";
import { panel } from "./presentation";
import { RecordDate } from "./record-fields";
import { ReviewFeedback, SubmissionStatus } from "./submission-view";

type Notice =
  | "saved"
  | "submitted"
  | "saveFailed"
  | "submitFailed"
  | "checkFields"
  | "conflict"
  | "verificationRequired"
  | "sessionExpired"
  | "captchaError"
  | "rateLimited"
  | "editBeforeSubmitting";
const languages = ["und", "ar", "en", "ku", "fr", "de", "tr", "es"];

export function DirectoryProposalForm({
  locale,
  kind,
  initial,
  official,
  institution,
}: {
  locale: Locale;
  kind: DirectoryProposalKind;
  initial?: DirectoryDraft;
  official?: DirectoryEntry;
  institution?: DirectoryEntry;
}) {
  const t = useTranslations("promise_tracker.directory_proposals");
  const record = useTranslations("promise_tracker.record");
  const [values, setValues] = useState(() => ({
    ...directoryValues(initial?.payload, locale),
    ...(!initial && { official: official?.id ?? "", institution: institution?.id ?? "" }),
  }));
  const [receipt, setReceipt] = useState<DraftReceipt | undefined>(initial);
  const [issues, setIssues] = useState<DirectoryIssue[]>([]);
  const [notice, setNotice] = useState<Notice>();
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const writing = useRef(false);
  const locked = Boolean(receipt && !isEditableDraft(receipt));
  const disabled = busy || locked;
  const term = kind === "office_term";
  const languageList = [...new Set([...languages, values.language, values.officeTerm.language])];
  const displayNames = new Intl.DisplayNames(locale, { type: "language" });

  function update(field: DirectoryTextField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setIssues((current) => current.filter((issue) => issue !== field));
    setNotice(undefined);
    setDirty(true);
  }

  function updateRole(field: RoleTextField | "enabled", value: string | boolean) {
    setValues((current) => ({ ...current, officeTerm: { ...current.officeTerm, [field]: value } }));
    setIssues((current) =>
      current.filter(
        (issue) =>
          issue !== "officeTerm" &&
          !(issue === `officeTerm.${field}` || (field === "enabled" && issue.startsWith("officeTerm."))),
      ),
    );
    setNotice(undefined);
    setDirty(true);
  }

  function showIssues(errors: DirectoryIssue[]) {
    setIssues(errors);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || writing.current) return;
    const submit = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("data-intent") === "submit";
    const built = buildDirectoryPayload(kind, values);
    if (!built.ok) {
      showIssues(built.issues);
      setNotice("checkFields");
      return;
    }
    if (submit && receipt?.state === "changes_requested" && !dirty && receipt.submitted_at) {
      setNotice("editBeforeSubmitting");
      return;
    }
    writing.current = true;
    setBusy(true);
    setNotice(undefined);
    try {
      const result = await saveDirectoryProposal(locale, {
        kind,
        draft: receipt,
        payload: !receipt || dirty ? built.payload : undefined,
        submit,
      });
      if (result.saved) {
        setReceipt(result.saved);
        setDirty(false);
      }
      if (!result.ok) {
        if (result.code === "directory_revision_unchanged") return setNotice("editBeforeSubmitting");
        return explain(result, submit ? "submitFailed" : "saveFailed");
      }
      setReceipt(result.receipt);
      setNotice(submit ? "submitted" : "saved");
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  function explain(result: { status: number; code?: string; fields?: string[] }, fallback: Notice) {
    const errors = directoryFieldIssues(result.fields ?? []);
    showIssues(errors);
    if (result.code?.startsWith("recaptcha_")) setNotice("captchaError");
    else if (result.status === 401) setNotice("sessionExpired");
    else if (result.code === "you_are_not_verified") setNotice("verificationRequired");
    else if (result.status === 409) setNotice("conflict");
    else if (result.status === 429) setNotice("rateLimited");
    else setNotice(errors.length ? "checkFields" : fallback);
  }

  return (
    <form
      noValidate
      onSubmit={save}
      aria-busy={busy}
      className="space-y-4"
      onKeyDown={(event) => {
        if (
          event.key === "Enter" &&
          event.target instanceof HTMLInputElement &&
          event.target.getAttribute("role") === "combobox"
        )
          event.preventDefault();
      }}
    >
      <div className="flex flex-wrap items-center gap-2" aria-live="polite">
        {receipt && <SubmissionStatus state={receipt.state} />}
        {busy && <p className="text-default-700 text-sm">{record("saving")}</p>}
        {notice && (
          <p className="text-default-700 text-sm">
            {notice === "checkFields" || notice === "submitted" || notice === "submitFailed"
              ? t(notice)
              : record(notice)}
          </p>
        )}
        {receipt && (
          <Link
            href={promiseSubmissionHref(receipt.id)}
            prefetch={false}
            target={notice === "conflict" ? "_blank" : undefined}
            rel={notice === "conflict" ? "noopener noreferrer" : undefined}
            className="text-primary text-sm font-medium underline"
          >
            {t("openSaved")}
          </Link>
        )}
      </div>
      {initial && <ReviewFeedback submission={initial} />}
      <fieldset disabled={disabled} className={`${panel} min-w-0 space-y-4`}>
        <Input
          label={t(term ? "role" : kind === "official" ? "officialName" : "institutionName")}
          value={values.label}
          onValueChange={(value) => update("label", value)}
          maxLength={160}
          isRequired
          isDisabled={disabled}
          isInvalid={issues.includes("label")}
          errorMessage={t("required")}
          classNames={{ input: "[unicode-bidi:plaintext]" }}
        />
        <Select
          label={t("language")}
          selectedKeys={[values.language]}
          isDisabled={disabled}
          disallowEmptySelection
          isInvalid={issues.includes("language")}
          onChange={(event) => {
            if (event.target.value) update("language", event.target.value);
          }}
        >
          {languageList.map((code) => (
            <SelectItem key={code}>{languageLabel(code)}</SelectItem>
          ))}
        </Select>
        {!term && (
          <div className="space-y-3">
            <p className="text-default-600 text-sm">{t("translationHelp")}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {directoryNameLocales
                .filter((language) => language !== directoryPrimaryLanguage(values.language))
                .map((language) => (
                  <Input
                    key={language}
                    label={t(`translationLocales.${language}`)}
                    value={values.nameTranslations[language] ?? ""}
                    classNames={{ input: "[unicode-bidi:plaintext]" }}
                    onValueChange={(value) => {
                      setValues((current) => ({
                        ...current,
                        nameTranslations: { ...current.nameTranslations, [language]: value },
                      }));
                      setIssues((current) =>
                        current.filter(
                          (issue) => issue !== `name_translations.${language}` && issue !== "name_translations",
                        ),
                      );
                      setNotice(undefined);
                      setDirty(true);
                    }}
                    maxLength={160}
                    isDisabled={disabled}
                    isInvalid={issues.includes("name_translations") || issues.includes(`name_translations.${language}`)}
                    errorMessage={t("translationError")}
                  />
                ))}
            </div>
          </div>
        )}
        {kind === "official" && (
          <section className="border-default-200 space-y-4 border-t pt-5" aria-label={t("optionalRole")}>
            <div className="space-y-2">
              <Switch
                isSelected={values.officeTerm.enabled}
                onValueChange={(value) => updateRole("enabled", value)}
                isDisabled={disabled}
              >
                {t("optionalRole")}
              </Switch>
              <p className="text-default-600 text-sm">{t("optionalRoleHelp")}</p>
            </div>
            {values.officeTerm.enabled && (
              <div className="space-y-4">
                <p className="text-default-600 text-sm">{t("combinedReviewHelp")}</p>
                {issues.includes("officeTerm") && (
                  <p role="alert" className="text-danger text-sm">
                    {t("checkFields")}
                  </p>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                  <DirectoryTermParty
                    kind="institutions"
                    locale={locale}
                    initial={institution}
                    selected={values.officeTerm.institution}
                    change={(id) => updateRole("institution", id)}
                    disabled={disabled}
                    invalid={issues.includes("officeTerm.institution")}
                  />
                  <Input
                    label={t("role")}
                    value={values.officeTerm.label}
                    onValueChange={(value) => updateRole("label", value)}
                    isRequired
                    isDisabled={disabled}
                    isInvalid={issues.includes("officeTerm.label")}
                    maxLength={160}
                    errorMessage={t("translationError")}
                    classNames={{ input: "[unicode-bidi:plaintext]" }}
                  />
                </div>
                <div className="space-y-4 pb-2">
                  <Select
                    label={t("roleLanguage")}
                    selectedKeys={[values.officeTerm.language]}
                    isDisabled={disabled}
                    disallowEmptySelection
                    isInvalid={issues.includes("officeTerm.language")}
                    onChange={(event) => {
                      if (event.target.value) updateRole("language", event.target.value);
                    }}
                  >
                    {languageList.map((code) => (
                      <SelectItem key={code}>{languageLabel(code)}</SelectItem>
                    ))}
                  </Select>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <RecordDate
                      label={t("start")}
                      value={values.officeTerm.start}
                      change={(value) => updateRole("start", value)}
                      disabled={disabled}
                      invalid={issues.includes("officeTerm.start")}
                    />
                    <RecordDate
                      label={t("end")}
                      value={values.officeTerm.end}
                      change={(value) => updateRole("end", value)}
                      disabled={disabled}
                      invalid={issues.includes("officeTerm.end")}
                      min={values.officeTerm.start}
                    />
                  </div>
                  {issues.includes("officeTerm.end") && <p className="text-danger text-sm">{t("endError")}</p>}
                </div>
              </div>
            )}
          </section>
        )}
        {term && (
          <>
            <p className="text-default-600 text-sm">{t("termHelp")}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <DirectoryTermParty
                kind="officials"
                locale={locale}
                initial={official}
                selected={values.official}
                change={(id) => update("official", id)}
                disabled={disabled}
                invalid={issues.includes("official")}
              />
              <DirectoryTermParty
                kind="institutions"
                locale={locale}
                initial={institution}
                selected={values.institution}
                change={(id) => update("institution", id)}
                disabled={disabled}
                invalid={issues.includes("institution")}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <RecordDate
                label={t("start")}
                value={values.start}
                change={(value) => update("start", value)}
                disabled={disabled}
                invalid={issues.includes("start")}
              />
              <RecordDate
                label={t("end")}
                value={values.end}
                change={(value) => update("end", value)}
                disabled={disabled}
                invalid={issues.includes("end")}
                min={values.start}
              />
            </div>
            {issues.includes("end") && <p className="text-danger text-sm">{t("endError")}</p>}
          </>
        )}
      </fieldset>
      {!locked && (
        <div className="flex flex-wrap gap-2">
          <Button type="submit" data-intent="save" variant="flat" isDisabled={disabled}>
            {record("save")}
          </Button>
          <Button type="submit" data-intent="submit" color="primary" isDisabled={disabled}>
            {record("submit")}
          </Button>
        </div>
      )}
    </form>
  );

  function languageLabel(code: string) {
    if (code === "und") return t("unspecifiedLanguage");
    try {
      return displayNames.of(code) ?? code;
    } catch {
      return code;
    }
  }
}

function DirectoryTermParty({
  kind,
  locale,
  initial,
  selected,
  change,
  disabled,
  invalid,
}: {
  kind: DirectoryKind;
  locale: Locale;
  initial?: DirectoryEntry;
  selected: string;
  change: (id: string) => void;
  disabled: boolean;
  invalid: boolean;
}) {
  const t = useTranslations("promise_tracker");
  const [chosen, setChosen] = useState(initial);
  const [search, setSearch] = useState("");
  const [settled, setSettled] = useState("");
  const [page, setPage] = useState(1);
  const [opened, setOpened] = useState(false);
  const label = t(kind === "officials" ? "official" : "institution");
  useEffect(() => {
    const timeout = setTimeout(() => setSettled(search), 250);
    return () => clearTimeout(timeout);
  }, [search]);
  const params = new URLSearchParams({ kind, q: settled.trim(), page: String(page) });
  const { data, error, isLoading, mutate } = useSWR(
    opened && !selected && !disabled && search === settled
      ? ([`/api/promises/parties?${params}`, locale] as const)
      : null,
    async ([url, language]) => {
      const res = await fetch(url, { headers: { "Accept-Language": language } });
      const body = await res.json();
      if (!res.ok || body.success !== true || !Array.isArray(body.data?.entries))
        throw new Error("Directory unavailable");
      return body.data as { entries: DirectoryEntry[]; last_page: number };
    },
    { revalidateOnFocus: false, shouldRetryOnError: false },
  );
  if (selected)
    return (
      <div className="space-y-1">
        <Input
          label={label}
          value={chosen?.id === selected ? chosen.name : t("record.existingReference")}
          isReadOnly
          isDisabled={disabled}
        />
        <Button
          type="button"
          size="sm"
          variant="light"
          isDisabled={disabled}
          onPress={() => {
            change("");
            setSearch("");
            setPage(1);
          }}
        >
          {t("directory_proposals.changeParty", { party: label })}
        </Button>
      </div>
    );
  const entries = search === settled && !error ? (data?.entries ?? []) : [];
  const loading = opened && (search !== settled || isLoading);
  return (
    <div className="space-y-1">
      <Autocomplete
        label={label}
        menuTrigger="focus"
        selectedKey={null}
        inputValue={search}
        items={entries}
        inputProps={{ maxLength: 120 }}
        isRequired
        isDisabled={disabled}
        isInvalid={invalid}
        isLoading={loading}
        errorMessage={t("directory_proposals.required")}
        onOpenChange={(open) => {
          if (open) setOpened(true);
        }}
        onInputChange={(value) => {
          setOpened(true);
          if (value !== search) {
            setSearch(value);
            setPage(1);
          }
        }}
        onSelectionChange={(id) => {
          const entry = entries.find((item) => item.id === id);
          if (entry) {
            setChosen(entry);
            change(entry.id);
          }
        }}
        listboxProps={{
          emptyContent: loading ? t("record.searching") : error ? t("filterError") : t("directoryNoMatches"),
        }}
      >
        {(entry) => (
          <AutocompleteItem key={entry.id} textValue={entry.name}>
            <bdi lang={entry.language}>{entry.name}</bdi>
          </AutocompleteItem>
        )}
      </Autocomplete>
      {error && (
        <Button type="button" size="sm" variant="light" onPress={() => void mutate()}>
          {t("retry")}
        </Button>
      )}
      {search === settled && !error && (
        <div className="flex flex-wrap gap-2">
          {page > 1 && (
            <Button type="button" size="sm" variant="light" onPress={() => setPage(page - 1)}>
              {t("previousPage")}
            </Button>
          )}
          {data && page < Math.min(data.last_page, 10_000) && (
            <Button type="button" size="sm" variant="light" onPress={() => setPage(page + 1)}>
              {t("nextPage")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
