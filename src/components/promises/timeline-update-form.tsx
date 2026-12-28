"use client";

import { Link } from "@/i18n/routing";
import { isPromiseId } from "@/lib/promises/browse";
import { resubmitTimelineUpdate, type DraftReceipt } from "@/lib/promises/contribution-client";
import { promiseSubmissionHref, UNDETERMINED_LANGUAGE } from "@/lib/promises/contributions";
import { contributionListHref } from "@/lib/promises/submission-kinds";
import {
  buildTimelinePayload,
  isTimelineIssue,
  TIMELINE_UPDATE_MAX,
  TIMELINE_UPDATE_MIN,
  timelineLanguages,
  timelineRevisionChanges,
  type TimelineIssue,
  type TimelineSubmission,
} from "@/lib/promises/timeline-contributions";
import { generateToken } from "@/lib/recaptcha";
import type { Locale } from "@/lib/types/locale";
import { Button, Input, Select, SelectItem, Switch, Textarea } from "@heroui/react";
import { useTranslations } from "next-intl";
import { useRef, useState, type FormEvent } from "react";
import { quietButton } from "./presentation";
import { ReviewFeedback, SubmissionStatus } from "./submission-view";

type ErrorNotice =
  | "checkFields"
  | "failed"
  | "unavailable"
  | "captchaError"
  | "sessionExpired"
  | "verificationRequired"
  | "conflict"
  | "unchanged"
  | "revisionFailed"
  | "rateLimited";

type Props = { locale: Locale } & (
  | { promiseId: string; initial?: never }
  | { promiseId?: never; initial: TimelineSubmission }
);

export function TimelineUpdateForm({ promiseId, locale, initial }: Props) {
  const t = useTranslations("promise_tracker.timeline_submission");
  const record = useTranslations("promise_tracker.record");
  const [body, setBody] = useState(initial?.payload.body ?? "");
  const [language, setLanguage] = useState(initial?.payload.original_language ?? UNDETERMINED_LANGUAGE);
  const [includeSource, setIncludeSource] = useState(Boolean(initial?.payload.source));
  const [url, setUrl] = useState(initial?.payload.source?.url ?? "");
  const [publisher, setPublisher] = useState(initial?.payload.source?.publisher ?? "");
  const [sourceLanguage, setSourceLanguage] = useState(initial?.payload.source?.source_language ?? "");
  const [saved, setSaved] = useState(initial?.payload);
  const [revision, setRevision] = useState<DraftReceipt | undefined>(initial);
  const [issues, setIssues] = useState<TimelineIssue[]>([]);
  const [error, setError] = useState<ErrorNotice>();
  const [busy, setBusy] = useState(false);
  const [submission, setSubmission] = useState<string>();
  const sending = useRef(false);

  function update(field: TimelineIssue, set: (value: string) => void, value: string) {
    set(value);
    setError(undefined);
    setIssues((current) => current.filter((item) => item !== field));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current || submission) return;
    const built = buildTimelinePayload({
      body,
      original_language: language,
      ...(includeSource
        ? { source: { url, publisher, ...(sourceLanguage ? { source_language: sourceLanguage } : {}) } }
        : {}),
    });
    if (!built.ok) {
      setIssues(built.issues);
      setError("checkFields");
      return;
    }
    setError(undefined);
    setIssues([]);
    sending.current = true;
    setBusy(true);
    try {
      if (revision && saved) {
        const result = await resubmitTimelineUpdate(locale, revision, timelineRevisionChanges(saved, built.payload));
        if (result.ok) setSubmission(result.receipt.id);
        else {
          if ("saved" in result && result.saved) {
            setRevision(result.saved);
            setSaved(built.payload);
          }
          explain(result.status, result.code, result.fields, "revisionFailed");
        }
        return;
      }
      const token = await generateToken("promise_timeline_update").catch(() => null);
      if (!token) {
        setError("captchaError");
        return;
      }
      const result = await fetch(`/api/promises/${promiseId}/updates`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept-Language": locale },
        body: JSON.stringify({ payload: built.payload, recaptcha_token: token }),
      });
      const envelope = await result.json().catch(() => null);
      if (
        result.ok &&
        envelope?.success === true &&
        envelope.data?.state === "pending_review" &&
        typeof envelope.data.id === "string" &&
        isPromiseId(envelope.data.id)
      ) {
        setSubmission(envelope.data.id);
        return;
      }
      explain(result.status, envelope?.code, envelope?.fields, "failed");
    } catch {
      setError(initial ? "revisionFailed" : "failed");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  function explain(status: number, code: unknown, rawFields: unknown, fallback: ErrorNotice) {
    const fields = Array.isArray(rawFields)
      ? rawFields.filter((key: unknown) => typeof key === "string" && isTimelineIssue(key))
      : [];
    setIssues(fields);
    if (code === "recaptcha_token_required" || code === "recaptcha_verification_failed") setError("captchaError");
    else if (code === "you_are_not_verified") setError("verificationRequired");
    else if (code === "timeline_revision_unchanged") setError("unchanged");
    else if (status === 409) setError("conflict");
    else if (status === 401) setError("sessionExpired");
    else if (status === 429) setError("rateLimited");
    else if (status === 404) setError("unavailable");
    else setError(fields.length ? "checkFields" : fallback);
  }

  if (submission)
    return (
      <div className="space-y-3" role="status">
        <SubmissionStatus state="pending_review" />
        <p className="text-default-700">{t(initial ? "resubmitted" : "sent")}</p>
        <Link
          href={initial ? contributionListHref("timeline_update") : promiseSubmissionHref(submission)}
          prefetch={false}
          className={quietButton}
        >
          {initial ? record("mySubmissions") : t("track")}
        </Link>
      </div>
    );

  return (
    <form onSubmit={submit} noValidate aria-busy={busy} className="space-y-4">
      {initial && (
        <>
          <SubmissionStatus state="changes_requested" />
          <ReviewFeedback submission={initial} />
        </>
      )}
      <p className="text-default-600 text-sm">{t(initial ? "revisionHelp" : "help")}</p>
      <fieldset disabled={busy} className="space-y-4">
        <Textarea
          isRequired
          label={t("body")}
          value={body}
          maxLength={TIMELINE_UPDATE_MAX}
          minRows={4}
          isDisabled={busy}
          classNames={{ input: "[unicode-bidi:plaintext]" }}
          onValueChange={(value) => update("body", setBody, value)}
          isInvalid={issues.includes("body")}
          errorMessage={t("bodyLength", { min: TIMELINE_UPDATE_MIN, max: TIMELINE_UPDATE_MAX })}
        />
        <TimelineLanguage
          locale={locale}
          label={t("language")}
          value={language}
          disabled={busy}
          invalid={issues.includes("original_language")}
          onChange={(value) => update("original_language", setLanguage, value)}
        />
        <Switch
          isSelected={includeSource}
          isDisabled={busy}
          onValueChange={(chosen) => {
            setIncludeSource(chosen);
            setError(undefined);
            setIssues((current) => current.filter((field) => !field.startsWith("source")));
          }}
        >
          {t("includeSource")}
        </Switch>
        {includeSource && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              type="url"
              label={record("sourceUrl")}
              value={url}
              maxLength={2048}
              dir="ltr"
              isRequired
              isDisabled={busy}
              onValueChange={(value) => update("source.url", setUrl, value)}
              isInvalid={issues.includes("source.url")}
              errorMessage={t("invalidUrl")}
            />
            <Input
              label={record("publisher")}
              value={publisher}
              maxLength={160}
              isRequired
              isDisabled={busy}
              onValueChange={(value) => update("source.publisher", setPublisher, value)}
              isInvalid={issues.includes("source.publisher")}
              errorMessage={t("requiredPublisher")}
            />
            <TimelineLanguage
              locale={locale}
              label={record("sourceLanguage")}
              value={sourceLanguage}
              inherit
              disabled={busy}
              invalid={issues.includes("source.source_language")}
              onChange={(value) => update("source.source_language", setSourceLanguage, value)}
            />
          </div>
        )}
      </fieldset>
      {error && (
        <p role="alert" className="text-danger text-sm">
          {error === "checkFields" ||
          error === "failed" ||
          error === "unavailable" ||
          error === "revisionFailed" ||
          error === "unchanged"
            ? t(error)
            : record(error)}
        </p>
      )}
      {error === "conflict" && initial && (
        <Link
          href={promiseSubmissionHref(initial.id)}
          target="_blank"
          rel="noopener noreferrer"
          prefetch={false}
          className={quietButton}
        >
          {record("openSavedVersion")}
        </Link>
      )}
      <Button type="submit" color="primary" isDisabled={busy} isLoading={busy}>
        {initial ? t("resubmit") : record("submit")}
      </Button>
    </form>
  );
}

function TimelineLanguage({
  locale,
  label,
  value,
  disabled,
  invalid,
  inherit = false,
  onChange,
}: {
  locale: Locale;
  label: string;
  value: string;
  disabled: boolean;
  invalid: boolean;
  inherit?: boolean;
  onChange: (value: string) => void;
}) {
  const t = useTranslations("promise_tracker.timeline_submission");
  const names = new Intl.DisplayNames(locale, { type: "language" });
  const options = [...new Set([...(inherit ? ["inherit"] : []), ...timelineLanguages, ...(value ? [value] : [])])];
  const languageName = (code: string) => {
    try {
      return names.of(code) ?? code;
    } catch {
      return code;
    }
  };
  return (
    <Select
      label={label}
      selectedKeys={[value || "inherit"]}
      disallowEmptySelection
      isInvalid={invalid}
      isDisabled={disabled}
      onChange={(event) => {
        if (event.target.value) onChange(event.target.value === "inherit" ? "" : event.target.value);
      }}
    >
      {options.map((code) => (
        <SelectItem key={code}>
          {code === "inherit" ? t("sameLanguage") : code === "und" ? t("unspecified") : languageName(code)}
        </SelectItem>
      ))}
    </Select>
  );
}
