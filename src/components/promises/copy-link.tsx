"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { PromiseIcon, quietButton } from "./presentation";

export function CopyPromiseLink() {
  const t = useTranslations("promise_tracker");
  const [copied, setCopied] = useState(false);
  const [fallback, setFallback] = useState("");

  async function copy() {
    const url = window.location.origin + window.location.pathname;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setFallback("");
    } catch {
      setCopied(false);
      setFallback(url);
    }
  }

  return (
    <div className="max-w-full min-w-0">
      <button type="button" onClick={copy} className={`${quietButton} bg-default-100 gap-2`}>
        <PromiseIcon name="copy" />
        {t("copyLink")}
      </button>
      <span role="status" className="text-default-600 ms-2 text-sm">
        {copied ? t("linkCopied") : ""}
      </span>
      {fallback && (
        <input
          readOnly
          dir="ltr"
          value={fallback}
          onFocus={(event) => event.currentTarget.select()}
          aria-label={t("copyLink")}
          className="border-default-300 rounded-small mt-2 block w-full border p-2 text-sm"
        />
      )}
    </div>
  );
}
