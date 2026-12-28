import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getPromiseDirectory, getPromiseOptions } from "./api";
import { promisePublicReadHeaders } from "./public-read-headers";

const requestHeaders = vi.hoisted(() => vi.fn());
vi.mock("next/headers", () => ({ headers: requestHeaders }));
const secret = "fixture-only-promises-proxy-secret-0123456789";
const target = new URL("https://api.example.test/promises/options?per_page=100");

beforeEach(() => {
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("PROMISE_READ_PROXY_SECRET", secret);
  vi.stubEnv("API_URL", "https://api.example.test");
  vi.useFakeTimers();
  vi.setSystemTime(1800000000000);
  requestHeaders.mockResolvedValue(new Headers({ "x-vercel-forwarded-for": "203.0.113.5" }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("authenticated public Promise read identity", () => {
  it("matches the API protocol vector without forwarding an IP, cookie, auth token or secret", async () => {
    const result = await promisePublicReadHeaders(target);
    expect(result).toEqual({
      "X-Promise-Reader": "ee079c250cc14fb2a484f309b3aa0f620e41d9e8a0a81deda7404cc768467f36",
      "X-Promise-Reader-Timestamp": "1800000000",
      "X-Promise-Reader-Signature": "adb99ad7dc1f90d85efa51186157fab20f528b1d196c86b0f36311db36b59672",
    });
    expect(JSON.stringify(result)).not.toContain("203.0.113.5");
    expect(JSON.stringify(result)).not.toContain(secret);
  });

  it("keeps the reader stable across routes and signature renewal but separates different visitors", async () => {
    const first = await promisePublicReadHeaders(target);
    vi.setSystemTime(1800000030000);
    const nextTarget = new URL("https://api.example.test/promises/officials?q=Shadi+Fictional&page=2");
    const later = await promisePublicReadHeaders(nextTarget);
    expect(later["X-Promise-Reader"]).toBe(first["X-Promise-Reader"]);
    expect(later["X-Promise-Reader-Signature"]).not.toBe(first["X-Promise-Reader-Signature"]);
    expect(later["X-Promise-Reader-Signature"]).toBe(
      createHmac("sha256", secret)
        .update(
          [
            "promise-read-v1",
            "GET",
            nextTarget.pathname + nextTarget.search,
            "1800000030",
            later["X-Promise-Reader"],
          ].join("\n"),
        )
        .digest("hex"),
    );
    requestHeaders.mockResolvedValue(new Headers({ "x-vercel-forwarded-for": "203.0.113.6" }));
    expect((await promisePublicReadHeaders(target))["X-Promise-Reader"]).not.toBe(first["X-Promise-Reader"]);
  });

  it("ignores browser reader IDs and generic forwarding headers", async () => {
    const legitimate = await promisePublicReadHeaders(target);
    requestHeaders.mockResolvedValue(
      new Headers({
        "x-vercel-forwarded-for": "203.0.113.5",
        "x-forwarded-for": "198.51.100.2",
        "x-real-ip": "198.51.100.3",
        "X-Promise-Reader": "forged-reader",
        "X-Promise-Reader-Signature": "forged-signature",
        authorization: "Bearer private-token",
        cookie: "private-cookie",
      }),
    );
    expect(await promisePublicReadHeaders(target)).toEqual(legitimate);
    requestHeaders.mockResolvedValue(new Headers({ "x-forwarded-for": "203.0.113.5", "x-real-ip": "203.0.113.5" }));
    expect(await promisePublicReadHeaders(target)).toEqual({});
  });

  it.each(["", "not-an-ip", "203.0.113.5, 198.51.100.2", "[2001:db8::1]:443"])(
    "does not sign a missing, malformed or chained platform address: %s",
    async (ip) => {
      requestHeaders.mockResolvedValue(new Headers({ "x-vercel-forwarded-for": ip }));
      expect(await promisePublicReadHeaders(target)).toEqual({});
    },
  );

  it("supports a single IPv6 platform address", async () => {
    requestHeaders.mockResolvedValue(new Headers({ "x-vercel-forwarded-for": "2001:db8::1" }));
    expect((await promisePublicReadHeaders(target))["X-Promise-Reader"]).toMatch(/^[a-f0-9]{64}$/);
  });

  it.each(["", "short"])("leaves the existing IP limit in place without a strong configured key: %s", async (key) => {
    vi.stubEnv("PROMISE_READ_PROXY_SECRET", key);
    expect(await promisePublicReadHeaders(target)).toEqual({});
    expect(requestHeaders).not.toHaveBeenCalled();
  });

  it("never trusts forwarding headers off Vercel or signs plain-HTTP requests", async () => {
    vi.stubEnv("VERCEL", "");
    expect(await promisePublicReadHeaders(target)).toEqual({});
    vi.stubEnv("VERCEL", "1");
    expect(await promisePublicReadHeaders(new URL("http://api.example.test/promises"))).toEqual({});
    expect(requestHeaders).not.toHaveBeenCalled();
  });

  it("adds identity to SSR and directory proxy reads without following redirects or caching responses", async () => {
    const fetchMock = vi.fn().mockImplementation(async () => Response.json({ success: true, data: { officials: [] } }));
    vi.stubGlobal("fetch", fetchMock);
    await getPromiseOptions("ar");
    await getPromiseDirectory("officials", "en", "Shadi Fictional", { page: 2, perPage: 12 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    for (const [url, init] of fetchMock.mock.calls) {
      expect(init.cache).toBe("no-store");
      expect(init.redirect).toBe("error");
      expect(init.headers["X-Promise-Reader"]).toBe("ee079c250cc14fb2a484f309b3aa0f620e41d9e8a0a81deda7404cc768467f36");
      expect(init.headers["X-Promise-Reader-Signature"]).toBe(
        (await promisePublicReadHeaders(new URL(String(url))))["X-Promise-Reader-Signature"],
      );
      expect(init.headers).not.toHaveProperty("Authorization");
      expect(init.headers).not.toHaveProperty("Cookie");
    }
  });
});
