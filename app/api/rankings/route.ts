import { createAdminClient } from "@/lib/supabase/admin";
import { failure, reply } from "@/lib/results/http";

type Entry = { position: number; school: { name: string; slug: string }; rating: number; wins: number; losses: number };

export async function GET(request: Request) {
  const scope = new URL(request.url).searchParams.get("scope");
  if (scope && scope !== "national") return failure(400,"Only national releases are available.");
  try {
    const { data, error } = await createAdminClient().rpc("current_rankings");
    if (error?.code === "PGRST202" || (!error && !data)) return reply({ release: null, items: [] });
    if (error || !Array.isArray(data.standings) || data.standings.length !== 32) throw new Error();
    return reply({
      release: { season: data.season, week: data.week, publishedAt: data.publishedAt },
      items: data.standings.map((r: Entry) => ({
        position: r.position, school: { name: r.school.name, slug: r.school.slug },
        rating: Math.round(r.rating * 100)/100, record: r.wins + "–" + r.losses,
      })),
    });
  } catch { return failure(503,"Rankings unavailable."); }
}
