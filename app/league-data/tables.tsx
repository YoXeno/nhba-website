import Link from "next/link";
import { FeedPanel, SchoolName, type FeedProps, type PublicSchool } from "./feed";

export type Ranking = {
  region?: string;
  division?: string;
  position: number;
  school: PublicSchool;
  record: string | null;
  rating: number | null;
  regionalRecord?:string|null;
  weightedWinPct?:number|null;
  regionRank?:number;
  regionalDivisionRank?:number;
};

export type Statistic = {
  id: string;
  position: number | null;
  name: string;
  value: number | null;
  unit: string;
  games?: number;
  attempts?: number;
};

export function Rankings({ feed, pending, compact = false, regional = false }: FeedProps<Ranking> & { compact?: boolean; regional?:boolean }) {
  return (
    <FeedPanel feed={feed} pending={pending} label="rankings" empty="No ranked schools in this view.">
      {(rows) => (
        <table className="feed-table">
          <caption className="sr-only">Published school rankings</caption>
          <thead>
            <tr>
              <th scope="col"><span className="max-sm:sr-only">Rank</span><span aria-hidden="true" className="sm:hidden">#</span></th>
              <th scope="col">School</th>
              {!compact && <th scope="col"><span className="max-sm:sr-only">Record</span><span aria-hidden="true" className="sm:hidden">W–L</span></th>}
              {regional && <th scope="col"><span className="max-sm:sr-only">Weighted Win %</span><span aria-hidden="true" className="sm:hidden">Wtd. win %</span></th>}
              <th scope="col">Elo</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ school, position, record, rating, weightedWinPct }) => (
              <tr key={school.slug}>
                <td>{position}</td>
                <th scope="row"><SchoolName school={school} /></th>
                {!compact && <td>{record ?? "—"}</td>}
                {regional && <td>{weightedWinPct==null ? "—" : (weightedWinPct*100).toFixed(2)+"%"}</td>}
                <td>{rating ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </FeedPanel>
  );
}

export function Statistics({ feed, pending, category, subject }: FeedProps<Statistic> & {
  category: string;
  subject: "Player" | "Team";
}) {
  return (
    <FeedPanel feed={feed} pending={pending} label="statistics" empty="No verified statistics in this view.">
      {(rows) => (
        <div className="overflow-x-auto">
          <table className="feed-table">
            <caption className="sr-only">{subject} leaderboard · {category}</caption>
            <thead>
              <tr>
                <th scope="col">Rank</th><th scope="col">{subject}</th>
                {rows[0].games !== undefined && <th scope="col">Games played</th>}
                {rows[0].attempts !== undefined && <th scope="col">Attempts</th>}
                <th scope="col">{category}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ id, name, position, value, unit, games, attempts }) => (
                <tr key={id}>
                  <td>{position ?? "—"}</td>
                  <th scope="row"><Link className="feed-school" prefetch={false}
                    href={(subject==="Player" ? "/players/" : "/schools/")+encodeURIComponent(id)}>{name}</Link></th>
                  {games !== undefined && <td>{games}</td>}
                  {attempts !== undefined && <td>{attempts}</td>}
                  <td>{value == null ? "N/A" : <>{value}{unit && unit !== "%" ? " " : ""}{unit}</>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </FeedPanel>
  );
}
