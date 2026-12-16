import { createPublicKey, verify } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";


const ephemeral = 1 << 6;
type Option = { name?: string; value?: string; focused?: boolean };
type Interaction = {
  id?: string;
  token?: string;
  application_id?: string;
  type?: number;
  guild_id?: string;
  user?: { id?: string };
  member?: { user?: { id?: string } };
  data?: { name?: string; options?: Option[] };
};

function signatureIsValid(rawBody: string, signature: string | null, timestamp: string | null) {
  const publicKey = process.env.DISCORD_PUBLIC_KEY;
  if (!publicKey || !signature || !timestamp || !/^\d+$/.test(timestamp)) return false;
  const seconds = Number(timestamp);
  if (!Number.isFinite(seconds) || Math.abs(Date.now() - seconds * 1000) > 5 * 60 * 1000) return false;

  try {
    const rawKey = Buffer.from(publicKey, "hex");
    const rawSignature = Buffer.from(signature, "hex");
    if (rawKey.length !== 32 || rawSignature.length !== 64) return false;
    const prefix = Buffer.from("302a300506032b6570032100", "hex");
    const key = createPublicKey({ key: Buffer.concat([prefix, rawKey]), format: "der", type: "spki" });
    return verify(null, Buffer.from(`${timestamp}${rawBody}`), key, rawSignature);
  } catch {
    return false;
  }
}


async function getActiveSchools(search = ""): Promise<string[]> {
  try {
    const admin = createAdminClient();
    let query = admin
      .from("schools")
      .select("name")
      .eq("is_active", true)
      .order("name")
      .limit(100);

    if (search) query = query.ilike("name", `%${search}%`);

    const { data, error } = await query;
    if (error) {
      console.error("DISCORD SCHOOL LOOKUP ERROR:", error);
      return [];
    }

    return (data ?? []).map((school) => school.name);
  } catch (error) {
    console.error("DISCORD SCHOOL LOOKUP FAILED:", error);
    return [];
  }
}

function reply(content: string) {
  return NextResponse.json({ type: 4, data: { content, flags: ephemeral } });
}

async function signPlayer(actorDiscordId: string, playerDiscordId: string, school: string) {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("sign_verified_player", {
      p_actor_discord_id: actorDiscordId,
      p_player_discord_id: playerDiscordId,
      p_school: school,
    });

    if (error) {
      if (error.message.includes("coach_not_authorized")) return "You are not authorized to sign players for that school.";
      if (error.message.includes("player_not_verified")) return "That member has not linked Roblox and Discord and completed NHBA verification.";
      if (error.message.includes("pending_application_not_found")) return "That player has no pending application for this school. Ask them to register on the website first.";
      if (error.message.includes("player_already_signed")) return "That player is already signed to a team.";
      return "The NHBA signing service is unavailable. Please try again later.";
    }

    if (typeof data !== "string") return "The NHBA signing service returned an invalid result.";
    return `✅ ${data} is now signed to **${school}**.`;
  } catch {
    return "The NHBA signing service is not configured yet.";
  }
}

async function finishDiscordResponse(interaction: Interaction, content: string) {
  const applicationId = process.env.DISCORD_APPLICATION_ID ?? interaction.application_id;
  if (!applicationId || !interaction.token) return;
  const url = `https://discord.com/api/v10/webhooks/${encodeURIComponent(applicationId)}/${encodeURIComponent(interaction.token)}/messages/@original`;
  try {
    await fetch(url, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content }),
      cache: "no-store",
    });
  } catch {
    // The signing record is authoritative even if Discord cannot refresh the response.
  }
}

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 65_536) return new Response("Request too large", { status: 413 });

  const rawBody = await request.text();
  if (!signatureIsValid(
    rawBody,
    request.headers.get("x-signature-ed25519"),
    request.headers.get("x-signature-timestamp"),
  )) {
    return new Response("Invalid request signature", { status: 401 });
  }

  let interaction: Interaction;
  try {
    interaction = JSON.parse(rawBody) as Interaction;
  } catch {
    return new Response("Invalid interaction", { status: 400 });
  }

  if (interaction.type === 1) return NextResponse.json({ type: 1 });
  if (interaction.type === 4 && interaction.data?.name === "sign") {
    const search = interaction.data.options?.find((option) => option.focused)?.value?.toLowerCase() ?? "";
    const activeSchools = await getActiveSchools(search);
    const choices = activeSchools
      .slice(0, 25)
      .map((school) => ({ name: school, value: school }));
    return NextResponse.json({ type: 8, data: { choices } });
  }
  if (interaction.type !== 2 || interaction.data?.name !== "sign") {
    return reply("That NHBA command is not available.");
  }

  const configuredGuild = process.env.DISCORD_GUILD_ID;
  if (!configuredGuild || interaction.guild_id !== configuredGuild) {
    return reply("This command is only available in the configured NHBA server.");
  }

  const actorDiscordId = interaction.member?.user?.id ?? interaction.user?.id;
  const playerDiscordId = interaction.data.options?.find((option) => option.name === "player")?.value;
  const school = interaction.data.options?.find((option) => option.name === "school")?.value;
  if (
    !actorDiscordId || !/^\d{15,22}$/.test(actorDiscordId) ||
    !playerDiscordId || !/^\d{15,22}$/.test(playerDiscordId) ||
    !school
  ) {
    return reply("Choose a valid player and NHBA school.");
  }

  const activeSchools = await getActiveSchools();
  if (!activeSchools.includes(school)) {
    return reply("Choose an active school from the NHBA directory.");
  }

  const applicationId = process.env.DISCORD_APPLICATION_ID ?? interaction.application_id;
  if (!applicationId || !interaction.id || !interaction.token) {
    return reply("The NHBA signing command is not configured yet.");
  }

  const callbackUrl = `https://discord.com/api/v10/interactions/${encodeURIComponent(interaction.id)}/${encodeURIComponent(interaction.token)}/callback`;
  let deferred: Response;
  try {
    deferred = await fetch(callbackUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: 5, data: { flags: ephemeral } }),
      cache: "no-store",
    });
  } catch {
    return reply("Discord could not start the signing request. Please try again.");
  }

  if (!deferred.ok) return reply("Discord could not start the signing request. Please try again.");

  const content = await signPlayer(actorDiscordId, playerDiscordId, school);
  await finishDiscordResponse(interaction, content);
  return new Response(null, { status: 202 });
}
