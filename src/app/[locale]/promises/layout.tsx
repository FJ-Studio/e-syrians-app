import { PromiseSectionNav } from "@/components/promises/section-nav";
import Container from "@/components/shared/container";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

export default async function PromiseLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations("promise_tracker");
  return (
    <main className="min-h-[calc(100dvh-128px)] space-y-8 pt-20 pb-10">
      <nav aria-label={t("title")} className="bg-primary text-primary-foreground">
        <Container>
          <PromiseSectionNav />
        </Container>
      </nav>
      <Container>{children}</Container>
    </main>
  );
}
