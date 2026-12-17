import { NextResponse } from "next/server";
import { getLinkedDiscord, hasVerifiedPlayerRole } from "@/lib/linked-discord";
import { createServerClient } from "@/lib/supabase/server";

function disconnected() {
  return NextResponse.json(
    { signedIn: false, discordUsername: null, robloxUsername: null, verified: false, roleSynced: false },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function GET() {
  const supabase = await createServerClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return disconnected();

  try {
    const { data, error: lookupError } = await getLinkedDiscord(supabase, user);

    if (lookupError) throw lookupError;
    if (!data) return disconnected();
    const linked = Boolean(data.roblox_user_id && data.roblox_username && data.verified_at);
    const roleSynced = linked && Boolean(data.discord_role_synced_at) &&
      await hasVerifiedPlayerRole(data.discord_user_id);
    return NextResponse.json(
      {
        signedIn: true,
        discordUsername: data.discord_username ?? null,
        robloxUsername: data.roblox_username ?? null,
        verified: linked,
        roleSynced,
        eligible: roleSynced,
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
