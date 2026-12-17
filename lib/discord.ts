
import "server-only";

const DISCORD_API = "https://discord.com/api/v10";

type DiscordFailure =
  | "not_configured"
  | "member_missing"
  | "permissions"
  | "unavailable";

export type RoleSyncResult =
  | { ok: true }
  | { ok: false; reason: DiscordFailure };

export type DiscordMemberRolesResult =
  | { ok: true; roles: string[] }
  | { ok: false; reason: DiscordFailure };

function getDiscordConfig() {
  return {
    token: process.env.DISCORD_BOT_TOKEN,
    guildId: process.env.DISCORD_GUILD_ID,
  };
}

function validDiscordId(id: string) {
  return /^\d{15,22}$/.test(id);
}

function discordFailure(status: number): DiscordFailure {
  if (status === 404) return "member_missing";
  if (status === 403) return "permissions";
  return "unavailable";
}

/**
 * Fetches the Discord roles currently held by a server member.
 */
export async function getDiscordMemberRoles(
  discordUserId: string,
): Promise<DiscordMemberRolesResult> {
  const { token, guildId } = getDiscordConfig();

  if (!token || !guildId) {
    return { ok: false, reason: "not_configured" };
  }

  if (!validDiscordId(discordUserId)) {
    return { ok: false, reason: "unavailable" };
  }

  try {
    const response = await fetch(
      `${DISCORD_API}/guilds/${guildId}/members/${discordUserId}`,
      {
        headers: { Authorization: `Bot ${token}` },
        cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000),
      },
    );

    if (!response.ok) {
      return { ok: false, reason: discordFailure(response.status) };
    }

    const member = await response.json();

    if (member?.user?.id !== discordUserId || member.user.bot || member.user.system || member.pending ||
        !Array.isArray(member.roles) || !member.roles.every(validDiscordId)) return { ok: false, reason: "member_missing" };
    return { ok: true, roles: member.roles };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

/**
 * Adds a role to a Discord server member.
 */
export async function addDiscordRole(
  discordUserId: string,
  roleId: string,
): Promise<RoleSyncResult> {
  return changeDiscordRole(discordUserId, roleId, "PUT");
}

/**
 * Removes a role from a Discord server member.
 */
export async function removeDiscordRole(
  discordUserId: string,
  roleId: string,
): Promise<RoleSyncResult> {
  return changeDiscordRole(discordUserId, roleId, "DELETE");
}

async function changeDiscordRole(
  discordUserId: string,
  roleId: string,
  method: "PUT" | "DELETE",
): Promise<RoleSyncResult> {
  const { token, guildId } = getDiscordConfig();

  if (!token || !guildId) {
    return { ok: false, reason: "not_configured" };
  }

  if (!validDiscordId(discordUserId) || !validDiscordId(roleId)) {
    return { ok: false, reason: "unavailable" };
  }

  try {
    const response = await fetch(
      `${DISCORD_API}/guilds/${guildId}/members/${discordUserId}/roles/${roleId}`,
      {
        method,
        headers: { Authorization: `Bot ${token}` },
        cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000),
      },
    );

    if (response.ok) return { ok: true };

    return {
      ok: false,
      reason: discordFailure(response.status),
    };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

/**
 * Assigns the NHBA Verified Player role after account verification.
 */
export async function grantVerifiedPlayerRole(
  discordUserId: string,
): Promise<RoleSyncResult> {
  const roleId = process.env.DISCORD_VERIFIED_ROLE_ID;

  if (!roleId) {
    return { ok: false, reason: "not_configured" };
  }

  return addDiscordRole(discordUserId, roleId);
}

export function roleSyncMessage(
  reason: DiscordFailure,
): string {
  switch (reason) {
    case "not_configured":
      return "Your accounts are linked. The NHBA server role still needs to be configured.";
    case "member_missing":
      return "Your accounts are linked. Join the NHBA Discord server, then retry server verification.";
    case "permissions":
      return "Your accounts are linked, but the bot could not manage that role. An admin needs to check its permissions and role position.";
    default:
      return "Your accounts are linked, but Discord could not be reached. Please retry server verification.";
  }
}
