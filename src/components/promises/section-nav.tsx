"use client";

import { Link, usePathname } from "@/i18n/routing";
import { DIRECTORY_PATH } from "@/lib/promises/directory";
import { useTranslations } from "next-intl";

export function PromiseSectionNav() {
  const t = useTranslations("promise_tracker");
  const directory = usePathname().startsWith(DIRECTORY_PATH);
  return (
    <div className="flex min-h-12 flex-wrap items-center gap-x-5 text-sm sm:gap-x-6 sm:text-base">
      {(
        [
          ["/promises", "allPromises", !directory],
          [DIRECTORY_PATH, "directory", directory],
        ] as const
      ).map(([href, label, current]) => (
        <Link
          key={href}
          href={href}
          prefetch={false}
          aria-current={current ? "page" : undefined}
          className={`rounded-small inline-flex min-h-12 items-center hover:underline focus-visible:outline-2 ${current ? "font-semibold" : "font-normal"}`}
        >
          {t(label)}
        </Link>
      ))}
    </div>
  );
}
