import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDiscordAccess, rpcAccess, type PortalAccess } from "@/lib/portal-access";
import { grantSchoolRole } from "./roles";

type Admin = ReturnType<typeof createAdminClient>;
export class RosterError extends Error {}
export const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export async function requireHead(actor: string, school: string) {
  const access = await getDiscordAccess(actor);
  if (!access.isHeadCoach || access.school !== school) {
    throw new RosterError("Confirm the Head Coach role and one mapped school role.");
  }
  return access;
}

async function teamRoster(admin: Admin, school: string) {
  const [players, coach] = await Promise.all([
    admin.from("team_signings").select("id,release_granted_at,player_identities!inner(roblox_username,verified_at),school_role_jobs(completed_at)")
      .eq("school", school).eq("status", "active").order("signed_at"),
    admin.from("head_coach_history").select("discord_user_id").eq("school", school)
      .is("ended_at", null).maybeSingle(),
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

// Mirror recruit() for display. The database checks the controls again on each write.
async function rosterControls(admin: Admin, school: string) {
  const unknown = { recruitmentOpen: null, releaseOpen: null };
  const { data: team, error: teamError } = await admin.from("schools")
    .select("id,division").eq("name", school).eq("is_active", true).single();
  if (teamError || !team?.id || !team.division) return unknown;

  const [{data,error},recruitment,release]=await Promise.all([admin.from("league_controls").select("operation,scope,enabled")
    .in("scope", ["league", team.division, "school:" + team.id]),admin.rpc("roster_window",{p_school:team.id,p_operation:"recruitment"}),admin.rpc("roster_window",{p_school:team.id,p_operation:"release"})]);
  if (error || !data) return unknown;

  const isOpen = (operation: "recruitment" | "release") => {
    const controls = data.filter(row => row.operation === operation);
    if (!controls.some(row => row.scope === "league")) return null;
    return controls.every(row => row.enabled === true);
  };
  return { recruitmentOpen: recruitment.error ? null : isOpen("recruitment") && recruitment.data===true,
    releaseOpen:release.error ? null : isOpen("release") && release.data===true };
}

export async function getCoachRoster(access: PortalAccess) {
  const admin = createAdminClient();
  const school = access.school;
  if (!access.isHeadCoach || !school) throw new RosterError("Head coach required.");
  const [roster, controls, { data, error }] = await Promise.all([
    teamRoster(admin, school),
    rosterControls(admin, school),
    admin.from("player_applications")
      .select("id,roblox_username,position,grade,signing_offers(status,expires_at)")
      .eq("status","pending").eq("school",school).order("created_at"),
  ]);
  if (error) throw new Error("Applications unavailable.");
  return { ...roster, ...controls, issues: [] as string[], canManage: true, applications: data.map(row => ({
    id: String(row.id), name: String(row.roblox_username), grade: String(row.grade), position: String(row.position),
    pendingOffer: row.signing_offers.some(offer => offer.status === "pending" && Date.parse(offer.expires_at)>Date.now()),
  })) };
}

export async function syncSigning(admin: Admin, id: string, school: string) {
  const { data, error } = await admin.from("team_signings").select("player_identities!inner(discord_user_id)")
    .eq("id",id).eq("school",school).eq("status","active").single();
  const { data: job } = await admin.from("school_role_jobs").select("attempts,previous_school").eq("signing",id)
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
    let previous: {name:string;roleId:string}|undefined;
    if (job.previous_school) {
      const old=await admin.from("schools").select("discord_role_id").eq("name",job.previous_school).single();
      if(old.error || !old.data?.discord_role_id) throw new RosterError("Previous school role mapping unavailable.");
      previous={name:job.previous_school,roleId:old.data.discord_role_id};
    }
    await grantSchoolRole([data.player_identities].flat()[0].discord_user_id, school, team?.discord_role_id,previous);
    const saved = await admin.from("school_role_jobs").update({ completed_at: new Date().toISOString() }).eq("signing",id);
    return !saved.error;
  } catch { return false; }
}

export async function coachAction(access: PortalAccess, action: "offer"|"release"|"revoke"|"revoke_offer"|"retry", id: string) {
  const admin = createAdminClient();
  const { school, discordId: actor } = access;
  if (!access.isHeadCoach || !school || !actor) throw new RosterError("Head coach required.");
  if (action === "retry") return await syncSigning(admin,id,school) ? "Role confirmed." : "Retry pending. Check role settings.";
  const { error } = await admin.rpc("recruit", { p_access: rpcAccess(access), p_actor: actor, p_action: action, p_id: id });
  if (error) throw new RosterError(error.code === "23505" ? "This player already has a pending offer from your school." : rosterMessage(error.message));
  return { offer: "Offer sent to the player portal for 48 hours.", revoke: "Offer revoked.", revoke_offer: "Offer revoked.", release: "Release permission granted." }[action];
}

// Returns the actual invitation ID so the Discord DM links to the same offer.
export async function directCoachOffer(access: PortalAccess, playerId: string): Promise<string> {
  const {school,discordId:actor}=access;
  if(!access.isHeadCoach||!school||!actor||!uuid.test(playerId)) throw new RosterError("Verified player and assigned Head Coach required.");
  const {data,error}=await createAdminClient().rpc("recruit",{p_access:rpcAccess(access),p_actor:actor,p_action:"direct_offer",p_id:playerId});
  if(error) throw new RosterError(error.code==="23505"?"This player already has a pending offer from your school.":rosterMessage(error.message));
  if(typeof data!=="string"||!uuid.test(data)) throw new RosterError("Offer not confirmed. Check the portal before retrying.");
  return data;
}

export function rosterMessage(reason: string) {
  const messages = new Map([
    ["operation_closed","This action is closed by league controls."],
    ["registration_closed","Applications are closed."],
    ["already_signed","Player already signed or outside the regular-season transfer window."],
    ["transfer_closed","Transfers are closed for this competition run."],
    ["transfer_limit","Player has used their season transfer. Leadership exception required."],
    ["eligibility_restricted","Player eligibility is under authorized review."],
    ["roster_full","This school already has 15 players."],
    ["unmapped","Ask staff to check this school's Discord role."],
  ]);
  return messages.get(reason) ?? "Unavailable or already processed. Refresh and check your permissions.";
}
