import { games, statistics, summary, validSlug } from "@/lib/results/public";
import { failure, reply } from "@/lib/results/http";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const game = params.get("game");
  const stats = params.get("view") === "stats";
  if (game !== null && !validSlug.test(game)) return failure(400,"Invalid game.");
  try {
    if (game) {
      const {items} = await games({game});
      return items.length ? reply({items}) : failure(404,"Game unavailable.");
    }
    const { season, items } = await games({stats});
    if (!season) return reply({season:null,items:[]});
    if (stats) return reply({season,items:[statistics(items,params.get("region"),params.get("division"))]});
    return reply({season,items:items.map(summary)});
  } catch {
    return failure(503,"Competition unavailable.");
  }
}
