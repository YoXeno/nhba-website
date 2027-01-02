import "server-only";
import { guildId } from "@/lib/discord-policy";

export type DeliveryJob={id:string;attempts:number};
export type Outcome={state:"sent"|"skipped"|"failed"|"uncertain"|"queued";delay?:number};
function headers() {
  if(process.env.DISCORD_GUILD_ID!==guildId||!process.env.DISCORD_BOT_TOKEN) throw new Error("Discord unavailable.");
  return {Authorization:"Bot "+process.env.DISCORD_BOT_TOKEN,"Content-Type":"application/json"};
}
export async function discordRequest(path:string,body:unknown) {
  return fetch("https://discord.com/api/v10"+path,{method:"POST",headers:headers(),body:JSON.stringify(body),redirect:"error",signal:AbortSignal.timeout(6000)});
}
export async function rateLimit(response:Response,job:DeliveryJob):Promise<Outcome> {
  const body=await response.json().catch(()=>({}));
  const values=[body.retry_after,response.headers.get("retry-after")].filter(v=>v!==null&&v!==undefined&&v!=="").map(Number).filter(n=>Number.isFinite(n)&&n>=0);
  if(job.attempts>=5||!values.length)return {state:"failed"};
  return {state:"queued",delay:Math.max(1,Math.max(...values)+1)};
}
export async function sendNotification(job:DeliveryJob,channel:string,content:string,components:unknown[]=[]) :Promise<Outcome> {
  try {
    const res=await discordRequest("/channels/"+channel+"/messages",{content,components,allowed_mentions:{parse:[]},nonce:job.id.replace(/-/g,"").slice(0,24),enforce_nonce:true});
    if(res.status===429)return rateLimit(res,job);
    if(res.ok)return {state:"sent"};
    return {state:res.status>=500?"uncertain":"failed"};
  }catch{return {state:"uncertain"};}
}
