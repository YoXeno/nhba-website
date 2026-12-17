"use client";

import Link from "next/link";
import { useState } from "react";
import { EmptyPanel, FieldSelect, LeaguePage } from "../league-ui";
import { project, scores, useGames } from "../league-data/live";
import { Schedule, Scores } from "../league-data/games";

const rounds = Array.from({ length: 14 }, (_, index) => index + 1);
const regions = ["All regions", "South", "Midwest", "Northeast", "West"];

const gameStatuses = [
  ["Opponent Assigned", "NHBA has paired the schools and assigned home and away teams."],
  ["Awaiting Agreement", "The coaches are working out a time to play."],
  ["Date Proposed", "One coach has suggested a date and time."],
  ["Awaiting Confirmation", "The proposed time still needs confirmation."],
  ["Scheduled", "Both coaches have agreed on the game time."],
  ["In progress", "The game has started. Scores appear after review."],
  ["Completed", "The game has ended. The score still needs verification."],
  ["Under Review", "NHBA is checking the submitted game information."],
  ["Official", "NHBA has verified the result."],
  ["Postponed", "The game has been delayed."],
  ["Disputed", "The game information is in dispute."],
];
const statuses = ["All statuses", ...gameStatuses.map(([name]) => name)];

export default function SchedulePage() {
  const games = useGames();
  const [round, setRound] = useState(1);
  const [region, setRegion] = useState(regions[0]);
  const [status, setStatus] = useState(statuses[0]);

  const selected = project(games,items=>items.filter(g=>
    g.stage === "regular" && g.round === round && (region === regions[0] || g.home.region === region)
    && (status === statuses[0] || g.status === status)));
  const latest = project(games,items=>scores(items.filter(g=>region === regions[0] ||
    g.home.region === region || g.away.region === region)).slice(0,16));

  return (
    <LeaguePage
      eyebrow="NHBA competition"
      title="Schedule & scores"
      description="Choose a round to follow the matchups, then check the results for verified scores."
    >
      <section aria-labelledby="schedule-rounds">
        <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 className="league-heading" id="schedule-rounds">Regular season</h2>
          <a className="text-link" href="#results">
            Latest results <span aria-hidden="true">↓</span>
          </a>
        </div>
        <fieldset className="min-w-0">
          <legend className="sr-only">Select a regular season round</legend>
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2 lg:grid-cols-14">
            {rounds.map((number) => (
              <label key={number} className="cursor-pointer">
                <input
                  className="peer sr-only"
                  type="radio"
                  name="round"
                  value={number}
                  aria-label={`Round ${number}`}
                  checked={round === number}
                  onChange={() => setRound(number)}
                />
                <span className="grid min-h-12 place-content-center rounded-lg border border-white/10 bg-[#111a2b] py-2 text-center text-lg font-black text-slate-300 tabular-nums transition-colors peer-checked:border-[#ff6376] peer-checked:bg-[#bd263b] peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#ff7885] hover:border-white/40 sm:py-3 sm:text-xl">
                  <span className="hidden text-[9px] tracking-widest uppercase sm:block">Round</span>
                  {String(number).padStart(2, "0")}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="league-controls my-5">
          <FieldSelect label="Region" options={regions} value={region} onChange={setRegion} />
          <FieldSelect label="Game status" options={statuses} value={status} onChange={setStatus} />
        </div>
        <Schedule
          feed={selected}
          pending={
            <EmptyPanel title={`Round ${round} matchups unavailable`}>
              <span className="mb-2 block font-semibold text-slate-300">{region} · {status}</span>
              Matchups will appear here when NHBA publishes the schedule.
            </EmptyPanel>
          }
        />
      </section>

      <section id="results" aria-labelledby="results-heading" tabIndex={-1}>
        <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 className="league-heading" id="results-heading">Latest results</h2>
          <Link className="text-link" href="/statistics">
            League statistics <span aria-hidden="true">↗</span>
          </Link>
        </div>
        <Scores
          feed={latest}
          pending={
            <EmptyPanel title="No verified scores available">
              Coaches submit final scores and Practical Basketball box scores for NHBA review.
              Only approved results count toward player statistics, team records and Elo ratings.
            </EmptyPanel>
          }
        />
      </section>

      <section className="league-block" aria-labelledby="format-heading">
        <p className="eyebrow">Season format</p>
        <h2 className="league-heading" id="format-heading">How scheduling works</h2>
        <p className="league-copy">
          The regular season format calls for 224 games across 14 rounds, with 16 games per round.
        </p>
        <ol className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Matchup", "NHBA assigns opponents and designates the home and away teams."],
            ["Proposal", "One coach proposes a game date and time."],
            ["Confirmation", "The opposing coach accepts or suggests a different time."],
            ["Scheduled", "When both coaches agree, the game goes on the schedule."],
          ].map(([step, detail], index) => (
            <li key={step} className="border-t border-white/15 pt-4">
              <h3 className="font-bold">
                <span className="mr-3 font-mono text-xs text-[#ff7887]">0{index + 1}</span>
                {step}
              </h3>
              <p className="mt-2 text-sm leading-6 text-slate-400">{detail}</p>
            </li>
          ))}
        </ol>
        <details className="mt-6 border-t border-white/15 pt-2">
          <summary className="cursor-pointer rounded py-3 text-sm font-bold marker:text-[#ff7887]">
            Game status guide
          </summary>
          <dl className="grid gap-x-8 gap-y-4 py-3 sm:grid-cols-2">
            {gameStatuses.map(([name, detail]) => (
              <div key={name}>
                <dt className="text-sm font-semibold">{name}</dt>
                <dd className="mt-1 text-sm leading-6 text-slate-400">{detail}</dd>
              </div>
            ))}
          </dl>
        </details>
      </section>
    </LeaguePage>
  );
}
