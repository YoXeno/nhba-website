"use client";

import Link from "next/link";
import { project, scores, useGames } from "./league-data/live";
import { type Feed } from "./league-data/feed";
import { Schedule, Scores, type Matchup, type VerifiedScore } from "./league-data/games";
import { Rankings, type Ranking } from "./league-data/tables";
import { useRankings } from "./rankings/published";
import HomeShowcase from "./home-showcase";
import { useSchools } from "./schools/use-schools";

type HomeLeagueProps = {
  upcoming?: Feed<Matchup>;
  results?: Feed<VerifiedScore>;
  rankings?: Feed<Ranking>;
};

export default function HomeLeague({
  upcoming: schedule, results: finals, rankings: provided,
}: HomeLeagueProps) {
  const games = useGames();
  const upcoming = schedule ?? project(games,items=>items.filter(g=>!g.score && g.status !== "Under Review")
    .sort((a,b)=>(a.tipoff ? Date.parse(a.tipoff) : Infinity) - (b.tipoff ? Date.parse(b.tipoff) : Infinity) || a.round-b.round)
    .slice(0,2));
  const results = finals ?? project(games,items=>scores(items).slice(0,2));
  const published = useRankings(5);
  const rankings = provided ?? published;
  const directory = useSchools();
  const schoolCount = directory.schools.length;

  return (
    <>
      <section className="section-block league-center" id="league-center" aria-labelledby="league-center-title">
        <div className="page-container">
          <div className="section-heading-row">
            <div>
              <p className="eyebrow">The national picture</p>
              <h2 className="section-title" id="league-center-title">League center</h2>
              <p className="section-intro">
                The place to find the next game, the latest result, and where every school stands.
              </p>
            </div>
            {[upcoming, results, rankings].every((feed) => feed.status === "unpublished") && (
              <span className="season-chip"><span aria-hidden="true" /> Season information pending</span>
            )}
          </div>

          <div className="league-center-grid">
            <article className="league-panel matchup-panel">
              <div className="league-panel-topline">
                <span className="panel-icon" aria-hidden="true">VS</span>
                <span className="panel-status">SCHEDULE</span>
              </div>
              <h3>Upcoming matchups</h3>
              <Schedule feed={upcoming} pending={
                <>
                  <p className="league-empty-copy">Schedule pending publication.</p>
                  <p className="league-empty-detail">Explore regular season rounds and how coaches confirm tipoff times.</p>
                </>
              } />
              <Link className="text-link" href="/schedule">Open the schedule <span aria-hidden="true">↗</span></Link>
            </article>

            <article className="league-panel result-panel">
              <div className="league-panel-topline">
                <span className="panel-icon" aria-hidden="true">01</span>
                <span className="panel-status">GAME RESULTS</span>
              </div>
              <h3>Latest results</h3>
              <Scores feed={results} pending={
                <>
                  <p className="league-empty-copy">No verified scores available here yet.</p>
                  <p className="league-empty-detail">NHBA reviews each box score before the result counts toward team records.</p>
                </>
              } />
              <Link className="text-link" href="/schedule#results">View results <span aria-hidden="true">↗</span></Link>
            </article>

            <article className="league-panel ranking-panel">
              <div className="league-panel-topline">
                <span className="panel-icon" aria-hidden="true">#</span>
                <span className="panel-status">NATIONAL RANKINGS</span>
              </div>
              <h3>National rankings</h3>
              <Rankings feed={rankings} compact pending={
                <>
                  <p className="league-empty-copy">Official rankings pending.</p>
                  <p className="league-empty-detail">
                    {directory.status === "ready" && schoolCount > 0
                      ? `Browse ${schoolCount} active ${schoolCount === 1 ? "school" : "schools"} across both divisions before the first rankings release.`
                      : "Browse the national field by region and division."}
                  </p>
                </>
              } />
              <Link className="text-link" href="/rankings">Explore rankings <span aria-hidden="true">↗</span></Link>
            </article>
          </div>
        </div>
      </section>

      <section className="section-block regions-section" id="schools" aria-labelledby="regions-title">
        <div className="page-container">
          <div className="section-heading-row region-heading-row">
            <div>
              <p className="eyebrow">Coast to coast</p>
              <h2 className="section-title" id="regions-title">Four regions. One league.</h2>
              <p className="section-intro">
                Explore NHBA schools across the South, Midwest, Northeast, and West.
              </p>
            </div>
            <Link className="button button-outline" href="/schools">Full school directory <span aria-hidden="true">↗</span></Link>
          </div>
          <HomeShowcase directory={directory} />
        </div>
      </section>
    </>
  );
}
