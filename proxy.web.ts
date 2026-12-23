import { NextResponse, type NextRequest } from "next/server";

/**
 * Demosiden (/demo) med kontrollpanelet skal ikke kunne nås i produksjon. Demomodus er når Supabase ikke er
 * satt opp, eller NEXT_PUBLIC_DEMO_MODE=true (samme regel som lib/config/env.ts).
 */
export function proxy(req: NextRequest) {
  // Settes store.clubkey.no opp senere, går den til /store (skjermen i klubben). En videresending, så siden vet at den ikke er appen (lib/phoneFrame.ts).
  if (req.nextUrl.pathname === "/") return NextResponse.redirect(new URL("/store", req.url));
  const demo =
    process.env.NEXT_PUBLIC_DEMO_MODE === "true" ||
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!demo) return new NextResponse("Not found", { status: 404 });
  return NextResponse.next();
}

export const config = { matcher: ["/demo", "/demo/:path*", { source: "/", has: [{ type: "host", value: "store\\..*" }] }] };
