import type { Session } from "next-auth";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { auth } from "../../../../../../auth";
import { GET } from "./route";

vi.mock("../../../../../../auth", () => ({ auth: vi.fn() }));
const mockAuth = vi.mocked(auth as () => Promise<Session | null>);
const uuid = "fixture-owner";
const avatar = "https://images.example.test/avatars/current.jpg?X-Amz-Date=20261227T120000Z&X-Amz-Expires=604800";
const fetch = vi.fn();
const request = (owner: string | null = uuid) =>
  new NextRequest("https://web.test/api/account/profile/avatar", {
    headers: owner === null ? {} : { "X-Account-UUID": owner },
  });

beforeEach(() => {
  vi.stubEnv("API_URL", "https://api.test");
  vi.stubGlobal("fetch", fetch);
  mockAuth.mockResolvedValue({
    user: { uuid, accessToken: "private-test-token", avatar: "https://images.example.test/expired.jpg" },
    expires: "2099-01-01",
  } as Session);
  fetch.mockResolvedValue(
    Response.json({
      success: true,
      data: {
        uuid,
        avatar,
        email: "private@example.test",
        roles: ["admin"],
        birth_date: "1990-01-01",
        accessToken: "never-return",
      },
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("fresh account avatar proxy", () => {
  it("returns a newly signed avatar, not the stale session URL or private profile fields", async () => {
    const response = await GET(request());
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store, private");
    expect(await response.json()).toEqual({ success: true, data: { uuid, avatar } });
    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      "https://api.test/users/session-bootstrap",
      expect.objectContaining({
        method: "GET",
        cache: "no-store",
        redirect: "error",
        signal: expect.any(AbortSignal),
        headers: { Accept: "application/json", Authorization: "Bearer private-test-token" },
      }),
    );
  });

  it("does not contact the API for a guest", async () => {
    mockAuth.mockResolvedValue(null);
    expect((await GET(request())).status).toBe(401);
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([null, "different-owner"])("rejects missing or stale owner headers (%s)", async (owner) => {
    const response = await GET(request(owner));
    expect(response.status).toBe(409);
    expect(response.headers.get("Cache-Control")).toBe("no-store, private");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("clears an avatar that was removed instead of resurrecting the login snapshot", async () => {
    fetch.mockResolvedValue(Response.json({ success: true, data: { uuid, avatar: null } }));
    expect(await (await GET(request())).json()).toEqual({ success: true, data: { uuid, avatar: null } });
  });

  it.each([
    { success: true, data: { uuid: "different-owner", avatar } },
    { success: false },
    { success: true, data: { uuid, avatar: [] } },
  ])("rejects malformed and mismatched backend data %#", async (body) => {
    fetch.mockResolvedValue(Response.json(body));
    expect((await GET(request())).status).toBe(502);
  });

  it.each([401, 403, 423, 429, 503])("preserves backend HTTP %s without leaking its body", async (status) => {
    fetch.mockResolvedValue(Response.json({ secret: "private-test-token" }, { status }));
    const response = await GET(request());
    expect(response.status).toBe(status);
    expect(response.headers.get("Cache-Control")).toBe("no-store, private");
    expect(await response.json()).toEqual({ success: false });
  });

  it("returns a private, generic error for network failures", async () => {
    fetch.mockRejectedValue(new Error("private-test-token"));
    const response = await GET(request());
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ success: false });
  });
});
