import { PromiseRecordForm } from "@/components/promises/record-form";
import { ContributionGate, RecordHeading } from "@/components/promises/submission-view";
import { getContributionAccess } from "@/lib/promises/contribution-api";
import type { Locale } from "@/lib/types/locale";
import { getTranslations } from "next-intl/server";
import { auth } from "../../../../../auth";

export async function generateMetadata() {
  const t = await getTranslations("promise_tracker.record");
  return { title: t("title"), robots: { index: false, follow: false } };
}

export default async function RecordPromisePage({ params }: { params: Promise<{ locale: Locale }> }) {
  const [{ locale }, session] = await Promise.all([params, auth()]);
  const token = session?.user?.accessToken;
  const access = token ? await getContributionAccess(token, locale) : "guest";
  return (
    <div className="space-y-5">
      <RecordHeading />
      <div className="max-w-4xl">
        {access === "allowed" ? <PromiseRecordForm locale={locale} /> : <ContributionGate access={access} />}
      </div>
    </div>
  );
}
