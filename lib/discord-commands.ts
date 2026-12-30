import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDiscordAccess, rpcAccess } from "@/lib/portal-access";
import { hasCapability, roles } from "@/lib/discord-policy";
import { grantVerifiedPlayerRole } from "@/lib/discord";
import { coachAction, getCoachRoster, getPublicRoster, requireHead, rosterMessage, syncSigning, uuid } from "@/lib/roster/service";
import { career, games } from "@/lib/results/public";

type Admin = ReturnType<typeof createAdminClient>;
type Option = { name?: string; value?: string | number };
type Button = {type:2;style:1|2|3|4;label:string;custom_id:string};
export type CommandMessage = {content:string;components?:{type:1;components:Button[]}[]};
const website = (path: string) => {
  const value = process.env.NEXT_PUBLIC_SITE_URL;
  if (!value) return "Open the NHBA website.";
  const base = new URL(value);
  if (base.protocol !== "https:" && base.protocol !== "http:") return "Open the NHBA website.";
  return new URL(path,base.origin).toString();
};
const discordId = /^\d{15,22}$/;
const clean = (s:unknown) => String(s??"").replace(/[@`*_~|<>\\]/g,"").replace(/[\r\n]/g," ").slice(0,120);
const message = (content:string):CommandMessage => ({content});
function optionsFor(id:string):CommandMessage["components"] {
  return [{type:1,components:[{type:2,style:3,label:"Accept",custom_id:"nhba:accept:"+id},{type:2,style:4,label:"Decline",custom_id:"nhba:decline:"+id}]}];
}
async function identity(admin:Admin, player:string) {
  if (!discordId.test(player)) return null;
  const {data,error}=await admin.from("player_identities").select("auth_user_id,discord_user_id,roblox_username,player_slug,verified_at,discord_role_synced_at")
    .eq("discord_user_id",player).maybeSingle();
  if(error) throw new Error("Identity unavailable");
  return data;
}
async function schoolFor(admin:Admin, query:string) {
  const {data,error}=await admin.from("schools").select("id,name,slug,region,division").eq("is_active",true);
  if(error) throw new Error("Directory unavailable");
  const val=query.trim().toLowerCase();
  const matches=data.filter(s=>[s.name.toLowerCase(),s.slug.toLowerCase(),s.name.toLowerCase().replace(/ high school$/,"")].includes(val));
  return matches.length===1 ? matches[0] : null;
}
async function postToChannel(envKey:string, text:string) {
  const token=process.env.DISCORD_BOT_TOKEN, channel=process.env[envKey], guild=process.env.DISCORD_GUILD_ID;
  if(!token||!channel||!discordId.test(channel)||!guild) return false;
  const headers={Authorization:"Bot "+token,"Content-Type":"application/json"};
  const response=await fetch("https://discord.com/api/v10/channels/"+channel,{headers,redirect:"error"});
  if(!response.ok) return false;
  const target=await response.json();
  if(target.guild_id!==guild||![0,5].includes(target.type)) return false;
  const sent=await fetch("https://discord.com/api/v10/channels/"+channel+"/messages",{method:"POST",headers,redirect:"error",body:JSON.stringify({content:text.slice(0,1900),allowed_mentions:{parse:[]}})});
  return sent.ok;
}
async function dmOffer(player:string, school:string, offerId:string) {
  const token=process.env.DISCORD_BOT_TOKEN;
  if(!token || !discordId.test(player) || !uuid.test(offerId)) return false;
  const headers={Authorization:"Bot "+token,"Content-Type":"application/json"};
  try {
    const channel=await fetch("https://discord.com/api/v10/users/@me/channels",{method:"POST",headers,redirect:"error",body:JSON.stringify({recipient_id:player})});
    if(!channel.ok) return false;
    const {id}=await channel.json();
    if(typeof id!=="string" || !discordId.test(id)) return false;
    const sent=await fetch("https://discord.com/api/v10/channels/"+id+"/messages",{method:"POST",headers,redirect:"error",
      body:JSON.stringify({content:"NHBA signing offer from "+clean(school)+". Review within 48 hours: "+website("/portal"),components:optionsFor(offerId),allowed_mentions:{parse:[]}})});
    return sent.ok;
  }catch{return false;}
}
export async function offerDecision(actor:string, customId:string):Promise<CommandMessage> {
  const match=/^nhba:(accept|decline):([a-f0-9-]{36})$/i.exec(customId);
  if(!match || !uuid.test(match[2]) || !discordId.test(actor)) return message("Invalid offer.");
  const action=match[1].toLowerCase();
  const admin=createAdminClient();
  const access=await getDiscordAccess(actor);
  if(!access.discordId || access.discordId!==actor) return message("Link your Discord and Roblox accounts: "+website("/register"));
  if(action==="accept" && (process.env.DISCORD_VERIFIED_ROLE_ID!==roles.eligible || !access.roleIds.includes(roles.eligible))) return message("Confirm your Eligible role before accepting.");
  const player=await identity(admin,actor);
  if(!player?.verified_at) return message("Verification required.");
  const {data:offer,error}=await admin.from("signing_offers").select("school,issuer").eq("id",match[2]).eq("player",player.auth_user_id).eq("status","pending").gt("expires_at",new Date().toISOString()).maybeSingle();
  if(error || !offer) return message("Offer expired, unavailable, or already processed. "+website("/portal"));
  let issuer=access;
  if(action==="accept") {
    try{issuer=await requireHead(offer.issuer,offer.school);}catch{return message("School authorization unavailable. Contact staff.");}
  }
  const {data,error:err}=await admin.rpc("recruit",{p_access:rpcAccess(issuer),p_actor:actor,p_action:action,p_id:match[2]});
  if(err) return message(rosterMessage(err.message));
  if(action==="decline") return message("Offer declined.");
  const synced=await syncSigning(admin,data,offer.school).catch(()=>false);
  return message(synced?"Signed. Your Discord school role is active.":"Signed. Discord school role sync is pending. "+website("/portal"));
}
export async function executeCommand(actor:string,name:string,options:Option[]=[]):Promise<CommandMessage> {
  const opt=(key:string)=>String(options.find(o=>o.name===key)?.value??"");
  const admin=createAdminClient();
  if(name==="cmds") return message("**NHBA commands**\nPlayer: /verify /profile /stats /offers /eligibility /syncroles /roster /schedule /rankings /gameinfo\nCoach: /sign /release /rescind /myteam /tryouts /pregame /reportgame\nStaff: /syncschools /inspect /leaguecontrols /suspend /unsuspend /forfeit /announce");
  if(name==="verify") return message("Connect Discord and Roblox to become Eligible: "+website("/register"));
  if(name==="profile" || name==="stats") {
    const player=await identity(admin,opt("player")||actor);
    if(!player?.verified_at || !player.player_slug || !player.roblox_username) return message("No verified public player profile found.");
    const link=website("/players/"+player.player_slug);
    if(name==="profile") return message(clean(player.roblox_username)+" · NHBA player profile\n"+link);
    const result=career((await games({player:player.player_slug})).items,player.player_slug);
    if(!result || !result.totals.appearances) return message(clean(player.roblox_username)+" has no verified appearances yet. "+link);
    const t=result.totals,n=t.appearances;
    return message("**"+clean(player.roblox_username)+" · Career stats**\n"+n+" GP · "+(t.points/n).toFixed(1)+" PPG · "+(t.rebounds/n).toFixed(1)+" RPG · "+(t.Assists/n).toFixed(1)+" APG\n"+link);
  }
  if(name==="roster") {
    const school=await schoolFor(admin,opt("school"));
    if(!school) return message("Enter an active NHBA school name or slug. "+website("/schools"));
    const roster=await getPublicRoster(school.slug);
    if(!roster) return message("Roster unavailable.");
    return message("**"+clean(school.name)+"**\nHead Coach: "+clean(roster.headCoach??"Vacant")+"\n"+(roster.players.map(p=>clean(p.displayName)).join("\n")||"No signed players yet.")+"\n"+website("/schools/"+school.slug));
  }
  if(name==="schedule" || name==="gameinfo") {
    const game=opt("game");
    if(name==="gameinfo" && !uuid.test(game)) return message("Enter the game ID from the website.");
    const result=await games(name==="gameinfo"?{game}:{});
    const school=opt("school") ? await schoolFor(admin,opt("school")):null;
    if(opt("school")&&!school) return message("School not found.");
    const entries=result.items.filter(g=>!school||[g.home.slug,g.away.slug].includes(school.slug))
      .filter(g=>name==="gameinfo"||!g.score).sort((a,b)=>a.round-b.round).slice(0,8);
    return message(entries.length?entries.map(g=>"**"+clean(g.home.name)+" vs "+clean(g.away.name)+"** · Week "+g.round+" · "+g.status+(g.score?" · "+g.score.home+"–"+g.score.away:"")+(g.tipoff?" · <t:"+Math.floor(Date.parse(g.tipoff)/1000)+":f>":"")+"\n"+website("/games/"+g.id)).join("\n"): "No matching games assigned yet. "+website("/schedule"));
  }
  if(name==="rankings") {
    const {data,error}=await admin.rpc("current_rankings");
    if(error) throw new Error("Rankings unavailable");
    if(!data || !Array.isArray(data.standings)) return message("No weekly rankings have been published yet. "+website("/rankings"));
    const region=opt("region");
    const {data:teams,error:membershipError}=await admin.from("season_teams").select("school,competition_region").eq("season",data.season);
    if(membershipError) throw new Error("Membership unavailable");
    type Ranking={id:string;position:number;school:{name:string};rating:number};
    const entries=(data.standings as Ranking[]).filter(r=>!region||teams.some(t=>t.school===r.id&&t.competition_region===region)).slice(0,10);
    return message("**Published rankings · Week "+data.week+"**\n"+entries.map(r=>r.position+". "+clean(r.school.name)+" — "+Math.round(r.rating)).join("\n")+"\n"+website("/rankings"));
  }
  const access=await getDiscordAccess(actor);
  if(!access.discordId || access.discordId!==actor) return message("Link your Discord account on the NHBA website first. "+website("/register"));
  if(name==="offers") {
    const {data,error}=await admin.from("signing_offers").select("id,school,expires_at").eq("player",access.authId).eq("status","pending").gt("expires_at",new Date().toISOString()).order("expires_at").limit(5);
    if(error) throw new Error("Offers unavailable");
    if(!data.length) return message("No pending offers. "+website("/portal"));
    return {content:"**Your pending offers**\n"+data.map((o,i)=>(i+1)+". "+clean(o.school)+" · expires <t:"+Math.floor(Date.parse(o.expires_at)/1000)+":R>").join("\n")+"\nMore offers: "+website("/portal"),
      components:data.map((o,i)=>({type:1,components:[{type:2,style:3,label:"Accept "+(i+1),custom_id:"nhba:accept:"+o.id},{type:2,style:4,label:"Decline "+(i+1),custom_id:"nhba:decline:"+o.id}]}))};
  }
  if(name==="eligibility" || name==="inspect") {
    if(name==="inspect" && !hasCapability(access,"moderation") && !hasCapability(access,"administration")) return message("Authorized staff only.");
    const player=await identity(admin,name==="eligibility"?actor:opt("player"));
    if(!player?.verified_at || !player.player_slug) return message("Verified player not found.");
    const [signing,suspension,restricted]=await Promise.all([
      admin.from("team_signings").select("school").eq("player_auth_user_id",player.auth_user_id).eq("status","active").maybeSingle(),
      admin.from("suspension_balance").select("remaining").eq("player",player.player_slug).gt("remaining",0),
      admin.rpc("player_restricted",{p_player:player.player_slug})]);
    if(signing.error||suspension.error||restricted.error) throw new Error("Eligibility unavailable");
    const remaining=suspension.data.reduce((sum,r)=>sum+Number(r.remaining),0);
    return message("**"+clean(player.roblox_username)+" · Eligibility**\nSchool: "+clean(signing.data?.school??"Unsigned")+"\nSuspension games remaining: "+remaining+"\n"+(restricted.data?"Eligibility under staff review.":remaining?"Suspension active.":"No recorded suspension or review restriction.")+"\n"+website("/portal"));
  }
  if(name==="sign"||name==="release"||name==="rescind") {
    if(!access.isHeadCoach||!access.school) return message("Current Head Coach and exactly one mapped school role required. "+clean(access.coachIssue??"Check your coach portal.")+" "+website("/coach"));
    const player=opt("player");
    if(!discordId.test(player)) return message("Choose a Discord player.");
    if(name==="release") {
      const member=await identity(admin,player);
      if(!member) return message("Verified player not found.");
      const {data,error}=await admin.from("team_signings").select("id").eq("school",access.school).eq("player_auth_user_id",member.auth_user_id).eq("status","active").maybeSingle();
      if(error||!data) return message("No active signing for this player at your school.");
      return message(await coachAction(access,"release",data.id));
    }
    const {data:app,error}=await admin.from("player_applications").select("id").eq("discord_user_id",player).eq("school",access.school).eq("status","pending").maybeSingle();
    if(error||!app) return message("No pending application at "+clean(access.school)+".");
    const result=await coachAction(access,name==="sign"?"offer":"revoke",app.id);
    if(name==="rescind") return message(result);
    const {data:offer}=await admin.from("signing_offers").select("id").eq("application_id",app.id).eq("status","pending").maybeSingle();
    const sent=offer?await dmOffer(player,access.school,offer.id):false;
    return message(result+(sent?" Discord DM delivered.":" Discord DM unavailable; the player can use /offers or the portal."));
  }
  if(name==="myteam"||name==="reportgame"||name==="tryouts") {
    if(!access.isHeadCoach||!access.school) return message("Current Head Coach and school roles required. "+website("/coach"));
    if(name==="reportgame") return message("Open your assigned game reporting dashboard: "+website("/coach"));
    if(name==="tryouts") {
      const team=await getCoachRoster(access);
      if(!team.recruitmentOpen) return message("Recruitment is closed for your school.");
      const details=opt("details").trim();
      if(!details||details.length>1000) return message("Enter tryout details (up to 1000 characters).");
      const posted=await postToChannel("DISCORD_TRYOUTS_CHANNEL_ID","**NHBA tryouts · "+clean(access.school)+"**\n"+details+"\nApply: "+website("/register"));
      return message(posted?"Tryout announcement published.":"Tryout channel unavailable. No announcement was confirmed.");
    }
    const team=await getCoachRoster(access);
    return message("**"+clean(access.school)+"**\n"+team.players.map(p=>clean(p.name)).join("\n")+"\nPending applications: "+team.applications.length+"\nOffers "+(team.recruitmentOpen?"open":"closed")+" · Releases "+(team.releaseOpen?"open":"closed")+"\n"+website("/coach"));
  }
  if(name==="pregame") {
    const game=opt("game");
    if(!uuid.test(game)||!access.authId) return message("Enter a valid game ID.");
    const {data:ctx,error}=await admin.rpc("result_command",{p_access:rpcAccess(access),p_actor:access.authId,p_game:game,p_action:"context"});
    if(error||!ctx||(!ctx.side&&!ctx.canRule)||!["assigned","proposed","scheduled"].includes(ctx.state)) return message("Assigned coach or independent reviewer required for an upcoming game.");
    const {data:schools,error:directoryError}=await admin.from("schools").select("name,slug").in("slug",[ctx.home,ctx.away]);
    const home=schools?.find(s=>s.slug===ctx.home),away=schools?.find(s=>s.slug===ctx.away);
    if(directoryError||!home||!away) throw new Error("School unavailable");
    const {data:roster,error:rosterError}=await admin.rpc("game_roster",{p_home:home.name,p_away:away.name});
    if(rosterError||!Array.isArray(roster)) throw new Error("Roster unavailable");
    type Member={side:string;suspensions:string[];restricted:boolean};
    const members=roster as Member[];
    if(members.some(m=>!m||!["home","away"].includes(m.side)||!Array.isArray(m.suspensions))) throw new Error("Roster unavailable");
    const count=(side:string)=>members.filter(m=>m.side===side&&!m.suspensions.length&&!m.restricted).length;
    return message("**Pregame eligibility**\n"+clean(home.name)+": "+count("home")+" eligible\n"+clean(away.name)+": "+count("away")+" eligible\n"+(count("home")>=5&&count("away")>=5?"Both schools have at least five eligible players.":"Insufficient eligible players. Do not start.")+"\n"+website("/coach"));
  }
  if(name==="syncroles") {
    const member=await identity(admin,actor);
    if(!member?.verified_at||process.env.DISCORD_VERIFIED_ROLE_ID!==roles.eligible) return message("Verify your Roblox account first: "+website("/register"));
    const result=await grantVerifiedPlayerRole(actor);
    if(!result.ok) return message("Could not sync your Eligible role. Contact staff.");
    const {error}=await admin.from("player_identities").update({discord_role_synced_at:new Date().toISOString()}).eq("auth_user_id",member.auth_user_id).eq("discord_user_id",actor);
    return message(error?"Eligible role granted; record update pending.":"Eligible role synchronized.");
  }
  if(name==="leaguecontrols") {
    if(!access.isStaff) return message("Staff only.");
    const {data,error}=await admin.from("league_controls").select("operation,scope,enabled").eq("scope","league");
    if(error) throw new Error("Controls unavailable");
    return message("**League controls**\n"+data.map(r=>clean(r.operation)+": "+(r.enabled?"OPEN":"CLOSED")).join("\n")+"\n"+website("/staff"));
  }
  if(name==="announce") {
    if(!access.isLeadership) return message("Founder or Overseer required.");
    const details=opt("details").trim();
    if(!details||details.length>1500) return message("Enter announcement text (up to 1500 characters).");
    return message(await postToChannel("DISCORD_ANNOUNCEMENTS_CHANNEL_ID","**NHBA announcement**\n"+details)?"Announcement published.":"Announcements channel unavailable. No announcement was confirmed.");
  }
  if(name==="suspend"||name==="forfeit"||name==="unsuspend") {
    if(!access.isLeadership||!access.authId) return message("Founder or Overseer required.");
    if(name==="unsuspend") return message("Review the suspension in the staff portal. Removing a role does not reverse a recorded suspension. "+website("/staff"));
    const reason=opt("details").trim();
    if(!reason||reason.length>1500) return message("Document evidence or decision reason.");
    if(name==="forfeit") {
      const game=opt("game");
      if(!uuid.test(game)) return message("Enter a valid game ID.");
      const {error}=await admin.rpc("staff_case_command",{p_access:rpcAccess(access),p_actor:access.authId,p_action:"create",p_kind:"incident",p_game:game,p_evidence:"Forfeit review: "+reason.slice(0,1484)});
      return message(error?"Could not create forfeit review. Check the game and staff permissions.":"Forfeit review opened. No result or Elo changed. "+website("/staff"));
    }
    const member=await identity(admin,opt("player")),caseId=opt("case"),games=Number(opt("games"));
    if(!member?.player_slug||!uuid.test(caseId)||!Number.isSafeInteger(games)||games<1||games>100) return message("Choose a verified player, open case ID, and positive game count.");
    const {data:record,error:readError}=await admin.from("league_cases").select("id,player,kind,status").eq("id",caseId).eq("player",member.player_slug).eq("status","open").maybeSingle();
    if(readError||!record||!["moderation","integrity"].includes(record.kind)) return message("An open moderation or integrity case for this player is required.");
    const {error}=await admin.rpc("issue_case_suspension",{p_access:rpcAccess(access),p_actor:access.authId,p_case:caseId,p_games:games,p_reason:reason});
    return message(error?"Suspension unavailable. Check the case and authorization.":"Suspension recorded and case closed. "+website("/staff"));
  }
  return message("That NHBA command is not available.");
}
