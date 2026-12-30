import { createAdminClient } from "@/lib/supabase/admin";
import { failure, reply } from "@/lib/results/http";

type Entry = { id:string; position: number; school: { name: string; slug: string }; rating: number; wins: number; losses: number;
  regionalWins:number;regionalLosses:number;weightedWins:number;weightedLosses:number;weightedWinPct:number|null;regionRank:number;regionalDivisionRank:number };

export async function GET(request: Request) {
  const scope = new URL(request.url).searchParams.get("scope");
  if (scope && scope !== "national") return failure(400,"Only national releases are available.");
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("current_rankings");
    if (error?.code === "PGRST202" || (!error && !data)) return reply({ release: null, items: [] });
    if (error || !Array.isArray(data.standings) || data.standings.length !== 32) throw new Error();
    const directory = await admin.from("season_teams").select("school,competition_region,competition_division").eq("season",data.season);
    if (directory.error) throw directory.error;
    const schools = new Map(directory.data.map(s=>[s.school,s]));
    return reply({
      release: { season: data.season, week: data.week, publishedAt: data.publishedAt },
      items: data.standings.map((r: Entry) => {
        const school = schools.get(r.id);
        if (!school) throw new Error("Missing season membership");
        return {
          position: r.position, region:school.competition_region,
          division:"Division "+school.competition_division, school: { name: r.school.name, slug: r.school.slug },
          rating: Math.round(r.rating * 100)/100, record: r.wins + "–" + r.losses,
          regionalRecord:r.regionalWins===undefined ? null : r.regionalWins+"–"+r.regionalLosses,
          weightedWins:r.weightedWins,weightedLosses:r.weightedLosses,weightedWinPct:r.weightedWinPct,
          regionRank:r.regionRank,regionalDivisionRank:r.regionalDivisionRank,
        };
      }),
    });
  } catch { return failure(503,"Rankings unavailable."); }
}
