"use client";

import { useEffect, useState } from "react";
import type { StatisticsData, Summary } from "@/lib/results/public";
import type { Feed } from "./feed";
import type { VerifiedScore } from "./games";

export function usePublicFeed<T>(url: string): Feed<T> {
  const [snapshot,setSnapshot] = useState<{ url:string; feed:Feed<T> }>();
  const [attempt,setAttempt] = useState(0);
  useEffect(()=>{
    const controller = new AbortController();
    let pending = false;
    async function refresh() {
      if (pending || document.hidden) return;
      pending = true;
      try {
        const res = await fetch(url,{cache:"no-store", signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])});
        if (!res.ok) throw new Error();
        const {items,season} = await res.json();
        if (!Array.isArray(items)) throw new Error();
        if (!controller.signal.aborted) setSnapshot({url, feed:season === null ? {status:"unpublished"} : {status:"ready",items}});
      } catch {
        if (!controller.signal.aborted) setSnapshot({url, feed:{status:"error",retry() {
          setSnapshot(undefined);
          setAttempt(n=>n+1);
        }}});
      } finally { pending = false; }
    }
    void refresh();
    const timer = window.setInterval(refresh,60000);
    document.addEventListener("visibilitychange",refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange",refresh);
    };
  },[url,attempt]);
  return snapshot?.url === url ? snapshot.feed : {status:"loading"};
}

export function project<T,U>(feed: Feed<T>, select:(items:readonly T[])=>U[]): Feed<U> {
  return feed.status === "ready" ? {status:"ready",items:select(feed.items)} : feed;
}

export function useStats(region = "All regions",division = "All divisions",stage = "All stages",season?:number) {
  const params = new URLSearchParams({view:"stats"});
  if (region !== "All regions") params.set("region",region);
  if (division !== "All divisions") params.set("division",division);
  if (stage !== "All stages") params.set("stage",stage);
  if (season !== undefined) params.set("season",String(season));
  return usePublicFeed<StatisticsData>("/api/games?"+params);
}

export function useGames(season?:number) {
  return usePublicFeed<Summary>(season===undefined ? "/api/games" : "/api/games?season="+season);
}

export function useSeasons() {
  return usePublicFeed<{season:number;archived:boolean}>("/api/games?view=seasons");
}

export function scores(items:readonly Summary[]): VerifiedScore[] {
  return items.flatMap(g => g.score ? [{
    ...g, verified:true as const, kind:g.score.kind, homeScore:g.score.home,
    awayScore:g.score.away, completedAt:g.score.completedAt,
  }] : []).sort((a,b)=>Date.parse(b.completedAt)-Date.parse(a.completedAt));
}
