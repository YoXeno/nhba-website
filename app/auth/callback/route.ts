import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createServerClient } from "@/lib/supabase/server";

function safeNextPath(value: string | null) {
  return value && ["/register", "/portal", "/coach", "/staff", "/support"].includes(value) ? value : "/register";
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (!siteUrl) {
    return NextResponse.json({ error: "Discord sign-in is not configured yet." }, { status: 503 });
  }
  const destination = new URL(safeNextPath(requestUrl.searchParams.get("next")), siteUrl);
  const code = requestUrl.searchParams.get("code");

  if (!code) {
    destination.searchParams.set("account_error", "discord");
    return NextResponse.redirect(destination);
  }

  const supabase = await createServerClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) {
    destination.searchParams.set("account_error", "discord");
    return NextResponse.redirect(destination);
  }

  const discordIdentity = data.user.identities?.find((identity) => identity.provider === "discord");
  const identityData = discordIdentity?.identity_data as Record<string, unknown> | undefined;
  const discordUserId = discordIdentity?.id;
  const discordUsername = [
    identityData?.username,
    identityData?.preferred_username,
    identityData?.name,
  ].find((value): value is string => typeof value === "string" && value.trim().length > 0)?.trim() ?? null;

  if (!discordUserId || !/^\d{15,22}$/.test(discordUserId) || !discordUsername) {
    await supabase.auth.signOut({ scope: "local" });
    destination.searchParams.set("account_error", "discord_identity");
    return NextResponse.redirect(destination);
  }

  const admin = createAdminClient();
  const { data: existing, error: lookupError } = await admin
    .from("player_identities")
    .select("auth_user_id,discord_user_id")
    .eq("auth_user_id", data.user.id)
    .maybeSingle();

  if (existing && existing.discord_user_id !== discordUserId) {
    await supabase.auth.signOut({ scope: "local" });
    destination.searchParams.set("account_error", "discord_link");
    return NextResponse.redirect(destination);
  }
  const identityFields = {
    discord_user_id: discordUserId,
    discord_username: discordUsername.slice(0, 100),
  };
  const saveError = lookupError
    ? lookupError
    : existing
      ? (await admin.from("player_identities").update({ discord_username: identityFields.discord_username }).eq("auth_user_id", data.user.id).eq("discord_user_id", discordUserId).select("auth_user_id").single()).error
      : (await admin.from("player_identities").insert({ auth_user_id: data.user.id, ...identityFields })).error;

  if (saveError) {
    await supabase.auth.signOut({ scope: "local" });
    destination.searchParams.set(
      "account_error",
      saveError.code === "23505" ? "discord_link" : "discord_save",
    );
    return NextResponse.redirect(destination);
  }

  return NextResponse.redirect(destination);
}
