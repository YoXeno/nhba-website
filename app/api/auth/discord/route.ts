import { NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (!siteUrl) {
    return NextResponse.json({ error: "Set NEXT_PUBLIC_SITE_URL before enabling Discord sign-in." }, { status: 503 });
  }

  let appOrigin: string;
  try {
    const parsedSiteUrl = new URL(siteUrl);
    if (parsedSiteUrl.protocol !== "https:" && parsedSiteUrl.hostname !== "localhost") {
      throw new Error("The site URL must use HTTPS.");
    }
    appOrigin = parsedSiteUrl.origin;
  } catch {
    return NextResponse.json({ error: "Set a valid HTTPS site URL before enabling Discord sign-in." }, { status: 503 });
  }

  const callbackUrl = new URL("/auth/callback", appOrigin);
  const next = new URL(request.url).searchParams.get("next");
  callbackUrl.searchParams.set("next", next && ["/coach", "/staff", "/portal", "/support"].includes(next) ? next : "/register");
  const supabase = await createServerClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "discord",
    options: { redirectTo: callbackUrl.toString() },
  });

  if (error || !data.url) {
    return NextResponse.redirect(new URL("/register?account_error=discord", siteUrl));
  }

  return NextResponse.redirect(data.url);
}
