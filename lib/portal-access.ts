import "server-only";
import { createServerClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDiscordMemberRoles, listDiscordHeads } from "@/lib/discord";
import { guildId, permissions, resolveHeads, roles } from "@/lib/discord-policy";

type Admin = ReturnType<typeof createAdminClient>;
export type PortalAccess = {
  signedIn: boolean;
  authId: string | null;
  discordId: string | null;
  isStaff: boolean;
  isLeadership: boolean;
  isAthleticDirector: boolean;
  isCoach: boolean;
  isHeadCoach: boolean;
  school: string | null;
  schoolRoleId: string | null;
  coachIssue: string | null;
  roleIds: string[];
};

const denied: PortalAccess = {
  signedIn: false, authId: null, discordId: null, roleIds: [], ...permissions([]),
  isCoach: false, isHeadCoach: false, school: null, schoolRoleId: null, coachIssue: null,
};

export const directoryUnavailable = "Cannot verify current head coaches. Check school mappings and Discord member access.";

export async function getCoachDirectory(admin: Admin, requester?: { id: string; roles: string[] }) {
  const observed = new Date().toISOString();
  const [schools, settings] = await Promise.all([
    admin.from("schools").select("name,is_active,discord_role_id"),
    admin.from("nhba_discord_settings").select("guild_id,head_coach_role_id").eq("id", true).single(),
  ]);
  if (schools.error || schools.data?.length !== 32 || settings.error ||
      settings.data?.guild_id !== guildId || settings.data.head_coach_role_id !== roles.coaching.head) {
    throw new Error(directoryUnavailable);
  }
  const heads = await listDiscordHeads();
  const directory = resolveHeads(schools.data, heads);
  if (requester) {
    const listed = heads.find(head => head.id === requester.id);
    const mapped = (ids: string[]) => ids.filter(id => directory.mappings.has(id)).sort().join(",");
    if (!listed || mapped(requester.roles) !== mapped(listed.roles)) throw new Error(directoryUnavailable);
  }
  const coaches = [...directory.assignments].map(([discord_user_id, { school }]) =>
    ({ discord_user_id, school, is_head_coach: true }));
  // The history projection is never a source of privilege.
  const { error } = await admin.rpc("observe_head_coaches", { p_observed: observed, p_coaches: coaches });
  if (error) throw new Error(directoryUnavailable);
  return { ...directory, coaches };
}

async function currentAccess(admin: Admin, authId: string, discordId: string): Promise<PortalAccess> {
  const account = { ...denied, signedIn: true, authId, discordId };
  const member = await getDiscordMemberRoles(discordId);
  if (!member.ok) return { ...account, coachIssue: "Current Discord membership could not be verified." };
  const access = { ...account, ...permissions(member.roles), roleIds: member.roles };
  if (!member.roles.includes(roles.coaching.head)) {
    return access.isAthleticDirector
      ? { ...access, coachIssue: "Athletic Director is a coaching role. Portal access requires Head Coach and one mapped school." }
      : access;
  }
  try {
    const { assignments, conflicts } = await getCoachDirectory(admin, { id: discordId, roles: member.roles });
    const assignment = assignments.get(discordId);
    if (!assignment) {
      return { ...access, coachIssue: conflicts.get(discordId) ?? "School roles changed. Check Discord and retry." };
    }
    return { ...access, isCoach: true, isHeadCoach: true, school: assignment.school, schoolRoleId: assignment.role };
  } catch {
    return { ...access, coachIssue: directoryUnavailable };
  }
}

// Signed Discord interactions and existing offer issuers must also have a linked account.
export async function getDiscordAccess(discordId: string): Promise<PortalAccess> {
  const admin = createAdminClient();
  const { data, error } = await admin.from("player_identities").select("auth_user_id")
    .eq("discord_user_id", discordId).maybeSingle();
  if (error || !data?.auth_user_id) return denied;
  return currentAccess(admin, data.auth_user_id, discordId);
}

export async function getPortalAccess(): Promise<PortalAccess> {
  const supabase = await createServerClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return denied;
  const admin = createAdminClient();
  const { data: identity, error: linkError } = await admin.from("player_identities")
    .select("discord_user_id").eq("auth_user_id", user.id).maybeSingle();
  if (linkError || !identity?.discord_user_id ||
      !user.identities?.some(i => i.provider === "discord" && i.id === identity.discord_user_id)) {
    return { ...denied, signedIn: true };
  }
  return currentAccess(admin, user.id, identity.discord_user_id);
}

// Only pass the result of the current server-side lookup to service-only RPCs.
export function rpcAccess(access: PortalAccess) {
  return { actor: access.discordId, roles: access.roleIds, schoolRoleId: access.schoolRoleId };
}
