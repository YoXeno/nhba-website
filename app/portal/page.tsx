
"use client";

import Link from "next/link";
import { useState } from "react";

type Role = "Player" | "Coach" | "Administrator";

const dashboards = {
  Player: {
    subtitle: "Your basketball journey, all in one place.",
    cards: [
      { title: "My Profile", description: "Manage your player information and account details.", action: "View Profile", icon: "👤" },
      { title: "My Team", description: "View your school, roster status, and teammates.", action: "View Team", icon: "🏀" },
      { title: "My Statistics", description: "Track your season performance and career numbers.", action: "View Statistics", icon: "📊" },
      { title: "Game History", description: "Review your appearances and official box scores.", action: "View Games", icon: "📅" },
    ],
    status: "No active roster assignment",
    notice: "Your player dashboard is ready. Your official information will appear here once your account is registered.",
  },
  Coach: {
    subtitle: "Manage your school and lead your team.",
    cards: [
      { title: "Team Roster", description: "Manage players and review roster applications.", action: "Manage Roster", icon: "👥" },
      { title: "Weekly Matchups", description: "View your assigned opponents for each round.", action: "View Schedule", icon: "📅" },
      { title: "Game Submissions", description: "Submit results and upload Practical Basketball exports.", action: "Submit Game", icon: "📋" },
      { title: "Team Statistics", description: "Review your team's official statistics and performance.", action: "View Statistics", icon: "📊" },
    ],
    status: "No school assignment",
    notice: "Your coaching dashboard will display your assigned school's information once your account is approved.",
  },
  Administrator: {
    subtitle: "Oversee league operations and official records.",
    cards: [
      { title: "Player Applications", description: "Review player registrations and roster requests.", action: "Review Players", icon: "👤" },
      { title: "Game Approvals", description: "Verify submitted results and official box scores.", action: "Review Games", icon: "🏀" },
      { title: "League Rankings", description: "Manage ranking releases and Elo records.", action: "Manage Rankings", icon: "📈" },
      { title: "League Management", description: "Manage schools, coaches, seasons, and awards.", action: "Manage League", icon: "⚙️" },
    ],
    status: "Administrator access required",
    notice: "Administrative tools will become available to authorized league administrators.",
  },
};

export default function PortalPage() {
  const [role, setRole] = useState<Role>("Player");
  const dashboard = dashboards[role];

  return (
    <main className="flex-1 bg-[#080d18] px-5 py-12 text-white">
      <div className="mx-auto max-w-7xl">
        <div className="mb-10">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.25em] text-red-500">
            NHBA Account Center
          </p>
          <h1 className="text-4xl font-black tracking-tight sm:text-5xl">
            Your Portal<span className="text-red-500">.</span>
          </h1>
          <p className="mt-3 text-gray-400">
            {dashboard.subtitle}
          </p>
        </div>

        <section className="mb-10 rounded-2xl border border-white/10 bg-[#101827] p-5 sm:p-7">
          <div className="mb-5">
            <h2 className="text-lg font-bold">Choose Dashboard View</h2>
            <p className="mt-1 text-sm text-gray-400">
              Access your NHBA account or enter your authorized staff or coach portal.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            {(["Player"] as Role[]).map((item) => (
              <button
                key={item}
                onClick={() => setRole(item)}
                className={`rounded-lg px-5 py-3 text-sm font-bold transition ${
                  role === item
                    ? "bg-red-600 text-white"
                    : "border border-white/10 bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white"
                }`}
              >
                {item}
              </button>
            ))}
            <Link href="/coach" className="rounded-lg border border-white/10 bg-white/5 px-5 py-3 text-sm font-bold text-gray-400 transition hover:bg-white/10 hover:text-white">Coach Portal</Link>
            <Link href="/staff" className="rounded-lg border border-white/10 bg-white/5 px-5 py-3 text-sm font-bold text-gray-400 transition hover:bg-white/10 hover:text-white">Staff Portal</Link>
          </div>
        </section>

        <section className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-white/10 bg-[#101827] p-5">
            <p className="text-sm text-gray-400">Account Role</p>
            <p className="mt-3 text-2xl font-black">{role}</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#101827] p-5 sm:col-span-2">
            <p className="text-sm text-gray-400">Account Status</p>
            <p className="mt-3 text-lg font-bold">{dashboard.status}</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#101827] p-5">
            <p className="text-sm text-gray-400">Season</p>
            <p className="mt-3 text-2xl font-black">Season 1</p>
          </div>
        </section>

        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-2xl font-black">Dashboard</h2>
          <span className="rounded-full border border-red-500/30 bg-red-500/10 px-3 py-1 text-xs font-bold text-red-400">
            Preview
          </span>
        </div>

        <section className="grid gap-5 sm:grid-cols-2">
          {dashboard.cards.map((card) => (
            <div
              key={card.title}
              className="group rounded-2xl border border-white/10 bg-[#101827] p-6 transition hover:border-red-500/50 hover:bg-[#131e30]"
            >
              <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-white/5 text-2xl">
                {card.icon}
              </div>
              <h3 className="text-xl font-bold">{card.title}</h3>
              <p className="mt-2 min-h-12 text-sm leading-6 text-gray-400">
                {card.description}
              </p>
              <button
                disabled
                className="mt-5 cursor-not-allowed rounded-lg border border-white/10 px-4 py-2 text-sm font-bold text-gray-500"
              >
                {card.action} · Coming Soon
              </button>
            </div>
          ))}
        </section>

        <section className="mt-8 rounded-2xl border border-white/10 bg-[#101827] p-6">
          <div className="flex items-start gap-4">
            <div className="text-2xl">ℹ️</div>
            <div>
              <h3 className="font-bold">Account Information</h3>
              <p className="mt-2 text-sm leading-6 text-gray-400">
                {dashboard.notice}
              </p>
            </div>
          </div>
        </section>

        <p className="mt-8 text-center text-xs text-gray-600">
          NHBA Season 1 · One Nation. One Game.
        </p>
      </div>
    </main>
  );
}
