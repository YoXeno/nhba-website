import { rpcAccess } from "@/lib/portal-access";
import { combineExports, digest } from "@/lib/results/box-score";
import { authorizedPost, databaseError, failure, reply } from "@/lib/results/http";

const actions = new Set(["context","propose","confirm","start","submit","correct","dispute",
  "flag","verify","forfeit","double-forfeit","ffl","choose","replay"]);

export async function POST(request: Request) {
  return authorizedPost(request, async (admin, actor, body, access) => {
    const { game, action, version, reason } = body;
    if (typeof game !== "string" || !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(game) ||
        typeof action !== "string" || !actions.has(action) ||
        (reason !== undefined && (typeof reason !== "string" || reason.length > 1500))) {
      return failure(400,"Invalid game or decision.");
    }
    if (!access.isStaff && !["context","propose","confirm","start","submit","dispute","choose"].includes(action)) {
      return failure(403, "Staff required.");
    }
    const args = { p_access: rpcAccess(access), p_actor: actor, p_game: game };
    const { data: ctx, error } = await admin.rpc("result_command", { ...args, p_action: "context" });
    if (error) return databaseError(error);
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
    if (action === "submit" || action === "correct") {
      if (!ctx.roster) return failure(409,"Capture the tipoff roster first.");
      originals = body.exports;
      Object.assign(data,combineExports(originals,ctx));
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
    return result.error ? databaseError(result.error) : reply(result.data);
  });
}
