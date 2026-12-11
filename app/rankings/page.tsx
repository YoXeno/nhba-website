
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

const schools = [
  { name: "Atascocita High School", state: "Texas", region: "South", division: "I" },
  { name: "Peabody Magnet High School", state: "Louisiana", region: "South", division: "II" },
  { name: "Grayson High School", state: "Georgia", region: "South", division: "I" },
  { name: "Miramar High School", state: "Florida", region: "South", division: "II" },
  { name: "J.L. Mann High School", state: "South Carolina", region: "South", division: "II" },
  { name: "Huntsville High School", state: "Alabama", region: "South", division: "II" },
  { name: "John Marshall High School", state: "Virginia", region: "South", division: "I" },
  { name: "Bartlett High School", state: "Tennessee", region: "South", division: "I" },
  { name: "Vashon High School", state: "Missouri", region: "Midwest", division: "I" },
  { name: "Princeton High School", state: "Ohio", region: "Midwest", division: "I" },
  { name: "Rockford High School", state: "Michigan", region: "Midwest", division: "II" },
  { name: "Blue Valley North High School", state: "Kansas", region: "Midwest", division: "II" },
  { name: "Whitefish Bay High School", state: "Wisconsin", region: "Midwest", division: "II" },
  { name: "Bellevue West High School", state: "Nebraska", region: "Midwest", division: "II" },
  { name: "Neuqua Valley High School", state: "Illinois", region: "Midwest", division: "I" },
  { name: "Fishers High School", state: "Indiana", region: "Midwest", division: "I" },
  { name: "Mount Vernon High School", state: "New York", region: "Northeast", division: "I" },
  { name: "Plainfield High School", state: "New Jersey", region: "Northeast", division: "II" },
  { name: "Imhotep Institute Charter High School", state: "Pennsylvania", region: "Northeast", division: "I" },
  { name: "Windsor High School", state: "Connecticut", region: "Northeast", division: "I" },
  { name: "Andover High School", state: "Massachusetts", region: "Northeast", division: "I" },
  { name: "Fort Kent Community High School", state: "Maine", region: "Northeast", division: "II" },
  { name: "Mt. Hope High School", state: "Rhode Island", region: "Northeast", division: "II" },
  { name: "Bedford High School", state: "New Hampshire", region: "Northeast", division: "II" },
  { name: "Centennial High School", state: "California", region: "West", division: "I" },
  { name: "Russell High School", state: "Montana", region: "West", division: "II" },
  { name: "Box Elder High School", state: "Utah", region: "West", division: "II" },
  { name: "Sandia High School", state: "New Mexico", region: "West", division: "II" },
  { name: "Chaparral High School", state: "Colorado", region: "West", division: "I" },
  { name: "Rainier Beach High School", state: "Washington", region: "West", division: "I" },
  { name: "Sunnyslope High School", state: "Arizona", region: "West", division: "I" },
  { name: "Coronado High School", state: "Nevada", region: "West", division: "II" },
];

const regions = ["All Regions", "South", "Midwest", "Northeast", "West"];

export default function RankingsPage() {
  const [scope, setScope] = useState("National");
  const [region, setRegion] = useState("All Regions");
  const [division, setDivision] = useState("All Divisions");
  const [search, setSearch] = useState("");

  const filteredSchools = useMemo(() => {
    return schools
      .filter((school) => {
        const matchesRegion =
          scope === "National" ||
          region === "All Regions" ||
          school.region === region;

        const matchesDivision =
          division === "All Divisions" ||
          school.division === division;

        const matchesSearch =
          `${school.name} ${school.state}`.toLowerCase().includes(search.toLowerCase());

        return matchesRegion && matchesDivision && matchesSearch;
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [scope, region, division, search]);

  return (
    <main className="min-h-screen bg-[#080d18] text-white">
      <div className="mx-auto max-w-7xl px-6 py-12">

        <Link
          href="/"
          className="mb-8 inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm font-semibold text-gray-300 transition hover:border-red-500/50 hover:bg-red-500/10 hover:text-white"
        >
          <span aria-hidden="true">←</span>
          Back to Home
        </Link>

        <div className="mb-10">
          <p className="mb-3 text-sm font-bold uppercase tracking-[0.25em] text-red-500">
            NHBA • Season 1
          </p>
          <h1 className="text-4xl font-black tracking-tight md:text-6xl">
            Official Rankings
          </h1>
          <p className="mt-4 max-w-2xl text-gray-400">
            Follow every school&apos;s performance across the National High School Basketball Association.
          </p>
        </div>

        <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-[#101827] p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-gray-500">Schools</p>
            <p className="mt-2 text-3xl font-black">32</p>
            <p className="mt-1 text-xs text-gray-400">Four national regions</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#101827] p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-gray-500">Starting Elo</p>
            <p className="mt-2 text-3xl font-black">1,500</p>
            <p className="mt-1 text-xs text-gray-400">Equal starting rating</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#101827] p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-gray-500">Official Releases</p>
            <p className="mt-2 text-3xl font-black">0</p>
            <p className="mt-1 text-xs text-gray-400">Awaiting verified games</p>
          </div>
        </div>

        <div className="mb-6 flex flex-wrap gap-3">
          {["National", "Regional"].map((item) => (
            <button
              key={item}
              onClick={() => {
                setScope(item);
                setRegion("All Regions");
              }}
              className={`rounded-xl px-6 py-3 text-sm font-bold transition ${
                scope === item
                  ? "bg-red-600 text-white"
                  : "border border-white/10 bg-[#101827] text-gray-400 hover:text-white"
              }`}
            >
              {item} Rankings
            </button>
          ))}
        </div>

        <div className="mb-6 grid grid-cols-1 gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5 md:grid-cols-3">
          <div>
            <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-gray-400">
              Search
            </label>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search school or state..."
              className="w-full rounded-xl border border-white/10 bg-[#111a2b] px-4 py-3 text-white outline-none focus:border-red-500"
            />
          </div>

          <div>
            <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-gray-400">
              Region
            </label>
            <select
              value={region}
              disabled={scope === "National"}
              onChange={(e) => setRegion(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#111a2b] px-4 py-3 text-white outline-none disabled:opacity-40"
            >
              {regions.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-gray-400">
              Division
            </label>
            <select
              value={division}
              onChange={(e) => setDivision(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#111a2b] px-4 py-3 text-white outline-none focus:border-red-500"
            >
              <option>All Divisions</option>
              <option value="I">Division I</option>
              <option value="II">Division II</option>
            </select>
          </div>
        </div>

        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">
              {scope === "National" ? "National Field" : region === "All Regions" ? "Regional Field" : `${region} Region`}
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              {filteredSchools.length} schools displayed
            </p>
          </div>
          <span className="rounded-full border border-yellow-500/30 bg-yellow-500/10 px-4 py-2 text-xs font-bold text-yellow-300">
            Preseason • Not Official
          </span>
        </div>

        <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#101827]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[650px] text-left">
              <thead className="border-b border-white/10 bg-white/[0.03]">
                <tr className="text-xs uppercase tracking-wider text-gray-500">
                  <th className="px-5 py-4">School</th>
                  <th className="px-5 py-4">Region</th>
                  <th className="px-5 py-4">Division</th>
                  <th className="px-5 py-4">Record</th>
                  <th className="px-5 py-4">Elo</th>
                  <th className="px-5 py-4">Rank</th>
                </tr>
              </thead>
              <tbody>
                {filteredSchools.map((school) => (
                  <tr key={school.name} className="border-b border-white/5 transition hover:bg-white/[0.03]">
                    <td className="px-5 py-4">
                      <Link
                        href={`/schools/${school.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`}
                        className="font-semibold hover:text-red-400"
                      >
                        {school.name}
                      </Link>
                      <p className="mt-1 text-xs text-gray-500">{school.state}</p>
                    </td>
                    <td className="px-5 py-4 text-sm text-gray-300">{school.region}</td>
                    <td className="px-5 py-4 text-sm text-gray-300">Division {school.division}</td>
                    <td className="px-5 py-4 text-sm text-gray-500">—</td>
                    <td className="px-5 py-4 font-bold tabular-nums">1,500</td>
                    <td className="px-5 py-4 text-sm text-gray-500">Not ranked</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {filteredSchools.length === 0 && (
            <p className="p-10 text-center text-gray-400">No schools match these filters.</p>
          )}
        </div>

        <div className="mt-8 rounded-2xl border border-white/10 bg-[#101827] p-6">
          <h2 className="text-lg font-bold">How NHBA Rankings Work</h2>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <div>
              <p className="font-semibold text-red-400">Elo Rating</p>
              <p className="mt-2 text-sm leading-6 text-gray-400">
                Every school begins at 1,500 Elo. Ratings adjust after verified games using a K-factor of 32.
              </p>
            </div>
            <div>
              <p className="font-semibold text-red-400">Ranking Releases</p>
              <p className="mt-2 text-sm leading-6 text-gray-400">
                Rankings update only after every game in the weekly round has been completed and verified.
              </p>
            </div>
            <div>
              <p className="font-semibold text-red-400">National Rankings</p>
              <p className="mt-2 text-sm leading-6 text-gray-400">
                All 32 schools compete in one overall Elo ranking, regardless of division.
              </p>
            </div>
            <div>
              <p className="font-semibold text-red-400">Regional Rankings</p>
              <p className="mt-2 text-sm leading-6 text-gray-400">
                Each region has an overall ranking and separate Division I and Division II rankings.
              </p>
            </div>
          </div>
        </div>

        <p className="mt-6 text-xs text-gray-500">
          Division assignments remain provisional. No official ranking positions have been issued.
        </p>
      </div>
    </main>
  );
}
