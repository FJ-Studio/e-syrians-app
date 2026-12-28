import type { ESUser } from "@/lib/types/account";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  refresh: vi.fn(),
  onUpdated: vi.fn(),
  token: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  hook: vi.fn(),
  resetField: vi.fn(),
  avatar: "https://images.example.test/avatars/current.jpg",
}));
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useState: (initial: unknown) => [initial, vi.fn()],
  useEffect: () => {},
  useRef: () => ({ current: null }),
  useCallback: (callback: unknown) => callback,
}));
vi.mock("@/components/hooks/use-account-avatar", () => ({
  default: (uuid?: string) => {
    h.hook(uuid);
    return { avatar: h.avatar, refreshAvatar: h.refresh };
  },
}));
vi.mock("@/components/hooks/localization/server-errors", () => ({ default: () => (value: string) => value }));
vi.mock("@/components/shared/image-cropper", () => ({ default: "ImageCropper" }));
vi.mock("@/lib/recaptcha", () => ({ generateToken: h.token }));
vi.mock("@heroui/react", () =>
  Object.fromEntries(["Button", "Card", "CardBody", "CardHeader", "Image"].map((name) => [name, name])),
);
vi.mock("@iconify/react", () => ({ Icon: "Icon" }));
vi.mock("next-intl", () => ({ useLocale: () => "ar", useTranslations: () => (key: string) => key }));
vi.mock("react-hook-form", () => ({
  useForm: () => ({
    handleSubmit: (submit: unknown) => submit,
    setValue: vi.fn(),
    resetField: h.resetField,
    control: {},
    formState: { isSubmitting: false },
  }),
  useWatch: () => undefined,
}));
vi.mock("sonner", () => ({ toast: { success: h.success, error: h.error } }));

import AccountAvatar from "./avatar";
type Tree = ReactElement<Record<string, unknown>>;
const user = {
  id: "1",
  uuid: "fixture-owner",
  name: "Shadi",
  email: "shadi@example.test",
  accessToken: "fixture-token",
  roles: [],
  permissions: [],
  avatar: "https://images.example.test/expired-login.jpg",
} satisfies ESUser;
function all(node: unknown, type: string, result: Tree[] = []): Tree[] {
  if (Array.isArray(node)) node.forEach((child) => all(child, type, result));
  else if (node && typeof node === "object" && "props" in node) {
    const tree = node as Tree;
    if ((tree.type as unknown) === type) result.push(tree);
    all(tree.props.children, type, result);
  }
  return result;
}
const render = () => AccountAvatar({ user, onUpdated: h.onUpdated });
async function save() {
  const form = all(render(), "form")[0];
  await (form.props.onSubmit as (value: { avatar: File }) => Promise<void>)({
    avatar: new File(["fictional-image"], "shadi.png", { type: "image/png" }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  h.token.mockResolvedValue("fixture-recaptcha");
  h.refresh.mockResolvedValue(undefined);
});
afterEach(() => vi.unstubAllGlobals());

describe("avatar upload synchronization", () => {
  it("uses the same renewable owner cache as the header for the saved preview", () => {
    expect(all(render(), "Image")[0].props.src).toBe(h.avatar);
    expect(h.hook).toHaveBeenCalledWith(user.uuid);
  });

  it("refreshes the owner cache and account profile only after a successful upload", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(Response.json({ success: true, data: { url: "storage-path-not-a-signed-link" } }));
    vi.stubGlobal("fetch", fetch);
    await save();
    expect(h.token).toHaveBeenCalledWith("update_avatar");
    expect(fetch.mock.calls[0][0]).toBe("/api/account/profile/update/avatar");
    const init = fetch.mock.calls[0][1];
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({ "Accept-Language": "ar", "X-Account-UUID": user.uuid });
    expect(init.body.get("recaptcha_token")).toBe("fixture-recaptcha");
    expect(init.body.get("avatar")).toBeInstanceOf(File);
    expect(h.refresh).toHaveBeenCalledExactlyOnceWith();
    expect(h.onUpdated).toHaveBeenCalledExactlyOnceWith();
    expect(h.success).toHaveBeenCalledWith("update.success");
    expect(h.error).not.toHaveBeenCalled();
    expect(h.resetField).toHaveBeenCalledExactlyOnceWith("avatar");
  });

  it("leaves shared avatar state unchanged when the upload is rejected", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ messages: ["invalid_image"] }, { status: 422 })));
    await save();
    expect(h.refresh).not.toHaveBeenCalled();
    expect(h.onUpdated).not.toHaveBeenCalled();
    expect(h.success).not.toHaveBeenCalled();
    expect(h.error).toHaveBeenCalledWith("invalid_image");
    expect(h.resetField).not.toHaveBeenCalled();
  });

  it("keeps the saved avatar unchanged and reports network upload failures", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    await save();
    expect(h.refresh).not.toHaveBeenCalled();
    expect(h.onUpdated).not.toHaveBeenCalled();
    expect(h.resetField).not.toHaveBeenCalled();
    expect(h.success).not.toHaveBeenCalled();
    expect(h.error).toHaveBeenCalledWith("update.error");
  });

  it("does not misreport a successful upload as failed if subsequent avatar renewal is offline", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ success: true })));
    h.refresh.mockRejectedValue(new Error("offline"));
    await save();
    expect(h.onUpdated).toHaveBeenCalledOnce();
    expect(h.success).toHaveBeenCalledOnce();
    expect(h.error).not.toHaveBeenCalled();
    expect(h.resetField).not.toHaveBeenCalled();
  });
});
