
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

const players: {
  name: string;
  username: string;
  school: string;
  region: string;
  division: string;
  status: string;
}[] = [];

const regions = ["All Regions", "South", "West", "Midwest", "Northeast"];
const divisions = ["All Divisions", "Division I", "Division II"];

export default function PlayersPage() {
  const [search, setSearch] = useState("");
  const [region, setRegion] = useState("All Regions");
  const [division, setDivision] = useState("All Divisions");

  const filteredPlayers = useMemo(() => {
    return players.filter((player) => {
      const matchesSearch =
        player.name.toLowerCase().includes(search.toLowerCase()) ||
        player.username.toLowerCase().includes(search.toLowerCase()) ||
        player.school.toLowerCase().includes(search.toLowerCase());

      const matchesRegion =
        region === "All Regions" || player.region === region;

      const matchesDivision =
        division === "All Divisions" || player.division === division;

      return matchesSearch && matchesRegion && matchesDivision;
    });
  }, [search, region, division]);

  return (
    <main className="min-h-screen bg-[#080d18] text-white">
      <div className="mx-auto max-w-7xl px-6 py-12">
        <Link
          href="/"
          className="text-sm text-gray-400 transition hover:text-white"
        >
          ← Back to Home
        </Link>

        <section className="mt-10">
          <p className="text-sm font-bold uppercase tracking-[0.3em] text-red-500">
            NHBA Database
          </p>

          <h1 className="mt-3 text-4xl font-black tracking-tight md:text-6xl">
            PLAYER DIRECTORY
          </h1>

          <p className="mt-4 max-w-2xl text-gray-400">
            Discover NHBA athletes, explore player profiles, and follow
            the players representing their schools across the nation.
          </p>
        </section>

        <section className="mt-10 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-[#111a2b] p-6">
            <p className="text-sm text-gray-400">Registered Players</p>
            <p className="mt-2 text-3xl font-black">{players.length}</p>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#111a2b] p-6">
            <p className="text-sm text-gray-400">Active Players</p>
            <p className="mt-2 text-3xl font-black">
              {players.filter((p) => p.status === "Active").length}
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#111a2b] p-6">
            <p className="text-sm text-gray-400">Schools Represented</p>
            <p className="mt-2 text-3xl font-black">
              {new Set(players.map((p) => p.school)).size}
            </p>
          </div>
        </section>

        <section className="mt-10 rounded-xl border border-white/10 bg-[#111a2b] p-5">
          <div className="grid gap-4 md:grid-cols-3">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search player, username, or school..."
              className="rounded-lg border border-white/10 bg-[#080d18] px-4 py-3 text-sm outline-none transition focus:border-red-500"
            />

            <select
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="rounded-lg border border-white/10 bg-[#080d18] px-4 py-3 text-sm outline-none focus:border-red-500"
            >
              {regions.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>

            <select
              value={division}
              onChange={(e) => setDivision(e.target.value)}
              className="rounded-lg border border-white/10 bg-[#080d18] px-4 py-3 text-sm outline-none focus:border-red-500"
            >
              {divisions.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </div>
        </section>

        <section className="mt-8">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-xl font-bold">All Players</h2>
            <span className="text-sm text-gray-400">
              {filteredPlayers.length} players
            </span>
          </div>

          {filteredPlayers.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/15 bg-[#111a2b] px-6 py-20 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white/5 text-3xl">
                🏀
              </div>

              <h3 className="mt-6 text-xl font-bold">
                No Players Registered Yet
              </h3>

              <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-gray-400">
                The NHBA player database is waiting for its first athletes.
                Registered and approved players will appear here with their
                profiles, schools, divisions, and statistics.
              </p>

              <p className="mt-6 text-xs font-bold uppercase tracking-widest text-red-500">
                Player Registration Coming Soon
              </p>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredPlayers.map((player) => (
                <div
                  key={player.username}
                  className="rounded-xl border border-white/10 bg-[#111a2b] p-5"
                >
                  <div className="flex items-center gap-4">
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white/10 text-xl font-black">
                      {player.name.charAt(0)}
                    </div>
                    <div>
                      <h3 className="font-bold">{player.name}</h3>
                      <p className="text-sm text-gray-400">
                        @{player.username}
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 space-y-2 border-t border-white/10 pt-4 text-sm">
                    <p className="text-gray-400">
                      School: <span className="text-white">{player.school}</span>
                    </p>
                    <p className="text-gray-400">
                      Region: <span className="text-white">{player.region}</span>
                    </p>
                    <p className="text-gray-400">
                      Division: <span className="text-white">{player.division}</span>
                    </p>
                    <p className="text-gray-400">
                      Status: <span className="text-white">{player.status}</span>
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
