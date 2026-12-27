import { describe, expect, it } from "vitest";
import { renderedScripts, renderedText } from "./html";

describe("rendered HTML assertions", () => {
  it("reads nested multilingual text and decodes HTML entities once", () => {
    expect(renderedText('<p>شادي &amp; Feras <bdi dir="ltr">iOS</bdi> &#x27;soon&#x27; &quot;yes&quot;</p>')).toBe(
      "شادي & Feras iOS 'soon' \"yes\"",
    );
    expect(renderedText("<p>&amp;lt;</p>")).toBe("&lt;");
  });

  it("handles angle brackets inside quoted attributes without leaking attribute text", () => {
    expect(renderedText('<p title="3 > 2 and 1 < 2">Visible <strong>content</strong></p>')).toBe("Visible content");
  });

  it("preserves escaped tag-shaped text rather than pretending to sanitize it", () => {
    const markup = "<p>&lt;script&gt;literal example&lt;/script&gt;</p>";
    expect(renderedText(markup)).toBe("<script>literal example</script>");
    expect(renderedScripts(markup)).toEqual([]);
  });

  it("handles incomplete markup as an HTML fragment", () => {
    expect(renderedText("<p>Unclosed <strong>content")).toBe("Unclosed content");
  });

  it("finds scripts regardless of tag casing and preserves their raw source", () => {
    expect(
      renderedScripts('<SCRIPT type="text/plain">const less = 1 < 2 && 3 > 2;</SCRIPT><ScRiPt>second()</sCrIpT>'),
    ).toEqual(["const less = 1 < 2 && 3 > 2;", "second()"]);
  });

  it("does not mistake comments, attributes or template contents for active script elements", () => {
    expect(
      renderedScripts(
        '<!-- <SCRIPT>comment()</SCRIPT> --><div title="<SCRIPT>attribute()</SCRIPT>"></div>' +
          "<template><script>template()</script></template>",
      ),
    ).toEqual([]);
  });
});
