import Container from "@/components/shared/container";
import { Link } from "@/i18n/routing";
import { DIRECTORY_PATH } from "@/lib/promises/directory";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

export default async function PromiseLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations("promise_tracker");
  return (
    <main className="min-h-[calc(100dvh-128px)] space-y-8 pt-20 pb-10">
      <nav aria-label={t("title")} className="bg-primary text-primary-foreground">
        <Container>
          <div className="flex min-h-12 flex-wrap items-center gap-x-5 text-sm sm:gap-x-6 sm:text-base">
            <Link
              href="/promises"
              prefetch={false}
              className="rounded-small inline-flex min-h-12 items-center font-semibold hover:underline focus-visible:outline-2"
            >
              {t("allPromises")}
            </Link>
            <Link
              href={DIRECTORY_PATH}
              prefetch={false}
              className="rounded-small inline-flex min-h-12 items-center hover:underline focus-visible:outline-2"
            >
              {t("directory")}
            </Link>
          </div>
        </Container>
      </nav>
      <Container>{children}</Container>
    </main>
  );
}
