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
};

export function Rankings({ feed, pending, compact = false, regional = false }: FeedProps<Ranking> & { compact?: boolean; regional?:boolean }) {
  return (
    <FeedPanel feed={feed} pending={pending} label="rankings" empty="No ranked schools in this view.">
      {(rows) => (
        <table className="feed-table">
          <caption className="sr-only">Published school rankings</caption>
          <thead>
            <tr>
              <th scope="col">Rank</th>
              <th scope="col">School</th>
              {!compact && <th scope="col">Record</th>}
              {regional && <th scope="col">Weighted Win %</th>}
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
        <table className="feed-table">
          <caption className="sr-only">{subject} leaderboard · {category}</caption>
          <thead>
            <tr><th scope="col">Rank</th><th scope="col">{subject}</th><th scope="col">{category}</th></tr>
          </thead>
          <tbody>
            {rows.map(({ id, name, position, value, unit }) => (
              <tr key={id}>
                <td>{position ?? "—"}</td>
                <th scope="row"><Link className="feed-school" prefetch={false}
                  href={(subject==="Player" ? "/players/" : "/schools/")+encodeURIComponent(id)}>{name}</Link></th>
                <td>{value == null ? "—" : <>{value}{unit && unit !== "%" ? " " : ""}{unit}</>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </FeedPanel>
  );
}
