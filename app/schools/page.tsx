
"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type School = {
  id: string;
  name: string;
  slug: string;
  city: string;
  state: string;
  region: string;
  division: string;
};

const regions = ["All Regions", "South", "Midwest", "Northeast", "West"];
const divisions = ["All Divisions", "I", "II"];

export default function SchoolsPage() {
  const [schools, setSchools] = useState<School[]>([]);
  const [search, setSearch] = useState("");
  const [region, setRegion] = useState("All Regions");
  const [division, setDivision] = useState("All Divisions");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadSchools() {
      try {
        const response = await fetch("/api/schools");

        if (!response.ok) {
          throw new Error("Unable to load schools.");
        }

        const result = await response.json();
        setSchools(result.schools ?? []);
      } catch {
        setError("Unable to load the NHBA schools directory.");
      } finally {
        setLoading(false);
      }
    }

    loadSchools();
  }, []);

  const filteredSchools = useMemo(() => {
    return schools.filter((school) => {
      const matchesSearch =
        `${school.name} ${school.city} ${school.state}`
          .toLowerCase()
          .includes(search.toLowerCase());

      const matchesRegion =
        region === "All Regions" || school.region === region;

      const matchesDivision =
        division === "All Divisions" || school.division === division;

      return matchesSearch && matchesRegion && matchesDivision;
    });
  }, [schools, search, region, division]);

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
            Explore the founding schools competing across four NHBA regions.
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
                <option key={item} value={item}>
                  {item}
                </option>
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
                  {item === "All Divisions"
                    ? item
                    : `Division ${item}`}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mb-6 flex items-center justify-between">
          <p className="text-sm text-gray-400">
            Showing{" "}
            <span className="font-bold text-white">
              {filteredSchools.length}
            </span>{" "}
            of {schools.length} schools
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

        {loading ? (
          <div className="rounded-2xl border border-white/10 bg-[#101827] px-6 py-16 text-center">
            <p className="text-gray-400">Loading NHBA schools...</p>
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-red-500/30 bg-[#101827] px-6 py-16 text-center">
            <h2 className="text-xl font-bold">Something went wrong</h2>
            <p className="mt-2 text-sm text-gray-400">{error}</p>
            <button
              onClick={() => window.location.reload()}
              className="mt-5 rounded-lg bg-red-600 px-5 py-2 font-semibold hover:bg-red-500"
            >
              Try again
            </button>
          </div>
        ) : filteredSchools.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredSchools.map((school) => (
              <Link
                key={school.id}
                href={`/schools/${school.slug}`}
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
          Division assignments are subject to league confirmation.
        </p>
      </div>
    </main>
  );
}