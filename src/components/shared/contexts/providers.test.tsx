import { renderedScripts } from "@/test-utils/html";
import { runInNewContext } from "node:vm";
import type { PropsWithChildren } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/fonts/fonts", () => ({ ibm: { className: "font-ibm" } }));
vi.mock("@heroui/react", () => ({ HeroUIProvider: ({ children }: PropsWithChildren) => children }));
vi.mock("next-intl", () => ({ useLocale: () => "en" }));
vi.mock("sonner", () => ({ Toaster: () => null }));
vi.mock("./es", () => ({ default: ({ children }: PropsWithChildren) => children }));

import Providers from "./providers";

function render() {
  // Exercise the installed next-themes implementation, not a provider mock.
  return renderToStaticMarkup(
    <Providers>
      <main>Page content</main>
    </Providers>,
  );
}

function bootstrap(markup: string) {
  const scripts = renderedScripts(markup);
  expect(scripts).toHaveLength(1);
  return scripts[0];
}

afterEach(() => vi.unstubAllGlobals());

describe("theme bootstrap compatibility", () => {
  it("keeps an executable no-flash bootstrap in server HTML and preserves page content", () => {
    vi.stubGlobal("window", undefined);
    const markup = render();
    expect(markup).toContain('<script type="text/javascript">');
    expect(markup).toContain("<main>Page content</main>");
    expect(renderedScripts(markup)).toHaveLength(1);
  });

  it("makes client remount copies non-executable instead of rendering inert JavaScript scripts", () => {
    vi.stubGlobal("window", {});
    for (let remount = 0; remount < 3; remount++) {
      const markup = render();
      expect(markup).toMatch(/<script type="text\/plain"[^>]*>/);
      expect(markup).not.toContain('type="text/javascript"');
      expect(markup).toContain("<main>Page content</main>");
    }
  });

  it.each([
    { stored: null, systemDark: true, expected: "light" },
    { stored: "light", systemDark: true, expected: "light" },
    { stored: "dark", systemDark: false, expected: "dark" },
    { stored: "system", systemDark: true, expected: "dark" },
    { stored: "system", systemDark: false, expected: "light" },
  ])("applies $expected before paint for saved theme $stored with systemDark=$systemDark", (testCase) => {
    vi.stubGlobal("window", undefined);
    const add = vi.fn();
    const remove = vi.fn();
    const style: { colorScheme?: string } = {};
    const getItem = vi.fn(() => testCase.stored);
    runInNewContext(bootstrap(render()), {
      document: { documentElement: { classList: { add, remove }, style } },
      localStorage: { getItem },
      window: { matchMedia: () => ({ matches: testCase.systemDark }) },
    });
    expect(getItem).toHaveBeenCalledWith("theme");
    expect(remove).toHaveBeenCalledWith("light", "dark");
    expect(add).toHaveBeenCalledWith(testCase.expected);
    expect(style.colorScheme).toBe(testCase.expected);
  });
});
