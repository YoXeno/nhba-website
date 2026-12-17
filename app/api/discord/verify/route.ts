import { NextResponse } from "next/server";
import { grantVerifiedPlayerRole, roleSyncMessage } from "@/lib/discord";
import { createAdminClient } from "@/lib/supabase/admin";
import { createServerClient } from "@/lib/supabase/server";
import { getLinkedDiscord } from "@/lib/linked-discord";

export async function POST(request: Request) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  const origin = request.headers.get("origin");
  let expectedOrigin: string;
  try {
    if (!siteUrl) throw new Error("Missing site URL");
    expectedOrigin = new URL(siteUrl).origin;
  } catch {
    return NextResponse.json({ error: "Account verification is not configured yet." }, { status: 503 });
  }

  if (!origin || origin !== expectedOrigin) {
    return NextResponse.json({ error: "This request is not allowed." }, { status: 403 });
  }

  const supabase = await createServerClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return NextResponse.json({ error: "Connect Discord first." }, { status: 401 });

  const { data: identity, error: lookupError } = await getLinkedDiscord(supabase, user);

  if (lookupError || !identity) return NextResponse.json({ error: "Reconnect Discord first." }, { status: 409 });
  if (!identity.roblox_user_id || !identity.verified_at) {
    return NextResponse.json({ error: "Link your Roblox account before server verification." }, { status: 409 });
  }

  const result = await grantVerifiedPlayerRole(identity.discord_user_id);
  if (!result.ok) {
    return NextResponse.json({ error: roleSyncMessage(result.reason) }, { status: 502 });
  }

  const { error: updateError } = await createAdminClient()
    .from("player_identities")
    .update({ discord_role_synced_at: new Date().toISOString() })
    .eq("auth_user_id", user.id)
    .eq("discord_user_id", identity.discord_user_id)
    .select("auth_user_id").single();

  if (updateError) {
    return NextResponse.json({ error: "Discord added the role, but the site could not record it." }, { status: 502 });
  }

  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "private, no-store" } });
}
