import { rpcAccess } from "@/lib/portal-access";
import { combineExports, digest, fields, points, type Line } from "@/lib/results/box-score";
import { authorizedPost, databaseError, failure, reply } from "@/lib/results/http";

const actions = new Set(["context","propose","confirm","start","preview","submit","correct","dispute",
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
    if (action === "assigned") {
      if (!access.isHeadCoach || !access.school || !access.schoolRoleId) return failure(403, "Head coach required.");
      const [season, schools] = await Promise.all([
        admin.from("competition_seasons").select("season,closed_week").eq("archived", false).maybeSingle(),
        admin.from("schools").select("id,name,slug,discord_role_id,is_active"),
      ]);
      if (season.error || schools.error) return failure(503, "Schedule unavailable.");
      const team = schools.data.find(s => s.name === access.school && s.is_active && s.discord_role_id === access.schoolRoleId);
      if (!team) return failure(403, "School assignment changed.");
      if (!season.data) return reply({ school: team.name, season: null, games: [] });
      const { season: number, closed_week } = season.data;
      const { data, error } = await admin.from("competition_games")
        .select("id,week,stage,home,away,tipoff,proposed_by,version,state,candidate,result")
        .eq("season", number).or(`home.eq.${team.id},away.eq.${team.id}`).order("week");
      if (error) return failure(503, "Games unavailable.");
      const school = (id: string) => {
        const row = schools.data.find(s => s.id === id);
        if (!row) throw new Error("Missing school");
        return { name: row.name, slug: row.slug };
      };
      const games = data.filter(g => g.home === team.id || g.away === team.id).map(g => {
        const report = g.result ?? g.candidate;
        return {
          id: g.id, week: g.week, stage: g.stage, version: g.version, state: g.state,
          home: school(g.home), away: school(g.away), tipoff: g.tipoff,
          side: g.home === team.id ? "home" : "away", proposedBy: g.proposed_by,
          canStart: g.state === "scheduled" && g.week <= closed_week + 1 && Date.parse(g.tipoff) <= Date.now(),
          report: report ? boxScore(report) : null,
        };
      });
      return reply({ school: team.name, season: number, games });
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
    if (["preview", "submit"].includes(action) &&
        (!access.isHeadCoach || !access.school || !ctx.side)) return failure(403, "Assigned head coach required.");
    if (action === "context") {
      return reply({ state: ctx.state, version: ctx.version, home: ctx.home, away: ctx.away,
        side: ctx.side, canRule: ctx.canRule, choice: ctx.choice,
        candidate: ctx.candidate && { home: ctx.candidate.home, away: ctx.candidate.away,
          quarters: ctx.candidate.quarters, complete: ctx.candidate.complete, review: ctx.candidate.review,
          violations: ctx.candidate.violations, lines: ctx.candidate.lines } });
    }
    if (typeof version !== "number" || !Number.isSafeInteger(version) || version<0) return failure(400,"Missing version.");
    const data: Record<string, unknown> = {};
    let originals: unknown = null;
    if (action === "preview" || action === "submit" || action === "correct") {
      if (!ctx.roster) return failure(409,"Capture the tipoff roster first.");
      originals = body.exports;
      const report = combineExports(originals,ctx);
      if (action === "preview") {
        if (ctx.state !== "playing" || ctx.version !== version) return failure(409,"Game changed. Refresh the schedule.");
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
    } else if (action === "verify") data.mercy = body.mercy === true;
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
