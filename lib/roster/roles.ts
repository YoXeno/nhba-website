import "server-only";
import { guildId as nhbaGuild, reservedIds, roles } from "../discord-policy";
import { rpcAccess, type PortalAccess } from "../portal-access";
import type { createAdminClient } from "../supabase/admin";

// Only controlled diagnostic messages may be returned to authenticated staff.
export class SchoolSyncError extends Error {
  constructor(message: string, readonly status = 409) {
    super(message);
  }
}

type Admin = ReturnType<typeof createAdminClient>;
type School = { id: string; name: string; is_active: boolean; discord_role_id: string | null };
type Member = {
  user: { id: string; username: string; bot?: boolean; system?: boolean };
  nick?: string | null;
  pending?: boolean;
  roles: string[];
};
type Role = {
  id: string;
  name: string;
  permissions: string;
  position: number;
  managed: boolean;
  tags?: object;
};
type Overwrite = { type: number; id: string; allow: string };



function validId(id: unknown): id is string {
  return typeof id === "string" && /^\d{15,22}$/.test(id);
}

function discordClient() {
  const guildId = process.env.DISCORD_GUILD_ID;
  const token = process.env.DISCORD_BOT_TOKEN;
  if (guildId !== nhbaGuild || !token) throw new SchoolSyncError("Discord guild or bot is not configured.");

  async function request<T>(path: string, method: "GET" | "PUT" | "DELETE" = "GET"): Promise<T> {
    const route = path === "/users/@me" ? path : `/guilds/${guildId}${path}`;
    try {
      const response = await fetch(`https://discord.com/api/v10${route}`, {
        method,
        headers: { Authorization: `Bot ${token}` },
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      if (method === "GET" && response.status === 200) return await response.json();
      if (method !== "GET" && response.status === 204) return undefined as T;
    } catch {
      // Never propagate request headers, network diagnostics or Discord response bodies.
    }
    throw new SchoolSyncError("Discord request failed. Check access and retry.");
  }
  return { guildId, request };
}

type Discord = ReturnType<typeof discordClient>;

function permissionBits(value: string) {
  if (typeof value !== "string" || !/^\d{1,32}$/.test(value)) throw new SchoolSyncError("Invalid Discord permissions.");
  return BigInt(value);
}

// Only ordinary chat, voice and participation permissions are assignable.
// Unknown future bits, moderation, management and mass mentions fail closed.
const participation = [6, 9, 10, 11, 14, 15, 16, 18, 20, 21, 25, 26, 31, 32, 35, 36, 37, 38, 39, 42, 45, 46, 49, 50]
  .reduce((mask, bit) => mask | (BigInt(1) << BigInt(bit)), BigInt(0));

function validateMember(member: Member, expectedId?: string) {
  if (!validId(member?.user?.id) || (expectedId && member.user.id !== expectedId) ||
      !Array.isArray(member.roles) || !member.roles.every(validId)) {
    throw new SchoolSyncError("Discord member data is incomplete.");
  }
  return member;
}

async function inspectGuild({ guildId, request }: Discord) {
  const [guild, channels, bot] = await Promise.all([
    request<{ id: string; owner_id: string; roles: Role[] }>(""),
    request<{ permission_overwrites: Overwrite[] }[]>("/channels"),
    request<Member["user"]>("/users/@me").then(async (user) => {
      if (!validId(user?.id) || !user.bot) throw new SchoolSyncError("Invalid bot identity.");
      return validateMember(await request<Member>(`/members/${user.id}`), user.id);
    }),
  ]);
  if (guild?.id !== guildId || !validId(guild.owner_id) || !Array.isArray(guild.roles) || !Array.isArray(channels)) {
    throw new SchoolSyncError("Discord guild details are incomplete.");
  }

  const roles = new Map<string, Role>();
  const privileged = new Set<string>();
  let ceiling = 0;
  let permissions = BigInt(0);
  for (const role of guild.roles) {
    if (!validId(role?.id) || roles.has(role.id) || typeof role.name !== "string" ||
        !Number.isInteger(role.position) || role.position < 0) {
      throw new SchoolSyncError("Discord role data is incomplete.");
    }
    roles.set(role.id, role);
    const bits = permissionBits(role.permissions);
    if (bits & ~participation) privileged.add(role.id);
    if (role.id === guildId || bot.roles.includes(role.id)) {
      permissions |= bits;
      ceiling = Math.max(ceiling, role.position);
    }
  }
  if (!roles.has(guildId) || !(permissions & BigInt(0x10000008)) || !ceiling) {
    throw new SchoolSyncError("Check Discord Manage Roles and the bot's role position.");
  }

  for (const channel of channels) {
    if (!Array.isArray(channel?.permission_overwrites)) throw new SchoolSyncError("Missing channel permissions.");
    for (const overwrite of channel.permission_overwrites) {
      if (!validId(overwrite?.id) || ![0, 1].includes(overwrite.type)) throw new SchoolSyncError("Invalid channel permissions.");
      if (permissionBits(overwrite.allow) & ~participation) privileged.add(overwrite.id);
    }
  }

  function assignable(role: Role) {
    return !reservedIds.has(role.id) && role.id !== process.env.DISCORD_VERIFIED_ROLE_ID &&
      role.managed === false && (!role.tags || !Object.keys(role.tags).length) &&
      role.position > 0 && role.position < ceiling && !privileged.has(role.id);
  }
  return { guildId, roles, privileged, assignable, owner: guild.owner_id };
}

type Guild = Awaited<ReturnType<typeof inspectGuild>>;

function key(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/[\p{P}\s]/gu, "");
}

function schoolKey(value: string) {
  return key(value).replace(/highschool$/, "");
}

const reserved = new Set(["everyone", "here", "headcoach", "suspended", "nhbaverified", "verified", "staff", "admin", "moderator", "owner"]);

type Match = { role: Role; status: "retained" | "matched" } | {
  role?: undefined;
  status: "missing" | "duplicate" | "unsafe" | "stale";
};

function matchRole(guild: Guild, name: string, existing: string | null, school: boolean): Match {
  const normalize = school ? schoolKey : key;
  const wanted = normalize(name);
  if (!wanted || (school && reserved.has(wanted))) return { status: "unsafe" };
  const matches = [...guild.roles.values()].filter((role) => normalize(role.name) === wanted);
  if (matches.length > 1) return { status: "duplicate" };
  if (existing !== null && matches[0]?.id !== existing) return { status: "stale" };
  if (!matches.length) return { status: "missing" };
  if (!guild.assignable(matches[0])) return { status: "unsafe" };
  return { role: matches[0], status: existing === null ? "matched" : "retained" };
}

// A school role can only be granted when the stored ID, directory name,
// role hierarchy and live guild permissions all still agree.
export async function syncSchools(admin: Admin, access: PortalAccess) {
  if (!access.isLeadership || !access.discordId) throw new SchoolSyncError("Leadership only.");
  const { data, error } = await admin.from("schools").select("id,name,is_active,discord_role_id").eq("is_active", true);
  if (error) throw new SchoolSyncError("Could not read the school directory.", 503);
  if (data?.length !== 32) throw new SchoolSyncError("School role sync requires all 32 active schools.");
  const schools = data as School[];
  const guild = await inspectGuild(discordClient());
  const head = roles.coaching.head;
  if (guild.roles.get(head)?.managed !== false) throw new SchoolSyncError("Verify Head Coach.");
  const mappings: Record<string, string> = {};
  const issues = [];
  for (const school of schools) {
    const match = matchRole(guild, school.name, school.discord_role_id, true);
    const duplicate = schools.some(s => s.id !== school.id && schoolKey(s.name) === schoolKey(school.name));
    if (!match.role || duplicate) issues.push(school.name + " (" + (duplicate ? "ambiguous" : match.status) + ")");
    else mappings[school.id] = match.role.id;
  }
  if (issues.length || new Set(Object.values(mappings)).size !== 32) {
    throw new SchoolSyncError("No mappings saved. Review the school role matches. " + issues.join(", "));
  }
  const result = await admin.rpc("save_school_roles", {
    p_access: rpcAccess(access), p_actor: access.discordId, p_roles: mappings, p_guild: guild.guildId, p_head: head,
  });
  if (result.error) {
    const { code, message } = result.error;
    console.warn("staff_school_sync_failed", code);
    if (["PGRST202", "PGRST205", "42883", "42P01"].includes(code)) {
      throw new SchoolSyncError("All 32 roles matched. Saving requires the recruitment and Discord authorization migrations.", 503);
    }
    if (code === "42501") throw new SchoolSyncError("A linked Founder or Overseer must save school mappings.", 403);
    if (message === "settings_conflict") throw new SchoolSyncError("Saved guild or Head Coach settings conflict with the configured NHBA IDs.");
    if (message === "mapping_conflict" || code === "23505") throw new SchoolSyncError("An existing school mapping conflicts with this match. No mappings changed.");
    throw new SchoolSyncError("All 32 roles matched. The database could not confirm the save. Refresh and check before retrying.", 503);
  }
  const saved = await admin.from("schools").select("id,discord_role_id").eq("is_active", true);
  if (saved.error || saved.data?.length !== 32 ||
      !saved.data.every(row => mappings[row.id] === row.discord_role_id)) {
    throw new SchoolSyncError("The database accepted the update, but all 32 mappings could not be verified. Refresh and review the directory.", 503);
  }
  return "All 32 Discord school mappings saved and verified.";
}

export async function grantSchoolRole(discordId: string, name: string, roleId: string, previous?:{name:string;roleId:string}) {
  if (!validId(discordId) || !validId(roleId)) throw new SchoolSyncError("Missing mapping.");
  const discord = discordClient();
  const guild = await inspectGuild(discord);
  if (!matchRole(guild, name, roleId, true).role) throw new SchoolSyncError("Invalid school role.");
  const path = "/members/" + discordId;
  const member = validateMember(await discord.request<Member>(path), discordId);
  if (member.pending || member.user.bot || member.user.system) throw new SchoolSyncError("Member unavailable.");
  if (previous && (!validId(previous.roleId) || previous.roleId===roleId || !matchRole(guild,previous.name,previous.roleId,true).role || member.roles.includes(roles.coaching.head))) {
    throw new SchoolSyncError("Previous school role needs review.");
  }
  if (!member.roles.includes(roleId)) await discord.request(path + "/roles/" + roleId, "PUT");
  if(previous && member.roles.includes(previous.roleId)) await discord.request(path+"/roles/"+previous.roleId,"DELETE");
  const confirmed = validateMember(await discord.request<Member>(path), discordId);
  if (!confirmed.roles.includes(roleId) || (previous && confirmed.roles.includes(previous.roleId))) throw new SchoolSyncError("Unconfirmed role.");
}
