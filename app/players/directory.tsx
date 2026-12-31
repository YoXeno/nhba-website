"use client";

import { useState, type ReactNode } from "react";
import { PlayerDirectory } from "../league-data/players";
import { project, useStats } from "../league-data/live";

export default function Directory({ pending }: { pending: ReactNode }) {
  const data = useStats();
  const [query, setQuery] = useState("");
  const search = query.trim().toLowerCase();
  const feed = project(data, ([stats]) => stats.players
    .filter(player => [player.displayName, player.school?.name].some(field => field?.toLowerCase().includes(search)))
    .map(player => ({
      slug: player.slug, displayName: player.displayName, school: player.school, jerseyNumber: null, position: null,
    }))
    .sort((a,b) => a.displayName.localeCompare(b.displayName)));

  return <>
    {data.status === "ready" && !!data.items[0]?.players.length && (
      <div className="league-controls">
        <label className="league-field">
          <span>Search players</span>
          <input type="search" placeholder="Username or school" value={query} onChange={event => setQuery(event.target.value)} />
        </label>
        <p className="league-copy pb-3">Showing players from approved box scores with their most recent school.</p>
      </div>
    )}
    <PlayerDirectory feed={feed} pending={pending} />
  </>;
}
