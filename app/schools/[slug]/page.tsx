"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense } from "react";
import { EmptyPanel, LeaguePage } from "../../league-ui";
import { unpublished } from "../../league-data/feed";
import { SchoolRoster } from "../../league-data/players";
import { SchoolError, SchoolLoading } from "../school-states";
import { locationOf, useSchools } from "../use-schools";

const back = { href: "/schools", label: "Schools" };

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
      <section aria-labelledby="team-overview">
        <h2 className="league-heading" id="team-overview">Team overview</h2>
        <div className="league-grid mt-5">
          <article className="league-block flex flex-col items-start">
            <h3 className="eyebrow">Roster</h3>
            <SchoolRoster
              school={school}
              feed={unpublished}
              pending={<p className="league-copy mt-3">Players and coaches have yet to be published here.</p>}
            />
            <Link className="text-link" href="/players">Player directory<span aria-hidden="true">↗</span></Link>
          </article>
          {[
            ["Schedule", "School matchups are pending publication.", "/schedule", "League schedule"],
            ["Season record", "Verified results and ratings aren’t available here yet.", "/rankings", "View rankings"],
          ].map(([title, detail, href, action]) => (
            <article className="league-block flex flex-col items-start" key={title}>
              <h3 className="eyebrow">{title}</h3>
              <p className="league-copy mt-3">{detail}</p>
              <Link className="text-link" href={href}>{action}<span aria-hidden="true">↗</span></Link>
            </article>
          ))}
        </div>
      </section>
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
