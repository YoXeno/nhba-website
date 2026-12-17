
import "server-only";

import { createServerClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export type PortalAccess = {
  signedIn: boolean;
  discordId: string | null;
  isStaff: boolean;
  isCoach: boolean;
  school: string | null;
  isHeadCoach: boolean;
};

export async function getPortalAccess(): Promise<PortalAccess> {
  const denied: PortalAccess = {
    signedIn: false,
    discordId: null,
    isStaff: false,
    isCoach: false,
    school: null,
    isHeadCoach: false,
  };

  const supabase = await createServerClient();
  const { data: { user }, error } = await supabase.auth.getUser();

  if (error || !user) return denied;

  const admin = createAdminClient();

  const { data: identity } = await admin
    .from("player_identities")
    .select("discord_user_id")
    .eq("auth_user_id", user.id)
    .maybeSingle();

  if (!identity?.discord_user_id || !user.identities?.some(i => i.provider === "discord" && i.id === identity.discord_user_id)) {
    return { ...denied, signedIn: true };
  }

  const discordId = identity.discord_user_id;

  const [{ data: staff }, { data: coachRecords }] = await Promise.all([
    admin
      .from("league_staff")
      .select("discord_user_id")
      .eq("discord_user_id", discordId)
      .maybeSingle(),

    admin
      .from("school_staff")
      .select("school, staff_role, is_head_coach")
      .eq("discord_user_id", discordId)
      .eq("staff_role", "coach"),
  ]);

  const coach = coachRecords?.length === 1 ? coachRecords[0] : null;

  return {
    signedIn: true,
    discordId,
    isStaff: Boolean(staff),
    isCoach: Boolean(coach),
    school: coach?.school ?? null,
    isHeadCoach: Boolean(coach?.is_head_coach),
  };
}
