import { rpcAccess } from "@/lib/portal-access";
import { authorizedPost, databaseError, failure, reply } from "@/lib/results/http";

export async function POST(request: Request) {
  return authorizedPost(request, async (admin, actor, { action, season, week }, access) => {
    if (!access.isLeadership) return failure(403, "Leadership required.");
    if (typeof season !== "number" || !Number.isSafeInteger(season) || season < 1 ||
        (action !== "initialize" && action !== "close") ||
        (action === "close" && (typeof week !== "number" || !Number.isSafeInteger(week) || week<1))) {
      return failure(400, "Invalid season action.");
    }
    const args = { p_access: rpcAccess(access), p_actor: actor, p_season: season };
    const { error } = action === "initialize"
      ? await admin.rpc("start_competition", args)
      : await admin.rpc("close_competition_week", { ...args, p_week: week });
    return error ? databaseError(error) : reply({ ok: true });
  });
}
