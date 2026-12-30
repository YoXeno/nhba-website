import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createServerClient } from "@/lib/supabase/server";
import { getLinkedDiscord } from "@/lib/linked-discord";
import { grantVerifiedPlayerRole } from "@/lib/discord";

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

function tokenExchangeErrorCode(payload: unknown) {
  if (typeof payload !== "object" || payload === null) return null;
  const error = (payload as Record<string, unknown>).error;
  if (
    error === "invalid_client" ||
    error === "invalid_grant" ||
    error === "invalid_request" ||
    error === "invalid_scope" ||
    error === "unauthorized_client"
  ) return error;
  return null;
}

function redirectToRegister(origin: string, result: string) {
  const destination = new URL("/register", origin);
  destination.searchParams.set("roblox_result", result);
  const response = NextResponse.redirect(destination);
  response.cookies.set(stateCookieName, "", { path: "/", maxAge: 0 });
  response.cookies.set(verifierCookieName, "", { path: "/", maxAge: 0 });
  return response;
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

  const callbackUrl = new URL(request.url);
  const code = callbackUrl.searchParams.get("code");
  const returnedState = callbackUrl.searchParams.get("state");
  const cookieStore = await cookies();
  const expectedState = cookieStore.get(stateCookieName)?.value;
  const codeVerifier = cookieStore.get(verifierCookieName)?.value;

  if (!code || !returnedState || !expectedState || !expectedState.endsWith(`.${returnedState}`) || !codeVerifier) {
    return redirectToRegister(origin, "state_error");
  }

  const clientId = process.env.ROBLOX_CLIENT_ID;
  const clientSecret = process.env.ROBLOX_CLIENT_SECRET;
  const redirectUri = process.env.ROBLOX_REDIRECT_URI;
  if (!clientId || !clientSecret || redirectUri !== `${origin}/api/roblox/callback`) {
    return redirectToRegister(origin, "setup_error");
  }

  const supabase = await createServerClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user || expectedState !== `${user.id}.${returnedState}`) {
    return redirectToRegister(origin, "discord_required");
  }
  const { data: identity } = await getLinkedDiscord(supabase, user);
  if (!identity) return redirectToRegister(origin, "discord_required");

  let tokenResponse: Response;
  try {
    tokenResponse = await fetch("https://apis.roblox.com/oauth/v1/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        code_verifier: codeVerifier,
      }),
      redirect: "error", signal: AbortSignal.timeout(8000), cache: "no-store",
    });
  } catch {
    return redirectToRegister(origin, "exchange_error");
  }

  if (!tokenResponse.ok) {
    const errorPayload: unknown = await tokenResponse.json().catch(() => null);
    const errorCode = tokenExchangeErrorCode(errorPayload);
    console.warn("Roblox OAuth token exchange rejected", {
      status: tokenResponse.status,
      error: errorCode ?? "other",
    });
    return redirectToRegister(origin, errorCode ? `exchange_${errorCode}` : "exchange_error");
  }

  let accessToken: string;
  try {
    const tokenPayload: unknown = await tokenResponse.json();
    if (typeof tokenPayload !== "object" || tokenPayload === null ||
        typeof (tokenPayload as Record<string, unknown>).access_token !== "string") {
      return redirectToRegister(origin, "exchange_error");
    }
    accessToken = (tokenPayload as { access_token: string }).access_token;
  } catch {
    return redirectToRegister(origin, "exchange_error");
  }

  let profileResponse: Response;
  try {
    profileResponse = await fetch("https://apis.roblox.com/oauth/v1/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
      redirect: "error", signal: AbortSignal.timeout(8000), cache: "no-store",
    });
  } catch {
    return redirectToRegister(origin, "profile_error");
  }

  if (!profileResponse.ok) return redirectToRegister(origin, "profile_error");

  let robloxUserId: string;
  let robloxUsername: string;
  try {
    const profile: unknown = await profileResponse.json();
    const record = profile as Record<string, unknown>;
    const id = record.sub;
    const username = record.preferred_username;
    if (
      typeof id !== "string" || !/^\d+$/.test(id) ||
      typeof username !== "string" || username.length < 1 || username.length > 32
    ) {
      return redirectToRegister(origin, "profile_error");
    }
    robloxUserId = id;
    robloxUsername = username;
  } catch {
    return redirectToRegister(origin, "profile_error");
  }

  const admin = createAdminClient();
  if (identity.roblox_user_id && identity.roblox_user_id !== robloxUserId) {
    await admin.rpc("record_link_alert",{p_actor:user.id,p_kind:"mismatch"}).then(()=>undefined,()=>undefined);
    return redirectToRegister(origin, "link_conflict");
  }
  const now = new Date().toISOString();
  const link = admin
    .from("player_identities")
    .update({
      roblox_user_id: robloxUserId,
      roblox_username: robloxUsername,
      linked_at: identity.linked_at ?? now,
      verified_at: now,
      discord_role_synced_at: null,
    })
    .eq("auth_user_id", user.id);

  const { error: linkError } = await (identity.roblox_user_id
    ? link.eq("roblox_user_id", robloxUserId)
    : link.is("roblox_user_id", null))
    .eq("discord_user_id", identity.discord_user_id).select("auth_user_id").single();
  if (linkError) {
    if (linkError.code==="23505") await admin.rpc("record_link_alert",{p_actor:user.id,p_kind:"duplicate"}).then(()=>undefined,()=>undefined);
    return redirectToRegister(origin, linkError.code === "23505" ? "already_linked" : "link_failed");
  }

  const roleResult = await grantVerifiedPlayerRole(identity.discord_user_id);
  if (roleResult.ok) {
    const { error } = await admin
      .from("player_identities")
      .update({ discord_role_synced_at: new Date().toISOString() })
      .eq("auth_user_id", user.id).eq("discord_user_id", identity.discord_user_id)
      .eq("roblox_user_id", robloxUserId).select("auth_user_id").single();
    if (error) return redirectToRegister(origin, "role_pending");
  }

  return redirectToRegister(origin, roleResult.ok ? "verified" : "role_pending");
}
