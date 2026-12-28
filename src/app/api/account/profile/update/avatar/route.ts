import { withFormDataApiRoute } from "@/lib/api-route";
import { NextResponse } from "next/server";

export const POST = withFormDataApiRoute(
  async ({ req, session, body }) => {
    if (!session?.user?.uuid || req.headers.get("X-Account-UUID") !== session.user.uuid) {
      return NextResponse.json({ success: false, messages: ["account_changed"] }, { status: 409 });
    }
    const response = await fetch(`${process.env.API_URL}/users/update/avatar`, {
      method: "POST",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: {
        Accept: "application/json",
        "Accept-Language": req.headers.get("Accept-Language") ?? "en",
        Authorization: `Bearer ${session.user.accessToken}`,
      },
      body,
    });
    return NextResponse.json(await response.json(), {
      status: response.status,
      headers: { "Cache-Control": "no-store, private" },
    });
  },
  { errorMessage: "Failed to update avatar" },
);
