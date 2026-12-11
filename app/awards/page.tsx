
"use client";

import { useState } from "react";
import Link from "next/link";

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

export default function AwardsPage() {
  const [section, setSection] = useState("Awards");
  const [season, setSeason] = useState("Season 1");
  const [record, setRecord] = useState("Points");

  return (
    <main className="min-h-screen bg-[#080d18] text-white">
      <div className="mx-auto max-w-7xl px-6 py-12">
        <Link href="/" className="text-sm text-gray-400 hover:text-white">
          ← Back to Home
        </Link>

        <section className="mt-10">
          <p className="text-sm font-bold uppercase tracking-[0.3em] text-red-500">
            NHBA Recognition Center
          </p>
          <h1 className="mt-3 text-4xl font-black tracking-tight md:text-6xl">
            AWARDS & HISTORY
          </h1>
          <p className="mt-4 max-w-2xl text-gray-400">
            Recognizing the athletes, performances, and achievements
            that shape NHBA history.
          </p>
        </section>

        <section className="mt-10 grid gap-4 sm:grid-cols-3">
          {[
            ["Major Awards", "5"],
            ["All-NHBA Teams", "3"],
            ["Historical Records", "Pending"],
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

        <section className="mt-10 flex flex-wrap gap-3">
          {["Awards", "All-NHBA Teams", "Records"].map((item) => (
            <button
              key={item}
              onClick={() => setSection(item)}
              className={`rounded-lg px-5 py-3 text-sm font-bold transition ${
                section === item
                  ? "bg-red-600 text-white"
                  : "border border-white/10 bg-[#111a2b] text-gray-400 hover:bg-white/10"
              }`}
            >
              {item}
            </button>
          ))}
        </section>

        <section className="mt-8 rounded-xl border border-white/10 bg-[#111a2b] p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm font-bold uppercase tracking-widest text-red-500">
                NHBA Archives
              </p>
              <h2 className="mt-2 text-xl font-bold">{section}</h2>
            </div>

            <select
              value={season}
              onChange={(e) => setSeason(e.target.value)}
              className="rounded-lg border border-white/10 bg-[#080d18] px-4 py-3 text-sm outline-none"
            >
              <option>Season 1</option>
            </select>
          </div>

          {section === "Awards" && (
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {awards.map((award) => (
                <div
                  key={award.abbreviation}
                  className="rounded-xl border border-white/10 bg-[#080d18] p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-widest text-red-500">
                        {award.abbreviation}
                      </p>
                      <h3 className="mt-2 text-lg font-bold">
                        {award.name}
                      </h3>
                    </div>
                    <span className="text-2xl">🏆</span>
                  </div>

                  <p className="mt-3 text-sm text-gray-400">
                    {award.description}
                  </p>

                  <div className="mt-5 rounded-lg border border-dashed border-white/15 p-4 text-center">
                    <p className="text-sm font-bold">Winner Pending</p>
                    <p className="mt-1 text-xs text-gray-500">
                      Official selection after Season 1.
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {section === "All-NHBA Teams" && (
            <div className="mt-6 space-y-4">
              {allTeams.map((team, index) => (
                <div
                  key={team}
                  className="rounded-xl border border-white/10 bg-[#080d18] p-5"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold">{team}</h3>
                    <span className="text-xs font-bold text-red-500">
                      TEAM {index + 1}
                    </span>
                  </div>
                  <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
                    {["Guard", "Guard", "Forward", "Forward", "Center"].map(
                      (position, i) => (
                        <div
                          key={`${team}-${i}`}
                          className="rounded-lg border border-white/10 bg-[#111a2b] p-4 text-center"
                        >
                          <p className="text-xs text-gray-500">{position}</p>
                          <p className="mt-2 text-sm font-bold">TBD</p>
                        </div>
                      )
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {section === "Records" && (
            <div className="mt-6">
              <label className="mb-3 block text-sm text-gray-400">
                Record Category
              </label>
              <select
                value={record}
                onChange={(e) => setRecord(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#080d18] px-4 py-3 text-sm outline-none"
              >
                {recordCategories.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>

              <div className="mt-5 rounded-xl border border-dashed border-white/15 p-12 text-center">
                <div className="text-4xl">📜</div>
                <h3 className="mt-4 text-lg font-bold">
                  {record} Records
                </h3>
                <p className="mt-2 text-sm text-gray-400">
                  No official records have been established yet.
                  Verified game statistics will build the NHBA record book.
                </p>
              </div>
            </div>
          )}
        </section>

        <section className="mt-10 rounded-xl border border-white/10 bg-[#111a2b] p-6">
          <p className="text-sm font-bold uppercase tracking-widest text-red-500">
            Official Recognition
          </p>
          <h2 className="mt-3 text-xl font-bold">
            Every Achievement Has a Record
          </h2>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-gray-400">
            Award winners, All-NHBA selections, and historical records
            are maintained by league administrators. Selections and
            records must be reviewed and approved before appearing
            in the official NHBA archives.
          </p>
        </section>
      </div>
    </main>
  );
}
