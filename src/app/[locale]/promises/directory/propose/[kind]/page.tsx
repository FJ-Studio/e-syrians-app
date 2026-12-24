import { DirectoryProposalForm } from "@/components/promises/directory-proposal-form";
import { DirectoryProposalHeading } from "@/components/promises/directory-submission-view";
import { ContributionGate } from "@/components/promises/submission-view";
import type { SearchParams } from "@/lib/promises/browse";
import { getContributionAccess, getDirectoryProposalParty } from "@/lib/promises/contribution-api";
import { isDirectoryProposalKind } from "@/lib/promises/directory-contributions";
import type { Locale } from "@/lib/types/locale";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { auth } from "../../../../../../../auth";

const proposalKind = (slug: string) => (slug === "office-term" ? "office_term" : slug);

export async function generateMetadata({ params }: { params: Promise<{ kind: string }> }) {
  const [{ kind: slug }, t] = await Promise.all([params, getTranslations("promise_tracker.directory_proposals")]);
  const kind = proposalKind(slug);
  return {
    title: isDirectoryProposalKind(kind) ? t(`actions.${kind}`) : t("submission"),
    robots: { index: false, follow: false },
  };
}

export default async function DirectoryProposalPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: Locale; kind: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ locale, kind: slug }, search, session] = await Promise.all([params, searchParams, auth()]);
  const kind = proposalKind(slug);
  if (!isDirectoryProposalKind(kind)) notFound();
  const token = session?.user?.accessToken;
  const access = token ? await getContributionAccess(token, locale) : "guest";
  const [official, institution] =
    access === "allowed" && kind === "office_term"
      ? await Promise.all([
          getDirectoryProposalParty("officials", search.official, locale),
          getDirectoryProposalParty("institutions", search.institution, locale),
        ])
      : [];

  return (
    <div className="space-y-5">
      <DirectoryProposalHeading kind={kind} official={official} institution={institution} />
      <div className="max-w-3xl">
        {access === "allowed" ? (
          <DirectoryProposalForm locale={locale} kind={kind} official={official} institution={institution} />
        ) : (
          <ContributionGate access={access} variant="directory" />
        )}
      </div>
    </div>
  );
}
