import { createPublicKey, verify } from "node:crypto";
import { syncSchools } from "@/lib/roster/roles";
import { coachAction, requireHead, RosterError } from "@/lib/roster/service";
import { after, NextResponse } from "next/server";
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
  if (!publicKey || !/^[a-f0-9]{64}$/i.test(publicKey) || !signature ||
      !/^[a-f0-9]{128}$/i.test(signature) || !timestamp || !/^\d+$/.test(timestamp)) return false;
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
    if (error) return [];

    return (data ?? []).map((school) => school.name);
  } catch {
    return [];
  }
}

function deferred(interaction: Interaction, work: () => Promise<string>) {
  const app = process.env.DISCORD_APPLICATION_ID;
  if (!interaction.id || !/^\d{15,22}$/.test(interaction.id) || !app || app !== interaction.application_id || !interaction.token) return reply("Command unavailable.");
  const token = encodeURIComponent(interaction.token);
  after(async () => {
    let content = "Cannot confirm. Check your NHBA portal before retrying.";
    try {
      const { error } = await createAdminClient().from("recruitment_interactions").insert({ id: interaction.id });
      content = error ? "Request already received or unavailable. Check the portal." : await work();
    } catch (e) { if (e instanceof RosterError) content = e.message; }
    await fetch("https://discord.com/api/v10/webhooks/" + app + "/" + token + "/messages/@original", {
      method: "PATCH", headers: { "Content-Type": "application/json" }, redirect: "error",
      body: JSON.stringify({ content: content.slice(0,1900), allowed_mentions: { parse: [] } }),
    }).catch(() => undefined);
  });
  return NextResponse.json({ type: 5, data: { flags: ephemeral } });
}

function reply(content: string) {
  return NextResponse.json({ type: 4, data: { content, flags: ephemeral } });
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
  if (!process.env.DISCORD_GUILD_ID || interaction.guild_id !== process.env.DISCORD_GUILD_ID ||
      !process.env.DISCORD_APPLICATION_ID || interaction.application_id !== process.env.DISCORD_APPLICATION_ID) {
    return reply("Use this command in the NHBA server.");
  }
  if (interaction.type === 2 && interaction.data?.name === "syncschools") {
    const actor = interaction.member?.user?.id;
    if (!actor) return reply("Staff only.");
    return deferred(interaction, () => syncSchools(createAdminClient(), actor));
  }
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

  return deferred(interaction, async () => {
    await requireHead(createAdminClient(), actorDiscordId, school);
    const { data } = await createAdminClient().from("player_applications").select("id")
      .eq("discord_user_id", playerDiscordId).eq("school", school).eq("status", "pending").maybeSingle();
    if (!data) return "Cannot issue this offer. Check the school and pending application.";
    return coachAction(actorDiscordId,school,"offer",data.id);
  });
}
