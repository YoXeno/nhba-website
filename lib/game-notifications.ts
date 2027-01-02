import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCoachDirectory, getDiscordAccess, rpcAccess } from "@/lib/portal-access";
import { discordRequest, rateLimit, sendNotification, type Outcome } from "@/lib/discord-notification-delivery";
import { readChannelSettings, listDeliveryChannels } from "@/lib/discord-channels";
import { digest } from "@/lib/results/box-score";

type Admin=ReturnType<typeof createAdminClient>;
type Job={id:string;game:string;version:number;kind:string;recipient:string;attempts:number};
type GameOutcome=Outcome&{defer?:boolean};
const safe=(value:unknown)=>String(value??"").replace(/[@`*_~|<>\\]/g,"").replace(/[\r\n]/g," ").slice(0,120);
const snowflake=/^\d{15,22}$/;
const coachUrl=()=>new URL("/coach",process.env.NEXT_PUBLIC_SITE_URL??"https://nhba-website-nhba.vercel.app").toString();
async function deliver(admin:Admin,job:Job):Promise<GameOutcome> {
  const {data:game,error}=await admin.from("competition_games").select("id,season,week,version,state,home,away,tipoff,proposed_by,result").eq("id",job.game).maybeSingle();
  if(error)throw new Error("Game unavailable.");
  if(!game||game.version!==job.version)return {state:"skipped"};
  const {data:season,error:seasonError}=await admin.from("competition_seasons").select("archived,closed_week").eq("season",game.season).single();
  if(seasonError)throw new Error("Season unavailable.");
  if(season.archived)return {state:"skipped"};
  const {data:schools,error:schoolError}=await admin.from("schools").select("id,name,is_active").in("id",[game.home,game.away]);
  if(schoolError)throw new Error("Schools unavailable.");
  const home=schools.find(s=>s.id===game.home),away=schools.find(s=>s.id===game.away);
  if(!home||!away)return {state:"skipped"};
  const matchup=safe(home.name)+" vs "+safe(away.name);
  const stamp=Math.floor(Date.parse(game.tipoff??"")/1000);
  const future=Number.isFinite(stamp)&&stamp*1000>Date.now();
  let content="",buttons:unknown[]=[];
  const link={type:2,style:5,label:"Open coach portal",url:coachUrl()};
  if(job.kind==="proposal"&&game.state==="proposed"&&future){
    if(job.recipient===game.proposed_by)return {state:"skipped"};
    const proposer=game.proposed_by==="home"?home:away;
    content="**Tipoff proposed · "+matchup+"**\n"+safe(proposer.name)+" proposed <t:"+stamp+":F> (<t:"+stamp+":R>).";
    buttons=[{type:1,components:[{type:2,style:3,label:"Accept tipoff",custom_id:"nhba:tipoff:"+game.id+":"+game.version},{...link,label:"Counteroffer / review"}]}];
  } else if(job.kind==="confirmed"&&game.state==="scheduled"&&future){
    content="**Tipoff confirmed · "+matchup+"**\n<t:"+stamp+":F> · <t:"+stamp+":R>.";
    buttons=[{type:1,components:[link]}];
  } else if(["reminder24","reminder1"].includes(job.kind)&&game.state==="scheduled"&&future){
    const remaining=stamp*1000-Date.now();
    // Suppress outdated 24-hour notices when the one-hour window has arrived.
    if(job.kind==="reminder24"&&remaining<3600000)return {state:"skipped"};
    content="**Upcoming game · "+matchup+"**\nTipoff <t:"+stamp+":F> (<t:"+stamp+":R>). Confirm your roster and eligibility.";
    buttons=[{type:1,components:[link]}];
  } else if(job.kind==="tipoffReset"&&game.state==="assigned"&&["home","away"].includes(job.recipient)){
    content="**Tipoff returned to scheduling · "+matchup+"**\nLeague staff cleared the unstarted appointment. Review your coach portal and agree on a new time.";
    buttons=[{type:1,components:[link]}];
  } else if(job.kind==="overdue"&&["scheduled","playing","rejected"].includes(game.state)){
    if(game.week<=season.closed_week)return {state:"skipped"};
    if(game.week>season.closed_week+1)return {state:"queued",delay:900,defer:true};
    const {data:deadline,error}=await admin.rpc("game_deadline",{p_season:game.season,p_week:game.week});
    if(error)throw new Error("Deadline unavailable.");
    if(!deadline)return {state:"skipped"};
    const actionable=await admin.rpc("week_time_actionable",{p_season:game.season,p_week:game.week,p_time:deadline});
    if(actionable.error)throw new Error("Calendar unavailable.");
    if(actionable.data!==true)return {state:"queued",delay:900,defer:true};
    const delay=(Date.parse(deadline)-Date.now())/1000;
    if(delay>0)return {state:"queued",delay:delay+1,defer:true};
    content="**Game report overdue · "+matchup+"**\nThe game has no accepted submission. Review the league portal.";
    if(job.recipient!=="staffAlerts")buttons=[{type:1,components:[link]}];
  } else if(job.kind==="multiReport"&&job.recipient==="staffAlerts"&&["pending","disputed"].includes(game.state)){
    content="**Multi-sheet game report · "+matchup+"**\nCompare the individual stat sheets and restart clocks in the staff review queue before approving. No official results or Elo have changed.";
    buttons=[{type:1,components:[{type:2,style:5,label:"Open staff review",url:new URL("/staff",coachUrl()).toString()}]}];
  } else if(job.kind==="reportReview"&&job.recipient==="staffAlerts"&&["pending","disputed"].includes(game.state)){
    content="**Game review required · "+matchup+"**\n"+(game.state==="disputed"?"A disputed or flagged result requires review.":"A game report is awaiting staff approval.")+" Review the staff queue; no candidate score is published.";
    buttons=[{type:1,components:[{type:2,style:5,label:"Open staff review",url:new URL("/staff",coachUrl()).toString()}]}];
  } else if(job.kind==="reportRejected"&&game.state==="rejected"&&["home","away"].includes(job.recipient)){
    content="**Game report returned · "+matchup+"**\nReview the staff decision in the coach portal and submit the corrected report.";
    buttons=[{type:1,components:[link]}];
  } else if(job.kind==="result"&&game.result){
    const result=game.result as {home?:number;away?:number;kind?:string;mercy?:boolean};
    const score=Number.isFinite(result.home)&&Number.isFinite(result.away)?safe(home.name)+" "+result.home+" – "+result.away+" "+safe(away.name):matchup;
    content="**Official NHBA "+(game.state==="corrected"?"corrected result":"result")+"**\n"+score+(result.kind&&result.kind!=="played"?" · "+safe(result.kind):result.mercy?" · Mercy":"")+"\n"+new URL("/games/"+game.id,coachUrl()).toString();
  } else return {state:"skipped"};

  if(job.recipient==="results"||job.recipient==="staffAlerts"){
    const {settings}=await readChannelSettings(admin);
    const channel=settings[job.recipient];
    if(!channel)return {state:"skipped"};
    if(!(await listDeliveryChannels()).some(c=>c.id===channel&&(job.recipient!=="staffAlerts"||c.private)))return {state:"skipped"};
    const fresh=await admin.from("competition_games").select("version").eq("id",job.game).single();
    if(fresh.error)throw new Error("Game unavailable.");
    if(fresh.data.version!==job.version)return {state:"skipped"};
    return sendNotification(job,channel,content,buttons);
  }
  const target=job.recipient==="home"?home:job.recipient==="away"?away:null;
  if(!target?.is_active)return {state:"skipped"};
  const directory=await getCoachDirectory(admin);
  const current=directory.coaches.find(c=>c.school===target.name);
  if(!current||!snowflake.test(current.discord_user_id))return {state:"skipped"};
  const {data:identity,error:linkError}=await admin.from("player_identities").select("auth_user_id").eq("discord_user_id",current.discord_user_id).maybeSingle();
  if(linkError)throw new Error("Coach link unavailable.");
  if(!identity)return {state:"skipped"};
  // Creating/opening a DM channel cannot send a message, so failure here is safe to retry.
  const response=await discordRequest("/users/@me/channels",{recipient_id:current.discord_user_id});
  if(response.status===429)return rateLimit(response,job);
  if(!response.ok)return {state:response.status>=500?"queued":"failed",delay:60};
  const channel=await response.json();
  if(!snowflake.test(channel?.id??""))return {state:"failed"};
  // Recheck the version once more before delivering a possibly outdated proposal.
  const fresh=await admin.from("competition_games").select("version").eq("id",job.game).single();
  if(fresh.error)throw new Error("Game unavailable.");
  if(fresh.data.version!==job.version)return {state:"skipped"};
  return sendNotification(job,channel.id,content,buttons);
}

export async function dispatchGameNotifications(gameId?:string) {
  // Never send live Discord messages from previews or local development.
  if(process.env.VERCEL_ENV!=="production"||process.env.NHBA_ENABLE_GAME_NOTIFICATIONS!=="true")return 0;
  const admin=createAdminClient();
  const stale=await admin.from("game_notifications").update({state:"uncertain",finished_at:new Date().toISOString()}).eq("state","sending").lt("claimed_at",new Date(Date.now()-15*60000).toISOString());
  if(stale.error)throw new Error("Notification queue unavailable.");
  let processed=0;
  // Bound each invocation; more jobs remain durable for the scheduled worker.
  for(let i=0;i<8;i++){
    const {data,error}=await admin.rpc("claim_game_notification",{p_game:gameId??null});
    if(error)throw new Error("Notification queue unavailable.");
    const job=data?.[0] as Job|undefined;
    if(!job)break;
    let result:GameOutcome;
    try{result=await deliver(admin,job);}
    catch{result={state:job.attempts>=5?"failed":"queued",delay:60};}
    if(result.state==="queued"&&job.attempts>=5&&!result.defer)result={state:"failed"};
    const update=result.state==="queued"?{state:"queued",due_at:new Date(Date.now()+(result.delay??60)*1000).toISOString(),claimed_at:null,...(result.defer?{attempts:Math.max(0,job.attempts-1)}:{})}:{state:result.state,finished_at:new Date().toISOString()};
    const saved=await admin.from("game_notifications").update(update).eq("id",job.id).eq("state","sending");
    if(saved.error)throw new Error("Notification outcome unavailable.");
    processed++;
  }
  return processed;
}

export async function acceptTipoff(actor:string,customId:string) {
  if(process.env.VERCEL_ENV!=="production"||process.env.NHBA_ENABLE_GAME_NOTIFICATIONS!=="true")return "Tipoff notifications are disabled. Open the coach portal.";
  const parsed=/^nhba:tipoff:([a-f0-9-]{36}):(\d{1,9})$/i.exec(customId);
  if(!parsed)return "Invalid tipoff invitation.";
  const access=await getDiscordAccess(actor);
  if(!access.isHeadCoach||access.discordId!==actor||!access.authId)return "Current Head Coach required.";
  const version=Number(parsed[2]),game=parsed[1];
  const {error}=await createAdminClient().rpc("result_command",{p_access:rpcAccess(access),p_actor:access.authId,p_game:game,p_action:"confirm",p_version:version,p_hash:digest(["confirm",version,null,{}]),p_reason:null,p_data:{},p_originals:null});
  if(error)return "This proposal is no longer available or you cannot confirm it. Review the coach portal.";
  await dispatchGameNotifications(game).catch(()=>undefined);
  return "Tipoff confirmation recorded. View the coach portal.";
}
