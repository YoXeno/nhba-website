"use client";

import { Suspense, use } from "react";
import type { Game } from "@/lib/results/public";
import { LeaguePage } from "../../league-ui";
import { FeedPanel, SchoolName } from "../../league-data/feed";
import { BoxScore } from "../../league-data/box-score";
import { usePublicFeed } from "../../league-data/live";

function GameDetail({ params }: { params:Promise<{id:string}> }) {
  const {id} = use(params);
  const feed = usePublicFeed<Game>("/api/games?game="+encodeURIComponent(id));
  return <FeedPanel feed={feed} pending={null} label="this matchup" empty="Game unavailable.">
    {([g])=><section className="league-block min-w-0 space-y-5">
      <p className="eyebrow">Season {g.season} · {g.stage} · Week {g.round} · {g.status}</p>
      <h2 className="league-heading"><SchoolName school={g.away} /> at <SchoolName school={g.home} /></h2>
      {g.score ? <>
        <p className="font-bold">Final · {g.away.name} {g.score.away} – {g.home.name} {g.score.home}</p>
        {g.score.kind === "played" ? <BoxScore game={g} report={g.score} />
          : <p>Official decision · {g.score.kind.toUpperCase()}. No player statistics recorded.</p>}
      </> : <p>{g.tipoff ? "Tipoff · "+new Date(g.tipoff).toLocaleString() + " (local time)" : "Tipoff pending confirmation"}</p>}
    </section>}
  </FeedPanel>;
}

export default function GamePage({params}:{params:Promise<{id:string}>}) {
  return <LeaguePage title="Game center" eyebrow="NHBA competition" back={{href:"/schedule",label:"Schedule"}}
    description="Game status refreshes every minute. Scores and player statistics appear after staff approval.">
    <Suspense fallback={<p role="status">Loading matchup…</p>}><GameDetail params={params} /></Suspense>
  </LeaguePage>;
}
