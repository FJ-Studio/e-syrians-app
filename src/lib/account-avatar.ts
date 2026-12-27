export const ACCOUNT_AVATAR_ENDPOINT = "/api/account/profile/avatar";
const REFRESH_INTERVAL = 5 * 60 * 1000;
const RENEWAL_MARGIN = 60 * 1000;

export type AccountAvatar = { uuid: string; avatar: string | null };

export function accountAvatarKey(uuid?: string) {
  return uuid ? ([ACCOUNT_AVATAR_ENDPOINT, uuid] as const) : null;
}

// Read expiry metadata only; never modify the signed URL or its signature.
export function avatarExpiresAt(avatar: string): number | null {
  try {
    const url = new URL(avatar);
    const issued = url.searchParams.get("X-Amz-Date");
    const duration = url.searchParams.get("X-Amz-Expires");
    if (issued === null && duration === null) return null;
    const parts = issued?.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
    const seconds = Number(duration);
    if (!parts || duration === null || !Number.isSafeInteger(seconds) || seconds <= 0) return 0;
    const iso = `${parts[1]}-${parts[2]}-${parts[3]}T${parts[4]}:${parts[5]}:${parts[6]}.000Z`;
    const start = Date.parse(iso);
    if (!Number.isFinite(start) || new Date(start).toISOString() !== iso) return 0;
    const expiry = start + seconds * 1000;
    return Number.isSafeInteger(expiry) ? expiry : 0;
  } catch {
    return 0;
  }
}

export function currentAvatar(data?: AccountAvatar, now = Date.now()): string | undefined {
  const avatar = data?.avatar?.trim();
  if (!avatar) return undefined;
  const expiry = avatarExpiresAt(avatar);
  return expiry !== null && expiry <= now ? undefined : avatar;
}

export function avatarRefreshInterval(data?: AccountAvatar, now = Date.now()): number {
  const expiry = data?.avatar ? avatarExpiresAt(data.avatar) : null;
  return expiry === null
    ? REFRESH_INTERVAL
    : Math.max(15_000, Math.min(REFRESH_INTERVAL, expiry - now - RENEWAL_MARGIN));
}

export async function fetchAccountAvatar([url, uuid]: readonly [string, string]): Promise<AccountAvatar> {
  const response = await fetch(url, {
    cache: "no-store",
    credentials: "same-origin",
    headers: { Accept: "application/json", "X-Account-UUID": uuid },
  });
  if (!response.ok) throw new Error("Avatar refresh failed");
  const body = await response.json();
  if (
    !body?.success ||
    body.data?.uuid !== uuid ||
    !(body.data.avatar === null || typeof body.data.avatar === "string")
  ) {
    throw new Error("Invalid avatar response");
  }
  return { uuid, avatar: body.data.avatar };
}
