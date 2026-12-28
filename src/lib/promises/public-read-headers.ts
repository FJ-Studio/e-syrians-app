import { headers } from "next/headers";
import { createHmac } from "node:crypto";
import { isIP } from "node:net";

/** Server-only: sign the platform-provided address, never a browser-supplied reader ID. */
export async function promisePublicReadHeaders(url: URL): Promise<Record<string, string>> {
  const secret = process.env.PROMISE_READ_PROXY_SECRET;
  if (process.env.VERCEL !== "1" || !secret || secret.length < 32 || url.protocol !== "https:") return {};
  const incoming = await headers();
  // Vercel sets this at its edge. Do not fall back to a generic forwarded header,
  // cookies, query parameters, user IDs, or a random ID that callers could rotate.
  const ip = incoming.get("x-vercel-forwarded-for")?.trim();
  if (!ip || !isIP(ip)) return {};

  const reader = createHmac("sha256", secret).update(`promise-reader-v1\n${ip.toLowerCase()}`).digest("hex");
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const message = ["promise-read-v1", "GET", url.pathname + url.search, timestamp, reader].join("\n");
  return {
    "X-Promise-Reader": reader,
    "X-Promise-Reader-Timestamp": timestamp,
    "X-Promise-Reader-Signature": createHmac("sha256", secret).update(message).digest("hex"),
  };
}
