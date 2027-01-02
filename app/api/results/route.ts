import { after } from "next/server";
import { dispatchGameNotifications } from "@/lib/game-notifications";
import { rpcAccess } from "@/lib/portal-access";
import { combineExports, digest, fields, points, type Line, type Member, type SegmentReport } from "@/lib/results/box-score";
import { authorizedPost, databaseError, failure, reply } from "@/lib/results/http";
import { hasCapability } from "@/lib/discord-policy";

const actions = new Set(["context","pregame","propose","confirm","start","preview","submit","correct","dispute","reject","previewCorrection","history",
  "flag","verify","forfeit","double-forfeit","ffl","choose","replay","reschedule","segments"]);

function boxScore(report: { home: number; away: number; lines: Line[] },includePlayer=false) {
  return {
    home: report.home, away: report.away,
    lines: report.lines.map(line => ({
      ...(includePlayer ? {player:line.player,zeroLine:fields.every(field=>line[field]===0)} : {}), username: line.username, side: line.side, points: points(line),
      ...Object.fromEntries(fields.map(field => [field, line[field]])),
    })),
  };
}

export async function POST(request: Request) {
  return authorizedPost(request, async (admin, actor, body, access) => {
    const { game, action, version, reason } = body;
    if (action === "assigned" || action === "review") {
      const staff = action === "review";
      if (staff ? !hasCapability(access,"review_stats") : (!access.isHeadCoach || !access.school || !access.schoolRoleId)) return failure(403, "Access denied.");
      const [season, schools] = await Promise.all([
        admin.from("competition_seasons").select("season,closed_week").eq("archived", false).maybeSingle(),
        admin.from("schools").select("id,name,slug,discord_role_id,is_active"),
      ]);
      if (season.error || schools.error) return failure(503, "Schedule unavailable.");
      const team = schools.data.find(s => s.name === access.school && s.is_active && s.discord_role_id === access.schoolRoleId);
      if (!staff && !team) return failure(403, "School assignment changed.");
      const name = staff ? null : team?.name;
      const leadership = staff && access.isLeadership;
      if (!season.data) {
        if (!leadership) return reply({ school:name, season:null, games:[] });
        const last = await admin.from("competition_seasons").select("season").order("season",{ascending:false}).limit(1).maybeSingle();
        if (last.error) return failure(503,"Season history unavailable.");
        return reply({ school:name, season:null, games:[], initialize:(last.data?.season ?? 0)+1 });
      }
      const { season: number, closed_week } = season.data;
      const query = admin.from("competition_games")
        .select("id,week,stage,home,away,tipoff,proposed_by,version,state,candidate,result,rejection_note,choice,completed_at,advance_school,started_at")
        .eq("season", number).order("week");
      const [{data,error},deadlineRead] = await Promise.all([staff ? query : query.or(`home.eq.${team!.id},away.eq.${team!.id}`),
        admin.from("competition_deadlines").select("week,deadline,extended_until").eq("season",number)]);
      if (error || deadlineRead.error) return failure(503, "Games unavailable.");
      if (staff && closed_week===0 && data.length===0 && deadlineRead.data.length===0) {
        return reply({school:name,season:number,games:[],schedulePaused:true,
          initialize:leadership ? number : undefined,leadership,
          readOnly:!hasCapability(access,"routine_results")});
      }
      const resetCandidate=leadership && closed_week===0 && data.length>0 &&
        data.every(g=>g.stage==="regular" && g.state==="assigned" && g.version===0 && !g.tipoff && !g.result);
      const resetCheck=resetCandidate ? await admin.rpc("can_reset_competition_schedule",{p_season:number}) : null;
      const resetGame=resetCheck?.data===true && !resetCheck.error ? data[0].id : undefined;
      const deadlines=new Map(deadlineRead.data.map(d=>[d.week,d.extended_until??d.deadline]));
      const activeDeadline=deadlines.get(closed_week+1);
      const opening=closed_week>0 && closed_week<19 && activeDeadline
        ? await admin.rpc("week_time_actionable",{p_season:number,p_week:closed_week+1,p_time:activeDeadline}) : null;
      if(opening?.error) return failure(503,"Calendar unavailable.");
      const deadlineStale=opening?.data===false;
      const school = (id: string) => {
        const row = schools.data.find(s => s.id === id);
        if (!row) throw new Error("Missing school");
        return { id:row.id,name: row.name, slug: row.slug };
      };
      const games = data.filter(g => staff || g.home === team?.id || g.away === team?.id).map(g => {
        const report = g.result ?? g.candidate;
        return {
          id: g.id, week: g.week, stage: g.stage, version: g.version, state: g.state,
          home: school(g.home), away: school(g.away), tipoff: g.tipoff,
          side: staff ? null : g.home === team?.id ? "home" : "away", proposedBy: g.proposed_by,
          rejection: g.state === "rejected" ? g.rejection_note : null,
          violations: g.candidate?.violations ?? [], choice: g.choice, complete: g.candidate?.complete,
          review: g.candidate?.review, quarters: g.candidate?.quarters, duration:g.candidate?.duration,
          segmentQuarters:g.candidate?.segmentQuarters, segmentEndings:g.candidate?.segmentEndings,
          elapsedSeconds:g.candidate?.elapsedSeconds, segmentCount:g.candidate?.segmentReports?.length,
          deadline:deadlines.get(g.week)??null, completedAt:g.completed_at, advanceSchool:g.advance_school,
          canProtest:!staff && Boolean(g.completed_at) && Date.now()-Date.parse(g.completed_at)<=86400000 && ["pending","verified","corrected","forfeited","double-forfeited"].includes(g.state),
          canForfeit: leadership && g.week <= closed_week+1 &&
            ["assigned","proposed","scheduled","playing","pending","disputed"].includes(g.state) &&
            !g.candidate?.violations?.length && !g.candidate?.review,
          canReschedule: leadership && g.week>closed_week && ["proposed","scheduled"].includes(g.state) &&
            !g.started_at && !g.result && !g.candidate,
          canStart: g.state === "scheduled" && g.week <= closed_week + 1 && Date.parse(g.tipoff) <= Date.now() &&
            deadlines.has(g.week) && Date.parse(deadlines.get(g.week))>=Date.now(),
          report: report ? boxScore(report,staff) : null,
        };
      });
      const nextWeek = closed_week+1;
      const weekGames = data.filter(g => g.week === nextWeek);
      const unresolved = data.filter(g => g.week <= nextWeek && (!g.result || (g.stage!=="regular" && g.result.kind==="double-forfeit" && !g.advance_school))).length;
      const expected=({15:16,16:8,17:8,18:4,19:2} as Record<number,number>)[nextWeek]??16;
      const lastPlayoff=Math.max(14,...data.filter(g=>g.stage!=="regular").map(g=>g.week));
      const bracket=staff && lastPlayoff>14 ? await admin.rpc("playoff_consistent",{p_season:number,p_through:lastPlayoff}) : null;
      if (bracket?.error) return failure(503,"Bracket unavailable.");
      const progress = staff ? {
        closedWeek:closed_week, week:nextWeek, assigned:weekGames.length,
        official:weekGames.filter(g=>g.result).length, unresolved,
        canClose:nextWeek<=19 && weekGames.length===expected && unresolved===0 && bracket?.data!==false,
        deadline:deadlines.get(nextWeek)??null, bracketHeld:bracket?.data===false,
        ...(deadlineStale ? {deadlineStale:true} : {}),
        ...(nextWeek===20 ? {archiveReadyAt:new Date(Math.max(...data.map(g=>Date.parse(g.completed_at)||0))+86400000).toISOString()} : {}),
      } : undefined;
      return reply({ school: name, season: number, games, progress, nextWeek:leadership ? nextWeek : undefined,
        leadership,resetGame,canExtend:staff&&hasCapability(access,"operations"),readOnly:staff&&!hasCapability(access,"routine_results") });
    }
    if (typeof game !== "string" || !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(game) ||
        typeof action !== "string" || !actions.has(action) ||
        (reason !== undefined && (typeof reason !== "string" || reason.length > 1500))) {
      return failure(400,"Invalid game or decision.");
    }
    if (!access.isStaff && !["context","pregame","propose","confirm","start","preview","submit","dispute","choose"].includes(action)) {
      return failure(403, "Staff required.");
    }
    const args = { p_access: rpcAccess(access), p_actor: actor, p_game: game };
    const { data: ctx, error } = await admin.rpc("result_command", { ...args, p_action: "context" });
    if (error) return databaseError(error);
    if (action === "pregame") {
      if (!ctx.side && !ctx.canRule) return failure(403,"Assigned coach or independent staff required.");
      if (!["assigned","proposed","scheduled"].includes(ctx.state)) return failure(409,"Game already started or resolved.");
      const {data:schools,error:directoryError} = await admin.from("schools").select("name,slug")
        .in("slug",[ctx.home,ctx.away]);
      const home = schools?.find(s=>s.slug===ctx.home);
      const away = schools?.find(s=>s.slug===ctx.away);
      if (directoryError || !home || !away) return failure(503,"School assignment unavailable.");
      const roster = await admin.rpc("game_roster",{p_home:home.name,p_away:away.name});
      if (roster.error || !Array.isArray(roster.data)) return failure(503,"Eligibility unavailable.");
      const rows = roster.data as Pick<Member,"side"|"suspensions"|"restricted">[];
      if (rows.some(m=>!m || !["home","away"].includes(m.side) || !Array.isArray(m.suspensions))) {
        return failure(503,"Eligibility unavailable.");
      }
      const counts = (side:string) => {
        const members = rows.filter(m=>m.side===side);
        return {signedVerified:members.length,eligible:members.filter(m=>!m.suspensions.length&&!m.restricted).length};
      };
      return reply({home:counts("home"),away:counts("away")});
    }
    if (action === "segments") {
      if (!access.isStaff || (!ctx.canReview && !ctx.canRule)) return failure(403,"An independent reviewer is required.");
      if (ctx.version!==version) return failure(409,"Game changed. Refresh the schedule.");
      const reports=ctx.candidate?.segmentReports as SegmentReport[]|undefined;
      if (!Array.isArray(reports)) return reply({items:[]});
      return reply({items:reports.map(report=>({...boxScore(report),comparison:report.comparison}))});
    }
    if (action === "history") {
      if (!ctx.canRule) return failure(403, "An independent reviewer is required.");
      const events = await admin.from("game_events").select("version,action,state,created_at,reason")
        .eq("game_id",game).order("version",{ascending:false});
      return events.error ? failure(503,"History unavailable.") : reply({ events: events.data });
    }
    if(action==="reschedule" && (!access.isLeadership || !ctx.canResolve)) return failure(403,"Independent Founder or Overseer required.");
    if (["previewCorrection","correct","verify","reject"].includes(action) && !ctx.canRule) {
      return failure(403, "An independent reviewer is required.");
    }
    if (["preview", "submit"].includes(action) &&
        (!access.isHeadCoach || !access.school || !ctx.side)) return failure(403, "Assigned head coach required.");
    if (action === "context") {
      return reply({ state: ctx.state, version: ctx.version, home: ctx.home, away: ctx.away,
        side: ctx.side, canRule: ctx.canRule, choice: ctx.choice,
        candidate: ctx.candidate && { home: ctx.candidate.home, away: ctx.candidate.away,
          quarters: ctx.candidate.quarters, complete: ctx.candidate.complete, review: ctx.candidate.review,
          segmentEndings:ctx.candidate.segmentEndings, elapsedSeconds:ctx.candidate.elapsedSeconds,
          violations: ctx.candidate.violations, lines: boxScore(ctx.candidate).lines } });
    }
    if (typeof version !== "number" || !Number.isSafeInteger(version) || version<0) return failure(400,"Missing version.");
    const data: Record<string, unknown> = {};
    let originals: unknown = null;
    if (["preview","submit","correct","previewCorrection"].includes(action)) {
      if (!ctx.roster) return failure(409,"Capture the tipoff roster first.");
      originals = body.exports;
      const report = combineExports(originals,ctx,body.timing);
      if (action === "preview" || action === "previewCorrection") {
        const states = action === "preview" ? ["playing","rejected"] : ["verified","corrected","pending","disputed"];
        if (!states.includes(ctx.state) || ctx.version !== version) return failure(409,"Game changed. Refresh the schedule.");
        return reply({ ...boxScore(report), quarters: report.quarters, complete: report.complete,
          review: report.review, violations: report.violations,
          ...("segmentEndings" in report ? {segmentEndings:report.segmentEndings,elapsedSeconds:report.elapsedSeconds} : {}) });
      }
      Object.assign(data,report);
    } else if (action === "propose") {
      if (typeof body.tipoff !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(body.tipoff) ||
          !Number.isFinite(Date.parse(body.tipoff))) return failure(400,"Include a timestamp with offset.");
      data.tipoff = body.tipoff;
    } else if (action === "forfeit" || action === "flag") {
      const key = action === "forfeit" ? "winner" : "side";
      if (body[key] !== "home" && body[key] !== "away") return failure(400,"Choose a school.");
      data[key] = body[key];
    } else if (action === "choose") {
      if (body.choice !== "replay" && body.choice !== "ffl") return failure(400,"Invalid choice.");
      data.choice = body.choice;
    } else if (action === "verify") {
      if (typeof body.mercy !== "boolean") return failure(400, "Confirm the mercy decision.");
      data.mercy = body.mercy;
      if (body.participants!==undefined) {
        if (!Array.isArray(body.participants) || body.participants.length>30 || !body.participants.every(id=>typeof id==="string" && /^[a-f\d-]{36}$/i.test(id))) return failure(400,"Invalid participation evidence.");
        data.participants=body.participants;
      }
    }
    else if (action === "ffl") {
      data.materialImpact = body.materialImpact === true;
      for (const key of ["statisticsEvidence","footageEvidence"]) if (typeof body[key]==="string" && body[key].length<=1500) data[key]=body[key];
    }
    if (action==="forfeit" || action==="double-forfeit") {
      data.noShow=body.noShow===true;
      if (data.noShow) {
        if (typeof body.evidence!=="string" || !body.evidence.trim() || body.evidence.length>1500) return failure(400,"Document no-show evidence.");
        data.evidence=body.evidence;
      }
    }
    const result = await admin.rpc("result_command", {
      ...args, p_action: action, p_version: version, p_reason: reason ?? null,
      p_data: data, p_originals: originals, p_hash: digest([action, version, reason, data]),
    });
    if (result.error?.message === "short_roster") return failure(409, "Each school needs five eligible players at tipoff.");
    if (result.error?.message === "not_due") return failure(409, "Check the tipoff time and previous week's closure.");
    if (result.error?.message === "no_show_not_due") return failure(409,"No-show rulings require a missed confirmed tipoff or an expired deadline after the week opened. Unaccepted proposals and dates before the previous week closed do not count.");
    if (result.error?.message === "protest_deadline") return failure(409,"The 24-hour coach protest window has closed.");
    if (!result.error) after(async () => { await dispatchGameNotifications(game).catch(() => undefined); });
    return result.error ? databaseError(result.error) : reply(result.data);
  });
}
