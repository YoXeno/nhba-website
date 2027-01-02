import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { listDeliveryChannels, readChannelSettings } from "@/lib/discord-channels";
import { isSnowflake } from "@/lib/discord-channel-policy";
import { discordRequest, rateLimit, sendNotification, type Outcome } from "@/lib/discord-notification-delivery";

type Admin=ReturnType<typeof createAdminClient>;
type Job={id:string;ticket:string;kind:"created"|"requesterReply"|"staffReply"|"resolved";attempts:number;created_at:string};
const url=(path:string)=>new URL(path,process.env.NEXT_PUBLIC_SITE_URL??"https://nhba-website-nhba.vercel.app").toString();

async function currentTicket(admin:Admin,id:string) {
  const {data,error}=await admin.from("league_cases").select("reporter,status").eq("id",id).eq("kind","support").maybeSingle();
  if(error) throw new Error("Ticket unavailable.");
  return data;
}

async function deliver(admin:Admin,job:Job):Promise<Outcome> {
  // Expire stale backlog instead of sending old ticket activity on reactivation.
  if(Date.now()-Date.parse(job.created_at)>48*3600000)return {state:"skipped"};
  const ticket=await currentTicket(admin,job.ticket);
  const expected=job.kind==="resolved"?"closed":"open";
  if(!ticket||ticket.status!==expected)return {state:"skipped"};
  const {data:meta,error}=await admin.from("support_tickets").select("case_id").eq("case_id",job.ticket).maybeSingle();
  if(error)throw new Error("Ticket unavailable.");
  if(!meta)return {state:"skipped"};
  const staff=job.kind==="created"||job.kind==="requesterReply";
  let channel:string;
  if(staff){
    const {settings}=await readChannelSettings(admin);
    if(!settings.supportAlerts)return {state:"skipped"};
    channel=settings.supportAlerts;
    if(!(await listDeliveryChannels()).some(c=>c.id===channel&&c.supportPrivate))return {state:"skipped"};
    const fresh=await readChannelSettings(admin);
    if(fresh.settings.supportAlerts!==channel)return {state:"skipped"};
  }else{
    // Resolve only the ticket owner's current linked Discord account. No username,
    // subject, ticket ID, message, decision reason or evidence leaves the portal.
    const {data:identity,error:identityError}=await admin.from("player_identities").select("discord_user_id").eq("auth_user_id",ticket.reporter).maybeSingle();
    if(identityError)throw new Error("Account unavailable.");
    if(!isSnowflake(identity?.discord_user_id))return {state:"skipped"};
    const response=await discordRequest("/users/@me/channels",{recipient_id:identity.discord_user_id});
    if(response.status===429)return rateLimit(response,job);
    if(!response.ok)return {state:response.status>=500?"queued":"failed",delay:60};
    const dm=await response.json();
    if(!isSnowflake(dm?.id))return {state:"failed"};
    channel=dm.id;
    const fresh=await admin.from("player_identities").select("discord_user_id").eq("auth_user_id",ticket.reporter).maybeSingle();
    if(fresh.error)throw new Error("Account unavailable.");
    if(fresh.data?.discord_user_id!==identity.discord_user_id)return {state:"skipped"};
  }
  const freshTicket=await currentTicket(admin,job.ticket);
  if(!freshTicket||freshTicket.status!==expected||freshTicket.reporter!==ticket.reporter)return {state:"skipped"};
  const messages={
    created:"A new support ticket is waiting in the NHBA staff portal.",
    requesterReply:"A requester replied to an open support ticket.",
    staffReply:"NHBA support replied to your ticket.",
    resolved:"Your NHBA support ticket was resolved.",
  };
  return sendNotification(job,channel,"**NHBA Support**\n"+messages[job.kind],[{type:1,components:[{
    type:2,style:5,label:staff?"Open staff portal":"Open my tickets",url:url(staff?"/staff":"/support"),
  }]}]);
}

export async function dispatchSupportNotifications(ticketId?:string) {
  if(process.env.VERCEL_ENV!=="production"||process.env.NHBA_ENABLE_GAME_NOTIFICATIONS!=="true")return 0;
  const admin=createAdminClient();
  const stale=await admin.from("support_notifications").update({state:"uncertain",finished_at:new Date().toISOString()})
    .eq("state","sending").lt("claimed_at",new Date(Date.now()-15*60000).toISOString());
  if(stale.error)throw new Error("Support notification queue unavailable.");
  let processed=0;
  for(let i=0;i<4;i++){
    const {data,error}=await admin.rpc("claim_support_notification",{p_ticket:ticketId??null});
    if(error)throw new Error("Support notification queue unavailable.");
    const job=data?.[0] as Job|undefined;
    if(!job)break;
    let result:Outcome;
    try{result=await deliver(admin,job);}
    catch{result={state:job.attempts>=5?"failed":"queued",delay:60};}
    if(result.state==="queued"&&job.attempts>=5)result={state:"failed"};
    const update=result.state==="queued"?{state:"queued",due_at:new Date(Date.now()+(result.delay??60)*1000).toISOString(),claimed_at:null}
      :{state:result.state,finished_at:new Date().toISOString()};
    const saved=await admin.from("support_notifications").update(update).eq("id",job.id).eq("state","sending");
    if(saved.error)throw new Error("Support notification outcome unavailable.");
    processed++;
  }
  return processed;
}
