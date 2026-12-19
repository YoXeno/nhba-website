import { games, seasons, statistics, summary, validSlug } from "@/lib/results/public";
import { failure, reply } from "@/lib/results/http";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const game = params.get("game");
  const stats = params.get("view") === "stats";
  const stage = params.get("stage");
  const selectedSeason = params.get("season");
  if (selectedSeason !== null && (!/^\d+$/.test(selectedSeason) || !Number.isSafeInteger(Number(selectedSeason)) || Number(selectedSeason)<1)) {
    return failure(400,"Invalid season.");
  }
  if (stage !== null && !["regular","regional","national"].includes(stage)) return failure(400,"Invalid competition stage.");
  if (game !== null && !validSlug.test(game)) return failure(400,"Invalid game.");
  try {
    if (params.get("view") === "seasons") return reply({items:await seasons()});
    if (game) {
      const {items} = await games({game});
      return items.length ? reply({items}) : failure(404,"Game unavailable.");
    }
    const { season, items } = await games({stats,season:selectedSeason === null ? undefined : Number(selectedSeason)});
    if (!season) return reply({season:null,items:[]});
    if (stats) {
      const {data,error}=await createAdminClient().from("stat_thresholds").select("fg_attempts,three_attempts,ft_attempts").single();
      if (error) throw error;
      return reply({season,items:[statistics(items,params.get("region"),params.get("division"),stage,data ?? undefined)]});
    }
    return reply({season,items:items.filter(g=>!stage || g.stage===stage).map(summary)});
  } catch {
    return failure(503,"Competition unavailable.");
  }
}
