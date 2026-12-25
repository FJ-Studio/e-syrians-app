import { panel, quietButton } from "@/components/promises/presentation";
import { Link } from "@/i18n/routing";
import { getTranslations } from "next-intl/server";

export default async function PromiseNotFound() {
  const t = await getTranslations("promise_tracker");
  return (
    <div className={`${panel} space-y-4`}>
      <h1 className="text-foreground text-2xl font-bold">{t("notFound")}</h1>
      <Link href="/promises" prefetch={false} className={quietButton}>
        {t("backToPromises")}
      </Link>
    </div>
  );
}
