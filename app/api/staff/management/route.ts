import { NextRequest, NextResponse } from "next/server";
import { directoryUnavailable, getCoachDirectory, getPortalAccess, rpcAccess } from "@/lib/portal-access";
import { rosterMessage, RosterError } from "@/lib/roster/service";
import { syncSchools } from "@/lib/roster/roles";
import { createAdminClient } from "@/lib/supabase/admin";

async function getAuthorizedStaff() {
  const access = await getPortalAccess();

  if (!access.signedIn || !access.isStaff) {
    return { error: "Unauthorized", status: 403 as const };
  }

  if (!access.discordId) return { error: "Missing linked identity", status: 403 as const };
  return { admin: createAdminClient(), access, discordId: access.discordId };
}

export async function GET() {
  try {
    const auth = await getAuthorizedStaff();

    if ("error" in auth) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status },
      );
    }

    const { admin } = auth;

    const [schools, applications, signings, directory, controls] = await Promise.all([
      admin.from("schools").select("*").order("name"),
      admin.from("player_applications").select("id,roblox_username,discord_user_id,school,grade,position,jersey_number,introduction,status,created_at").order("created_at", { ascending: false }),
      admin.from("team_signings").select("id,school,status,signed_at,player_identities(roblox_username)").order("signed_at", { ascending: false }),
      getCoachDirectory(admin).catch(() => ({ coaches: [], issues: [directoryUnavailable] })),
      admin.from("league_controls").select("operation,scope,enabled"),
    ]);

    const candidates = await admin.from("coach_applications").select("applicant,school,head")
      .eq("status", "pending").eq("head", true);
    const error =
      schools.error ||
      applications.error ||
      signings.error ||
      controls.error || (candidates.error?.code !== "PGRST205" && candidates.error);
    if (candidates.error?.code === "PGRST205") directory.issues.push("Coach applications require the recruitment migration.");

    if (error) {
      return NextResponse.json({ error: "Staff data unavailable." }, { status: 503 });
    }

    const discordIds = [
      ...new Set([
        ...(applications.data ?? []).map((item) => item.discord_user_id),
        ...(candidates.data ?? []).map(item => item.applicant),
        ...directory.coaches.map((item) => item.discord_user_id),
      ].filter(Boolean)),
    ];

    const { data: identities, error: identityError } = discordIds.length
      ? await admin
          .from("player_identities")
          .select("discord_user_id, discord_username, roblox_username")
          .in("discord_user_id", discordIds)
      : { data: [], error: null };

    if (identityError) {
      return NextResponse.json({ error: "Identity data unavailable." }, { status: 503 });
    }

    return NextResponse.json({
      candidates: candidates.data ?? [],
      controls: controls.data ?? [],
      schools: schools.data ?? [],
      applications: applications.data ?? [],
      signings: (signings.data ?? []).map(({ player_identities, ...signing }) => ({
        ...signing, username: [player_identities].flat()[0]?.roblox_username ?? null,
      })),
      coaches: directory.coaches,
      coachIssues: directory.issues,
      isLeadership: auth.access.isLeadership,
      identities: identities ?? [],
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Staff service unavailable." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await getAuthorizedStaff();

  if ("error" in auth) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status },
    );
  }

  if (request.headers.get("origin") !== new URL(request.url).origin ||
      request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return NextResponse.json({ error: "Invalid origin or request type." }, { status: 403 });
  }
  const { admin, discordId, access } = auth;

  let body: Record<string, unknown>;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const action = body?.action;
  if (typeof action !== "string") return NextResponse.json({ error: "Invalid action." }, { status: 400 });
  if (["syncschools", "control", "set_school_active"].includes(action) && !access.isLeadership) {
    return NextResponse.json({ error: "Leadership required." }, { status: 403 });
  }
  if (action === "syncschools") {
    try { return NextResponse.json({ message: await syncSchools(admin, access) }); }
    catch { return NextResponse.json({ error: "Check bot permissions, role names and guild settings." }, { status: 409 }); }
  }
  if (action === "control" && ["registration","recruitment","release"].includes(String(body.operation)) && typeof body.enabled === "boolean") {
    const { error } = await admin.rpc("set_league_control", {
      p_access: rpcAccess(access), p_actor: discordId, p_operation: body.operation, p_scope: body.scope ?? "league", p_enabled: body.enabled,
    });
    return error ? NextResponse.json({ error: "Unable to change registration." }, { status: 403 })
      : NextResponse.json({ success: true });
  }

  if (action === "update_school") {
    const id = String(body.id ?? "");
    const city = String(body.city ?? "").trim();
    const state = String(body.state ?? "").trim();
    const region = String(body.region ?? "");
    const division = String(body.division ?? "");

    if (!id || !city || !state) {
      return NextResponse.json({ error: "Complete all school fields." }, { status: 400 });
    }

    if ("name" in body) {
      return NextResponse.json(
        { error: "Official school names are locked to protect applications, signings, and coach assignments." },
        { status: 400 },
      );
    }

    if (!["South", "West", "Midwest", "Northeast"].includes(region)) {
      return NextResponse.json({ error: "Invalid region." }, { status: 400 });
    }

    if (!["I", "II"].includes(division)) {
      return NextResponse.json({ error: "Invalid division." }, { status: 400 });
    }


    const { error } = await admin
      .from("schools")
      .update({
        city,
        state,
        region,
        division,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);

    if (error) {
      return NextResponse.json({ error: "School or coach update failed." }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  }

  if (action === "set_school_active") {
    const id = String(body.id ?? "");
    const isActive = body.is_active;

    if (!id || typeof isActive !== "boolean") {
      return NextResponse.json({ error: "Invalid school update." }, { status: 400 });
    }

    if (!isActive) {
      const { data: school } = await admin
        .from("schools")
        .select("name")
        .eq("id", id)
        .maybeSingle();

      if (!school) {
        return NextResponse.json({ error: "School not found." }, { status: 404 });
      }

      const [activeSignings, assignedCoaches] = await Promise.all([
        admin
          .from("team_signings")
          .select("id", { count: "exact", head: true })
          .eq("school", school.name)
          .eq("status", "active"),
        getCoachDirectory(admin).catch(() => null),
      ]);

      if (activeSignings.error || !assignedCoaches || assignedCoaches.issues.length) {
        return NextResponse.json(
          { error: "Unable to verify whether this school can be deactivated." },
          { status: 500 },
        );
      }

      if ((activeSignings.count ?? 0) > 0 || assignedCoaches.coaches.some(coach => coach.school === school.name)) {
        return NextResponse.json(
          { error: "Release active players and remove coach assignments before deactivating this school." },
          { status: 409 },
        );
      }
    }

    const { error } = await admin
      .from("schools")
      .update({
        is_active: isActive,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);

    if (error) {
      return NextResponse.json({ error: "School or coach update failed." }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  }

  if (action === "decline_coach") {
    const id = String(body.discord_user_id ?? "");
    const school = String(body.school ?? "");
    if (!/^\d{15,22}$/.test(id) || !school) return NextResponse.json({ error: "Check the coach and school." }, { status: 400 });
    try {
      const { error } = await admin.rpc("coaching", {
        p_access: rpcAccess(access), p_actor: discordId, p_action: action, p_coach: id, p_school: school, p_head: true,
      });
      if (error) throw new RosterError(rosterMessage(error.message));
      return NextResponse.json({ success: true });
    } catch (e) {
      return NextResponse.json({ error: e instanceof RosterError ? e.message : "Cannot confirm coach." }, { status: 409 });
    }
  }

  if (action === "reject_application") {
    const applicationId = String(body.application_id ?? "");

    const { data, error } = await admin
      .from("player_applications")
      .update({ status: "rejected" })
      .eq("id", applicationId)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();

    if (error || !data) {
      return NextResponse.json(
        { error: "Pending application could not be rejected." },
        { status: 400 },
      );
    }

    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
