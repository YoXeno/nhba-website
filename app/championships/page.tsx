"use client";

import Link from "next/link";
import { useState } from "react";
import { ChoiceGroup, EmptyPanel, FieldSelect, LeaguePage } from "../league-ui";

import { postseason } from "@/lib/results/bracket";
import { SchoolName } from "../league-data/feed";
import { Schedule, Scores } from "../league-data/games";
import { scores, useGames } from "../league-data/live";

const regions = ["South", "West", "Midwest", "Northeast"];

const divisions = ["Division I", "Division II"];

const regionalRounds = [
  "Regional Semifinals",
  "Regional Championship",
];

const nationalRounds = [
  "Quarterfinals",
  "Semifinals",
  "National Championship",
];

const qualification = [
  {
    title: "Regional tournaments",
    description: "Each region hosts a four-school single-elimination tournament in each division, for eight tournaments in all.",
  },
  {
    title: "National qualification",
    description: "Both finalists from each regional tournament qualify for nationals, giving 16 schools a place in the national field.",
  },
  {
    title: "National championships",
    description: "Eight schools enter each of the two national brackets. Division I and Division II each crown a national champion.",
  },
];

export default function ChampionshipsPage() {
  const [division, setDivision] = useState("Division I");
  const [region, setRegion] = useState("South");
  const [tournament, setTournament] = useState("Regional");
  const feed = useGames();
  const regional = tournament === "Regional";
  const rounds = regional ? regionalRounds : nationalRounds;
  const bracket = feed.status==="ready" ? postseason(feed.items,division,regional ? region : null) : null;

  return (
    <LeaguePage
      eyebrow="NHBA postseason"
      title="Championships"
      description="Follow the path from regional semifinals to the national title in each division."
    >
      <div className="league-controls">
        <ChoiceGroup
          label="Tournament"
          options={["Regional", "National"]}
          value={tournament}
          onChange={setTournament}
        />
        <FieldSelect label="Division" options={divisions} value={division} onChange={setDivision} />
        {regional && (
          <FieldSelect label="Region" options={regions} value={region} onChange={setRegion} />
        )}
      </div>

      <section aria-labelledby="tournament-title">
        <h2 className="league-heading" id="tournament-title" aria-live="polite" aria-atomic="true">
          {regional ? region + " Region" : "National championship"} · {division}
        </h2>
        <div className="mt-5 grid gap-4 md:grid-cols-[2fr_3fr]">
          <div className="league-block">
            <h3 className="eyebrow">Tournament rounds</h3>
            <ol className="mt-5">
              {rounds.map((round, index) => (
                <li key={round} className="relative flex items-start gap-4 pb-6 last:pb-0">
                  {index < rounds.length - 1 && (
                    <span className="absolute top-5 -bottom-5 left-5 w-px bg-white/15" aria-hidden="true" />
                  )}
                  <span
                    className={`relative grid size-10 shrink-0 place-items-center rounded-full border text-xs font-black tracking-wide ${
                      index === rounds.length - 1
                        ? "border-[#ff7887]/50 bg-[#a82138] text-white"
                        : "border-white/20 bg-[#192943] text-slate-200"
                    }`}
                    aria-hidden="true"
                  >
                    0{index + 1}
                  </span>
                  <span className="flex min-h-10 items-center leading-tight font-extrabold tracking-tight">{round}</span>
                </li>
              ))}
            </ol>
          </div>
          {feed.status==="loading" ? <p role="status">Loading bracket…</p> :
            feed.status==="error" ? <div role="alert">Bracket unavailable. <button className="text-link" onClick={feed.retry}>Try again</button></div> :
            bracket?.held ? <EmptyPanel title="Bracket under review">Advancement is pending league review.</EmptyPanel> :
            bracket && (bracket.rounds[0].length || bracket.qualifiers.length) ? <div className="min-w-0 space-y-5">
              {bracket.rounds.map((games,i)=>{
                const upcoming=games.filter(g=>!g.score);
                const finals=scores(games);
                return games.length ? <section className="space-y-2" key={i}>
                  <h3 className="eyebrow">{rounds[i]}</h3>
                  {!!upcoming.length && <Schedule feed={{status:"ready",items:upcoming}} pending={null} />}
                  {!!finals.length && <Scores feed={{status:"ready",items:finals}} pending={null} />}
                </section> : null;
              })}
              {!!bracket.qualifiers.length && <div>
                <h3 className="eyebrow">National qualifiers</h3>
                <ul>{bracket.qualifiers.map(s=><li key={s.slug}><SchoolName school={s} /></li>)}</ul>
              </div>}
              {bracket.champion && <p className="font-bold">Champion · <SchoolName school={bracket.champion} /></p>}
            </div> :
          <EmptyPanel title="Bracket pending">
            {regional
              ? "The league confirms regional matchups after the regular season rankings are final."
              : "The national bracket follows the regional finals. The top two schools from each region qualify."}
          </EmptyPanel>}
        </div>
      </section>

      <section aria-labelledby="qualification-title">
        <h2 id="qualification-title" className="league-heading">Road to nationals</h2>
        <ol className="mt-5 grid gap-4 md:grid-cols-3">
          {qualification.map((step, index) => (
            <li key={step.title} className="league-block">
              <p className="eyebrow">Step 0{index + 1}</p>
              <h3 className="mt-2 text-lg leading-tight font-extrabold tracking-tight">{step.title}</h3>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">{step.description}</p>
            </li>
          ))}
        </ol>
        <Link className="text-link" href="/rankings">Explore rankings <span aria-hidden="true">↗</span></Link>
      </section>

      <section className="border-t border-white/10 pt-6">
        <h2 className="league-heading">Championship history</h2>
        <p className="league-copy">
          The NHBA archive will include verified
          regional and national champions, brackets, game results and season records.
        </p>
      </section>
    </LeaguePage>
  );
}
