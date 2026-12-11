
"use client";

import { useState } from "react";
import Link from "next/link";

const rounds = Array.from({ length: 14 }, (_, i) => i + 1);

const statuses = [
  "Opponent Assigned",
  "Awaiting Agreement",
  "Date Proposed",
  "Awaiting Confirmation",
  "Scheduled",
  "Completed",
  "Under Review",
  "Official",
  "Postponed",
  "Disputed",
];

export default function SchedulePage() {
  const [round, setRound] = useState(1);
  const [region, setRegion] = useState("All Regions");
  const [status, setStatus] = useState("All Statuses");

  return (
    <main className="min-h-screen bg-[#080d18] text-white">
      <div className="mx-auto max-w-7xl px-6 py-12">
        <Link href="/" className="text-sm text-gray-400 hover:text-white">
          ← Back to Home
        </Link>

        <section className="mt-10">
          <p className="text-sm font-bold uppercase tracking-[0.3em] text-red-500">
            NHBA Competition Center
          </p>
          <h1 className="mt-3 text-4xl font-black tracking-tight md:text-6xl">
            SCHEDULE & SCORES
          </h1>
          <p className="mt-4 max-w-2xl text-gray-400">
            Follow weekly matchups, coach-coordinated game schedules,
            official results, and verified box scores.
          </p>
        </section>

        <section className="mt-10 grid gap-4 sm:grid-cols-4">
          {[
            ["Regular Season", "14 Rounds"],
            ["League Matchups", "224 Games"],
            ["Weekly Games", "16 Games"],
            ["Game Dates", "Coach Scheduled"],
          ].map(([label, value]) => (
            <div
              key={label}
              className="rounded-xl border border-white/10 bg-[#111a2b] p-5"
            >
              <p className="text-sm text-gray-400">{label}</p>
              <p className="mt-2 text-xl font-black">{value}</p>
            </div>
          ))}
        </section>

        <section className="mt-10">
          <h2 className="text-xl font-bold">Regular Season Rounds</h2>
          <p className="mt-2 text-sm text-gray-400">
            Select a round to view its assigned matchups.
          </p>

          <div className="mt-5 grid grid-cols-4 gap-3 sm:grid-cols-7 lg:grid-cols-14">
            {rounds.map((item) => (
              <button
                key={item}
                onClick={() => setRound(item)}
                className={`rounded-lg border px-3 py-4 text-center transition ${
                  round === item
                    ? "border-red-500 bg-red-600 text-white"
                    : "border-white/10 bg-[#111a2b] text-gray-400 hover:bg-white/10"
                }`}
              >
                <span className="block text-xs">ROUND</span>
                <span className="mt-1 block text-xl font-black">
                  {item}
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="mt-10 rounded-xl border border-white/10 bg-[#111a2b] p-5">
          <div className="grid gap-4 md:grid-cols-2">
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
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="rounded-lg border border-white/10 bg-[#080d18] px-4 py-3 text-sm outline-none"
            >
              <option>All Statuses</option>
              {statuses.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </div>
        </section>

        <section className="mt-8 rounded-xl border border-white/10 bg-[#111a2b]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-5">
            <div>
              <h2 className="text-xl font-bold">Round {round}</h2>
              <p className="mt-1 text-sm text-gray-400">
                Regular Season • {region}
              </p>
            </div>
            <span className="rounded-full bg-yellow-500/10 px-3 py-1 text-xs font-bold text-yellow-400">
              MATCHUPS PENDING
            </span>
          </div>

          <div className="px-6 py-16 text-center">
            <div className="text-4xl">🏀</div>
            <h3 className="mt-5 text-xl font-bold">
              Matchups Have Not Been Generated
            </h3>
            <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-gray-400">
              NHBA will assign each school an opponent and home or away
              designation for this round. Coaches will then coordinate
              the actual game date and time.
            </p>
          </div>
        </section>

        <section className="mt-10">
          <h2 className="text-xl font-bold">Game Scheduling Process</h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["01", "Opponent Assigned", "NHBA generates the weekly matchup and home/away designation."],
              ["02", "Date Proposed", "One coach proposes a game date and time."],
              ["03", "Confirmation", "The opposing coach accepts or requests a different time."],
              ["04", "Official Schedule", "Once both coaches agree, the game becomes scheduled."],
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
            Official Game Results
          </p>
          <h2 className="mt-3 text-xl font-bold">
            Scores & Box Scores
          </h2>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-gray-400">
            After a game is played, coaches submit the final score and
            Practical Basketball statistics. NHBA administrators review
            the submission before the result becomes official. Approved
            results feed player statistics, team records, and Elo ratings.
          </p>
        </section>

        <section className="mt-10 rounded-xl border border-white/10 bg-[#111a2b] p-6">
          <h2 className="text-xl font-bold">Game Status Guide</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {statuses.map((item) => (
              <div
                key={item}
                className="rounded-lg border border-white/10 bg-[#080d18] px-4 py-3 text-sm text-gray-300"
              >
                {item}
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
