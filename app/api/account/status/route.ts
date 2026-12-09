import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createServerClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createServerClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) {
    return NextResponse.json(
      { signedIn: false, discordUsername: null, robloxUsername: null, verified: false, roleSynced: false },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }

  try {
    const admin = createAdminClient();
    const { data, error: lookupError } = await admin
      .from("player_identities")
      .select("discord_username,roblox_username,roblox_display_name,verified_at,discord_role_synced_at")
      .eq("auth_user_id", user.id)
      .maybeSingle();

    if (lookupError) throw lookupError;
    const linked = Boolean(data?.roblox_username && data?.verified_at);
    const roleSynced = Boolean(data?.discord_role_synced_at);
    return NextResponse.json(
      {
        signedIn: true,
        discordUsername: data?.discord_username ?? null,
        robloxUsername: data?.roblox_username ?? null,
        robloxDisplayName: data?.roblox_display_name ?? null,
        verified: linked,
        roleSynced,
        eligible: linked && roleSynced,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Account verification is not configured yet." },
      { status: 503, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}
