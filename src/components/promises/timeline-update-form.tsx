"use client";

import { Link } from "@/i18n/routing";
import { isPromiseId } from "@/lib/promises/browse";
import { promiseSubmissionHref, UNDETERMINED_LANGUAGE } from "@/lib/promises/contributions";
import {
  buildTimelinePayload,
  isTimelineIssue,
  TIMELINE_UPDATE_MAX,
  TIMELINE_UPDATE_MIN,
  timelineLanguages,
  type TimelineIssue,
} from "@/lib/promises/timeline-contributions";
import { generateToken } from "@/lib/recaptcha";
import type { Locale } from "@/lib/types/locale";
import { Button, Input, Select, SelectItem, Switch, Textarea } from "@heroui/react";
import { useTranslations } from "next-intl";
import { useRef, useState, type FormEvent } from "react";
import { quietButton } from "./presentation";
import { SubmissionStatus } from "./submission-view";

type ErrorNotice =
  | "checkFields"
  | "failed"
  | "unavailable"
  | "captchaError"
  | "sessionExpired"
  | "verificationRequired"
  | "rateLimited";

export function TimelineUpdateForm({ promiseId, locale }: { promiseId: string; locale: Locale }) {
  const t = useTranslations("promise_tracker.timeline_submission");
  const record = useTranslations("promise_tracker.record");
  const [body, setBody] = useState("");
  const [language, setLanguage] = useState(UNDETERMINED_LANGUAGE);
  const [includeSource, setIncludeSource] = useState(false);
  const [url, setUrl] = useState("");
  const [publisher, setPublisher] = useState("");
  const [sourceLanguage, setSourceLanguage] = useState("");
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
      const fields = Array.isArray(envelope?.fields)
        ? envelope.fields.filter((key: unknown) => typeof key === "string" && isTimelineIssue(key))
        : [];
      setIssues(fields);
      if (envelope?.code === "recaptcha_token_required" || envelope?.code === "recaptcha_verification_failed")
        setError("captchaError");
      else if (envelope?.code === "you_are_not_verified") setError("verificationRequired");
      else if (result.status === 401) setError("sessionExpired");
      else if (result.status === 429) setError("rateLimited");
      else if (result.status === 404) setError("unavailable");
      else setError(fields.length ? "checkFields" : "failed");
    } catch {
      setError("failed");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  if (submission)
    return (
      <div className="space-y-3" role="status">
        <SubmissionStatus state="pending_review" />
        <p className="text-default-700">{t("sent")}</p>
        <Link href={promiseSubmissionHref(submission)} prefetch={false} className={quietButton}>
          {t("track")}
        </Link>
      </div>
    );

  return (
    <form onSubmit={submit} noValidate aria-busy={busy} className="space-y-4">
      <p className="text-default-600 text-sm">{t("help")}</p>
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
          {error === "checkFields" || error === "failed" || error === "unavailable" ? t(error) : record(error)}
        </p>
      )}
      <Button type="submit" color="primary" isDisabled={busy} isLoading={busy}>
        {record("submit")}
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
  const options = inherit ? ["inherit", ...timelineLanguages] : timelineLanguages;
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
          {code === "inherit" ? t("sameLanguage") : code === "und" ? t("unspecified") : (names.of(code) ?? code)}
        </SelectItem>
      ))}
    </Select>
  );
}
