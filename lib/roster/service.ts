import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDiscordMemberRoles } from "@/lib/discord";
import { grantSchoolRole } from "./roles";

type Admin = ReturnType<typeof createAdminClient>;
export class RosterError extends Error {}
export const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export async function requireHead(admin: Admin, actor: string, school: string, assignment = true) {
  const [settings, team, coach, member] = await Promise.all([
    admin.from("nhba_discord_settings").select("guild_id,head_coach_role_id").eq("id", true).single(),
    admin.from("schools").select("discord_role_id").eq("name", school).eq("is_active", true).single(),
    admin.from("school_staff").select("school,is_head_coach").eq("discord_user_id", actor).eq("staff_role","coach").maybeSingle(),
    getDiscordMemberRoles(actor),
  ]);
  if (!settings.data?.guild_id || settings.data.guild_id !== process.env.DISCORD_GUILD_ID ||
      !settings.data.head_coach_role_id || !team.data?.discord_role_id ||
      !member.ok || !member.roles.includes(settings.data.head_coach_role_id) ||
      !member.roles.includes(team.data.discord_role_id) ||
      (assignment && (!coach.data?.is_head_coach || coach.data.school !== school))) {
    throw new RosterError("Confirm the current Head Coach role, school role and official assignment.");
  }
}

async function teamRoster(admin: Admin, school: string) {
  const [players, coach] = await Promise.all([
    admin.from("team_signings").select("id,release_granted_at,player_identities!inner(roblox_username,verified_at),school_role_jobs(completed_at)")
      .eq("school", school).eq("status", "active").order("signed_at"),
    admin.from("school_staff").select("discord_user_id").eq("school", school)
      .eq("staff_role","coach").eq("is_head_coach", true).maybeSingle(),
  ]);
  if (players.error || coach.error) throw new Error("Roster unavailable.");
  let headCoach: string | null = null;
  if (coach.data) {
    const { data, error } = await admin.from("player_identities").select("roblox_username")
      .eq("discord_user_id", coach.data.discord_user_id).not("verified_at","is",null).maybeSingle();
    if (error) throw new Error("Coach unavailable.");
    headCoach = data?.roblox_username ?? null;
  }
  return { headCoach, players: players.data.flatMap(row => {
    const identity = [row.player_identities].flat()[0];
    const job = [row.school_role_jobs].flat()[0];
    return identity?.verified_at && identity.roblox_username ? [{
      id: String(row.id), name: String(identity.roblox_username),
      releaseGranted: Boolean(row.release_granted_at), syncPending: Boolean(job && !job.completed_at),
    }] : [];
  }) };
}

export async function getPublicRoster(slug: string) {
  const admin = createAdminClient();
  const { data: school, error } = await admin.from("schools").select("name,slug").eq("slug", slug).eq("is_active",true).maybeSingle();
  if (error) throw new Error("Directory unavailable.");
  if (!school) return null;
  const { players, headCoach } = await teamRoster(admin, school.name);
  return { headCoach, players: players.map(({ name }) => ({
    slug: name.toLowerCase(), displayName: name, school, position: null, jerseyNumber: null,
  })) };
}

export async function getCoachRoster(actor: string, school: string) {
  const admin = createAdminClient();
  const issues: string[] = [];
  let canManage = true;
  try { await requireHead(admin, actor, school); } catch {
    canManage = false;
    issues.push("Read only. Signing and release require the assigned head coach with both Discord roles.");
  }
  const roster = await teamRoster(admin, school);
  const { data, error } = await admin.from("player_applications")
    .select("id,roblox_username,position,grade,signing_offers(status,expires_at)")
    .eq("status","pending").eq("school",school).order("created_at");
  if (error) throw new Error("Applications unavailable.");
  return { ...roster, issues, canManage, applications: data.map(row => ({
    id: String(row.id), name: String(row.roblox_username), grade: String(row.grade), position: String(row.position),
    pendingOffer: row.signing_offers.some(offer => offer.status === "pending" && Date.parse(offer.expires_at)>Date.now()),
  })) };
}

export async function syncSigning(admin: Admin, id: string, school: string) {
  const { data, error } = await admin.from("team_signings").select("player_identities!inner(discord_user_id)")
    .eq("id",id).eq("school",school).eq("status","active").single();
  const { data: job } = await admin.from("school_role_jobs").select("attempts").eq("signing",id)
    .is("completed_at",null).maybeSingle();
  if (error || !data || !job) throw new RosterError("No pending sync for that signing.");
  const { data: team } = await admin.from("schools").select("discord_role_id").eq("name",school).eq("is_active",true).single();
  const attempts = job.attempts + 1;
  const claim = await admin.from("school_role_jobs").update({ attempts,
    next_attempt: new Date(Date.now() + Math.min(3600, 30 * 2 ** Math.min(7, attempts)) * 1000).toISOString(),
  }).eq("signing",id).eq("attempts",job.attempts).is("completed_at",null).lte("next_attempt", new Date().toISOString())
    .select("signing").maybeSingle();
  if (!claim.data) return false;
  try {
    await grantSchoolRole([data.player_identities].flat()[0].discord_user_id, school, team?.discord_role_id);
    const saved = await admin.from("school_role_jobs").update({ completed_at: new Date().toISOString() }).eq("signing",id);
    return !saved.error;
  } catch { return false; }
}

export async function coachAction(actor: string, school: string, action: "offer"|"release"|"revoke"|"retry", id: string) {
  const admin = createAdminClient();
  await requireHead(admin, actor, school);
  if (action === "retry") return await syncSigning(admin,id,school) ? "Role confirmed." : "Retry pending. Check role settings.";
  const { error } = await admin.rpc("recruit", { p_actor: actor, p_action: action, p_id: id });
  if (error) throw new RosterError(rosterMessage(error.message));
  return { offer: "Offer sent to the player portal for 48 hours.", revoke: "Offer revoked.", release: "Release permission granted." }[action];
}

export function rosterMessage(reason: string) {
  const messages = new Map([
    ["operation_closed","This action is closed by league controls."],
    ["registration_closed","Applications are closed."],
    ["already_signed","Player already signed. A transfer requires separate approval."],
    ["roster_full","This school already has 15 players."],
    ["assistant_limit","Two assistants are already assigned."],
    ["unmapped","Ask staff to check this school's Discord role."],
  ]);
  return messages.get(reason) ?? "Unavailable or already processed. Refresh and check your permissions.";
}
