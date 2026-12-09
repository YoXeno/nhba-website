
"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useParams } from "next/navigation";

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

function makeSlug(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function SchoolProfileContent() {
  const params = useParams();
  const slug = params.slug as string;
  const school = schools.find((item) => makeSlug(item.name) === slug);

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
              <p className="text-xs font-bold uppercase tracking-wider text-gray-500">{item.title}</p>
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
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#080d18] p-10 text-white">
          Loading school profile...
        </main>
      }
    >
      <SchoolProfileContent />
    </Suspense>
  );
}
