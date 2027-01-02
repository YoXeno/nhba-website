import { roles as nhbaRoles } from "@/lib/discord-policy";

export const channelPurposes = {
  announcements: "Official announcements",
  tryouts: "Tryouts and recruitment",
  reminders: "Game reminders",
  results: "Game results and stat cards",
  rankings: "Weekly rankings",
  awards: "Awards",
  transfers: "Transfers and signings",
  playoffs: "Playoff qualification",
  staffAlerts: "Private staff alerts",
  supportAlerts: "Private support alerts",
} as const;

export type Purpose = keyof typeof channelPurposes;
export type Destinations = Partial<Record<Purpose, string>>;
export type Channel = { id: string; name: string; category: string | null; private: boolean; supportPrivate: boolean };
const snowflake = /^\d{15,22}$/;
export function isSnowflake(value: unknown): value is string {
  return typeof value === "string" && snowflake.test(value);
}
export function isPrivatePurpose(key:string) { return key==="staffAlerts"||key==="supportAlerts"; }
export function destinations(value: unknown): Destinations | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const result: Destinations = {};
  for (const [key, id] of Object.entries(value)) {
    if (!Object.hasOwn(channelPurposes, key) || !isSnowflake(id)) return null;
    result[key as Purpose] = id;
  }
  if (Object.entries(result).some(([key,id])=>isPrivatePurpose(key)&&Object.entries(result).some(([other,value])=>other!==key&&value===id))) return null;
  return result;
}
export function matchesPurpose(key:string,channel:Channel) {
  return key==="supportAlerts"?channel.supportPrivate:key==="staffAlerts"?channel.private:true;
}
export function validateChannels(settings: Destinations, channels: Channel[]) {
  return Object.entries(settings).every(([key,id])=>channels.some(c=>c.id===id && matchesPurpose(key,c)));
}

type Overwrite = {id:string;type:number;allow:string;deny:string};
export type GuildRole={id:string;permissions:string;tags?:{bot_id?:string}};
export type GuildChannel={id:string;type:number;name:string;parent_id?:string|null;guild_id?:string;permission_overwrites?:Overwrite[]};

const view = BigInt(1) << BigInt(10);
const send = BigInt(1) << BigInt(11);
const admin = BigInt(1) << BigInt(3);
function bits(value:unknown) {
  if(typeof value!=="string"||!/^\d{1,32}$/.test(value)) throw new Error("Invalid permissions.");
  return BigInt(value);
}
function apply(value:bigint,overwrite:Overwrite) {return (value & ~bits(overwrite.deny)) | bits(overwrite.allow);}
export function selectableChannels(guild:string,bot:string,roleIds:string[],roles:GuildRole[],channels:GuildChannel[]):Channel[] {
  const roleMap=new Map(roles.map(r=>[r.id,r]));
  const everyone=roleMap.get(guild);
  if(!everyone||!roleIds.every(id=>roleMap.has(id))) throw new Error("Incomplete role data.");
  const baseline=bits(everyone.permissions);
  const permissions=roleIds.reduce((value,id)=>value|bits(roleMap.get(id)!.permissions),baseline);
  const categories=new Map(channels.filter(c=>c.type===4).map(c=>[c.id,c.name]));
  const result:Channel[]=[];
  for(const channel of channels) {
    if(!isSnowflake(channel.id)||![0,5].includes(channel.type)||typeof channel.name!=="string"||
      (channel.guild_id&&channel.guild_id!==guild)||!Array.isArray(channel.permission_overwrites)) continue;
    const overrides=channel.permission_overwrites;
    if(overrides.some(o=>!isSnowflake(o.id)||![0,1].includes(o.type))) continue;
    const all=overrides.find(o=>o.type===0&&o.id===guild);
    const everyonePerm=all?apply(baseline,all):baseline;
    let botPerm=all?apply(permissions,all):permissions;
    let deny=BigInt(0),allow=BigInt(0);
    for(const override of overrides) if(override.type===0&&roleIds.includes(override.id)&&override.id!==guild) {
      deny|=bits(override.deny);allow|=bits(override.allow);
    }
    botPerm=(botPerm&~deny)|allow;
    const member=overrides.find(o=>o.type===1&&o.id===bot);
    if(member) botPerm=apply(botPerm,member);
    if(!(permissions&admin)&&((botPerm&view)===BigInt(0)||(botPerm&send)===BigInt(0))) continue;
    // Require an explicit everyone deny and no VIEW_CHANNEL grant for other
    // roles or members. Discord administrators/server owner inherently bypass
    // channel overwrites; even they receive only a generic queue notice.
    const supportRoleIds=new Set<string>([...Object.values(nhbaRoles.leadership),nhbaRoles.staff.support,
      ...roles.filter(r=>r.tags?.bot_id===bot&&roleIds.includes(r.id)).map(r=>r.id)]);
    const supportPrivate=channel.type===0&&!!all&&(bits(all.deny)&view)!==BigInt(0)&&(everyonePerm&view)===BigInt(0)&&
      overrides.every(o=>(bits(o.allow)&view)===BigInt(0)||(o.type===0?supportRoleIds.has(o.id):o.id===bot));
    result.push({id:channel.id,name:channel.name,category:categories.get(channel.parent_id??"")??null,private:(everyonePerm&view)===BigInt(0),supportPrivate});
  }
  return result.sort((a,b)=>(a.category??"").localeCompare(b.category??"")||a.name.localeCompare(b.name));
}
