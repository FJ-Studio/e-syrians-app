"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { PromiseIcon } from "./presentation";

/** Native disclosure stays keyboard accessible; only its initial/breakpoint state is responsive. */
export function ResponsiveDisclosure({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const update = () => {
      if (ref.current) ref.current.open = media.matches;
    };
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return (
    <details ref={ref} className="border-default-200 group border-t pt-3">
      <summary className="text-default-700 flex min-h-9 cursor-pointer list-none items-center gap-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
        <PromiseIcon name="down" className="group-open:rotate-180" />
        {title}
      </summary>
      <p className="text-default-600 py-2 text-xs">{note}</p>
      {children}
    </details>
  );
}
