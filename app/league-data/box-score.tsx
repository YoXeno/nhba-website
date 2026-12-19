import Link from "next/link";
import type { Stats } from "@/lib/results/box-score";
import type { PublicSchool } from "./feed";

export type Report = {
  home: number; away: number;
  lines: (Stats & { player?: string; username: string; side: "home" | "away"; points: number; zeroLine?:boolean;participated?:boolean })[];
};

export function BoxScore({ game, report }: { game: { home:PublicSchool; away:PublicSchool }; report: Report }) {
  return <div className="space-y-4">
    {(["home", "away"] as const).map(side => {
      const lines = report.lines.filter(line => line.side === side);
      return <section key={side}>
        <h4 className="mb-2 font-bold">{game[side].name} · {side} · {report[side]} points</h4>
        {!!lines.length && <div className="overflow-x-auto" tabIndex={0}>
          <table className="w-full text-right text-sm whitespace-nowrap" aria-label={game[side].name + " box score"}>
            <thead className="text-slate-300"><tr>
              <th className="text-left">Player</th>
              {["PTS","REB","AST","STL","BLK","TO","2PT","3PT","FT","OREB","DREB","PF","+/-"].map(column =>
                <th className="px-2 py-2" key={column}>{column}</th>)}
            </tr></thead>
            <tbody>{lines.map(p => <tr key={p.player ?? p.username} className="border-t border-white/10">
              <th scope="row" className="text-left">{p.player
                ? <Link className="feed-school" prefetch={false} href={"/players/"+p.player}>{p.username}</Link>
                : p.username}</th>
              {[p.points, p.OffensiveRebounds + p.DefensiveRebounds, p.Assists, p.Steals, p.Blocks, p.Turnovers,
                p.TwosMade + "/" + p.TwosAttempted, p.ThreesMade + "/" + p.ThreesAttempted,
                p.FreeThrowsMade + "/" + p.FreeThrowsAttempted, p.OffensiveRebounds, p.DefensiveRebounds, p.Fouls,
                p.PlusMinus].map((value,i) => <td className="px-2 py-2" key={i}>{value}</td>)}
            </tr>)}</tbody>
          </table>
        </div>}
      </section>;
    })}
  </div>;
}
