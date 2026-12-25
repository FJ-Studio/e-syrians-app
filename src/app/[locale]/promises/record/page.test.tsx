import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../../../../messages/en.json";
import DirectoryProposalPage from "../directory/propose/[kind]/page";
import PromiseSubmissionPage from "../submissions/[id]/page";
import MyPromiseSubmissions from "../submissions/page";
import RecordPromisePage from "./page";

const authMock = vi.hoisted(() => vi.fn());
vi.mock("../../../../../auth", () => ({ auth: authMock }));
vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: "promise_tracker.record") => {
    const { createTranslator } = await import("next-intl");
    return createTranslator({ locale: "en", messages: en, namespace });
  },
}));
vi.mock("@/components/promises/record-form", () => ({
  PromiseRecordForm: () => <form aria-label="Editable promise" />,
}));

const fetchMock = vi.fn<typeof fetch>();
const id = "82cf1a1d-2870-46a1-9d4a-d18c9382c509";
const actor = {
  uuid: "82cf1a1d-2870-46a1-9d4a-d18c9382c510",
  accessToken: "fixture-token",
  community_verified_at: "2026-01-01",
};
const ok = (data: unknown) => Response.json({ success: true, data });
const render = (node: ReactNode) =>
  renderToStaticMarkup(
    <NextIntlClientProvider
      locale="en"
      messages={en}
      timeZone="UTC"
      onError={(error) => {
        throw error;
      }}
    >
      {node}
    </NextIntlClientProvider>,
  );
const record = async () => render(await RecordPromisePage({ params: Promise.resolve({ locale: "en" }) }));
const submission = () => PromiseSubmissionPage({ params: Promise.resolve({ locale: "en", id }) });
const privateDraft = {
  id,
  kind: "promise",
  version: 1,
  state: "pending_review",
  author: { id: actor.uuid },
  payload: { original_title: "Fictional reading room", original_text: "This content is not published." },
  review: null,
  promise_id: null,
};

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("API_URL", "https://api.example.test");
});
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("Record a promise access", () => {
  it("offers sign-in to guests without loading a private form or calling the API", async () => {
    authMock.mockResolvedValue(null);
    const html = await record();
    expect(html).toContain(en.promise_tracker.record.signInRequired);
    expect(html).not.toContain("Editable promise");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("trusts the API record over a stale session and does not treat an approved ID as community verification", async () => {
    authMock.mockResolvedValue({ user: actor });
    fetchMock.mockResolvedValue(
      ok({ community_verified_at: null, id_verification_approved: true, roles: ["citizen"] }),
    );
    const html = await record();
    expect(html).toContain(en.promise_tracker.record.verificationRequired);
    expect(html).toContain('href="/en/account/verifications"');
    expect(html).not.toContain("Editable promise");
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.example.test/users/me");
  });

  it("shows the form to a member with current community verification", async () => {
    authMock.mockResolvedValue({ user: { ...actor, community_verified_at: null } });
    fetchMock.mockResolvedValue(ok({ community_verified_at: "2026-02-01" }));
    expect(await record()).toContain("Editable promise");
  });

  it("shows the author a pending submission as read-only and not public", async () => {
    authMock.mockResolvedValue({ user: actor });
    fetchMock.mockResolvedValue(ok(privateDraft));
    const html = render(await submission());
    expect(html).toContain(en.promise_tracker.record.submitted);
    expect(html).toContain(privateDraft.payload.original_title);
    expect(html).not.toContain("Editable promise");
    expect(html).not.toContain(en.promise_tracker.record.viewPublished);
  });

  it("does not render someone else's private submission even when an admin can read it through the API", async () => {
    authMock.mockResolvedValue({ user: { ...actor, roles: ["admin"] } });
    fetchMock.mockResolvedValue(ok({ ...privateDraft, author: { id: "82cf1a1d-2870-46a1-9d4a-d18c9382c511" } }));
    await expect(submission()).rejects.toMatchObject({ digest: expect.stringMatching(/;404$/) });
  });
});

describe("Directory proposal access and draft recovery", () => {
  const proposal = async (kind: string, searchParams = {}) =>
    render(
      await DirectoryProposalPage({
        params: Promise.resolve({ locale: "en", kind }),
        searchParams: Promise.resolve(searchParams),
      }),
    );

  it("shows the sign-in gate and does not use a prefill reference for a guest", async () => {
    authMock.mockResolvedValue(null);
    const html = await proposal("office-term", { official: id });
    expect(html).toContain(en.promise_tracker.directory_proposals.signInRequired);
    expect(html).not.toContain(en.promise_tracker.directory_proposals.role);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not offer a contribution form to a member with ID verification only", async () => {
    authMock.mockResolvedValue({ user: actor });
    fetchMock.mockResolvedValue(ok({ community_verified_at: null, id_verification_approved: true }));
    const html = await proposal("institution");
    expect(html).toContain(en.promise_tracker.record.verificationRequired);
    expect(html).not.toContain(en.promise_tracker.directory_proposals.institutionName);
  });

  it.each([
    ["official", "officialName"],
    ["institution", "institutionName"],
    ["office-term", "role"],
  ] as const)("renders the %s form to a community-verified member", async (kind, field) => {
    authMock.mockResolvedValue({ user: actor });
    fetchMock.mockResolvedValue(ok({ community_verified_at: "2026-01-01" }));
    const html = await proposal(kind);
    expect(html).toContain(en.promise_tracker.directory_proposals[field]);
    expect(html).toContain(en.promise_tracker.record.save);
    expect(html).toContain(en.promise_tracker.record.submit);
    expect(html).toContain('data-intent="save"');
    expect(html).toContain('data-intent="submit"');
  });

  it("prefills an approved official on the office term form and includes optional dates", async () => {
    authMock.mockResolvedValue({ user: actor });
    fetchMock
      .mockResolvedValueOnce(ok({ community_verified_at: "2026-01-01" }))
      .mockResolvedValueOnce(ok({ id, name: "Fictional official", language: "en" }));
    const html = await proposal("office-term", { official: id });
    expect(html).toContain("Fictional official");
    expect(html).toContain(en.promise_tracker.directory_proposals.start);
    expect(html).toContain(en.promise_tracker.directory_proposals.end);
    expect(new URL(String(fetchMock.mock.calls[1][0])).pathname).toBe(`/promises/officials/${id}`);
  });

  it("reopens an owned directory draft and locks a submission that is already in review", async () => {
    authMock.mockResolvedValue({ user: actor });
    const draft = {
      ...privateDraft,
      kind: "institution",
      state: "draft",
      payload: { type: "institution", name: "Fictional library", language: "en" },
    };
    fetchMock.mockResolvedValueOnce(ok(draft)).mockResolvedValueOnce(ok({ community_verified_at: "2026-01-01" }));
    const html = render(await submission());
    expect(html).toContain("Fictional library");
    expect(html).toContain(en.promise_tracker.record.save);
    fetchMock.mockResolvedValueOnce(ok({ ...draft, state: "pending_review" }));
    const pending = render(await submission());
    expect(pending).toContain(en.promise_tracker.directory_proposals.submitted);
    expect(pending).not.toContain(en.promise_tracker.record.save);
  });
});

describe("combined person-and-role draft screens", () => {
  const institutionId = "82cf1a1d-2870-46a1-9d4a-d18c9382c512";
  const institution = { id: institutionId, name: "Fictional demonstration institution", language: "en" };
  const draft = {
    ...privateDraft,
    kind: "official",
    state: "changes_requested",
    version: 3,
    review: { outcome: "changes_requested", reason: "Please clarify this position title." },
    submitted_at: "2026-01-01",
    payload: {
      type: "official",
      name: "Fictional Salma",
      language: "und",
      name_translations: [],
      office_term: {
        institution_id: institutionId,
        role: "Fictional library director",
        language: "ku",
        starts_on: "2025-01-01",
        ends_on: null,
      },
    },
  };

  it("reopens the complete child role with a readable institution and editorial feedback", async () => {
    authMock.mockResolvedValue({ user: actor });
    fetchMock
      .mockResolvedValueOnce(ok(draft))
      .mockResolvedValueOnce(ok(institution))
      .mockResolvedValueOnce(ok({ community_verified_at: "2026-01-01" }));
    const html = render(await submission());
    expect(html).toContain(draft.payload.name);
    expect(html).toContain(draft.payload.office_term.role);
    expect(html).toContain(institution.name);
    expect(html).toContain(draft.review.reason);
    expect(html).toContain(en.promise_tracker.directory_proposals.optionalRole);
    expect(html).toContain('role="switch"');
    expect(html).toContain('value="und"');
    expect(html).toContain(en.promise_tracker.record.save);
    expect(html).toContain(en.promise_tracker.record.submit);
    expect(fetchMock.mock.calls.map(([url]) => new URL(String(url)).pathname)).toEqual([
      `/promise-contributions/${id}`,
      `/promises/institutions/${institutionId}`,
      "/users/me",
    ]);
  });

  it.each(["pending_review", "approved"])("shows the person and role read-only when %s", async (state) => {
    authMock.mockResolvedValue({ user: actor });
    fetchMock
      .mockResolvedValueOnce(ok({ ...draft, state, resolved_directory: { entry: id, office_term: institutionId } }))
      .mockResolvedValueOnce(ok(institution));
    const html = render(await submission());
    expect(html).toContain(draft.payload.office_term.role);
    expect(html).toContain(institution.name);
    expect(html).toContain("2025");
    expect(html).not.toContain(en.promise_tracker.record.save);
    expect(html).not.toContain('role="switch"');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    if (state === "approved") expect(html).toContain(`href="/en/promises/directory/officials/${id}"`);
  });

  it("keeps the draft visible but read-only if the author loses community verification", async () => {
    authMock.mockResolvedValue({ user: actor });
    fetchMock
      .mockResolvedValueOnce(ok(draft))
      .mockResolvedValueOnce(ok(institution))
      .mockResolvedValueOnce(ok({ community_verified_at: null, id_verification_approved: true }));
    const html = render(await submission());
    expect(html).toContain(draft.payload.office_term.role);
    expect(html).toContain(en.promise_tracker.record.verificationRequired);
    expect(html).not.toContain(en.promise_tracker.record.save);
  });

  it("does not reveal the child role or load the institution for another author", async () => {
    authMock.mockResolvedValue({ user: { ...actor, uuid: institutionId } });
    fetchMock.mockResolvedValueOnce(ok(draft));
    await expect(submission()).rejects.toMatchObject({ digest: expect.stringMatching(/;404$/) });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("Timeline update tracking", () => {
  const target = "82cf1a1d-2870-46a1-9d4a-d18c9382c512";
  const update = {
    ...privateDraft,
    kind: "timeline_update",
    promise_id: target,
    payload: {
      body: "A private update on the library repairs.",
      original_language: "en",
      source: { url: "https://library.example.test/notice", publisher: "Library bulletin", source_language: "en" },
    },
  };

  it("filters My submissions to the author’s updates and links to the private detail", async () => {
    authMock.mockResolvedValue({ user: actor });
    fetchMock.mockResolvedValueOnce(ok({ contributions: [update], current_page: 1, last_page: 1, total: 1 }));
    const html = render(
      await MyPromiseSubmissions({
        params: Promise.resolve({ locale: "en" }),
        searchParams: Promise.resolve({ kind: "timeline_update" }),
      }),
    );
    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.pathname).toBe("/users/promise-contributions");
    expect(url.searchParams.get("kind")).toBe("timeline_update");
    expect(html).toContain('href="/en/promises/submissions?kind=timeline_update"');
    expect(html).toContain(`href="/en/promises/submissions/${id}"`);
    expect(html).toContain(en.promise_tracker.record.states.pending_review);
    expect(html).not.toContain(update.payload.body);
  });

  it("shows the owner the pending status, original text and source separately from the public timeline", async () => {
    authMock.mockResolvedValue({ user: actor });
    fetchMock.mockResolvedValue(ok(update));
    const html = render(await submission());
    expect(html).toContain(en.promise_tracker.timeline_submission.sent);
    expect(html).toContain(update.payload.body);
    expect(html).toContain(update.payload.source.url);
    expect(html).toContain(`href="/en/promises/${target}#updates"`);
    expect(html).not.toContain(en.promise_tracker.record.submit);
    expect(html).not.toContain(en.promise_tracker.timeline_submission.resubmit);
  });

  it("shows private editorial feedback to the owner, not to another account", async () => {
    authMock.mockResolvedValue({ user: actor });
    const rejected = {
      ...update,
      state: "changes_requested",
      review: { outcome: "changes_requested", reason: "Please clarify the date." },
    };
    fetchMock.mockResolvedValueOnce(ok(rejected)).mockResolvedValueOnce(ok({ community_verified_at: "2026-01-01" }));
    const editable = render(await submission());
    expect(editable).toContain(rejected.review.reason);
    expect(editable).toContain(en.promise_tracker.timeline_submission.resubmit);
    expect(editable).toContain(update.payload.body);
    expect(editable).toContain(`value="${update.payload.source.url}"`);
    fetchMock
      .mockResolvedValueOnce(ok(rejected))
      .mockResolvedValueOnce(ok({ community_verified_at: null, id_verification_approved: true }));
    const readOnly = render(await submission());
    expect(readOnly).toContain(rejected.review.reason);
    expect(readOnly).toContain(en.promise_tracker.record.verificationRequired);
    expect(readOnly).not.toContain(en.promise_tracker.timeline_submission.resubmit);
    fetchMock.mockResolvedValueOnce(ok({ ...rejected, author: { id: target } }));
    await expect(submission()).rejects.toMatchObject({ digest: expect.stringMatching(/;404$/) });
  });
});
