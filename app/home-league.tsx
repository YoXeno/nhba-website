"use client";

import Link from "next/link";
import { project, scores, useGames } from "./league-data/live";
import { type Feed } from "./league-data/feed";
import { Schedule, Scores, type Matchup, type VerifiedScore } from "./league-data/games";
import { Rankings, type Ranking } from "./league-data/tables";
import { useRankings } from "./rankings/published";
import HomeShowcase from "./home-showcase";
import { useSchools } from "./schools/use-schools";
import Icon from "./icon-symbol";

type HomeLeagueProps = {
  upcoming?: Feed<Matchup>;
  results?: Feed<VerifiedScore>;
  rankings?: Feed<Ranking>;
};

export default function HomeLeague({
  upcoming: schedule, results: finals, rankings: provided,
}: HomeLeagueProps) {
  const games = useGames();
  const upcoming = schedule ?? project(games, items => items.filter(g => !g.score && g.status !== "Under Review")
    .sort((a,b) => (a.tipoff ? Date.parse(a.tipoff) : Infinity) - (b.tipoff ? Date.parse(b.tipoff) : Infinity) || a.round-b.round)
    .slice(0,2));
  const results = finals ?? project(games, items => scores(items).slice(0,2));
  const published = useRankings(5);
  const rankings = provided ?? published;
  const directory = useSchools();
  const feeds = [upcoming, results, rankings];
  const pending = feeds.every(feed => feed.status === "unpublished");
  const failed = feeds.every(feed => feed.status === "error");

  function retry() {
    const retries = new Set(feeds.map(feed => feed.status === "error" && feed.retry));
    retries.forEach(refresh => { if (refresh) refresh(); });
  }

  const panels = [
    {
      icon: "calendar", title: "Upcoming games", href: "/schedule", detail: "Round schedule and tipoff times",
      content: <Schedule feed={upcoming} pending={<p>The schedule hasn’t been released yet.</p>} />,
    },
    {
      icon: "ball", title: "Latest results", href: "/schedule#results", detail: "Final scores and box scores",
      content: <Scores feed={results} pending={<p>Scores will appear after review.</p>} />,
    },
    {
      icon: "ranking", title: "National rankings", href: "/rankings", detail: "School records and Elo ratings",
      content: <Rankings feed={rankings} compact pending={<p>Awaiting the next rankings release.</p>} />,
    },
  ] as const;

  return (
    <>
      <section className="section-block league-center" id="league-center" aria-labelledby="league-center-title">
        <div className="page-container">
          <div className="section-heading-row">
            <h2 className="section-title" id="league-center-title">League center</h2>
            <Link className="text-link" href="/statistics">View stats <Icon name="arrow" size={16} /></Link>
          </div>
          <div className="league-center-grid">
            {panels.map(({ icon, title, href, detail, content }) => (
              <article className="league-panel" key={href}>
                <h3>
                  <Link href={href}>
                    <Icon name={icon} size={23} />
                    {title}
                    <Icon name="arrow" size={18} />
                  </Link>
                </h3>
                {failed || pending ? <p>{detail}</p> : content}
              </article>
            ))}
          </div>
          {pending && <p className="release-note">Season schedule, scores and rankings are pending publication.</p>}
          {failed && <p role="alert" className="release-note">
            Couldn’t load the latest league updates. <button className="text-link" onClick={retry}>Try again</button>
          </p>}
        </div>
      </section>
      <section className="section-block regions-section" id="schools" aria-labelledby="regions-title">
        <div className="page-container">
          <div className="section-heading-row">
            <h2 className="section-title" id="regions-title">School spotlight</h2>
            <Link className="text-link" href="/schools">All schools <Icon name="arrow" size={16} /></Link>
          </div>
          <HomeShowcase directory={directory} />
        </div>
      </section>
    </>
  );
}
