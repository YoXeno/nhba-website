"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { EmptyPanel, LeaguePage } from "../../league-ui";
import type { Feed, PublicSchool } from "../../league-data/feed";
import { SchoolRoster, type PublicPlayer } from "../../league-data/players";
import { Schedule, Scores } from "../../league-data/games";
import { project, scores, useGames } from "../../league-data/live";
import { Rankings } from "../../league-data/tables";
import { useRankings } from "../../rankings/published";
import { SchoolError, SchoolLoading } from "../school-states";
import { locationOf, useSchools } from "../use-schools";

const back = { href: "/schools", label: "Schools" };

function PublishedRoster({ school }: { school: PublicSchool }) {
  const [roster, setRoster] = useState<{ feed: Feed<PublicPlayer>; headCoach?: string | null }>({
    feed: { status: "loading" },
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    let active = true;

    async function load() {
      try {
        const response = await fetch(`/api/schools/${encodeURIComponent(school.slug)}/roster`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error();
        const { players, headCoach } = await response.json();
        if (!Array.isArray(players) || !(headCoach === null || typeof headCoach === "string")) throw new Error();
        if (active) setRoster({ feed: { status: "ready", items: players }, headCoach });
      } catch {
        if (active) setRoster({ feed: { status: "error" } });
      } finally {
        window.clearTimeout(timeout);
      }
    }
    void load();
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [school.slug, attempt]);

  function retry() {
    setRoster({ feed: { status: "loading" } });
    setAttempt((number) => number + 1);
  }

  return (
    <section className="league-block min-w-0" aria-labelledby="team-roster">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="league-heading" id="team-roster">Team roster</h2>
        {roster.feed.status === "ready" && (
          <p className="league-copy wrap-anywhere">
            Head coach <strong className="ml-2 text-white">{roster.headCoach ?? "Not listed"}</strong>
          </p>
        )}
      </div>
      <SchoolRoster
        school={school}
        feed={roster.feed.status === "error" ? { status: "error", retry } : roster.feed}
        pending={null}
      />
      <Link className="text-link" href="/players">Player directory<span aria-hidden="true">↗</span></Link>
    </section>
  );
}

function SchoolCompetition({school}:{school:PublicSchool}) {
  const games = useGames();
  const rankings = useRankings();
  const own = project(games,items=>items.filter(g=>g.home.slug===school.slug || g.away.slug===school.slug));
  const upcoming = project(own,items=>items.filter(g=>!g.score).sort((a,b)=>a.round-b.round));
  const results = project(own,items=>scores(items));
  const record = project(rankings,items=>items.filter(r=>r.school.slug===school.slug));
  return <section aria-labelledby="team-overview" className="space-y-5">
    <h2 className="league-heading" id="team-overview">Team overview</h2>
    <section className="league-block min-w-0">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="eyebrow">Published weekly record and Elo</h3>
        <Link className="text-link" href="/rankings">View rankings ↗</Link>
      </div>
      <Rankings feed={record} pending={<p className="league-copy">Weekly rankings are pending publication.</p>} />
    </section>
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="league-heading">Assigned matchups</h3>
        <Link className="text-link" href="/schedule">League schedule ↗</Link>
      </div>
      <Schedule feed={upcoming} pending={<EmptyPanel title="School matchups pending">Assigned games will appear when the season schedule is published.</EmptyPanel>} />
    </section>
    <section className="space-y-3">
      <h3 className="league-heading">Official results</h3>
      <Scores feed={results} pending={<EmptyPanel title="No verified results">Approved scores will appear here.</EmptyPanel>} />
    </section>
  </section>;
}

function SchoolProfile() {
  const { slug } = useParams<{ slug: string }>();
  const { status, schools, retry } = useSchools();
  const school = schools.find((entry) => entry.slug === slug);

  if (!school) {
    return (
      <LeaguePage eyebrow="NHBA directory" title="School profile" description="Explore the NHBA school directory." back={back}>
        {status === "loading" ? <SchoolLoading /> : status === "error" ? <SchoolError retry={retry} /> : (
          <EmptyPanel title="School not found">
            This school isn’t listed in the active directory. <Link href="/schools">Browse all schools</Link>
          </EmptyPanel>
        )}
      </LeaguePage>
    );
  }

  return (
    <LeaguePage
      eyebrow={`${school.region} region · ${school.division}`}
      title={school.name}
      description={locationOf(school)}
      back={back}
    >
      <PublishedRoster key={school.slug} school={school} />
      <SchoolCompetition school={school} />
      <section className="border-t border-white/10 pt-6">
        <h2 className="league-heading">Regional competition</h2>
        <p className="league-copy mt-2 max-w-2xl">
          The regular season pairs each school with the other seven schools in its region
          twice, once at home and once away.
        </p>
        <Link className="text-link" href="/championships">Road to nationals <span aria-hidden="true">↗</span></Link>
      </section>
    </LeaguePage>
  );
}

export default function SchoolProfilePage() {
  return (
    <Suspense fallback={<main className="page-container py-12"><SchoolLoading /></main>}>
      <SchoolProfile />
    </Suspense>
  );
}
