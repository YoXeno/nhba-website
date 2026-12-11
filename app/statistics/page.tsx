
"use client";

import { useState } from "react";
import Link from "next/link";

const playerCategories = [
  "Points",
  "Rebounds",
  "Assists",
  "Steals",
  "Blocks",
  "FG%",
  "3P%",
  "FT%",
  "Turnovers",
  "Plus / Minus",
];

const teamCategories = [
  "Wins",
  "Win Percentage",
  "Points For",
  "Points Against",
  "Point Differential",
  "Elo Rating",
  "Strength of Schedule",
];

export default function StatisticsPage() {
  const [view, setView] = useState("Players");
  const [category, setCategory] = useState("Points");
  const [region, setRegion] = useState("All Regions");
  const [division, setDivision] = useState("All Divisions");

  const categories =
    view === "Players" ? playerCategories : teamCategories;

  return (
    <main className="min-h-screen bg-[#080d18] text-white">
      <div className="mx-auto max-w-7xl px-6 py-12">
        <Link href="/" className="text-sm text-gray-400 hover:text-white">
          ← Back to Home
        </Link>

        <section className="mt-10">
          <p className="text-sm font-bold uppercase tracking-[0.3em] text-red-500">
            NHBA Data Center
          </p>
          <h1 className="mt-3 text-4xl font-black tracking-tight md:text-6xl">
            STATISTICS
          </h1>
          <p className="mt-4 max-w-2xl text-gray-400">
            Explore player performances, team production, shooting efficiency,
            and official league records.
          </p>
        </section>

        <section className="mt-10 grid gap-4 sm:grid-cols-3">
          {[
            ["Player Records", "Pending"],
            ["Team Records", "Pending"],
            ["Official Games", "0"],
          ].map(([label, value]) => (
            <div
              key={label}
              className="rounded-xl border border-white/10 bg-[#111a2b] p-6"
            >
              <p className="text-sm text-gray-400">{label}</p>
              <p className="mt-2 text-3xl font-black">{value}</p>
            </div>
          ))}
        </section>

        <section className="mt-10 rounded-xl border border-white/10 bg-[#111a2b] p-5">
          <div className="flex flex-wrap gap-3">
            {["Players", "Teams"].map((item) => (
              <button
                key={item}
                onClick={() => {
                  setView(item);
                  setCategory(item === "Players" ? "Points" : "Wins");
                }}
                className={`rounded-lg px-6 py-3 text-sm font-bold transition ${
                  view === item
                    ? "bg-red-600 text-white"
                    : "bg-white/5 text-gray-400 hover:bg-white/10"
                }`}
              >
                {item}
              </button>
            ))}
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-3">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-lg border border-white/10 bg-[#080d18] px-4 py-3 text-sm outline-none"
            >
              {categories.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>

            <select
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="rounded-lg border border-white/10 bg-[#080d18] px-4 py-3 text-sm outline-none"
            >
              {[
                "All Regions",
                "South",
                "West",
                "Midwest",
                "Northeast",
              ].map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>

            <select
              value={division}
              onChange={(e) => setDivision(e.target.value)}
              className="rounded-lg border border-white/10 bg-[#080d18] px-4 py-3 text-sm outline-none"
            >
              {[
                "All Divisions",
                "Division I",
                "Division II",
              ].map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </div>
        </section>

        <section className="mt-8 overflow-hidden rounded-xl border border-white/10 bg-[#111a2b]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-5">
            <div>
              <h2 className="text-xl font-bold">
                {view} Leaderboard
              </h2>
              <p className="mt-1 text-sm text-gray-400">
                {category} • {region} • {division}
              </p>
            </div>
            <span className="rounded-full bg-yellow-500/10 px-3 py-1 text-xs font-bold text-yellow-400">
              PRESEASON
            </span>
          </div>

          <div className="p-10 text-center md:p-16">
            <div className="text-4xl">📊</div>
            <h3 className="mt-5 text-xl font-bold">
              No Official Statistics Available
            </h3>
            <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-gray-400">
              Leaderboards will populate after games are completed,
              submitted, and approved by NHBA administrators. Only verified
              statistics will appear in official records.
            </p>
          </div>
        </section>

        <section className="mt-10">
          <h2 className="text-xl font-bold">Statistical Categories</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Scoring", "PTS • PPG"],
              ["Rebounding", "REB • ORB • DRB • RPG"],
              ["Playmaking", "AST • TO • AST/TO"],
              ["Shooting", "FG% • 3P% • FT%"],
              ["Defense", "STL • BLK • PF"],
              ["Efficiency", "Plus / Minus"],
              ["Team Production", "PF • PA • PD"],
              ["Team Ratings", "Elo • SOS • Rankings"],
            ].map(([title, description]) => (
              <div
                key={title}
                className="rounded-xl border border-white/10 bg-[#111a2b] p-5"
              >
                <h3 className="font-bold">{title}</h3>
                <p className="mt-2 text-sm text-gray-400">{description}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-10 rounded-xl border border-white/10 bg-[#111a2b] p-6">
          <p className="text-sm font-bold uppercase tracking-widest text-red-500">
            Official Data Policy
          </p>
          <h2 className="mt-3 text-xl font-bold">
            Verified Games. Official Numbers.
          </h2>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-gray-400">
            Player statistics are calculated from Practical Basketball game
            exports. Coaches submit game data, administrators review and
            approve submissions, and only approved records contribute to
            official league statistics.
          </p>
        </section>
      </div>
    </main>
  );
}
