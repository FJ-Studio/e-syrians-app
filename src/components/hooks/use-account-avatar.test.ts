import type { AccountAvatar } from "@/lib/account-avatar";
import { ACCOUNT_AVATAR_ENDPOINT, avatarRefreshInterval, fetchAccountAvatar } from "@/lib/account-avatar";
import { beforeEach, describe, expect, it, vi } from "vitest";
import useAccountAvatar from "./use-account-avatar";

const h = vi.hoisted(() => ({
  data: undefined as AccountAvatar | undefined,
  failed: { current: undefined as string | undefined },
  mutate: vi.fn(),
  swr: vi.fn(),
}));
vi.mock("swr", () => ({
  useSWRConfig: () => ({ mutate: h.mutate }),
  default: (...args: unknown[]) => {
    h.swr(...args);
    return { data: h.data, mutate: h.mutate };
  },
}));
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useRef: () => h.failed,
  useCallback: (callback: unknown) => callback,
}));

beforeEach(() => {
  vi.clearAllMocks();
  h.data = undefined;
  h.failed.current = undefined;
  h.mutate.mockResolvedValue(undefined);
});

describe("shared renewable avatar state", () => {
  it("does not fetch or expose cached data for a guest", async () => {
    h.data = { uuid: "previous-owner", avatar: "https://images.example.test/old.jpg" };
    const result = useAccountAvatar();
    expect(h.swr.mock.calls[0][0]).toBeNull();
    expect(result.avatar).toBeUndefined();
    await result.refreshAvatar();
    result.onError();
    expect(h.mutate).not.toHaveBeenCalled();
  });

  it("scopes cache by owner and revalidates on mount, focus, reconnect and before expiry", () => {
    useAccountAvatar("owner");
    expect(h.swr).toHaveBeenCalledWith(
      [ACCOUNT_AVATAR_ENDPOINT, "owner"],
      fetchAccountAvatar,
      expect.objectContaining({
        keepPreviousData: false,
        revalidateOnMount: true,
        revalidateOnFocus: true,
        revalidateOnReconnect: true,
        refreshWhenHidden: false,
        refreshWhenOffline: false,
        refreshInterval: avatarRefreshInterval,
        dedupingInterval: 30_000,
        errorRetryCount: 1,
      }),
    );
  });

  it("never returns another account's image during an account switch", () => {
    h.data = { uuid: "old-owner", avatar: "https://images.example.test/old.jpg" };
    expect(useAccountAvatar("new-owner").avatar).toBeUndefined();
    h.data = { uuid: "new-owner", avatar: "https://images.example.test/new.jpg" };
    expect(useAccountAvatar("new-owner").avatar).toBe(h.data.avatar);
  });

  it("does not render expired URLs from a previous visit", () => {
    h.data = {
      uuid: "owner",
      avatar: "https://images.example.test/a.jpg?X-Amz-Date=20000101T000000Z&X-Amz-Expires=60",
    };
    expect(useAccountAvatar("owner").avatar).toBeUndefined();
  });

  it("revalidates the owner cache after an upload without writing a blob or client URL into it", async () => {
    await useAccountAvatar("owner").refreshAvatar();
    expect(h.mutate).toHaveBeenCalledExactlyOnceWith([ACCOUNT_AVATAR_ENDPOINT, "owner"]);
  });

  it("keeps an in-flight upload's refresh bound to its original owner after an account switch", async () => {
    const previous = useAccountAvatar("previous-owner");
    useAccountAvatar("new-owner");
    await previous.refreshAvatar();
    expect(h.mutate).toHaveBeenCalledExactlyOnceWith([ACCOUNT_AVATAR_ENDPOINT, "previous-owner"]);
  });

  it("retries a failed image once, resets after load, and never loops on missing files", async () => {
    const result = useAccountAvatar("owner");
    result.onError();
    result.onError();
    expect(h.mutate).toHaveBeenCalledTimes(1);
    result.onLoad();
    result.onError();
    expect(h.mutate).toHaveBeenCalledTimes(2);
    h.mutate.mockRejectedValue(new Error("offline"));
    result.onLoad();
    result.onError();
    await Promise.resolve();
    await Promise.resolve();
    expect(h.mutate).toHaveBeenCalledTimes(3);
  });
});
