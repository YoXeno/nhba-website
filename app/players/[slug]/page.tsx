import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { games, career, validSlug } from "@/lib/results/public";
import { LeaguePage } from "../../league-ui";
import { SchoolName } from "../../league-data/feed";

type Props = { params:Promise<{slug:string}> };

async function Profile({params}:Props) {
  const slug = (await params).slug.toLowerCase();
  if (!validSlug.test(slug)) notFound();
  const result = await games({player:slug}).catch(()=>null);
  if (!result) return <p role="alert">Career statistics are unavailable. Please refresh to try again.</p>;
  const player = career(result.items,slug);
  if (!player) notFound();
  const {totals:t,log} = player;
  return <>
    <section className="league-block">
      <h2 className="league-heading wrap-anywhere">{player.username}</h2>
      <p className="league-copy">Career totals across approved box scores · Most recent school <SchoolName school={log[0].game[log[0].line.side]} /></p>
      <dl className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {Object.entries({"Box-score appearances":t.appearances,Points:t.points,Rebounds:t.rebounds,Assists:t.Assists,
          PPG:t.appearances ? (t.points/t.appearances).toFixed(1) : "—",RPG:t.appearances ? (t.rebounds/t.appearances).toFixed(1) : "—",APG:t.appearances ? (t.Assists/t.appearances).toFixed(1) : "—",Steals:t.Steals,Blocks:t.Blocks,
          Turnovers:t.Turnovers,Fouls:t.Fouls,"Plus / minus":t.PlusMinus,"2PT":t.TwosMade+"/"+t.TwosAttempted,
          "3PT":t.ThreesMade+"/"+t.ThreesAttempted,"FT":t.FreeThrowsMade+"/"+t.FreeThrowsAttempted})
          .map(([k,v])=><div key={k}><dt className="eyebrow">{k}</dt><dd className="text-xl font-bold">{v}</dd></div>)}
      </dl>
    </section>
    <section className="min-w-0">
      <h2 className="league-heading mb-4">Game log</h2>
      <div className="overflow-x-auto" tabIndex={0}>
        <table className="feed-table whitespace-nowrap">
          <thead><tr>{["Season / Week","School","Opponent","Score","PTS","REB","AST","STL","BLK","TO","+/-"].map(c=>
            <th key={c} scope="col">{c}</th>)}</tr></thead>
          <tbody>{log.map(({game:g,line:p})=>{
            const other = p.side === "home" ? "away" : "home";
            return <tr key={g.id}>
              <th scope="row"><Link className="feed-school" href={"/games/"+g.id} prefetch={false}>{g.season} / {g.round} · {g.stage} ↗</Link></th>
              <td><SchoolName school={g[p.side]} /></td><td><SchoolName school={g[other]} /></td>
              <td>{g.score?.[p.side]}–{g.score?.[other]}</td>
              {[p.points,p.OffensiveRebounds+p.DefensiveRebounds,p.Assists,p.Steals,p.Blocks,p.Turnovers,p.PlusMinus]
                .map((n,i)=><td key={i}>{n}</td>)}
            </tr>;
          })}</tbody>
        </table>
      </div>
    </section>
  </>;
}

export default function CareerPage({params}:Props) {
  return <LeaguePage eyebrow="NHBA players" title="Player career" description="Only approved games appear in the career log."
    back={{href:"/players",label:"Players"}}>
    <Suspense fallback={<p role="status">Loading player…</p>}><Profile params={params} /></Suspense>
  </LeaguePage>;
}
