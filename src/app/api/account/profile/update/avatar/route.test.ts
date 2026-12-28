import type { Session } from "next-auth";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { auth } from "../../../../../../../auth";
import { POST } from "./route";

vi.mock("../../../../../../../auth", () => ({ auth: vi.fn() }));
const mockAuth = vi.mocked(auth as () => Promise<Session | null>);
const fetch = vi.fn();
function request(uuid: string | null = "fixture-owner") {
  const body = new FormData();
  body.set("avatar", new File(["fictional-image"], "shadi.png", { type: "image/png" }));
  body.set("recaptcha_token", "fixture-recaptcha");
  return new NextRequest("https://web.test/api/account/profile/update/avatar", {
    method: "POST",
    body,
    headers: { "Accept-Language": "ar", ...(uuid ? { "X-Account-UUID": uuid } : {}) },
  });
}
beforeEach(() => {
  vi.stubEnv("API_URL", "https://api.test");
  vi.stubGlobal("fetch", fetch);
  mockAuth.mockResolvedValue({ user: { uuid: "fixture-owner", accessToken: "private-test-token" } } as Session);
  fetch.mockResolvedValue(Response.json({ success: true, data: { url: "storage-path" } }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("owner-bound avatar upload", () => {
  it("preserves the file, locale and reCAPTCHA while using only the authenticated owner's token", async () => {
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store, private");
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://api.test/users/update/avatar");
    expect(init).toMatchObject({
      method: "POST",
      cache: "no-store",
      redirect: "error",
      headers: {
        Accept: "application/json",
        "Accept-Language": "ar",
        Authorization: "Bearer private-test-token",
      },
    });
    expect(init.body.get("avatar")).toBeInstanceOf(File);
    expect(init.body.get("recaptcha_token")).toBe("fixture-recaptcha");
  });
  it.each([null, "different-owner"])("does not apply a stale tab's upload to a new account (%s)", async (owner) => {
    expect((await POST(request(owner))).status).toBe(409);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("requires authentication", async () => {
    mockAuth.mockResolvedValue(null);
    expect((await POST(request())).status).toBe(401);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("preserves a rejected upload without converting it into success", async () => {
    fetch.mockResolvedValue(Response.json({ success: false, messages: ["invalid_image"] }, { status: 422 }));
    const response = await POST(request());
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ success: false, messages: ["invalid_image"] });
  });
});
