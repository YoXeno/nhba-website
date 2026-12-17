import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { fields, points, type Line, type Stats } from "@/lib/results/box-score";

export type School = { name: string; slug: string; division: string; region: string };
type Result = { home: number; away: number; kind: "played" | "ffl" | "forfeit" | "double-forfeit"; lines: Line[] };
type Row = {
  id: string; season: number; week: number; stage: "regular" | "regional" | "national";
  home: string; away: string; tipoff: string | null; completed_at: string | null;
  state: string; result: Result | null;
};
const statuses: Record<string,string> = {
  assigned: "Opponent Assigned", proposed: "Awaiting Confirmation", scheduled: "Scheduled",
  playing: "In progress", pending: "Under Review", disputed: "Under Review", rejected: "Under Review",
};

function publicGame(g: Row, schools: Map<string, School>) {
  const home = schools.get(g.home), away = schools.get(g.away);
  if (!home || !away) throw new Error("Incomplete matchup");
  const game = {
    id: g.id, season: g.season, round: g.week, stage: g.stage, home, away,
    tipoff: ["assigned","proposed"].includes(g.state) ? null : g.tipoff,
    status: statuses[g.state] ?? "Official",
  };
  const r = g.result;
  if (!r || !["verified","corrected","forfeited","double-forfeited"].includes(g.state)) {
    if (!statuses[g.state]) throw new Error("Missing decision");
    return { ...game, score: null };
  }
  if (!g.completed_at || ![r.home,r.away].every(n => Number.isSafeInteger(n) && n>=0)) throw new Error("Invalid score");
  const lines = r.kind === "played" ? r.lines.map(line => {
    const stats = {} as Stats;
    for (const field of fields) {
      if (!Number.isSafeInteger(line[field])) throw new Error("Invalid line");
      stats[field] = line[field];
    }
    return { player: line.player, username: line.username, side: line.side, points: points(stats), ...stats };
  }) : [];
  return { ...game, score: { home: r.home, away: r.away, kind: r.kind, completedAt: g.completed_at, lines } };
}

export type Game = ReturnType<typeof publicGame>;
export type Summary = Omit<Game,"score"> & { score: Omit<NonNullable<Game["score"]>,"lines"> | null };
export function summary({ score, ...game }: Game): Summary {
  return { ...game, score: score && { home: score.home, away: score.away, completedAt: score.completedAt, kind: score.kind } };
}

export const validSlug = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;

// The active schedule is bounded by the league format. Detail and career reads
// also cover archived seasons. Never read candidates, evidence or frozen rosters.
export async function games(filter: { game?: string; player?: string; stats?: boolean } = {}) {
  const admin = createAdminClient();
  let season: number | null = null;
  if (!filter.game && !filter.player) {
    const current = await admin.from("competition_seasons").select("season").eq("archived",false).maybeSingle();
    if (current.error) throw current.error;
    if (!current.data) return { season, items: [] };
    season = current.data.season;
  }
  const directory = await admin.from("schools").select("id,name,slug,region,division");
  if (directory.error) throw directory.error;
  const schools = new Map<string,School>(directory.data.map(s => [s.id, {
    name:s.name, slug:s.slug, region:s.region, division:"Division " + s.division,
  }]));
  const items: Game[] = [];
  const size = 500;
  for (let offset = 0; ; offset += size) {
    const query = admin.from("competition_games")
      .select("id,season,week,stage,home,away,state,tipoff,completed_at,result")
      .order("season",{ascending:false}).order("week",{ascending:false}).order("id");
    if (filter.game) query.eq("id",filter.game);
    if (filter.player) query.contains("result",{ lines:[{player:filter.player}] });
    if (season !== null) query.eq("season",season);
    if (filter.stats) query.not("result","is",null);
    const page = await query.range(offset,offset+size-1);
    if (page.error) throw page.error;
    for (const row of page.data) items.push(publicGame(row,schools));
    if (page.data.length < size) break;
  }
  return { season, items };
}

export function totals(lines: Stats[]) {
  const stats = {} as Stats;
  for (const field of fields) stats[field] = lines.reduce((n, line) => n + line[field], 0);
  return { ...stats, points:points(stats), rebounds:stats.OffensiveRebounds + stats.DefensiveRebounds };
}

export function career(items: Game[], slug: string) {
  const log = items.flatMap(game => {
    const line = game.score?.lines.find(p => p.player === slug);
    return line ? [{ game:summary(game), line }] : [];
  });
  return log.length ? { slug, username:log[0].line.username, log, totals:totals(log.map(entry=>entry.line)) } : null;
}

export function statistics(items: Game[], region: string | null, division: string | null) {
  const teams = new Map<string,{ school:School; wins:number; losses:number; scored:number; allowed:number }>();
  const players = new Map<string,{ slug:string; displayName:string; school:School; lines:Stats[] }>();
  for (const g of items) {
    const score = g.score;
    if (!score) continue;
    for (const side of ["home","away"] as const) {
      const school = g[side];
      if ((region && school.region !== region) || (division && school.division !== division)) continue;
      const team = teams.get(school.slug) ?? {school,wins:0,losses:0,scored:0,allowed:0};
      const against = score[side === "home" ? "away" : "home"];
      team.scored += score[side];
      team.allowed += against;
      if (score[side] > against) team.wins++;
      else team.losses++;
      teams.set(school.slug,team);
      for (const line of score.lines) {
        if (line.side !== side) continue;
        // Newest outing supplies the historical school and username.
        const player = players.get(line.player) ?? {
          slug:line.player, displayName:line.username, school, lines:[] as Stats[],
        };
        player.lines.push(line);
        players.set(line.player,player);
      }
    }
  }
  return {
    teams:Array.from(teams.values()),
    players:Array.from(players.values(),({lines,...profile})=>({...profile, totals:totals(lines)})),
  };
}
export type StatisticsData = ReturnType<typeof statistics>;
