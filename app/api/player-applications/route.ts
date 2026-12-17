
import { getDiscordMemberRoles } from "@/lib/discord";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createServerClient } from "@/lib/supabase/server";

const allowedGrades = new Set(["9th", "10th", "11th", "12th"]);

const allowedPositions = new Set([
  "Point Guard",
  "Shooting Guard",
  "Small Forward",
  "Power Forward",
  "Center",
]);

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredText(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;

  const trimmed = value.trim();

  return trimmed.length > 0 && trimmed.length <= maxLength
    ? trimmed
    : null;
}

function optionalText(
  value: unknown,
  maxLength: number,
): string | null | undefined {
  if (typeof value !== "string") return undefined;

  const trimmed = value.trim();

  if (trimmed.length > maxLength) return undefined;

  return trimmed || null;
}

function invalidApplication() {
  return NextResponse.json(
    { error: "Some application details are invalid. Please review the form." },
    { status: 400 },
  );
}

export async function POST(request: Request) {
  const contentLength = Number(
    request.headers.get("content-length") ?? 0,
  );

  if (contentLength > 16_384) {
    return NextResponse.json(
      { error: "The application is too large." },
      { status: 413 },
    );
  }

  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return NextResponse.json(
      { error: "A JSON application is required." },
      { status: 415 },
    );
  }

  let payload: unknown;

  try {
    payload = await request.json();
  } catch {
    return invalidApplication();
  }

  if (!isRecord(payload)) return invalidApplication();

  if (Object.keys(payload).some(key => !["school", "practicalUsername", "grade", "position", "jerseyNumber", "introduction", "shareConsent"].includes(key))) return invalidApplication();
  const practicalUsername = optionalText(payload.practicalUsername, 64);
  const school = requiredText(payload.school, 120);
  const grade = requiredText(payload.grade, 4);
  const position = requiredText(payload.position, 32);
  const introduction = optionalText(payload.introduction, 500);

  const jerseyInput = payload.jerseyNumber;

  const jerseyNumber =
    jerseyInput === "" || jerseyInput === null
      ? null
      : typeof jerseyInput === "string" && /^\d{1,2}$/.test(jerseyInput)
        ? Number(jerseyInput)
        : Number.NaN;

  if (
    practicalUsername === undefined ||
    !school ||
    !grade ||
    !allowedGrades.has(grade) ||
    !position ||
    !allowedPositions.has(position) ||
    introduction === undefined ||
    (!Number.isInteger(jerseyNumber) && jerseyNumber !== null) ||
    (typeof jerseyNumber === "number" &&
      (jerseyNumber < 0 || jerseyNumber > 99)) ||
    payload.shareConsent !== true
  ) {
    return invalidApplication();
  }

  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const supabase = await createServerClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: "Connect Discord before submitting an application." },
      { status: 401 },
    );
  }

  try {
    const admin = createAdminClient();

    // Validate against the official active NHBA school directory.
    const { data: selectedSchool, error: schoolError } = await admin
      .from("schools")
      .select("name")
      .eq("name", school)
      .eq("is_active", true)
      .maybeSingle();

    if (schoolError) {
      return NextResponse.json(
        { error: "The NHBA school directory is temporarily unavailable." },
        { status: 503 },
      );
    }

    if (!selectedSchool) {
      return invalidApplication();
    }

    // Verify the player's linked Discord and Roblox accounts.
    const { data: identity, error: identityError } = await admin
      .from("player_identities")
      .select(
        "discord_user_id,roblox_user_id,roblox_username,verified_at,discord_role_synced_at",
      )
      .eq("auth_user_id", user.id)
      .maybeSingle();

    if (
      identityError ||
      !identity?.discord_user_id ||
      !identity.roblox_user_id ||
      !identity.roblox_username ||
      !identity.verified_at ||
      !identity.discord_role_synced_at
    ) {
      return NextResponse.json(
        {
          error:
            "Link Roblox and Discord and finish server verification before applying.",
        },
        { status: 409 },
      );
    }

    const membership = await getDiscordMemberRoles(identity.discord_user_id);
    if (!membership.ok || !membership.roles.includes(process.env.DISCORD_VERIFIED_ROLE_ID ?? "")) {
      return NextResponse.json({ error: "Join the NHBA Discord and retry server verification." }, { status: 409 });
    }

    // Create the pending application.
    const { error: insertError } = await admin
      .from("player_applications")
      .insert({
        auth_user_id: user.id,
        roblox_user_id: identity.roblox_user_id,
        discord_user_id: identity.discord_user_id,
        roblox_username: identity.roblox_username,
        practical_username: practicalUsername,
        school: selectedSchool.name,
        grade,
        position,
        jersey_number: jerseyNumber,
        introduction: introduction ?? "",
        consent_at: new Date().toISOString(),
        status: "pending",
      });

    if (insertError) {
      if (insertError.code === "P0429") return NextResponse.json({ error: "Please wait a minute before applying again." }, { status: 429 });
      if (insertError.message === "registration_closed") return NextResponse.json({ error: "Registration is closed." }, { status: 409 });
      if (insertError.code === "23505") {
        return NextResponse.json(
          {
            error:
              "You already have a pending application for this school.",
          },
          { status: 409 },
        );
      }

      return NextResponse.json(
        {
          error:
            "We couldn't save your application. Please try again later.",
        },
        { status: 502 },
      );
    }
  } catch {
    return NextResponse.json(
      {
        error:
          "Player registration is temporarily unavailable. Please try again later.",
      },
      { status: 503 },
    );
  }

  return NextResponse.json({ ok: true }, { status: 201 });
}
