import { NextResponse, type NextRequest } from "next/server";

/**
 * Demosiden (/demo) med kontrollpanelet skal ikke kunne nås i produksjon. Demomodus er når Supabase ikke er
 * satt opp, eller NEXT_PUBLIC_DEMO_MODE=true (samme regel som lib/config/env.ts).
 */
export function proxy(_req: NextRequest) {
  const demo =
    process.env.NEXT_PUBLIC_DEMO_MODE === "true" ||
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!demo) return new NextResponse("Not found", { status: 404 });
  return NextResponse.next();
}

export const config = { matcher: ["/demo", "/demo/:path*"] };
