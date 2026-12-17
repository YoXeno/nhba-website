"use client";

import { useEffect, useState } from "react";
import { type Feed } from "../league-data/feed";
import { Rankings, type Ranking } from "../league-data/tables";
import SchoolBrowser from "../schools/school-browser";

export function useRankings(limit = 32): Feed<Ranking> {
  const [feed, setFeed] = useState<Feed<Ranking>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/rankings?scope=national", { signal: controller.signal, cache: "no-store" })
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
      });
    return () => controller.abort();
  }, [attempt,limit]);
  return feed;
}

export default function Published() {
  const feed = useRankings();
  return <Rankings feed={feed} pending={<SchoolBrowser rankings />} />;
}
