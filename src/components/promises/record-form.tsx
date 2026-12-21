"use client";

import { Link, useRouter } from "@/i18n/routing";
import type { DirectoryEntry } from "@/lib/promises/api";
import { submissionFieldIssues, writePromiseDraft, type DraftReceipt } from "@/lib/promises/contribution-client";
import {
  buildDraftPayload,
  deadlineTypes,
  draftValues,
  isEditableDraft,
  MAX_PROMISE_ITEMS,
  MY_PROMISE_SUBMISSIONS,
  promiseSubmissionHref,
  relativeUnits,
  type DraftDetail,
  type DraftIssue,
  type DraftSource,
  type DraftValues,
} from "@/lib/promises/contributions";
import type { Locale } from "@/lib/types/locale";
import { Button, Input, Select, SelectItem, Textarea } from "@heroui/react";
import { useTranslations } from "next-intl";
import { useRef, useState, type FormEvent } from "react";
import { PromisePartyPicker } from "./party-picker";
import { panel } from "./presentation";
import { RecordDate, RecordMonth, RecordYear } from "./record-fields";
import { ReviewFeedback, SubmissionStatus } from "./submission-view";

type Notice =
  | "saved"
  | "submitted"
  | "saveFailed"
  | "submitFailed"
  | "captchaError"
  | "conflict"
  | "sessionExpired"
  | "verificationRequired"
  | "rateLimited"
  | "editBeforeSubmitting";
const blankSource: DraftSource = { url: "", publisher: "", source_language: "" };

export function PromiseRecordForm({
  locale,
  initial,
  parties = [],
}: {
  locale: Locale;
  initial?: DraftDetail;
  parties?: DirectoryEntry[];
}) {
  const t = useTranslations("promise_tracker.record");
  const router = useRouter();
  const [values, setValues] = useState(() => draftValues(initial?.payload));
  const [savedValues, setSavedValues] = useState(values);
  const [receipt, setReceipt] = useState<DraftReceipt | undefined>(initial);
  const [notice, setNotice] = useState<Notice>();
  const [issues, setIssues] = useState<DraftIssue[]>([]);
  const [busy, setBusy] = useState(false);
  const writing = useRef(false);
  const [savedPayload, setSavedPayload] = useState(initial?.payload ?? {});
  const locked = Boolean(receipt && !isEditableDraft(receipt));
  const disabled = locked || busy;

  function setField<K extends keyof DraftValues>(key: K, value: DraftValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
    if (notice === "saved") setNotice(undefined);
  }

  const field = (
    key:
      | "title"
      | "text"
      | "statementOn"
      | "deadlineValue"
      | "deadlineEnd"
      | "relativeAmount"
      | "deadlineQuote"
      | "deadlineLanguage",
  ) => ({
    value: values[key],
    onValueChange: (value: string) => setField(key, value),
    isDisabled: disabled,
  });

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (writing.current || locked) return;
    const button = (event.nativeEvent as SubmitEvent).submitter;
    const submit = button?.getAttribute("data-intent") === "submit" && Boolean(receipt);
    setNotice(undefined);
    setIssues([]);
    const draft = buildDraftPayload(values, submit, savedPayload);
    if (!draft.ok) {
      setIssues(draft.issues);
      return;
    }

    const explain = (result: { status: number; code?: string; fields?: string[] }, fallback: Notice) => {
      const errors = submissionFieldIssues(result.fields ?? []);
      setIssues(errors);
      if (result.status === 409) setNotice("conflict");
      else if (result.status === 401) setNotice("sessionExpired");
      else if (result.code?.startsWith("recaptcha_")) setNotice("captchaError");
      else if (result.code === "you_are_not_verified") setNotice("verificationRequired");
      else if (result.status === 429) setNotice("rateLimited");
      else setNotice(fallback);
    };

    writing.current = true;
    setBusy(true);
    try {
      let current = receipt;
      const changed = JSON.stringify(values) !== JSON.stringify(savedValues) || !savedPayload.original_language;
      if (!current || changed) {
        const saved = await writePromiseDraft(locale, { action: "save", draft: current, payload: draft.payload });
        if (!saved.ok) {
          explain(saved, "saveFailed");
          return;
        }
        current = saved.receipt;
        setReceipt(current);
        setSavedValues(values);
        setSavedPayload(draft.payload);
        if (!receipt) {
          setNotice("saved");
          router.replace(promiseSubmissionHref(current.id), { scroll: false });
          return;
        }
      }
      if (!submit) {
        setNotice("saved");
        return;
      }
      if (current.state === "changes_requested" && current.submitted_at) {
        setNotice("editBeforeSubmitting");
        return;
      }
      const submitted = await writePromiseDraft(locale, { action: "submit", draft: current });
      if (!submitted.ok) {
        explain(submitted, "submitFailed");
        return;
      }
      setReceipt(submitted.receipt);
      setNotice("submitted");
    } finally {
      setBusy(false);
      writing.current = false;
    }
  }

  return (
    <form
      onSubmit={save}
      noValidate
      className="space-y-5"
      onKeyDown={(event) => {
        if (
          event.key === "Enter" &&
          event.target instanceof HTMLInputElement &&
          event.target.getAttribute("role") === "combobox"
        ) {
          event.preventDefault();
        }
      }}
    >
      <div className="flex flex-wrap items-center gap-2" role="status">
        {receipt && <SubmissionStatus state={receipt.state} />}
        {(notice === "saved" || notice === "submitted") && <p className="text-default-700 text-sm">{t(notice)}</p>}
      </div>
      {initial && !locked && <ReviewFeedback submission={initial} />}
      <fieldset disabled={disabled} className="min-w-0 space-y-5">
        <section className={`${panel} space-y-4`} aria-labelledby="promise-statement">
          <h2 id="promise-statement" className="text-foreground text-lg font-semibold">
            {t("statement")}
          </h2>
          <Input
            {...field("title")}
            label={t("promiseTitle")}
            classNames={{ input: "[unicode-bidi:plaintext]" }}
            maxLength={160}
            isInvalid={issues.includes("title")}
          />
          <Textarea
            {...field("text")}
            label={t("promiseText")}
            classNames={{ input: "[unicode-bidi:plaintext]" }}
            minRows={6}
            maxLength={10_000}
            isInvalid={issues.includes("text")}
          />
          <div className="sm:max-w-[calc(50%-0.375rem)]">
            <RecordDate
              label={t("statementDate")}
              value={values.statementOn}
              change={(date) => setField("statementOn", date)}
              disabled={disabled}
              invalid={issues.includes("statementOn")}
            />
          </div>
          <datalist id="promise-language-tags">
            {["ar", "en", "ku", "fr", "tr", "de", "es"].map((code) => (
              <option key={code} value={code} label={new Intl.DisplayNames(locale, { type: "language" }).of(code)} />
            ))}
          </datalist>
        </section>

        <section className={`${panel} space-y-4`} aria-labelledby="promise-deadline">
          <h2 id="promise-deadline" className="text-foreground text-lg font-semibold">
            {t("deadline")}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label={t("deadlineType")}
              selectedKeys={[values.deadlineType]}
              disallowEmptySelection
              isDisabled={disabled}
              onChange={(event) => {
                const type = deadlineTypes.find((option) => option === event.target.value);
                if (!type || type === values.deadlineType) return;
                setValues((current) => ({ ...current, deadlineType: type, deadlineValue: "", deadlineEnd: "" }));
              }}
            >
              {deadlineTypes.map((code) => (
                <SelectItem key={code}>{t(`deadlines.${code}`)}</SelectItem>
              ))}
            </Select>
            {values.deadlineType === "month" ? (
              <RecordMonth
                value={values.deadlineValue}
                change={(date) => setField("deadlineValue", date)}
                disabled={disabled}
                invalid={issues.includes("deadline")}
              />
            ) : values.deadlineType === "year" ? (
              <RecordYear
                value={values.deadlineValue}
                change={(date) => setField("deadlineValue", date)}
                disabled={disabled}
                invalid={issues.includes("deadline")}
              />
            ) : values.deadlineType !== "none" ? (
              <RecordDate
                label={t(
                  values.deadlineType === "relative"
                    ? "anchorDate"
                    : values.deadlineType === "range"
                      ? "fromDate"
                      : "deadlineValue",
                )}
                value={values.deadlineValue}
                change={(date) => setField("deadlineValue", date)}
                disabled={disabled}
                invalid={issues.includes("deadline")}
              />
            ) : null}
            {values.deadlineType === "range" && (
              <RecordDate
                label={t("toDate")}
                value={values.deadlineEnd}
                change={(date) => setField("deadlineEnd", date)}
                disabled={disabled}
                invalid={issues.includes("deadline")}
                min={values.deadlineValue}
              />
            )}
            {values.deadlineType === "relative" && (
              <>
                <Input
                  {...field("relativeAmount")}
                  label={t("relativeAmount")}
                  type="number"
                  min={1}
                  max={10_000}
                  isInvalid={issues.includes("deadline")}
                />
                <Select
                  label={t("relativeUnit")}
                  selectedKeys={[values.relativeUnit]}
                  disallowEmptySelection
                  isDisabled={disabled}
                  onChange={(event) => {
                    const unit = relativeUnits.find((option) => option === event.target.value);
                    if (unit) setField("relativeUnit", unit);
                  }}
                >
                  {relativeUnits.map((code) => (
                    <SelectItem key={code}>{t(`units.${code}`)}</SelectItem>
                  ))}
                </Select>
              </>
            )}
            <Input
              {...field("deadlineQuote")}
              label={t("deadlineQuote")}
              maxLength={2000}
              classNames={{ input: "[unicode-bidi:plaintext]" }}
            />
            {values.deadlineQuote && (
              <Input
                {...field("deadlineLanguage")}
                label={t("deadlineLanguage")}
                dir="ltr"
                maxLength={63}
                placeholder={t("languageExample")}
                isInvalid={issues.includes("deadline")}
              />
            )}
          </div>
        </section>

        <section className={`${panel} space-y-4`} aria-labelledby="promise-sources">
          <h2 id="promise-sources" className="text-foreground text-lg font-semibold">
            {t("sources")}
          </h2>
          <p className="text-default-600 text-sm">{t("sourceHelp")}</p>
          {values.sources.map((source, index) => (
            <div key={index} className="border-default-200 rounded-medium grid gap-3 border p-3 sm:grid-cols-2">
              {(
                [
                  ["url", "sourceUrl", "url", 2048],
                  ["publisher", "publisher", "text", 160],
                  ["source_language", "sourceLanguage", "text", 63],
                ] as const
              ).map(([key, label, type, maxLength]) => (
                <Input
                  key={key}
                  label={t(label)}
                  type={type}
                  value={source[key]}
                  classNames={{ input: key === "publisher" ? "[unicode-bidi:plaintext]" : "[direction:ltr]" }}
                  maxLength={maxLength}
                  placeholder={key === "source_language" ? t("languageExample") : undefined}
                  isDisabled={disabled}
                  isInvalid={issues.includes("source")}
                  onValueChange={(value) => {
                    const next = { ...source, [key]: value };
                    setField(
                      "sources",
                      values.sources.map((entry, i) => (i === index ? next : entry)),
                    );
                  }}
                />
              ))}
              <div className="flex items-end sm:justify-end">
                <Button
                  variant="flat"
                  type="button"
                  isDisabled={disabled}
                  onPress={() =>
                    setField(
                      "sources",
                      values.sources.filter((_, i) => i !== index),
                    )
                  }
                >
                  {t("removeSource")}
                </Button>
              </div>
            </div>
          ))}
          <Button
            variant="flat"
            type="button"
            isDisabled={disabled || values.sources.length >= MAX_PROMISE_ITEMS}
            onPress={() => setField("sources", [...values.sources, { ...blankSource }])}
          >
            {t("addSource")}
          </Button>
        </section>

        <section className={`${panel} space-y-3`} aria-labelledby="promise-parties">
          <h2 id="promise-parties" className="text-foreground text-lg font-semibold">
            {t("parties")}
          </h2>
          <PromisePartyPicker
            locale={locale}
            selected={values.responsibles}
            change={(items) => setField("responsibles", items)}
            parties={parties}
            disabled={disabled}
            invalid={issues.includes("responsibles")}
          />
        </section>
      </fieldset>

      {(issues.length > 0 || (notice && notice !== "saved" && notice !== "submitted")) && (
        <div role="alert" className="border-warning bg-warning/10 rounded-medium space-y-2 border px-4 py-3 text-sm">
          {notice && <p>{t(notice)}</p>}
          {issues.length > 0 && (
            <ul className="list-disc space-y-1 ps-5">
              {issues.map((issue) => (
                <li key={issue}>{t(`issues.${issue}`)}</li>
              ))}
            </ul>
          )}
          {notice === "conflict" && receipt && (
            <Link
              href={promiseSubmissionHref(receipt.id)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline"
            >
              {t("openSavedVersion")}
            </Link>
          )}
        </div>
      )}

      {!locked && (
        <div className="space-y-3">
          <p className="text-default-600 text-sm">{t(receipt ? "beforeSubmit" : "saveFirst")}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              color={receipt ? "default" : "primary"}
              variant={receipt ? "flat" : "solid"}
              type="submit"
              data-intent="save"
              isDisabled={busy}
              isLoading={busy}
            >
              {t(busy ? "saving" : "save")}
            </Button>
            {receipt && (
              <Button color="primary" type="submit" data-intent="submit" isDisabled={busy}>
                {t("submit")}
              </Button>
            )}
            <Link
              href={MY_PROMISE_SUBMISSIONS}
              prefetch={false}
              className="text-primary rounded px-3 py-2 text-sm hover:underline"
            >
              {t("mySubmissions")}
            </Link>
          </div>
        </div>
      )}
    </form>
  );
}
