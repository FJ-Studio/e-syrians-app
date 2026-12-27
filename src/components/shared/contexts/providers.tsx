"use client";
import { ibm } from "@/lib/fonts/fonts";
import { HeroUIProvider } from "@heroui/react";
import { useLocale } from "next-intl";
import { ThemeProvider as NextThemesProvider } from "next-themes";
import { FC, PropsWithChildren } from "react";
import { Toaster } from "sonner";
import EsyrianProvider from "./es";

const Providers: FC<PropsWithChildren> = ({ children }) => {
  const locale = useLocale();
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="light"
      enableSystem
      // Only the server bootstrap must execute before first paint. On client
      // remounts (e.g. locale switches), next-themes applies the theme in effects.
      // Mark that otherwise-inert copy as plain text, not executable JavaScript.
      // https://github.com/pacocoursey/next-themes/issues/397
      scriptProps={{ type: typeof window === "undefined" ? "text/javascript" : "text/plain" }}
    >
      <HeroUIProvider locale={locale}>
        <EsyrianProvider>{children}</EsyrianProvider>
        <Toaster position="bottom-left" richColors toastOptions={{ className: ibm.className }} />
      </HeroUIProvider>
    </NextThemesProvider>
  );
};

export default Providers;
