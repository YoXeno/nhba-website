import { roles } from "@/lib/discord-policy";
import { getPortalAccess, rpcAccess } from "@/lib/portal-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireHead, rosterMessage, syncSigning, uuid } from "@/lib/roster/service";

function respond(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET() {
  try {
    const access = await getPortalAccess();
    if (!access.discordId) return respond({ error: "Sign in with Discord." }, 401);
    const admin = createAdminClient();
    const { data: identity } = await admin.from("player_identities")
      .select("auth_user_id,roblox_username,verified_at,discord_role_synced_at")
      .eq("discord_user_id",access.discordId).single();
    if (!identity) throw new Error();
    const player = identity.auth_user_id;
    const [applications, offers, signing, coaching, registration] = await Promise.all([
      admin.from("player_applications").select("school,status").eq("auth_user_id",player),
      admin.from("signing_offers").select("id,school,expires_at").eq("player",player)
        .eq("status","pending").gt("expires_at",new Date().toISOString()).order("expires_at"),
      admin.from("team_signings").select("school,school_role_jobs(completed_at)").eq("player_auth_user_id",player).eq("status","active").maybeSingle(),
      admin.from("coach_applications").select("school,status,head").eq("applicant",access.discordId).eq("head",true),
      admin.from("league_controls").select("enabled").eq("operation","registration").eq("scope","league").single(),
    ]);
    if (applications.error) throw new Error();
    const job = signing.data && [signing.data.school_role_jobs].flat()[0];
    const registrationOpen = registration.error ? null : registration.data?.enabled ?? null;
    const ready = Boolean(identity.verified_at && identity.discord_role_synced_at &&
      process.env.DISCORD_VERIFIED_ROLE_ID === roles.eligible && access.roleIds.includes(roles.eligible));
    return respond({ username: identity.roblox_username, ready, registrationOpen,
      offersAvailable: !signing.error && !offers.error, coachingAvailable: !coaching.error,
      school: signing.data?.school ?? null, pending: Boolean(job && !job.completed_at),
      applications: applications.data, offers: offers.error || signing.error ? [] : offers.data,
      coaching: coaching.data ?? [],
      isCoach: access.isCoach, isStaff: access.isStaff });
  } catch { return respond({ error: "Account unavailable. Try again." },503); }
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin ||
      request.headers.get("content-type")?.split(";")[0] !== "application/json") return respond({ error: "Invalid request." },403);
  try {
    const access = await getPortalAccess();
    const actor = access.discordId;
    if (!actor) return respond({ error: "Sign in required." },401);
    const admin = createAdminClient();
    const body = await request.json().catch(() => null);
    const { action, school, head, id } = body ?? {};
    if (["apply", "accept", "retry"].includes(action) &&
        (process.env.DISCORD_VERIFIED_ROLE_ID !== roles.eligible || !access.roleIds.includes(roles.eligible))) {
      return respond({ error: "Confirm your NHBA server role before continuing." },409);
    }
    if (action === "apply" && head === true && typeof school === "string" && school.length <= 120) {
      const { error } = await admin.rpc("coaching", { p_access: rpcAccess(access), p_actor: actor, p_action: "apply", p_school: school, p_coach: actor, p_head: head });
      if (error) return respond({ error: error.code === "23505" ? "You already applied to this school." : rosterMessage(error.message) },409);
      return respond({ message: "Coaching application submitted." });
    }
    if (action === "retry") {
      const { data: identity } = await admin.from("player_identities").select("auth_user_id").eq("discord_user_id",actor).single();
      if (!identity) return respond({ error: "Identity unavailable." },403);
      const { data: signing } = await admin.from("team_signings").select("id,school").eq("player_auth_user_id",identity.auth_user_id).eq("status","active").single();
      if (!signing) return respond({ error: "No active school." },409);
      return respond({ message: await syncSigning(admin,signing.id,signing.school) ? "Role confirmed." : "Sync pending. Try again later." });
    }
    if ((action !== "accept" && action !== "decline") || typeof id !== "string" || !uuid.test(id)) {
      return respond({ error: "Invalid request." },400);
    }
    const { data: identity } = await admin.from("player_identities").select("auth_user_id").eq("discord_user_id",actor).single();
    if (!identity) return respond({ error: "Identity unavailable." },403);
    const { data: offer } = await admin.from("signing_offers").select("school,issuer")
      .eq("id",id).eq("player",identity.auth_user_id).eq("status","pending").single();
    if (!offer) return respond({ error: "Offer unavailable." },409);
    let issuer = null;
    if (action === "accept") {
      try { issuer = await requireHead(offer.issuer,offer.school); }
      catch { return respond({ error: "School authorization unavailable. Contact staff." },409); }
    }
    const { data: signing, error } = await admin.rpc("recruit", { p_access: rpcAccess(issuer ?? access), p_actor: actor, p_action: action, p_id: id });
    if (error) return respond({ error: rosterMessage(error.message) },409);
    if (action === "decline") return respond({ message: "Offer declined." });
    const synced = await syncSigning(admin,signing,offer.school).catch(() => false);
    return respond({ message: synced ? "Signed. Your Discord school role is active." : "Signed. Discord role sync is pending." });
  } catch { return respond({ error: "Could not confirm. Refresh your portal before retrying." },503); }
}
