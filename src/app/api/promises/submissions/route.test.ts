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

describe("directory proposal drafts", () => {
  const official = {
    type: "official",
    name: "Fictional official",
    language: "en",
    name_translations: { ar: "مسؤول خيالي" },
  };
  const institution = {
    type: "institution",
    name: "Fictional library",
    language: "en",
    name_translations: { ku: "Pirtûkxaneya xeyalî" },
  };
  const term = {
    type: "office_term",
    role: "Director",
    language: "en",
    official_id: id,
    institution_id: actor.uuid,
    starts_on: "2025-01-01",
    ends_on: null,
  };

  it.each([official, institution, term])("creates a private $type draft with a bounded payload", async (payload) => {
    fetchMock.mockResolvedValueOnce(ok({ ...draft, kind: payload.type, payload }, 201));
    const response = await write({
      ...body,
      kind: payload.type,
      payload: { ...payload, type: "assessment", original_title: "Unrelated", state: "approved", ref: "private-ref" },
    });
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ data: { id, state: "draft" } });
    expect(fetchMock.mock.calls[0][0]).toBe(`${api}/promise-directory-submissions`);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      ...payload,
      recaptcha_token: "fixture-captcha",
    });
  });

  it("updates an office-term draft and submits only the saved revision for approval", async () => {
    const current = { ...draft, kind: "office_term", payload: term };
    const revised = { ...current, version: 3, payload: { ...term, ends_on: "2026-01-01" } };
    fetchMock
      .mockResolvedValueOnce(ok(current))
      .mockResolvedValueOnce(ok(revised))
      .mockResolvedValueOnce(ok(revised))
      .mockResolvedValueOnce(ok({ ...revised, state: "pending_review" }));
    expect(
      (await write({ ...body, kind: "office_term", id, version: 2, payload: { ends_on: "2026-01-01" } })).status,
    ).toBe(200);
    const response = await write({ ...body, kind: "office_term", action: "submit", id, version: 3 });
    expect(await response.json()).toMatchObject({ data: { state: "pending_review", version: 3 } });
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({
      type: "office_term",
      ends_on: "2026-01-01",
      expected_version: 2,
      recaptcha_token: "fixture-captcha",
    });
    expect(fetchMock.mock.calls[3][0]).toBe(`${api}/promise-contributions/${id}/submit`);
    expect(JSON.parse(String(fetchMock.mock.calls[3][1]?.body))).toEqual({
      expected_version: 3,
      recaptcha_token: "fixture-captcha",
    });
  });

  it.each([
    [{ kind: "institution", payload: institution }, 404],
    [{ author: { id } }, 404],
    [{ version: 3 }, 409],
    [{ state: "pending_review" }, 409],
  ])("does not edit a mismatched, unowned, stale, or locked directory draft (%o)", async (changes, status) => {
    fetchMock.mockResolvedValueOnce(ok({ ...draft, kind: "official", payload: official, ...changes }));
    expect((await write({ ...body, kind: "official", id, version: 2, payload: official })).status).toBe(status);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("combined person-and-role proxy", () => {
  const role = { institution_id: actor.uuid, role: "Library director", language: "ku", starts_on: null, ends_on: null };
  const person = {
    type: "official",
    name: "Fictional Salma",
    language: "ar",
    name_translations: [],
    office_term: role,
  };
  const current = {
    ...draft,
    kind: "official",
    state: "changes_requested",
    submitted_at: "2026-01-01",
    payload: person,
  };

  it("forwards one combined draft with only the supported child fields", async () => {
    fetchMock.mockResolvedValueOnce(ok({ ...current, state: "draft" }, 201));
    const response = await write({
      ...body,
      kind: "official",
      payload: {
        ...person,
        state: "approved",
        office_term: { ...role, official_id: id, ref: "private", state: "approved" },
      },
    });
    expect(response.status).toBe(201);
    expect(fetchMock.mock.calls).toHaveLength(1);
    expect(fetchMock.mock.calls[0][0]).toBe(`${api}/promise-directory-submissions`);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      ...person,
      recaptcha_token: "fixture-captcha",
    });
    expect(await response.json()).toEqual({
      success: true,
      data: { id, version: 2, state: "draft", submitted_at: "2026-01-01", updated_at: null },
    });
  });

  it("edits and resubmits one owned changes-requested draft using its new version", async () => {
    const revised = {
      ...current,
      version: 3,
      submitted_at: null,
      payload: { ...person, office_term: { ...role, role: "Revised director" } },
    };
    fetchMock
      .mockResolvedValueOnce(ok(current))
      .mockResolvedValueOnce(ok(revised))
      .mockResolvedValueOnce(ok(revised))
      .mockResolvedValueOnce(ok({ ...revised, state: "pending_review" }));
    expect(
      (
        await write({
          ...body,
          kind: "official",
          id,
          version: 2,
          payload: { office_term: revised.payload.office_term },
        })
      ).status,
    ).toBe(200);
    expect((await write({ ...body, kind: "official", id, version: 3, action: "submit" })).status).toBe(200);
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({
      type: "official",
      office_term: revised.payload.office_term,
      expected_version: 2,
      recaptcha_token: "fixture-captcha",
    });
    expect(fetchMock.mock.calls[3][0]).toBe(`${api}/promise-contributions/${id}/submit`);
    expect(JSON.parse(String(fetchMock.mock.calls[3][1]?.body))).toEqual({
      expected_version: 3,
      recaptcha_token: "fixture-captcha",
    });
  });

  it("preserves explicit removal, including Laravel's empty translation list in the response", async () => {
    fetchMock
      .mockResolvedValueOnce(ok(current))
      .mockResolvedValueOnce(ok({ ...current, version: 3, payload: { ...person, office_term: null } }));
    expect(
      (
        await write({
          ...body,
          kind: "official",
          id,
          version: 2,
          payload: { office_term: null, name_translations: {} },
        })
      ).status,
    ).toBe(200);
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({
      type: "official",
      office_term: null,
      name_translations: {},
      expected_version: 2,
      recaptcha_token: "fixture-captcha",
    });
  });

  it("omits an untouched role from PATCH so the API keeps it", async () => {
    fetchMock.mockResolvedValueOnce(ok(current)).mockResolvedValueOnce(ok({ ...current, version: 3 }));
    expect(
      (await write({ ...body, kind: "official", id, version: 2, payload: { name: "Revised Salma" } })).status,
    ).toBe(200);
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).not.toHaveProperty("office_term");
  });

  it("returns nested validation fields without private upstream details", async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json(
        {
          success: false,
          messages: {
            "office_term.institution_id": ["Private detail"],
            "office_term.ends_on": ["Private date"],
            internal_debug: ["secret"],
          },
        },
        { status: 422 },
      ),
    );
    const response = await write({ ...body, kind: "official", payload: person });
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({
      success: false,
      fields: ["office_term.institution_id", "office_term.ends_on"],
    });
  });

  it.each(["institution", "office_term"])("does not allow the combined child on a %s draft", async (kind) => {
    const payload = {
      type: kind,
      language: "ar",
      name: "Fictional institution",
      role: "Director",
      official_id: id,
      institution_id: actor.uuid,
    };
    fetchMock.mockResolvedValueOnce(ok({ ...draft, kind, payload }));
    expect((await write({ ...body, kind, payload: { ...payload, office_term: role } })).status).toBe(200);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).not.toHaveProperty("office_term");
  });
});

describe("timeline revisions", () => {
  const timeline = {
    ...draft,
    kind: "timeline_update",
    state: "changes_requested",
    submitted_at: "2026-01-02T00:00:00Z",
    payload: {
      body: "The fictional library has started renovations.",
      original_language: "en",
      source: {
        url: "https://example.test/library",
        publisher: "Fictional library",
        source_language: "en",
      },
    },
  };
  const edit = { ...body, id, kind: "timeline_update", version: 2 };
  const submission = { ...edit, action: "submit" };

  it("allows the owner to remove a source and submits the saved revision separately", async () => {
    const revision = { ...timeline, version: 3, submitted_at: null, payload: { ...timeline.payload, source: null } };
    fetchMock
      .mockResolvedValueOnce(ok(timeline))
      .mockResolvedValueOnce(ok(revision))
      .mockResolvedValueOnce(ok(revision))
      .mockResolvedValueOnce(ok({ ...revision, state: "pending_review" }));
    const patched = await write({ ...edit, payload: { source: null, state: "approved", promise_id: id } });
    expect(await patched.json()).toMatchObject({
      data: { state: "changes_requested", version: 3, submitted_at: null },
    });
    const submitted = await write({ ...submission, version: 3 });
    expect(await submitted.json()).toMatchObject({ data: { state: "pending_review", version: 3 } });
    expect(
      fetchMock.mock.calls.map(([url, init]) => [url, init?.method, init?.body && JSON.parse(String(init.body))]),
    ).toEqual([
      [`${api}/promise-contributions/${id}`, "GET", undefined],
      [
        `${api}/promise-contributions/${id}`,
        "PATCH",
        { source: null, expected_version: 2, recaptcha_token: "fixture-captcha" },
      ],
      [`${api}/promise-contributions/${id}`, "GET", undefined],
      [
        `${api}/promise-contributions/${id}/submit`,
        "POST",
        { expected_version: 3, recaptcha_token: "fixture-captcha" },
      ],
    ]);
  });

  it.each([
    [{ author: { id } }, 404, undefined],
    [{ state: "approved" }, 409, "promise_invalid_review_transition"],
    [{ state: "pending_review" }, 409, "promise_invalid_review_transition"],
    [{ state: "rejected" }, 409, "promise_invalid_review_transition"],
    [{ version: 3 }, 409, "promise_revision_conflict"],
  ])("does not PATCH an unowned, non-editable or stale update (%o)", async (changes, status, code) => {
    fetchMock.mockResolvedValueOnce(ok({ ...timeline, ...changes }));
    const response = await write(edit);
    expect(response.status).toBe(status);
    expect((await response.json()).code).toBe(code);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("requires an existing update and will not resubmit a version that was already reviewed", async () => {
    expect((await write({ ...edit, id: undefined })).status).toBe(400);
    fetchMock.mockResolvedValueOnce(ok(timeline));
    const response = await write(submission);
    expect(response.status).toBe(409);
    expect((await response.json()).code).toBe("promise_invalid_review_transition");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("validates the replacement source without forwarding malformed content", async () => {
    fetchMock.mockResolvedValueOnce(ok(timeline));
    const response = await write({ ...edit, payload: { source: { url: "ftp://example.test" } } });
    expect(response.status).toBe(422);
    expect((await response.json()).fields).toEqual(["source.url", "source.publisher"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
