import { Suspense } from "react";
import { createServerClient } from "@/lib/supabase/server";
import PlayerPortal, { type Profile } from "./player-portal";
import { PortalGate } from "../portal-shell";

export const metadata = { title: "Player portal | NHBA" };

// The roster and recruitment feeds do not carry a player's public career ID.
// Read only the current user's row with their own session and row-level security.
async function readProfile(): Promise<Profile> {
  try {
    const client = await createServerClient();
    const { data: { user }, error } = await client.auth.getUser();
    if (error || !user) return null;
    const { data } = await client.from("player_identities")
      .select("player_slug,roblox_username,discord_user_id")
      .eq("auth_user_id", user.id)
      .not("verified_at", "is", null)
      .not("discord_role_synced_at", "is", null)
      .maybeSingle();
    if (!data?.player_slug || !data.roblox_username ||
      !user.identities?.some(identity => identity.provider === "discord" && identity.id === data.discord_user_id)) return null;
    return { slug: data.player_slug, username: data.roblox_username };
  } catch {
    return null;
  }
}

export default function PortalPage() {
  return (
    <Suspense fallback={<PortalGate role="Player" title="My NHBA"><p role="status">Loading account…</p></PortalGate>}>
      <PlayerPortal profile={readProfile()} />
    </Suspense>
  );
}
