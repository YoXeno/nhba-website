"use client";

import { useEffect, useState } from "react";
import { FieldSelect } from "../league-ui";
import { divisions, regions } from "../schools/use-schools";
import { project } from "../league-data/live";
import { type Feed } from "../league-data/feed";
import { Rankings, type Ranking } from "../league-data/tables";
import SchoolBrowser from "../schools/school-browser";

export function useRankings(limit = 32): Feed<Ranking> {
  const [feed, setFeed] = useState<Feed<Ranking>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let busy = false;
    function refresh() {
      if (busy || document.hidden) return;
      busy = true;
      fetch("/api/rankings?scope=national", { signal: AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]), cache: "no-store" })
      .then(async r => {
        if (!r.ok) throw new Error();
        const { release, items } = await r.json();
        if (!Array.isArray(items) || (release === null ? items.length !== 0 :
          !release || items.length !== 32 || items.some((row: Ranking, index: number) =>
            row.position !== index+1 || !Number.isFinite(row.rating) || !row.school?.name ||
            !/^[a-z0-9-]+$/.test(row.school.slug)))) throw new Error();
        if (!controller.signal.aborted) setFeed(release ? { status: "ready", items: items.slice(0,limit) } : { status: "unpublished" });
      })
      .catch(() => {
        if (!controller.signal.aborted) setFeed({ status:"error", retry() {
          setFeed({ status:"loading" }); setAttempt(n=>n+1);
        } });
      }).finally(()=>{ busy = false; });
    }
    refresh();
    const timer = window.setInterval(refresh,60000);
    document.addEventListener("visibilitychange",refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange",refresh);
    };
  }, [attempt,limit]);
  return feed;
}

export function usePublishedField(region:string,division:string,regional=false) {
  const feed = useRankings();
  return project(feed,rows=>{
    const filtered=rows.filter(r=>(region==="All regions" || r.region===region) && (division==="All divisions" || r.division===division));
    if (!regional || region==="All regions") return filtered;
    return filtered.map(r=>({...r,position:(division==="All divisions" ? r.regionRank : r.regionalDivisionRank) ?? r.position,record:r.regionalRecord ?? r.record}))
      .sort((a,b)=>a.position-b.position);
  });
}

export default function Published() {
  const [region,setRegion]=useState("All regions");
  const [division,setDivision]=useState("All divisions");
  const feed = usePublishedField(region,division,true);
  return <>
    {feed.status==="ready" && <section>
      <div className="league-controls">
        <FieldSelect label="Region" options={["All regions",...regions]} value={region} onChange={setRegion} />
        <FieldSelect label="Division" options={divisions} value={division} onChange={setDivision} />
      </div>
      <p className="league-copy mt-3">{region==="All regions" ? "National ranks follow published Elo and the approved tiebreakers." : "Regional standings use weighted regular-season win percentage. Division II wins against Division I count 1.25 and losses count 0.75. Records remain unweighted."}</p>
    </section>}
    <Rankings feed={feed} regional={region!=="All regions"} pending={<SchoolBrowser rankings />} />
  </>;
}
