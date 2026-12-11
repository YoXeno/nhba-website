
"use client";

import { useState } from "react";
import Link from "next/link";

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

export default function ChampionshipsPage() {
  const [division, setDivision] = useState("Division I");
  const [region, setRegion] = useState("South");
  const [tournament, setTournament] = useState("Regional");

  return (
    <main className="min-h-screen bg-[#080d18] text-white">
      <div className="mx-auto max-w-7xl px-6 py-12">
        <Link href="/" className="text-sm text-gray-400 hover:text-white">
          ← Back to Home
        </Link>

        <section className="mt-10">
          <p className="text-sm font-bold uppercase tracking-[0.3em] text-red-500">
            NHBA Postseason
          </p>
          <h1 className="mt-3 text-4xl font-black tracking-tight md:text-6xl">
            CHAMPIONSHIPS
          </h1>
          <p className="mt-4 max-w-2xl text-gray-400">
            The road to the national championship begins in the regions.
            Compete for a regional title, earn a national tournament spot,
            and pursue the NHBA crown.
          </p>
        </section>

        <section className="mt-10 grid gap-4 sm:grid-cols-4">
          {[
            ["Regional Tournaments", "8"],
            ["Regional Qualifiers", "16"],
            ["National Brackets", "2"],
            ["National Champions", "2"],
          ].map(([label, value]) => (
            <div
              key={label}
              className="rounded-xl border border-white/10 bg-[#111a2b] p-5"
            >
              <p className="text-sm text-gray-400">{label}</p>
              <p className="mt-2 text-3xl font-black">{value}</p>
            </div>
          ))}
        </section>

        <section className="mt-10 rounded-xl border border-white/10 bg-[#111a2b] p-5">
          <p className="text-sm font-bold uppercase tracking-widest text-red-500">
            Tournament Explorer
          </p>

          <div className="mt-5 flex flex-wrap gap-3">
            {["Regional", "National"].map((item) => (
              <button
                key={item}
                onClick={() => setTournament(item)}
                className={`rounded-lg px-6 py-3 text-sm font-bold ${
                  tournament === item
                    ? "bg-red-600 text-white"
                    : "bg-white/5 text-gray-400 hover:bg-white/10"
                }`}
              >
                {item} Tournament
              </button>
            ))}
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <select
              value={division}
              onChange={(e) => setDivision(e.target.value)}
              className="rounded-lg border border-white/10 bg-[#080d18] px-4 py-3 text-sm outline-none"
            >
              {divisions.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>

            {tournament === "Regional" && (
              <select
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                className="rounded-lg border border-white/10 bg-[#080d18] px-4 py-3 text-sm outline-none"
              >
                {regions.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            )}
          </div>
        </section>

        <section className="mt-8 rounded-xl border border-white/10 bg-[#111a2b] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold uppercase tracking-widest text-red-500">
                {tournament} Tournament
              </p>
              <h2 className="mt-2 text-2xl font-black">
                {tournament === "Regional" ? `${region} Region` : "National Championship"}
              </h2>
              <p className="mt-1 text-sm text-gray-400">{division}</p>
            </div>

            <span className="rounded-full bg-yellow-500/10 px-3 py-1 text-xs font-bold text-yellow-400">
              BRACKET PENDING
            </span>
          </div>

          <div className="mt-8 rounded-xl border border-dashed border-white/15 px-6 py-16 text-center">
            <div className="text-4xl">🏆</div>
            <h3 className="mt-5 text-xl font-bold">
              Tournament Bracket Not Available
            </h3>
            <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-gray-400">
              Official brackets will appear after the regular season
              rankings are finalized and regional championship
              participants are confirmed.
            </p>
          </div>

          <div className="mt-8">
            <h3 className="font-bold">Tournament Format</h3>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(tournament === "Regional"
                ? regionalRounds
                : nationalRounds
              ).map((item, index) => (
                <div
                  key={item}
                  className="rounded-lg border border-white/10 bg-[#080d18] p-4"
                >
                  <p className="text-xs font-bold uppercase tracking-widest text-red-500">
                    Stage {index + 1}
                  </p>
                  <p className="mt-2 font-bold">{item}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mt-10">
          <h2 className="text-xl font-bold">Road to Nationals</h2>
          <div className="mt-5 grid gap-4 md:grid-cols-3">
            {[
              [
                "01",
                "Regional Championship",
                "Four schools from each region compete in their division's single-elimination tournament.",
              ],
              [
                "02",
                "National Qualification",
                "The top two finishers from each regional tournament earn national tournament spots.",
              ],
              [
                "03",
                "National Championship",
                "Eight qualified schools compete in each division's national bracket.",
              ],
            ].map(([number, title, description]) => (
              <div
                key={number}
                className="rounded-xl border border-white/10 bg-[#111a2b] p-5"
              >
                <p className="text-sm font-black text-red-500">{number}</p>
                <h3 className="mt-3 font-bold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-gray-400">
                  {description}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-10 rounded-xl border border-white/10 bg-[#111a2b] p-6">
          <p className="text-sm font-bold uppercase tracking-widest text-red-500">
            NHBA Archives
          </p>
          <h2 className="mt-3 text-xl font-bold">Championship History</h2>
          <p className="mt-3 text-sm leading-6 text-gray-400">
            Past regional champions, national champions, tournament brackets,
            championship game results, and season records will be archived
            here. Only officially verified results will be recorded.
          </p>
          <div className="mt-6 rounded-lg border border-dashed border-white/15 p-6 text-center">
            <p className="font-bold">No Championship History Yet</p>
            <p className="mt-2 text-sm text-gray-400">
              NHBA Season 1 history will appear here after the first
              championship tournaments are completed.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
