import { NextRequest, NextResponse } from "next/server";
import { auth } from "../../../../../../auth";

const headers = { "Cache-Control": "no-store, private" };

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.accessToken || !session.user.uuid) {
      return NextResponse.json({ success: false }, { status: 401, headers });
    }
    if (req.headers.get("X-Account-UUID") !== session.user.uuid) {
      return NextResponse.json({ success: false }, { status: 409, headers });
    }
    // This pending-deletion-safe endpoint is already used by web sign-in.
    // Only avatar presentation data is returned here, never auth/ID fields.
    const response = await fetch(`${process.env.API_URL}/users/session-bootstrap`, {
      method: "GET",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: { Accept: "application/json", Authorization: `Bearer ${session.user.accessToken}` },
    });
    if (!response.ok) return NextResponse.json({ success: false }, { status: response.status, headers });
    const body = await response.json();
    const profile = body?.data;
    if (
      !body?.success ||
      profile?.uuid !== session.user.uuid ||
      !(profile.avatar == null || typeof profile.avatar === "string")
    ) {
      return NextResponse.json({ success: false }, { status: 502, headers });
    }
    return NextResponse.json(
      { success: true, data: { uuid: session.user.uuid, avatar: profile.avatar ?? null } },
      { headers },
    );
  } catch {
    return NextResponse.json({ success: false }, { status: 502, headers });
  }
}
