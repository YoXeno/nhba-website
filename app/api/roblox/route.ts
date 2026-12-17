import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import { getLinkedDiscord } from "@/lib/linked-discord";

const stateCookieName = "nhba_roblox_oauth_state";
const verifierCookieName = "nhba_roblox_pkce_verifier";

function siteUrl(request: Request) {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  const requestUrl = new URL(request.url);
  const isLocalDevelopment = process.env.NODE_ENV === "development" &&
    (requestUrl.hostname === "localhost" || requestUrl.hostname === "127.0.0.1");
  if (!configured && !isLocalDevelopment) throw new Error("The site URL must be configured.");
  const parsed = new URL(configured || requestUrl.origin);
  if (parsed.protocol !== "https:" && parsed.hostname !== "localhost") {
    throw new Error("The site URL must use HTTPS.");
  }
  return parsed.origin;
}

export async function GET(request: Request) {
  let origin: string;
  try {
    origin = siteUrl(request);
  } catch {
    return NextResponse.json(
      { error: "The site URL is not configured correctly." },
      { status: 503 },
    );
  }

  const clientId = process.env.ROBLOX_CLIENT_ID;
  const redirectUri = process.env.ROBLOX_REDIRECT_URI;
  if (!clientId || !process.env.ROBLOX_CLIENT_SECRET || redirectUri !== `${origin}/api/roblox/callback`) {
    return NextResponse.redirect(new URL("/register?account_error=roblox_setup", origin));
  }

  const supabase = await createServerClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) {
    return NextResponse.redirect(new URL("/api/auth/discord", origin));
  }
  const { data: identity } = await getLinkedDiscord(supabase, user);
  if (!identity) {
    return NextResponse.redirect(new URL("/register?roblox_result=discord_required", origin));
  }

  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const authorizationUrl = new URL("https://apis.roblox.com/oauth/v1/authorize");
  authorizationUrl.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid profile",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  }).toString();

  const response = NextResponse.redirect(authorizationUrl);
  const cookieOptions = {
    httpOnly: true,
    secure: new URL(origin).protocol === "https:",
    sameSite: "lax" as const,
    path: "/",
    maxAge: 600,
  };
  response.cookies.set(stateCookieName, `${user.id}.${state}`, cookieOptions);
  response.cookies.set(verifierCookieName, verifier, cookieOptions);
  return response;
}
