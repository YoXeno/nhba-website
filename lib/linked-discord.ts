import "server-only";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { getDiscordMemberRoles } from "@/lib/discord";
import { roles } from "@/lib/discord-policy";

// Use the current auth.getUser() response. A persisted link can outlive
// the Discord provider identity, even while the Supabase session stays valid.
export async function getLinkedDiscord(supabase: SupabaseClient, user: User) {
  const { data, error } = await supabase
    .from("player_identities")
    .select("discord_user_id,discord_username,roblox_user_id,roblox_username,linked_at,verified_at,discord_role_synced_at")
    .eq("auth_user_id", user.id)
    .maybeSingle();

  const id = data?.discord_user_id;
  if (error || typeof id !== "string" || !/^\d{15,22}$/.test(id) ||
      !user.identities?.some(identity => identity.provider === "discord" && identity.id === id)) {
    return { data: null, error };
  }
  return { data, error: null };
}

// A previous sync timestamp does not establish current registration eligibility.
export async function hasVerifiedPlayerRole(discordId: string) {
  if (process.env.DISCORD_VERIFIED_ROLE_ID !== roles.eligible) return false;
  const membership = await getDiscordMemberRoles(discordId);
  return membership.ok && membership.roles.includes(roles.eligible);
}
