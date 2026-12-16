
"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

type School = {
  id: string;
  name: string;
  slug: string;
  city: string;
  state: string;
  region: string;
  division: string;
};

function SchoolProfileContent() {
  const params = useParams();
  const slug = params.slug as string;

  const [school, setSchool] = useState<School | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    async function loadSchool() {
      try {
        const response = await fetch("/api/schools");

        if (!response.ok) {
          throw new Error("Unable to load schools.");
        }

        const result = await response.json();
        const foundSchool = (result.schools ?? []).find(
          (item: School) => item.slug === slug
        );

        setSchool(foundSchool ?? null);
      } catch {
        setError(true);
      } finally {
        setLoading(false);
      }
    }

    loadSchool();
  }, [slug]);

  if (loading) {
    return (
      <main className="min-h-screen bg-[#080d18] p-10 text-white">
        Loading school profile...
      </main>
    );
  }

  if (error) {
    return (
      <main className="min-h-screen bg-[#080d18] p-10 text-white">
        <h1 className="text-3xl font-black">Unable to load school</h1>
        <Link href="/schools" className="mt-4 inline-block text-red-400">
          Return to schools directory
        </Link>
      </main>
    );
  }

  if (!school) {
    return (
      <main className="min-h-screen bg-[#080d18] p-10 text-white">
        <h1 className="text-3xl font-black">School not found</h1>
        <Link href="/schools" className="mt-4 inline-block text-red-400">
          Return to schools directory
        </Link>
      </main>
    );
  }

  const sections = [
    { title: "Season Record", value: "Not available", detail: "No official games recorded" },
    { title: "Elo Rating", value: "1500", detail: "Starting rating" },
    { title: "Roster", value: "Not available", detail: "No registered players yet" },
    { title: "Schedule", value: "Pending", detail: "Weekly matchups not released" },
  ];

  return (
    <main className="min-h-screen bg-[#080d18] text-white">
      <div className="mx-auto max-w-7xl px-6 py-10">
        <Link href="/schools" className="text-sm font-semibold text-gray-400 hover:text-white">
          ← Back to Schools
        </Link>

        <section className="mt-8 rounded-3xl border border-white/10 bg-gradient-to-br from-[#17243a] to-[#0d1422] p-8 md:p-12">
          <p className="text-sm font-bold uppercase tracking-[0.25em] text-red-400">
            NHBA • Founding School
          </p>

          <h1 className="mt-5 max-w-4xl text-4xl font-black tracking-tight md:text-6xl">
            {school.name}
          </h1>

          <p className="mt-4 text-lg text-gray-300">
            {school.city}, {school.state}
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <span className="rounded-full bg-white/10 px-4 py-2 text-sm font-semibold">
              {school.region} Region
            </span>

            <span className="rounded-full border border-red-500/40 bg-red-500/10 px-4 py-2 text-sm font-semibold text-red-300">
              Division {school.division}
            </span>

            <span className="rounded-full bg-white/10 px-4 py-2 text-sm font-semibold">
              Season 1
            </span>
          </div>
        </section>

        <section className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {sections.map((item) => (
            <div key={item.title} className="rounded-2xl border border-white/10 bg-[#101827] p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-gray-500">
                {item.title}
              </p>
              <p className="mt-3 text-2xl font-black">{item.value}</p>
              <p className="mt-2 text-xs text-gray-400">{item.detail}</p>
            </div>
          ))}
        </section>

        <section className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="rounded-2xl border border-white/10 bg-[#101827] p-6">
            <h2 className="text-xl font-bold">Team Overview</h2>

            <div className="mt-5 space-y-4 text-sm">
              <div className="flex justify-between border-b border-white/10 pb-3">
                <span className="text-gray-400">Head Coach</span>
                <span>Not assigned</span>
              </div>

              <div className="flex justify-between border-b border-white/10 pb-3">
                <span className="text-gray-400">Players</span>
                <span>0 registered</span>
              </div>

              <div className="flex justify-between">
                <span className="text-gray-400">Regional Championship</span>
                <span>Pending</span>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#101827] p-6">
            <h2 className="text-xl font-bold">Season Information</h2>

            <p className="mt-4 text-sm leading-7 text-gray-400">
              NHBA Season 1 features 14 regular-season games per school.
              Each school faces the other seven schools in its region twice,
              with home and away matchups.
            </p>

            <p className="mt-4 text-xs text-gray-500">
              Official records and statistics will appear after verified games.
            </p>
          </div>
        </section>

        <div className="mt-8 rounded-2xl border border-dashed border-white/15 p-8 text-center">
          <h2 className="text-lg font-bold">Team activity coming soon</h2>
          <p className="mt-2 text-sm text-gray-400">
            Rosters, box scores, player leaders, and game history will populate here.
          </p>
        </div>
      </div>
    </main>
  );
}
export default function SchoolProfilePage() {
  return (
    <Suspense fallback={<div className="p-8">Loading school...</div>}>
      <SchoolProfileContent />
    </Suspense>
  );
}