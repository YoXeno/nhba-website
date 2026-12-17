import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Legal Center | NHBA" };

export default function LegalPage() {
  return <>
    <h1 className="text-4xl font-bold text-white">Legal Center</h1>
    <p>These policies cover the National High School Basketball Association (NHBA) website, Discord bot and related league services. NHBA is an independent, community-run Roblox basketball league.</p>
    <div className="grid gap-4 sm:grid-cols-2">
      <Link href="/legal/terms" className="rounded-xl border border-slate-600 p-6 hover:border-white"><h2 className="text-xl font-bold text-white">Terms of Service</h2><p className="mt-2">Participation, account use and league conduct.</p></Link>
      <Link href="/legal/privacy" className="rounded-xl border border-slate-600 p-6 hover:border-white"><h2 className="text-xl font-bold text-white">Privacy Policy</h2><p className="mt-2">Account information, applications and bot interactions.</p></Link>
    </div>
    <nav aria-label="Before joining" className="flex flex-wrap gap-x-6 gap-y-3">
      <Link className="underline underline-offset-4" href="/legal/terms#eligibility">Age and guardian requirements</Link>
      <Link className="underline underline-offset-4" href="/legal/privacy#requests">Privacy requests</Link>
    </nav>
  </>;
}
