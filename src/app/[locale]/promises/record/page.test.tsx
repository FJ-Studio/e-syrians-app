import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../../../../messages/en.json";
import PromiseSubmissionPage from "../submissions/[id]/page";
import RecordPromisePage from "./page";

const authMock = vi.hoisted(() => vi.fn());
vi.mock("../../../../../auth", () => ({ auth: authMock }));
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
