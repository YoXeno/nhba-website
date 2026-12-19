"use client";

import Link from "next/link";
import { useState } from "react";
import { ChoiceGroup, EmptyPanel, FieldSelect, LeaguePage } from "../league-ui";
import { project, useSeasons, useStats } from "../league-data/live";
import { usePublishedField } from "../rankings/published";
import { leaders } from "./leaders";
import { Statistics } from "../league-data/tables";

const playerCategories = [
  "Points",
  "Points per game",
  "Rebounds",
  "Rebounds per game",
  "Offensive rebounds",
  "Defensive rebounds",
  "Assists",
  "Assists per game",
  "Assist / turnover ratio",
  "Steals",
  "Blocks",
  "FG%",
  "3P%",
  "FT%",
  "Turnovers",
  "Fouls",
  "Plus / Minus",
  "Box-score appearances",
];

const teamCategories = [
  "Wins",
  "Losses",
  "Win Percentage",
  "Points For",
  "Points Against",
  "Point Differential",
  "Elo Rating",
];

const playerGuide = [
  ["Scoring", "PTS · PPG", "Total points and points per game."],
  ["Rebounding", "REB · ORB · DRB · RPG", "Total, offensive and defensive rebounds, plus rebounds per game."],
  ["Playmaking", "AST · TO · AST/TO", "Assists, turnovers and the ratio of assists to turnovers."],
  ["Shooting", "FG% · 3P% · FT%", "Shooting percentages for field goals, three-pointers and free throws."],
  ["Defense", "STL · BLK · PF", "Steals, blocked shots and personal fouls."],
  ["Plus / minus", "+/−", "The change in the team’s scoring margin while a player is on the court."],
];

const teamGuide = [
  ["Record", "W · WIN%", "Games won and the percentage of games won."],
  ["Team scoring", "PF · PA · PD", "Points for, points against and the difference between them."],
  ["Team ratings", "Elo · SOS", "Elo measures relative team strength. Strength of schedule reflects the competition a team faces."],
];

function Leaderboard({players,category,region,division,stage,season}:{players:boolean;category:string;region:string;division:string;stage:string;season?:number}) {
  const stageValues:Record<string,string> = {"Regular season":"regular","Regional playoffs":"regional","National playoffs":"national"};
  const stageValue = stageValues[stage] ?? "All stages";
  const feed=useStats(region,division,stageValue,season);
  return <Statistics feed={project(feed,([data])=>leaders(data,players,category))}
    subject={players ? "Player" : "Team"} category={category} pending={
      <EmptyPanel title={`No verified ${players ? "player" : "team"} statistics available`}>
        <span className="mb-2 block font-semibold text-slate-300">{category} · {region} · {division}</span>
        Leaderboards will appear here once NHBA publishes approved game statistics.
      </EmptyPanel>
    } />;
}

function ReleasedElo({region,division}:{region:string;division:string}) {
  const feed=usePublishedField(region,division);
  return <Statistics subject="Team" category="Published Elo" feed={project(feed,rows=>rows.map(r=>({
    position:r.position, id:r.school.slug, name:r.school.name, value:r.rating, unit:"",
  })))} pending={<EmptyPanel title="Elo pending">No published rankings yet.</EmptyPanel>} />;
}

export default function StatisticsPage() {
  const [view, setView] = useState("Players");
  const [category, setCategory] = useState(playerCategories[0]);
  const [region, setRegion] = useState("All regions");
  const [division, setDivision] = useState("All divisions");
  const [stage, setStage] = useState("All stages");
  const [season,setSeason] = useState("Current season");
  const seasonFeed = useSeasons();
  const archived = seasonFeed.status==="ready" ? seasonFeed.items.filter(s=>s.archived) : [];

  const players = view === "Players";
  const categories = players ? playerCategories : teamCategories;
  const guide = players ? playerGuide : teamGuide;

  function selectView(nextView: string) {
    if (nextView === view) return;
    setView(nextView);
    setCategory(nextView === "Players" ? playerCategories[0] : teamCategories[0]);
  }

  return (
    <LeaguePage
      eyebrow="NHBA performance"
      title="Statistics"
      description="Compare players and teams by category, region and division using verified game statistics."
    >
      <section aria-labelledby="leaders-heading">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <h2 className="league-heading" id="leaders-heading">
            {players ? "Player" : "Team"} leaderboard
          </h2>
          <ChoiceGroup
            label="Leaderboard"
            options={["Players", "Teams"]}
            value={view}
            onChange={selectView}
          />
        </div>
        <div className="league-controls mb-5">
          <FieldSelect label="Category" options={categories} value={category} onChange={setCategory} />
          <FieldSelect
            label="Region"
            options={["All regions", "South", "Midwest", "Northeast", "West"]}
            value={region}
            onChange={setRegion}
          />
          <FieldSelect
            label="Division"
            options={["All divisions", "Division I", "Division II"]}
            value={division}
            onChange={setDivision}
          />
          {category!=="Elo Rating" && <FieldSelect label="Stage"
            options={["All stages","Regular season","Regional playoffs","National playoffs"]} value={stage} onChange={setStage} />}
          {category!=="Elo Rating" && !!archived.length && <FieldSelect label="Season"
            options={["Current season",...archived.map(s=>"Season "+s.season)]} value={season} onChange={setSeason} />}
        </div>
        <p className="league-copy mb-4">{category==="Elo Rating" ? "National positions from the latest weekly release." :
          "Verified season statistics, highest first. Season-average leaders require seven regular-season appearances. An all-zero line counts only with verified participation. Filters use the school represented in each game."}</p>
        {players && category.includes("%") && <p className="league-copy mb-4">Shooting percentage leaders require league-approved minimum attempts. Categories stay pending until their thresholds are configured.</p>}
        {players && (category.includes("%") || category === "Assist / turnover ratio") && <p className="league-copy mb-4">Players with a zero denominator have no value for this category.</p>}
        {category==="Elo Rating" ? <ReleasedElo region={region} division={division} />
          : <Leaderboard players={players} category={category} region={region} division={division} stage={stage}
            season={season==="Current season" ? undefined : Number(season.replace("Season ",""))} />}
      </section>

      <section aria-labelledby="stat-guide">
        <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 className="league-heading" id="stat-guide">
            {players ? "Player" : "Team"} stat guide
          </h2>
          <Link className="text-link" href={players ? "/players" : "/rankings"}>
            {players ? "Player directory" : "School rankings"} <span aria-hidden="true">↗</span>
          </Link>
        </div>
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {guide.map(([title, terms, description]) => (
            <div className="league-block" key={title}>
              <dt>
                <span className="eyebrow">{terms}</span>
                <span className="mt-2 block text-lg font-bold tracking-tight">{title}</span>
              </dt>
              <dd className="league-copy">{description}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="border-t border-white/15 pt-6" aria-labelledby="verification-heading">
        <h2 className="league-heading" id="verification-heading">How stats become official</h2>
        <p className="league-copy max-w-2xl">
          Coaches submit game exports from Practical Basketball. NHBA reviews the box scores
          and counts only approved games toward league records.
        </p>
        <Link className="text-link" href="/schedule#results">
          View game results <span aria-hidden="true">↗</span>
        </Link>
      </section>
    </LeaguePage>
  );
}
