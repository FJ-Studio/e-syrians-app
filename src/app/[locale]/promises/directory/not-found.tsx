import { panel, quietButton } from "@/components/promises/presentation";
import { Link } from "@/i18n/routing";
import { DIRECTORY_PATH } from "@/lib/promises/directory";
import { getTranslations } from "next-intl/server";

export default async function DirectoryNotFound() {
  const t = await getTranslations("promise_tracker");
  return (
    <div className={`${panel} space-y-4`}>
      <h1 className="text-foreground text-2xl font-bold">{t("directoryProfileNotFound")}</h1>
      <Link href={DIRECTORY_PATH} prefetch={false} className={quietButton}>
        {t("directoryBack")}
      </Link>
    </div>
  );
}
