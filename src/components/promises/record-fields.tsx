"use client";

import { formatCivil, isDay } from "@/lib/promises/browse";
import { Button, DatePicker, Input, Select, SelectItem } from "@heroui/react";
import { parseDate } from "@internationalized/date";
import { useLocale, useTranslations } from "next-intl";
import { PromiseIcon } from "./presentation";

const dateMin = parseDate("1000-01-01");
const dateMax = parseDate("9999-12-31");
const months = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0"));
const asciiDigits = (value: string) => value.replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 0xf));

export function RecordDate({
  label,
  value,
  change,
  disabled,
  invalid,
  min,
}: {
  label: string;
  value: string;
  change: (value: string) => void;
  disabled: boolean;
  invalid?: boolean;
  min?: string;
}) {
  const t = useTranslations("promise_tracker.record");
  return (
    <div className="flex min-w-0 items-center gap-1">
      <DatePicker
        label={label}
        granularity="day"
        // The HeroUI year list cannot advance past 9999. Keep editable date segments and the month grid.
        value={isDay(value) ? parseDate(value) : null}
        minValue={min && isDay(min) ? parseDate(min) : dateMin}
        maxValue={dateMax}
        onChange={(date) => change(date?.toString() ?? "")}
        isDisabled={disabled}
        isInvalid={invalid}
      />
      {value && (
        <Button
          isIconOnly
          type="button"
          variant="light"
          size="sm"
          aria-label={t("clearDate", { label })}
          isDisabled={disabled}
          onPress={() => change("")}
        >
          <PromiseIcon name="close" />
        </Button>
      )}
    </div>
  );
}

export function RecordLanguage({
  label,
  value,
  change,
  disabled,
  invalid,
}: {
  label: string;
  value: string;
  change: (value: string) => void;
  disabled: boolean;
  invalid?: boolean;
}) {
  const locale = useLocale();
  const t = useTranslations("promise_tracker.directory_proposals");
  const names = new Intl.DisplayNames(locale, { type: "language" });
  const codes = [...new Set(["und", "ar", "en", "ku", "fr", "de", "tr", "es", ...(value ? [value] : [])])];
  const labelFor = (code: string) => {
    try {
      return code === "und" ? t("unspecifiedLanguage") : (names.of(code) ?? code);
    } catch {
      return code;
    }
  };
  return (
    <Select
      label={label}
      selectedKeys={value ? [value] : []}
      placeholder={t("unspecifiedLanguage")}
      isDisabled={disabled}
      isInvalid={invalid}
      onChange={(event) => change(event.target.value)}
    >
      {codes.map((code) => (
        <SelectItem key={code}>{labelFor(code)}</SelectItem>
      ))}
    </Select>
  );
}

export function RecordYear({
  value,
  change,
  disabled,
  invalid,
}: {
  value: string;
  change: (value: string) => void;
  disabled: boolean;
  invalid?: boolean;
}) {
  const t = useTranslations("promise_tracker.record");
  return (
    <Input
      label={t("year")}
      inputMode="numeric"
      value={value}
      isDisabled={disabled}
      isInvalid={invalid}
      maxLength={4}
      onValueChange={(year) => change(asciiDigits(year))}
    />
  );
}

export function RecordMonth({
  value,
  change,
  disabled,
  invalid,
}: {
  value: string;
  change: (value: string) => void;
  disabled: boolean;
  invalid?: boolean;
}) {
  const locale = useLocale();
  const t = useTranslations("promise_tracker.record");
  const [year = "", month = ""] = value.split("-");
  return (
    <div className="grid min-w-0 grid-cols-2 gap-2">
      <Select
        label={t("month")}
        isDisabled={disabled}
        isInvalid={invalid}
        selectedKeys={month ? [month] : []}
        onChange={(event) => change(year || event.target.value ? `${year}-${event.target.value}` : "")}
      >
        {months.map((code) => (
          <SelectItem key={code}>{formatCivil(`2028-${code}-01`, locale, { month: "long" })}</SelectItem>
        ))}
      </Select>
      <RecordYear
        value={year}
        change={(nextYear) => change(nextYear || month ? `${nextYear}-${month}` : "")}
        disabled={disabled}
        invalid={invalid}
      />
    </div>
  );
}
