import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const authMock = vi.hoisted(() => vi.fn());
vi.mock("../../../../../auth", () => ({ auth: authMock }));

const id = "82cf1a1d-2870-46a1-9d4a-d18c9382c509";
const actor = { uuid: "82cf1a1d-2870-46a1-9d4a-d18c9382c510", accessToken: "fixture-token" };
const api = "https://api.example.test";
const body = { action: "save", payload: { original_language: "ar" }, recaptcha_token: "fixture-captcha" };
const draft = {
  kind: "promise",
  id,
  author: { id: actor.uuid },
  state: "draft",
  version: 2,
  payload: body.payload,
  updated_at: null,
  submitted_at: null,
};
const fetchMock = vi.fn<typeof fetch>();
const ok = (data: unknown, status = 200) => Response.json({ success: true, data }, { status });
const write = (value: object = body) =>
  POST(
    new Request("https://example.test/api/promises/submissions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept-Language": "ar" },
      body: JSON.stringify(value),
    }),
  );

beforeEach(() => {
  authMock.mockResolvedValue({ user: actor });
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("API_URL", api);
});
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("promise contribution proxy", () => {
  it("requires a signed-in session before forwarding a write", async () => {
    authMock.mockResolvedValue(null);
    expect((await write()).status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("uses the private draft endpoint and does not echo private payloads or credentials to the browser", async () => {
    fetchMock.mockResolvedValue(ok(draft, 201));
    const response = await write({ ...body, payload: { ...body.payload, state: "approved" } });
    expect(response.status).toBe(201);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${api}/promise-submissions`);
    expect(init).toMatchObject({
      method: "POST",
      cache: "no-store",
      headers: { Authorization: "Bearer fixture-token", "Accept-Language": "ar" },
    });
    expect(JSON.parse(String(init?.body))).toEqual({ original_language: "und", recaptcha_token: "fixture-captcha" });
    expect(await response.json()).toEqual({
      success: true,
      data: { id, version: 2, state: "draft", updated_at: null, submitted_at: null },
    });
  });

  it("patches the selected revision; submission sends only expected_version and anti-spam token", async () => {
    fetchMock.mockResolvedValueOnce(ok(draft)).mockResolvedValueOnce(ok({ ...draft, version: 3 }));
    fetchMock
      .mockResolvedValueOnce(ok({ ...draft, version: 3 }))
      .mockResolvedValueOnce(ok({ ...draft, version: 3, state: "pending_review" }));
    expect((await write({ ...body, id, version: 2 })).status).toBe(200);
    const response = await write({ ...body, action: "submit", id, version: 3 });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ data: { state: "pending_review", version: 3 } });
    expect(
      fetchMock.mock.calls.map(([url, init]) => [url, init?.method, init?.body && JSON.parse(String(init.body))]),
    ).toEqual([
      [`${api}/promise-contributions/${id}`, "GET", undefined],
      [`${api}/promise-contributions/${id}`, "PATCH", { expected_version: 2, recaptcha_token: "fixture-captcha" }],
      [`${api}/promise-contributions/${id}`, "GET", undefined],
      [
        `${api}/promise-contributions/${id}/submit`,
        "POST",
        { expected_version: 3, recaptcha_token: "fixture-captcha" },
      ],
    ]);
  });

  it.each([
    [{ version: 3 }, 409, "promise_revision_conflict"],
    [{ state: "pending_review" }, 409, "promise_invalid_review_transition"],
    [{ author: null }, 404, undefined],
    [{ kind: "timeline_update" }, 404, undefined],
  ])(
    "does not write when the draft does not match the private editable revision (%o)",
    async (changes, status, code) => {
      fetchMock.mockResolvedValue(ok({ ...draft, ...changes }));
      const response = await write({ ...body, id, version: 2 });
      expect(response.status).toBe(status);
      const result = await response.json();
      expect(result.code).toBe(code);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    },
  );

  it("preserves Laravel’s verification rejection without disclosing unrelated upstream text", async () => {
    fetchMock.mockResolvedValue(
      Response.json({ success: false, messages: ["you_are_not_verified", "Private diagnostic"] }, { status: 403 }),
    );
    const response = await write();
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ success: false, code: "you_are_not_verified" });
  });

  it("fills the required tag only for legacy drafts that do not have a language yet", async () => {
    fetchMock.mockResolvedValueOnce(ok({ ...draft, payload: {} })).mockResolvedValueOnce(ok(draft));
    expect((await write({ ...body, id, version: 2 })).status).toBe(200);
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({
      expected_version: 2,
      original_language: "und",
      recaptcha_token: "fixture-captcha",
    });
  });
});
