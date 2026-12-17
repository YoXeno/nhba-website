
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getPortalAccess } from "@/lib/portal-access";

export const instant = false;

export default async function CoachLoginPage() {
  await connection();
  const access = await getPortalAccess();

  if (access.isCoach) redirect("/coach");

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#080d18] px-5 text-white">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#101827] p-8">
        <p className="text-xs font-bold uppercase tracking-widest text-red-500">NHBA Coaching</p>
        <h1 className="mt-3 text-3xl font-black">Coach Login</h1>
        <p className="mt-3 text-sm leading-6 text-gray-400">
          Use the Discord account with the Head Coach role and exactly one mapped NHBA school role.
        </p>
        <p className="mt-4 text-sm leading-6 text-gray-400">
          Before signing in, read the <Link href="/legal/terms" className="underline">Terms of Service</Link> and <Link href="/legal/privacy" className="underline">Privacy Policy</Link>. You must meet NHBA’s age and guardian requirements.
        </p>
        {access.signedIn ? (
          <p className="mt-6 rounded-lg bg-red-500/10 p-4 text-sm text-red-300">
            {access.coachIssue ?? "Your current coaching roles could not be confirmed. Contact league staff to check your assignment."}
          </p>
        ) : (
          <a href="/api/auth/discord?next=/coach" className="mt-7 block rounded-lg bg-[#5865F2] px-5 py-3 text-center text-sm font-bold">
            Continue with Discord
          </a>
        )}
        <Link href="/portal#coaching" className="mt-7 block text-center font-bold underline">Apply to coach</Link>
        <Link href="/" className="mt-7 block text-center text-sm text-gray-400">Return Home</Link>
      </div>
    </main>
  );
}
