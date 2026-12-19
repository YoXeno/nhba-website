import { rpcAccess } from "@/lib/portal-access";
import { hasCapability, type Capability } from "@/lib/discord-policy";
import { authorizedPost, databaseError, failure, reply } from "@/lib/results/http";
import { validSlug } from "@/lib/results/public";

const caseKinds:Record<string,Capability>={incident:"incident",correction:"review_stats",moderation:"moderation_report",integrity:"moderation",support:"support"};

export async function POST(request:Request) {
  return authorizedPost(request,async(admin,actor,body,access)=>{
    if (!access.isStaff) return failure(403,"Staff required.");
    const args={p_access:rpcAccess(access),p_actor:actor};
    const {action,kind,id,game,player,evidence,until,season,week,category,slot,fg,three,ft,games}=body;
    const reason=typeof evidence==="string" && evidence.trim().length>0 && evidence.length<=1500 ? evidence.trim() : null;
    const uuid=(v:unknown)=>typeof v==="string" && validSlug.test(v);
    const positive=(v:unknown)=>typeof v==="number" && Number.isSafeInteger(v) && v>0;
    const optionalId=(v:unknown)=>v===undefined || v===null || v==="" || uuid(v);
    if (action==="list") {
      const {data,error}=await admin.rpc("staff_case_command",{...args,p_action:"list"});
      if(error) return databaseError(error);
      const thresholds=access.isLeadership ? await admin.from("stat_thresholds").select("fg_attempts,three_attempts,ft_attempts").single() : null;
      return reply({items:data,thresholds:thresholds?.error ? null : thresholds?.data??null});
    }
    if (!reason) return failure(400,"Provide documented evidence or a decision reason.");
    if (["create","resolve","restrict","lift","suspend"].includes(String(action))) {
      if (action==="create") {
        if (typeof kind!=="string" || !Object.hasOwn(caseKinds,kind) || !hasCapability(access,caseKinds[kind])) return failure(403,"Report type unavailable.");
      } else if (!uuid(id) || (!access.isLeadership && !(action==="resolve" && hasCapability(access,"support")))) return failure(403,"Decision authority required.");
      if (!optionalId(game) || !optionalId(player) || (action==="restrict" && (typeof until!=="string" || !Number.isFinite(Date.parse(until))))) return failure(400,"Invalid case details.");
      const result=action==="suspend" ? (positive(games) ? await admin.rpc("issue_case_suspension",{...args,p_case:id,p_games:games,p_reason:reason}) : null) :
        await admin.rpc("staff_case_command",{...args,p_action:action,p_kind:kind??null,p_id:id||null,p_game:game||null,p_player:player||null,p_evidence:reason,p_until:until??null});
      return !result ? failure(400,"Enter a positive suspension length.") : result.error ? databaseError(result.error) : reply({ok:true});
    }
    if (action==="award") {
      if (!hasCapability(access,"awards")) return failure(403,"Award selection authority required.");
      if (!positive(season) || !Number.isInteger(week) || !positive(slot) || typeof category!=="string" || !uuid(player)) return failure(400,"Invalid award selection.");
      const {error}=await admin.rpc("select_league_award",{...args,p_season:season,p_week:week,p_category:category,p_slot:slot,p_player:player,p_reason:reason});
      return error ? databaseError(error) : reply({ok:true});
    }
    if (!access.isLeadership) return failure(403,"Leadership required.");
    if (action==="thresholds" && [fg,three,ft].every(v=>v===null || positive(v))) {
      const {error}=await admin.rpc("set_stat_thresholds",{...args,p_fg:fg,p_three:three,p_ft:ft,p_reason:reason});
      return error ? databaseError(error) : reply({ok:true});
    }
    if (action==="transferException" && positive(season) && uuid(player)) {
      const {error}=await admin.rpc("approve_transfer_exception",{...args,p_season:season,p_player:player,p_reason:reason});
      return error ? databaseError(error) : reply({ok:true});
    }
    return failure(400,"Invalid rule action.");
  });
}
