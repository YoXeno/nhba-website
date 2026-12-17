
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getPortalAccess } from "@/lib/portal-access";
import CoachRosterPanel from "./roster-panel";

export const instant = false;

export default async function CoachPage() {
  await connection();
  const access = await getPortalAccess();

  if (!access.signedIn) redirect("/coach/login");

  if (!access.isCoach || !access.isHeadCoach || !access.school || !access.discordId) {
    return (
      <main className="min-h-screen bg-[#080d18] p-8 text-white">
        <h1 className="text-3xl font-black">Access Denied</h1>
        <p className="mt-3 text-gray-400">
          {access.coachIssue ?? "Your Discord account needs the Head Coach role and exactly one mapped school role. Contact league staff if you need help."}
        </p>
        <Link href="/" className="mt-6 inline-block text-red-400">Return Home</Link>
      </main>
    );
  }

  const sections = [
    ["Schedule", "View your school's weekly matchups."],
    ["Game Submissions", "Submit official game results and statistics."],
    ["Team Statistics", "Review player and team performance."],
  ];

  return (
    <main className="min-h-screen bg-[#080d18] px-5 py-12 text-white">
      <div className="mx-auto max-w-7xl">
        <p className="text-xs font-bold uppercase tracking-[0.25em] text-red-500">NHBA Coaching</p>
        <h1 className="mt-3 text-4xl font-black">Coach Portal<span className="text-red-500">.</span></h1>
        <div className="mt-6 rounded-2xl border border-red-500/20 bg-[#101827] p-6">
          <p className="text-sm text-gray-400">Assigned School</p>
          <h2 className="mt-2 text-2xl font-black">{access.school}</h2>
        </div>

        <CoachRosterPanel key={access.school} school={access.school} />

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {sections.map(([title, description]) => (
            <div key={title} className="rounded-2xl border border-white/10 bg-[#101827] p-6">
              <h2 className="text-xl font-bold">{title}</h2>
              <p className="mt-3 text-sm leading-6 text-gray-400">{description}</p>
              <p className="mt-5 text-xs font-bold uppercase tracking-wider text-gray-500">
                Coaching tools coming next
              </p>
            </div>
          ))}
        </div>

        <Link href="/" className="mt-10 inline-block text-sm text-gray-400 hover:text-white">
          ← Return to NHBA
        </Link>
      </div>
    </main>
  );
}
