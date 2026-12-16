import { NextRequest, NextResponse } from "next/server";
import { getPortalAccess } from "@/lib/portal-access";
import { createServerClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

async function getAuthorizedStaff() {
  const access = await getPortalAccess();

  if (!access.signedIn || !access.isStaff) {
    return { error: "Unauthorized", status: 403 as const };
  }

  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { error: "Not signed in", status: 401 as const };

  const admin = createAdminClient();

  const { data: identity } = await admin
    .from("player_identities")
    .select("discord_user_id")
    .eq("auth_user_id", user.id)
    .maybeSingle();

  if (!identity?.discord_user_id) {
    return { error: "Discord identity not found", status: 403 as const };
  }

  return { admin, discordId: identity.discord_user_id };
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

    const [schools, applications, signings, coaches] = await Promise.all([
      admin.from("schools").select("*").order("name"),
      admin.from("player_applications").select("*").order("created_at", { ascending: false }),
      admin.from("team_signings").select("*").order("signed_at", { ascending: false }),
      admin.from("school_staff").select("*").eq("staff_role", "coach").order("school"),
    ]);

    const error =
      schools.error ||
      applications.error ||
      signings.error ||
      coaches.error;

    if (error) {
      console.error("STAFF DATABASE QUERY ERROR:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const discordIds = [
      ...new Set([
        ...(applications.data ?? []).map((item) => item.discord_user_id),
        ...(coaches.data ?? []).map((item) => item.discord_user_id),
      ].filter(Boolean)),
    ];

    const { data: identities, error: identityError } = discordIds.length
      ? await admin
          .from("player_identities")
          .select("discord_user_id, discord_username, roblox_username")
          .in("discord_user_id", discordIds)
      : { data: [], error: null };

    if (identityError) {
      console.error("STAFF IDENTITY QUERY ERROR:", identityError);
      return NextResponse.json({ error: identityError.message }, { status: 500 });
    }

    return NextResponse.json({
      schools: schools.data ?? [],
      applications: applications.data ?? [],
      signings: signings.data ?? [],
      coaches: coaches.data ?? [],
      identities: identities ?? [],
    });
  } catch (error) {
    console.error("STAFF MANAGEMENT GET ERROR:", error);

    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Unknown server error",
      },
      { status: 500 },
    );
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

  const { admin, discordId } = auth;

  let body: Record<string, unknown>;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const action = body.action;

  if (action === "update_school") {
    const id = String(body.id ?? "");
    const city = String(body.city ?? "").trim();
    const state = String(body.state ?? "").trim();
    const region = String(body.region ?? "");
    const division = String(body.division ?? "");
    const discordRoleId = String(body.discord_role_id ?? "").trim() || null;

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

    if (discordRoleId && !/^\d{15,22}$/.test(discordRoleId)) {
      return NextResponse.json({ error: "Invalid Discord role ID." }, { status: 400 });
    }

    const { error } = await admin
      .from("schools")
      .update({
        city,
        state,
        region,
        division,
        discord_role_id: discordRoleId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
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
        admin
          .from("school_staff")
          .select("discord_user_id", { count: "exact", head: true })
          .eq("school", school.name)
          .eq("staff_role", "coach"),
      ]);

      if (activeSignings.error || assignedCoaches.error) {
        return NextResponse.json(
          { error: "Unable to verify whether this school can be deactivated." },
          { status: 500 },
        );
      }

      if ((activeSignings.count ?? 0) > 0 || (assignedCoaches.count ?? 0) > 0) {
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
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  }

  if (action === "assign_coach") {
    const coachDiscordId = String(body.discord_user_id ?? "");
    const school = String(body.school ?? "");
    const isHeadCoach = body.is_head_coach === true;

    if (!/^\d{15,22}$/.test(coachDiscordId) || !school) {
      return NextResponse.json({ error: "A valid Discord ID and school are required." }, { status: 400 });
    }

    const { data: schoolRecord } = await admin
      .from("schools")
      .select("name")
      .eq("name", school)
      .eq("is_active", true)
      .maybeSingle();

    if (!schoolRecord) {
      return NextResponse.json({ error: "Active school not found." }, { status: 404 });
    }

    const { data: identity } = await admin
      .from("player_identities")
      .select("discord_user_id")
      .eq("discord_user_id", coachDiscordId)
      .maybeSingle();

    if (!identity) {
      return NextResponse.json({ error: "This Discord account must connect to NHBA first." }, { status: 404 });
    }

    if (isHeadCoach) {
      const { error: clearError } = await admin
        .from("school_staff")
        .update({ is_head_coach: false })
        .eq("school", school)
        .eq("is_head_coach", true);

      if (clearError) {
        return NextResponse.json({ error: clearError.message }, { status: 400 });
      }
    }

    const { error } = await admin
      .from("school_staff")
      .upsert(
        {
          discord_user_id: coachDiscordId,
          school,
          staff_role: "coach",
          is_head_coach: isHeadCoach,
        },
        { onConflict: "discord_user_id,school" },
      );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  }

  if (action === "remove_coach") {
    const coachDiscordId = String(body.discord_user_id ?? "");
    const school = String(body.school ?? "");

    if (!/^\d{15,22}$/.test(coachDiscordId) || !school) {
      return NextResponse.json({ error: "Invalid coach assignment." }, { status: 400 });
    }

    const { error } = await admin
      .from("school_staff")
      .delete()
      .eq("discord_user_id", coachDiscordId)
      .eq("school", school)
      .eq("staff_role", "coach");

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  }

  if (action === "approve_application") {
    const applicationId = String(body.application_id ?? "");

    const { data: application } = await admin
      .from("player_applications")
      .select("id, auth_user_id, discord_user_id, school, status")
      .eq("id", applicationId)
      .maybeSingle();

    if (!application || application.status !== "pending") {
      return NextResponse.json({ error: "Pending application not found." }, { status: 404 });
    }

    let playerDiscordId = application.discord_user_id;

    if (!playerDiscordId && application.auth_user_id) {
      const { data: identity } = await admin
        .from("player_identities")
        .select("discord_user_id")
        .eq("auth_user_id", application.auth_user_id)
        .maybeSingle();

      playerDiscordId = identity?.discord_user_id ?? null;
    }

    if (!playerDiscordId) {
      return NextResponse.json({ error: "Player Discord identity not found." }, { status: 400 });
    }

    const { error } = await admin.rpc("sign_verified_player", {
      p_actor_discord_id: discordId,
      p_player_discord_id: playerDiscordId,
      p_school: application.school,
    });

    if (error) {
      const messages: Record<string, string> = {
        coach_not_authorized: "Staff authorization failed.",
        player_not_verified: "The player has not completed verification.",
        pending_application_not_found: "The pending application could not be found.",
        player_already_signed: "This player already has an active signing.",
        invalid_school: "This school is not active.",
      };

      const message = Object.entries(messages).find(([key]) =>
        error.message.includes(key),
      )?.[1];

      return NextResponse.json(
        { error: message ?? error.message },
        { status: 400 },
      );
    }

    return NextResponse.json({ success: true });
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
        { error: error?.message ?? "Pending application not found." },
        { status: 400 },
      );
    }

    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}