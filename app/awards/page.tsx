"use client";

import Link from "next/link";
import { useState } from "react";
import { ChoiceGroup, EmptyPanel, FieldSelect, LeaguePage } from "../league-ui";
import { usePublicFeed,useSeasons } from "../league-data/live";

const awards = [
  {
    name: "Most Valuable Player",
    abbreviation: "MVP",
    description: "The league's most outstanding overall player.",
  },
  {
    name: "Defensive Player of the Year",
    abbreviation: "DPOY",
    description: "The most impactful defensive player.",
  },
  {
    name: "Freshman of the Year",
    abbreviation: "FOY",
    description: "The most outstanding first-year player.",
  },
  {
    name: "Sixth Man of the Year",
    abbreviation: "6MOY",
    description: "The most impactful player coming off the bench.",
  },
  {
    name: "Most Improved Player",
    abbreviation: "MIP",
    description: "The player who demonstrates the greatest improvement.",
  },
];

const allTeams = [
  "All-NHBA First Team",
  "All-NHBA Second Team",
  "All-NHBA Third Team",
];

const recordCategories = [
  "Points",
  "Rebounds",
  "Assists",
  "Steals",
  "Blocks",
  "Three-Pointers Made",
  "Single-Game Scoring",
  "Single-Season Scoring",
  "Career Scoring",
];

function Trophy() {
  return (
    <svg
      viewBox="0 0 180 144"
      className="mb-5 h-32 w-auto self-center lg:h-40"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="cup-silver">
          <stop stopColor="#718199" />
          <stop offset=".38" stopColor="#f7f8fb" />
          <stop offset=".65" stopColor="#aab4c5" />
          <stop offset="1" stopColor="#546580" />
        </linearGradient>
      </defs>
      <circle cx="90" cy="70" r="64" stroke="#fff" strokeOpacity=".1" />
      <circle cx="90" cy="70" r="55" fill="#df3045" fillOpacity=".15" />
      <path d="M53 32H31Q31 69 69 73M127 32H149Q149 69 111 73" stroke="#aab4c5" strokeWidth="6" />
      <path d="M49 21H131Q130 78 97 87V102L113 111H67L83 102V87Q50 78 49 21Z" fill="url(#cup-silver)" />
      <path d="M47 20H133M61 118H119" stroke="#f7f8fb" strokeWidth="4" />
      <path d="M90 34L96 46L109 48L99 58L102 71L90 64L78 71L81 58L71 48L84 46Z" fill="#b61d34" />
    </svg>
  );
}

export default function AwardsPage() {
  const [section, setSection] = useState("Awards");
  const [season, setSeason] = useState("Season 1");
  const [record, setRecord] = useState("Points");
  const [stage,setStage]=useState("All stages");
  const seasons=useSeasons();
  const feed=usePublicFeed<{category:string;week:number;slot:number;player:string;name:string}>("/api/awards?season="+Number(season.replace("Season ","")));
  const selections=feed.status==="ready" ? feed.items : [];
  const recordParams=new URLSearchParams({season:String(Number(season.replace("Season ",""))),record});
  if(stage!=="All stages"&&record!=="Career Scoring")recordParams.set("stage",stage);
  const records=usePublicFeed<{player:string;name:string;game:string|null;value:number;position:number}>("/api/awards?"+recordParams);
  function recipients(category:string) {
    const selected=selections.filter(a=>a.category===category);
    return selected.length ? <ul className="mt-3 space-y-1">{selected.map(a=><li key={a.week+":"+a.slot}>
      {a.week>0 && `Week ${a.week} · `}<Link className="text-link" href={"/players/"+a.player}>{a.name}</Link>
    </li>)}</ul> : <p className="league-copy mt-2">Selection pending.</p>;
  }

  return (
    <LeaguePage
      eyebrow="NHBA honors"
      title="Awards & history"
      description="Explore the five individual awards, three All-NHBA teams and the league record book."
    >
      <div className="league-controls">
        <ChoiceGroup
          label="Archive"
          options={["Awards", "All-NHBA Teams", "Records"]}
          value={section}
          onChange={setSection}
        />
        <FieldSelect label="Season" options={seasons.status==="ready" && seasons.items.length ? seasons.items.map(s=>"Season "+s.season) : ["Season 1"]} value={season} onChange={setSeason} />
        {section === "Records" && (
          <><FieldSelect label="Record category" options={recordCategories} value={record} onChange={setRecord} />
          {record!=="Career Scoring" && <FieldSelect label="Stage" options={["All stages","regular","regional","national"]} value={stage} onChange={setStage}/>}</>
        )}
      </div>
      {feed.status==="error" && <p role="alert" className="league-copy">Award selections unavailable. <button className="text-link" onClick={feed.retry}>Try again</button></p>}

      {section === "Awards" && (
        <section aria-labelledby="awards-title">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 className="league-heading" id="awards-title">Individual awards</h2>
            <p className="season-chip"><span aria-hidden="true" />Winners announced after {season}</p>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {awards.map((award, index) => (
              <li
                key={award.abbreviation}
                className={index === 0
                  ? "flex flex-col justify-center rounded-xl border border-white/15 bg-linear-to-br from-[#243553] to-[#0e1626] p-6 sm:col-span-2 lg:col-span-1 lg:row-span-2"
                  : "league-block"}
              >
                {index === 0 && <Trophy />}
                <p className="eyebrow">{award.abbreviation}</p>
                <h3 className="mt-2 text-xl leading-tight font-extrabold tracking-tight">{award.name}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">{award.description}</p>
                {feed.status==="ready" && recipients(award.abbreviation)}
              </li>
            ))}
          </ul>
          <section className="league-block mt-5"><h3 className="league-heading">Player of the Week</h3>{recipients("Player of the Week")}</section>
        </section>
      )}

      {section === "All-NHBA Teams" && (
        <section aria-labelledby="teams-title">
          <h2 className="league-heading" id="teams-title">All-NHBA teams</h2>
          <p className="league-copy">Each team honors five players selected using verified regular-season statistics.</p>
          <ul className="mt-5 grid gap-4 md:grid-cols-3">
            {allTeams.map((team, index) => (
              <li key={team} className="league-block">
                <span className="text-4xl font-black tracking-tighter text-[#ff7887]" aria-hidden="true">
                  0{index + 1}
                </span>
                <h3 className="mt-3 text-lg font-extrabold tracking-tight">{team}</h3>
                <p className="mt-4 border-t border-white/10 pt-4 text-sm text-slate-300">
                  Two guards, two forwards and one center.
                </p>
                {recipients(team)}
              </li>
            ))}
          </ul>
        </section>
      )}

      {section === "Records" && (
        <section aria-label="Verified record book"><h2 className="league-heading">Record book · {record}</h2>
          {records.status==="error" ? <p role="alert">Records unavailable. <button className="text-link" onClick={records.retry}>Try again</button></p> : records.status==="loading" ? <p role="status">Loading records…</p> : records.status==="ready" && records.items.length ? <ol className="mt-4 space-y-2">{records.items.map(r=><li key={r.player+":"+r.game} className="league-block flex flex-wrap justify-between gap-3"><span>{r.position}. <Link className="text-link" href={"/players/"+r.player}>{r.name}</Link></span><strong>{r.value}</strong>{r.game && <Link className="text-link" href={"/games/"+r.game}>Game center</Link>}</li>)}</ol> : <EmptyPanel title="Records pending">Verified records will appear after approved game statistics are available.</EmptyPanel>}
        </section>
      )}

      <section className="border-t border-white/10 pt-6">
        <h2 className="league-heading">Official recognition</h2>
        <p className="league-copy">
          NHBA administrators review award winners, team selections and records before publishing them in the archives.
        </p>
        <Link className="text-link" href="/statistics">Explore statistics <span aria-hidden="true">↗</span></Link>
      </section>
    </LeaguePage>
  );
}
