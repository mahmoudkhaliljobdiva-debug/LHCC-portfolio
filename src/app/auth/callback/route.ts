import { NextResponse, type NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const requestedNext = request.nextUrl.searchParams.get("next");
  const next = requestedNext === "/login/update-password" ? requestedNext : "/";

  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type");
  if (tokenHash && type === "recovery") {
    try {
      const supabase = await createClient();
      const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "recovery" });
      if (!error) {
        const response = NextResponse.redirect(new URL("/login/update-password", request.url));
        response.headers.set("Referrer-Policy", "no-referrer");
        response.headers.set("Cache-Control", "no-store");
        return response;
      }
    } catch {
      // Do not expose recovery tokens or provider errors.
    }
    return NextResponse.redirect(new URL("/login?reason=recovery-error", request.url));
  }

  if (code) {
    try {
      const supabase = await createClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) return NextResponse.redirect(new URL(next, request.url));
    } catch {
      // Return a neutral recovery error without exposing provider details.
    }
  }

  return NextResponse.redirect(new URL("/login?reason=recovery-error", request.url));
}
