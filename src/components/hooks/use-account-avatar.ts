"use client";

import { accountAvatarKey, avatarRefreshInterval, currentAvatar, fetchAccountAvatar } from "@/lib/account-avatar";
import { useCallback, useRef } from "react";
import useSWR, { useSWRConfig } from "swr";

export default function useAccountAvatar(uuid?: string) {
  const { mutate } = useSWRConfig();
  const { data } = useSWR(accountAvatarKey(uuid), fetchAccountAvatar, {
    keepPreviousData: false,
    revalidateOnMount: true,
    revalidateOnFocus: true,
    revalidateOnReconnect: true,
    refreshWhenHidden: false,
    refreshWhenOffline: false,
    refreshInterval: avatarRefreshInterval,
    dedupingInterval: 30_000,
    focusThrottleInterval: 30_000,
    errorRetryCount: 1,
    errorRetryInterval: 30_000,
  });
  const failedOwner = useRef<string | undefined>(undefined);
  const refreshAvatar = useCallback(async () => {
    if (uuid) await mutate(accountAvatarKey(uuid));
  }, [uuid, mutate]);
  const onError = useCallback(() => {
    // One immediate retry per owner until an image loads. Missing files or a
    // storage outage must not create an unbounded refresh/error loop.
    if (!uuid || failedOwner.current === uuid) return;
    failedOwner.current = uuid;
    void refreshAvatar().catch(() => {});
  }, [uuid, refreshAvatar]);
  const onLoad = useCallback(() => {
    failedOwner.current = undefined;
  }, []);

  return {
    // Never show another account's cached image, including during sign-out.
    avatar: uuid && data?.uuid === uuid ? currentAvatar(data) : undefined,
    refreshAvatar,
    onError,
    onLoad,
  };
}
