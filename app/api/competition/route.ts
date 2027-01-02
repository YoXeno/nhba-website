import { rpcAccess } from "@/lib/portal-access";
import { authorizedPost, databaseError, failure, reply } from "@/lib/results/http";
import { hasCapability } from "@/lib/discord-policy";
import { validSlug } from "@/lib/results/public";
import { sundayDate } from "@/lib/results/calendar";

export async function POST(request: Request) {
  return authorizedPost(request, async (admin, actor, { action, season, week, until, reason, game, winner, repair, firstSunday }, access) => {
    const auth = {p_access:rpcAccess(access),p_actor:actor};
    const validReason = typeof reason==="string" && reason.trim().length>0 && reason.length<=1500;
    if (action==="extend") {
      if (!hasCapability(access,"operations")) return failure(403,"League operations required.");
      if (!Number.isSafeInteger(season) || !Number.isSafeInteger(week) || typeof until!=="string" || !Number.isFinite(Date.parse(until)) || !validReason) return failure(400,"Invalid extension.");
      const {error}=await admin.rpc("extend_competition_week",{...auth,p_season:season,p_week:week,p_until:until,p_reason:reason});
      return error ? databaseError(error) : reply({ok:true});
    }
    if (!access.isLeadership) return failure(403, "Leadership required.");
    if (action==="resetSchedule") {
      if (typeof season!=="number" || !Number.isSafeInteger(season) || season<1 ||
          typeof game!=="string" || !validSlug.test(game) || !validReason) return failure(400,"Invalid schedule reset.");
      const {data,error}=await admin.rpc("reset_competition_schedule",{...auth,p_season:season,p_expected_game:game,p_reason:reason});
      if (error?.message==="schedule_reset_conflict") return failure(409,"The schedule changed or has game activity. Refresh; only untouched schedules can be reset.");
      return error ? databaseError(error) : reply({ok:true,gamesRemoved:data});
    }
    if (action==="resolveDoubleForfeit") {
      if (typeof game!=="string" || !validSlug.test(game) || typeof winner!=="string" || !validSlug.test(winner) || !validReason) return failure(400,"A school and documented decision are required.");
      const {error}=await admin.rpc("resolve_playoff_double_forfeit",{...auth,p_game:game,p_winner:winner,p_reason:reason});
      return error ? databaseError(error) : reply({ok:true});
    }
    if (typeof season !== "number" || !Number.isSafeInteger(season) || season < 1 ||
        !["initialize","close","assignPlayoffs","archive"].includes(String(action)) ||
        (action === "close" && (typeof week !== "number" || !Number.isSafeInteger(week) || week<1))) {
      return failure(400, "Invalid season action.");
    }
    const args = { ...auth, p_season: season };
    if (action==="assignPlayoffs" || action==="archive") {
      if (repair===true && !validReason) return failure(400,"Repair requires a reason.");
      const {error}=action==="archive" ? await admin.rpc("archive_competition",args) :
        await admin.rpc("assign_playoffs",{...args,p_repair:repair===true,p_reason:reason ?? null});
      if(error?.message==="protest_window_open")return failure(409,"Wait until the final 24-hour coach protest window closes.");
      return error ? databaseError(error) : reply({ok:true});
    }
    if (action==="initialize" && !sundayDate(firstSunday)) return failure(400,"Choose the first Sunday deadline in Central time.");
    const { error } = action === "initialize"
      ? await admin.rpc("start_competition_on", {...args,p_first_sunday:firstSunday})
      : await admin.rpc("close_competition_week", { ...args, p_week: week });
    if(error?.message==="calendar_past") return failure(409,"The selected Sunday at 11 PM Central has passed. Choose a future deadline.");
    if(error?.message==="calendar_conflict") return failure(409,"The season calendar changed. Refresh before generating another schedule.");
    return error ? databaseError(error) : reply({ ok: true });
  });
}
