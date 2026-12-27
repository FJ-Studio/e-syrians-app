import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ACCOUNT_AVATAR_ENDPOINT,
  accountAvatarKey,
  avatarExpiresAt,
  avatarRefreshInterval,
  currentAvatar,
  fetchAccountAvatar,
} from "./account-avatar";

const uuid = "fixture-owner";
const now = Date.parse("2026-12-27T12:00:00Z");
const signed = (date: string, seconds: number) =>
  `https://images.example.test/avatars/fictional.jpg?X-Amz-Date=${date}&X-Amz-Expires=${seconds}&X-Amz-Signature=fixture`;
const snapshot = (avatar: string | null) => ({ uuid, avatar });

afterEach(() => vi.unstubAllGlobals());

describe("renewable account avatar links", () => {
  it("keys the avatar cache by owner and disables it for guests", () => {
    expect(accountAvatarKey()).toBeNull();
    expect(accountAvatarKey(uuid)).toEqual([ACCOUNT_AVATAR_ENDPOINT, uuid]);
    expect(accountAvatarKey("different-owner")).not.toEqual(accountAvatarKey(uuid));
  });

  it("rejects the expired seven-day URL from an old session without changing its signature", () => {
    const expired = signed("20261217T191906Z", 604800);
    expect(avatarExpiresAt(expired)).toBe(Date.parse("2026-12-24T19:19:06Z"));
    expect(currentAvatar(snapshot(expired), now)).toBeUndefined();
    const fresh = signed("20261227T120000Z", 604800);
    expect(currentAvatar(snapshot(fresh), now)).toBe(fresh);
  });

  it.each([
    ["20261227T120000Z", 60, 15_000],
    ["20261227T120000Z", 120, 60_000],
    ["20261227T120000Z", 604800, 300_000],
    ["20261217T120000Z", 60, 15_000],
  ] as const)("renews before expiry without a tight retry loop (%s, %s)", (date, seconds, expected) => {
    expect(avatarRefreshInterval(snapshot(signed(date, seconds)), now)).toBe(expected);
  });

  it("handles unsigned URLs and missing avatars", () => {
    const publicUrl = "https://images.example.test/avatars/public.jpg";
    expect(avatarExpiresAt(publicUrl)).toBeNull();
    expect(currentAvatar(snapshot(publicUrl), now)).toBe(publicUrl);
    expect(currentAvatar(snapshot(null), now)).toBeUndefined();
    expect(currentAvatar(snapshot("  "), now)).toBeUndefined();
    expect(currentAvatar(undefined, now)).toBeUndefined();
    expect(avatarRefreshInterval(snapshot(null), now)).toBe(300_000);
  });

  it.each([
    "not a URL",
    "https://images.example.test/a.jpg?X-Amz-Date=invalid&X-Amz-Expires=60",
    "https://images.example.test/a.jpg?X-Amz-Date=20260230T120000Z&X-Amz-Expires=60",
    "https://images.example.test/a.jpg?X-Amz-Date=20261227T120000Z",
    "https://images.example.test/a.jpg?X-Amz-Date=20261227T120000Z&X-Amz-Expires=-1",
    "https://images.example.test/a.jpg?X-Amz-Date=20261227T120000Z&X-Amz-Expires=Infinity",
  ])("does not render malformed expiry metadata: %s", (url) => {
    expect(currentAvatar(snapshot(url), now)).toBeUndefined();
    expect(avatarRefreshInterval(snapshot(url), now)).toBe(15_000);
  });

  it("fetches current owner data privately without caching or using the login avatar", async () => {
    const avatar = signed("20261227T120000Z", 604800);
    const fetch = vi.fn().mockResolvedValue(Response.json({ success: true, data: { uuid, avatar } }));
    vi.stubGlobal("fetch", fetch);
    expect(await fetchAccountAvatar([ACCOUNT_AVATAR_ENDPOINT, uuid])).toEqual({ uuid, avatar });
    expect(fetch).toHaveBeenCalledExactlyOnceWith(ACCOUNT_AVATAR_ENDPOINT, {
      cache: "no-store",
      credentials: "same-origin",
      headers: { Accept: "application/json", "X-Account-UUID": uuid },
    });
  });

  it.each([
    { success: true, data: { uuid: "different-owner", avatar: "https://images.example.test/other.jpg" } },
    { success: false, data: { uuid, avatar: null } },
    { success: true, data: { uuid, avatar: { invalid: true } } },
  ])("rejects malformed or wrong-owner responses %#", async (body) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(body)));
    await expect(fetchAccountAvatar([ACCOUNT_AVATAR_ENDPOINT, uuid])).rejects.toThrow("Invalid avatar response");
  });

  it("propagates failed refreshes without treating them as a deleted avatar", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 503 })));
    await expect(fetchAccountAvatar([ACCOUNT_AVATAR_ENDPOINT, uuid])).rejects.toThrow("Avatar refresh failed");
  });
});
