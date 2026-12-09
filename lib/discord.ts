import "server-only";

type RoleSyncResult =
  | { ok: true }
  | { ok: false; reason: "not_configured" | "member_missing" | "permissions" | "unavailable" };

export async function grantVerifiedPlayerRole(discordUserId: string): Promise<RoleSyncResult> {
  const token = process.env.DISCORD_BOT_TOKEN;
  const guildId = process.env.DISCORD_GUILD_ID;
  const roleId = process.env.DISCORD_VERIFIED_ROLE_ID;

  if (!token || !guildId || !roleId) {
    return { ok: false, reason: "not_configured" };
  }

  if (!/^\d{15,22}$/.test(discordUserId)) {
    return { ok: false, reason: "unavailable" };
  }

  try {
    const response = await fetch(
      `https://discord.com/api/v10/guilds/${encodeURIComponent(guildId)}/members/${encodeURIComponent(discordUserId)}/roles/${encodeURIComponent(roleId)}`,
      {
        method: "PUT",
        headers: { Authorization: `Bot ${token}` },
        cache: "no-store",
      },
    );

    if (response.ok) return { ok: true };
    if (response.status === 404) return { ok: false, reason: "member_missing" };
    if (response.status === 403) return { ok: false, reason: "permissions" };
    return { ok: false, reason: "unavailable" };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

export function roleSyncMessage(reason: Exclude<RoleSyncResult, { ok: true }>['reason']) {
  switch (reason) {
    case "not_configured":
      return "Your accounts are linked. The NHBA server role still needs to be configured.";
    case "member_missing":
      return "Your accounts are linked. Join the NHBA Discord server, then retry server verification.";
    case "permissions":
      return "Your accounts are linked, but the bot could not assign the role. An admin needs to check its role permissions and position.";
    default:
      return "Your accounts are linked, but Discord could not be reached. Please retry server verification.";
  }
}
