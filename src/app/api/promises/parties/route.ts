import { LOCALES } from "@/lib/constants/misc";
import { getPromiseDirectory } from "@/lib/promises/api";
import { parseDirectorySearch } from "@/lib/promises/directory";
import type { Locale } from "@/lib/types/locale";
import { NextResponse, type NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  const { kind, q, page } = parseDirectorySearch(Object.fromEntries(request.nextUrl.searchParams));
  const requested = request.headers.get("Accept-Language");
  const locale = LOCALES.includes(requested as Locale) ? (requested as Locale) : "ar";
  const result = await getPromiseDirectory(kind, locale, q, { page, perPage: 12 });
  if (result.kind !== "ok") return NextResponse.json({ success: false }, { status: 503 });
  return NextResponse.json({
    success: true,
    data: {
      entries: result.data[kind],
      current_page: result.data.current_page,
      last_page: result.data.last_page,
    },
  });
}
