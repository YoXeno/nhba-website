
"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

const schools = [
  { name: "Atascocita High School", city: "Humble", state: "Texas", region: "South", division: "I" },
  { name: "Peabody Magnet High School", city: "Alexandria", state: "Louisiana", region: "South", division: "II" },
  { name: "Grayson High School", city: "Loganville", state: "Georgia", region: "South", division: "I" },
  { name: "Miramar High School", city: "Miramar", state: "Florida", region: "South", division: "II" },
  { name: "J.L. Mann High School", city: "Greenville", state: "South Carolina", region: "South", division: "II" },
  { name: "Huntsville High School", city: "Huntsville", state: "Alabama", region: "South", division: "II" },
  { name: "John Marshall High School", city: "Richmond", state: "Virginia", region: "South", division: "I" },
  { name: "Bartlett High School", city: "Bartlett", state: "Tennessee", region: "South", division: "I" },
  { name: "Vashon High School", city: "St. Louis", state: "Missouri", region: "Midwest", division: "I" },
  { name: "Princeton High School", city: "Cincinnati", state: "Ohio", region: "Midwest", division: "I" },
  { name: "Rockford High School", city: "Rockford", state: "Michigan", region: "Midwest", division: "II" },
  { name: "Blue Valley North High School", city: "Overland Park", state: "Kansas", region: "Midwest", division: "II" },
  { name: "Whitefish Bay High School", city: "Whitefish Bay", state: "Wisconsin", region: "Midwest", division: "II" },
  { name: "Bellevue West High School", city: "Bellevue", state: "Nebraska", region: "Midwest", division: "II" },
  { name: "Neuqua Valley High School", city: "Naperville", state: "Illinois", region: "Midwest", division: "I" },
  { name: "Fishers High School", city: "Fishers", state: "Indiana", region: "Midwest", division: "I" },
  { name: "Mount Vernon High School", city: "Mount Vernon", state: "New York", region: "Northeast", division: "I" },
  { name: "Plainfield High School", city: "Plainfield", state: "New Jersey", region: "Northeast", division: "II" },
  { name: "Imhotep Institute Charter High School", city: "Philadelphia", state: "Pennsylvania", region: "Northeast", division: "I" },
  { name: "Windsor High School", city: "Windsor", state: "Connecticut", region: "Northeast", division: "I" },
  { name: "Andover High School", city: "Andover", state: "Massachusetts", region: "Northeast", division: "I" },
  { name: "Fort Kent Community High School", city: "Fort Kent", state: "Maine", region: "Northeast", division: "II" },
  { name: "Mt. Hope High School", city: "Bristol", state: "Rhode Island", region: "Northeast", division: "II" },
  { name: "Bedford High School", city: "Bedford", state: "New Hampshire", region: "Northeast", division: "II" },
  { name: "Centennial High School", city: "Corona", state: "California", region: "West", division: "I" },
  { name: "Russell High School", city: "Great Falls", state: "Montana", region: "West", division: "II" },
  { name: "Box Elder High School", city: "Brigham City", state: "Utah", region: "West", division: "II" },
  { name: "Sandia High School", city: "Albuquerque", state: "New Mexico", region: "West", division: "II" },
  { name: "Chaparral High School", city: "Parker", state: "Colorado", region: "West", division: "I" },
  { name: "Rainier Beach High School", city: "Seattle", state: "Washington", region: "West", division: "I" },
  { name: "Sunnyslope High School", city: "Phoenix", state: "Arizona", region: "West", division: "I" },
  { name: "Coronado High School", city: "Henderson", state: "Nevada", region: "West", division: "II" },
];

const regions = ["All Regions", "South", "Midwest", "Northeast", "West"];
const divisions = ["All Divisions", "I", "II"];

function makeSlug(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export default function SchoolsPage() {
  const [search, setSearch] = useState("");
  const [region, setRegion] = useState("All Regions");
  const [division, setDivision] = useState("All Divisions");

  const filteredSchools = useMemo(() => {
    return schools.filter((school) => {
      const matchesSearch = `${school.name} ${school.city} ${school.state}`
        .toLowerCase()
        .includes(search.toLowerCase());

      const matchesRegion = region === "All Regions" || school.region === region;
      const matchesDivision = division === "All Divisions" || school.division === division;

      return matchesSearch && matchesRegion && matchesDivision;
    });
  }, [search, region, division]);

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
            Schools Directory
          </h1>
          <p className="mt-4 max-w-2xl text-gray-400">
            Explore the 32 founding schools competing across four NHBA regions.
          </p>
        </div>

        <div className="mb-8 grid grid-cols-1 gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5 md:grid-cols-3">
          <div>
            <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-gray-400">
              Search schools
            </label>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="School, city, or state..."
              className="w-full rounded-xl border border-white/10 bg-[#111a2b] px-4 py-3 text-white outline-none transition focus:border-red-500"
            />
          </div>

          <div>
            <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-gray-400">
              Region
            </label>
            <select
              value={region}
              onChange={(event) => setRegion(event.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#111a2b] px-4 py-3 text-white outline-none focus:border-red-500"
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
              onChange={(event) => setDivision(event.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#111a2b] px-4 py-3 text-white outline-none focus:border-red-500"
            >
              {divisions.map((item) => (
                <option key={item} value={item}>
                  {item === "All Divisions" ? item : `Division ${item}`}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mb-6 flex items-center justify-between">
          <p className="text-sm text-gray-400">
            Showing <span className="font-bold text-white">{filteredSchools.length}</span> of 32 schools
          </p>
          <button
            onClick={() => {
              setSearch("");
              setRegion("All Regions");
              setDivision("All Divisions");
            }}
            className="text-sm font-semibold text-red-400 hover:text-red-300"
          >
            Reset filters
          </button>
        </div>

        {filteredSchools.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredSchools.map((school) => (
              <Link
                key={school.name}
                href={`/schools/${makeSlug(school.name)}`}
                className="group rounded-2xl border border-white/10 bg-[#101827] p-5 transition duration-200 hover:-translate-y-1 hover:border-red-500/50 hover:bg-[#142035]"
              >
                <div className="mb-5 flex items-center justify-between">
                  <span className="rounded-full bg-white/5 px-3 py-1 text-xs font-semibold text-gray-300">
                    {school.region}
                  </span>
                  <span className="rounded-full border border-red-500/30 bg-red-500/10 px-3 py-1 text-xs font-bold text-red-300">
                    Division {school.division}
                  </span>
                </div>

                <h2 className="text-lg font-bold leading-snug group-hover:text-red-300">
                  {school.name}
                </h2>
                <p className="mt-2 text-sm text-gray-400">
                  {school.city}, {school.state}
                </p>
                <div className="mt-6 border-t border-white/10 pt-4 text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Founding School
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-white/10 bg-[#101827] px-6 py-16 text-center">
            <h2 className="text-xl font-bold">No schools found</h2>
            <p className="mt-2 text-sm text-gray-400">
              Try changing your search or filters.
            </p>
          </div>
        )}

        <p className="mt-8 text-xs text-gray-500">
          Division assignments are provisional and subject to league confirmation.
        </p>
      </div>
    </main>
  );
}
