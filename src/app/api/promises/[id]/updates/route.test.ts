import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const authMock = vi.hoisted(() => vi.fn());
vi.mock("../../../../../../auth", () => ({ auth: authMock }));

const api = "https://api.example.test";
const promise = "82cf1a1d-2870-46a1-9d4a-d18c9382c509";
const id = "82cf1a1d-2870-46a1-9d4a-d18c9382c510";
const actor = { uuid: "82cf1a1d-2870-46a1-9d4a-d18c9382c511", accessToken: "fixture-token" };
const update = { body: "The library has started repair work.", original_language: "en" };
const recaptcha_token = "fixture-captcha";
const created = {
  id,
  kind: "timeline_update",
  state: "pending_review",
  version: 1,
  promise_id: promise,
  author: { id: actor.uuid },
  payload: update,
};
const fetchMock = vi.fn<typeof fetch>();
const send = (payload: unknown = update, uuid = promise, token = recaptcha_token) =>
  POST(
    new Request(`https://web.example.test/api/promises/${uuid}/updates`, {
      method: "POST",
      body: JSON.stringify({ payload, recaptcha_token: token }),
      headers: { "Content-Type": "application/json", "Accept-Language": "ku" },
    }),
    { params: Promise.resolve({ id: uuid }) },
  );
const success = (data = created) => Response.json({ success: true, data }, { status: 201 });

beforeEach(() => {
  authMock.mockResolvedValue({ user: actor });
  vi.stubEnv("API_URL", api);
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("timeline update proxy", () => {
  it("creates one private pending contribution without a source, not a public timeline entry", async () => {
    fetchMock.mockResolvedValueOnce(success());
    const response = await send({ ...update, state: "approved", author: id, promise_id: id });
    expect(response.status).toBe(201);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.json()).toEqual({ success: true, data: { id, state: "pending_review" } });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(`${api}/promises/${promise}/updates`);
    const init = fetchMock.mock.calls[0][1];
    expect(init).toMatchObject({
      method: "POST",
      cache: "no-store",
      headers: { Authorization: "Bearer fixture-token", "Accept-Language": "ku" },
    });
    expect(JSON.parse(String(init?.body))).toEqual({ ...update, recaptcha_token });
  });

  it("forwards an optional source with only its allowed fields", async () => {
    fetchMock.mockResolvedValueOnce(success());
    const source = { url: "https://library.example.test/notice", publisher: "Library bulletin", source_language: "ar" };
    expect((await send({ ...update, source: { ...source, added_by: actor.uuid } })).status).toBe(201);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ ...update, source, recaptcha_token });
  });

  it("rejects guests, invalid targets, missing captcha and invalid payloads before writing", async () => {
    authMock.mockResolvedValueOnce(null);
    expect((await send()).status).toBe(401);
    expect((await send(update, "not-an-id")).status).toBe(404);
    expect((await send(update, promise, "")).status).toBe(400);
    const response = await send({ ...update, body: "Short", source: { url: "ftp://example.test/file" } });
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ success: false, fields: ["body", "source.url", "source.publisher"] });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("preserves the API’s verification gate without relaying private messages", async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({ success: false, messages: ["you_are_not_verified", "private info"] }, { status: 403 }),
    );
    const response = await send();
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ success: false, code: "you_are_not_verified" });
  });

  it.each([{ state: "approved" }, { promise_id: id }, { author: { id } }])(
    "does not accept an unrelated or non-pending receipt (%o)",
    async (changes) => {
      fetchMock.mockResolvedValueOnce(success({ ...created, ...changes }));
      expect((await send()).status).toBe(502);
    },
  );
});
