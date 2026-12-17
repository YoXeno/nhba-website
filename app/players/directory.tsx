"use client";

import type { ReactNode } from "react";
import { PlayerDirectory } from "../league-data/players";
import { project, useStats } from "../league-data/live";

export default function Directory({pending}:{pending:ReactNode}) {
  const data = useStats();
  const feed = project(data,([stats])=>stats.players.map(p=>({
    slug:p.slug, displayName:p.displayName, school:p.school, jerseyNumber:null, position:null,
  })).sort((a,b)=>a.displayName.localeCompare(b.displayName)));
  return <>
    {feed.status === "ready" && <p className="league-copy">Players in approved box scores this season, with their most recent school.</p>}
    <PlayerDirectory feed={feed} pending={pending} />
  </>;
}
