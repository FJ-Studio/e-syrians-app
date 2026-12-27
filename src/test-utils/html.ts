import { parseFragment, type DefaultTreeAdapterTypes } from "parse5";

type HtmlNode = DefaultTreeAdapterTypes.Node;

function textContent(node: HtmlNode): string {
  if (node.nodeName === "#text" && "value" in node) return node.value;
  if ("childNodes" in node) return node.childNodes.map(textContent).join("");
  return "";
}

// Inspect rendered HTML for test assertions. These helpers are not sanitizers:
// decoded text (including literal angle brackets) must never become HTML input.
export function renderedText(markup: string): string {
  return textContent(parseFragment(markup));
}

export function renderedScripts(markup: string): string[] {
  const scripts: string[] = [];
  function visit(node: HtmlNode) {
    // The HTML parser normalizes tag names, including uppercase SCRIPT tags.
    if ("tagName" in node && node.tagName === "script") scripts.push(textContent(node));
    if ("childNodes" in node) node.childNodes.forEach(visit);
  }
  visit(parseFragment(markup));
  return scripts;
}
