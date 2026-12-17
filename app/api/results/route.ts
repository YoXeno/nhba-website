import { rpcAccess } from "@/lib/portal-access";
import { combineExports, digest, fields, points, type Line } from "@/lib/results/box-score";
import { authorizedPost, databaseError, failure, reply } from "@/lib/results/http";

const actions = new Set(["context","propose","confirm","start","preview","submit","correct","dispute","reject","previewCorrection","history",
  "flag","verify","forfeit","double-forfeit","ffl","choose","replay"]);

function boxScore(report: { home: number; away: number; lines: Line[] }) {
  return {
    home: report.home, away: report.away,
    lines: report.lines.map(line => ({
      username: line.username, side: line.side, points: points(line),
      ...Object.fromEntries(fields.map(field => [field, line[field]])),
    })),
  };
}

export async function POST(request: Request) {
  return authorizedPost(request, async (admin, actor, body, access) => {
    const { game, action, version, reason } = body;
    if (action === "assigned" || action === "review") {
      const staff = action === "review";
      if (staff ? !access.isStaff : (!access.isHeadCoach || !access.school || !access.schoolRoleId)) return failure(403, "Access denied.");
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
        .select("id,week,stage,home,away,tipoff,proposed_by,version,state,candidate,result,rejection_note,choice")
        .eq("season", number).order("week");
      const { data, error } = await (staff
        ? query.in("state",["pending","disputed","rejected","verified","corrected"])
        : query.or(`home.eq.${team!.id},away.eq.${team!.id}`));
      if (error) return failure(503, "Games unavailable.");
      const school = (id: string) => {
        const row = schools.data.find(s => s.id === id);
        if (!row) throw new Error("Missing school");
        return { name: row.name, slug: row.slug };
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
          segmentQuarters:g.candidate?.segmentQuarters,
          canStart: g.state === "scheduled" && g.week <= closed_week + 1 && Date.parse(g.tipoff) <= Date.now(),
          report: report ? boxScore(report) : null,
        };
      });
      return reply({ school: name, season: number, games, nextWeek:leadership ? closed_week+1 : undefined });
    }
    if (typeof game !== "string" || !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(game) ||
        typeof action !== "string" || !actions.has(action) ||
        (reason !== undefined && (typeof reason !== "string" || reason.length > 1500))) {
      return failure(400,"Invalid game or decision.");
    }
    if (!access.isStaff && !["context","propose","confirm","start","preview","submit","dispute","choose"].includes(action)) {
      return failure(403, "Staff required.");
    }
    const args = { p_access: rpcAccess(access), p_actor: actor, p_game: game };
    const { data: ctx, error } = await admin.rpc("result_command", { ...args, p_action: "context" });
    if (error) return databaseError(error);
    if (action === "history") {
      if (!ctx.canRule) return failure(403, "An independent reviewer is required.");
      const events = await admin.from("game_events").select("version,action,state,created_at,reason")
        .eq("game_id",game).order("version",{ascending:false});
      return events.error ? failure(503,"History unavailable.") : reply({ events: events.data });
    }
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
          review: report.review, violations: report.violations });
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
    }
    else if (action === "ffl") data.materialImpact = body.materialImpact === true;
    const result = await admin.rpc("result_command", {
      ...args, p_action: action, p_version: version, p_reason: reason ?? null,
      p_data: data, p_originals: originals, p_hash: digest([action, version, reason, data]),
    });
    if (result.error?.message === "short_roster") return failure(409, "Each school needs five eligible players at tipoff.");
    if (result.error?.message === "not_due") return failure(409, "Check the tipoff time and previous week's closure.");
    return result.error ? databaseError(result.error) : reply(result.data);
  });
}
