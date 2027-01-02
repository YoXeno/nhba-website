import "server-only";
import { guildId } from "@/lib/discord-policy";
import { createAdminClient } from "@/lib/supabase/admin";
import { destinations, matchesPurpose, isSnowflake, selectableChannels, type GuildChannel, type GuildRole, type Purpose } from "@/lib/discord-channel-policy";

type Admin=ReturnType<typeof createAdminClient>;
function config() {
  const token=process.env.DISCORD_BOT_TOKEN;
  if(!token||process.env.DISCORD_GUILD_ID!==guildId) throw new Error("Discord unavailable.");
  return {Authorization:"Bot "+token,"Content-Type":"application/json"};
}
async function request<T>(path:string):Promise<T> {
  const response=await fetch("https://discord.com/api/v10"+path,{headers:config(),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(6000)});
  if(!response.ok) throw new Error("Discord channel lookup failed.");
  return await response.json() as T;
}
export async function listDeliveryChannels() {
  const [channels,roles,bot]=await Promise.all([
    request<GuildChannel[]>("/guilds/"+guildId+"/channels"),
    request<GuildRole[]>("/guilds/"+guildId+"/roles"),
    request<{id:string;bot:boolean}>("/users/@me"),
  ]);
  if(!Array.isArray(channels)||!Array.isArray(roles)||!bot.bot||!isSnowflake(bot.id)) throw new Error("Discord channel data unavailable.");
  const member=await request<{user:{id:string};roles:string[]}>("/guilds/"+guildId+"/members/"+bot.id);
  if(member.user?.id!==bot.id||!Array.isArray(member.roles)||!member.roles.every(isSnowflake)) throw new Error("Discord bot membership unavailable.");
  return selectableChannels(guildId,bot.id,member.roles,roles,channels);
}
export async function readChannelSettings(admin:Admin) {
  const {data,error}=await admin.from("discord_channel_settings").select("channels,revision").eq("id",true).single();
  const settings=destinations(data?.channels);
  if(error||!settings||!Number.isSafeInteger(data?.revision)) throw new Error("Channel settings unavailable.");
  return {settings,revision:Number(data.revision)};
}
// Re-resolve the saved same-guild channel before every send. No automatic pings.
export async function postConfiguredChannel(purpose:Purpose,content:string) {
  try {
    const {settings}=await readChannelSettings(createAdminClient());
    const channel=settings[purpose];
    if(!channel) return false;
    const allowed=await listDeliveryChannels();
    if(!allowed.some(c=>c.id===channel&&matchesPurpose(purpose,c))) return false;
    const response=await fetch("https://discord.com/api/v10/channels/"+channel+"/messages",{method:"POST",headers:config(),redirect:"error",signal:AbortSignal.timeout(6000),
      body:JSON.stringify({content:content.slice(0,1900),allowed_mentions:{parse:[]}})});
    return response.ok;
  }catch{return false;}
}
