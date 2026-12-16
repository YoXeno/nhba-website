import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Terms of Service | NHBA" };

export default function TermsPage() {
  return <>
    <h1 className="text-4xl font-bold text-white">Terms of Service</h1>
    <p>Proposed terms for the NHBA website and Discord bot. Effective date pending approval.</p>
    <section><h2 className="mb-2 text-xl font-bold text-white">1. Scope and eligibility</h2><p>NHBA is a community league for Roblox basketball, not a real school athletics authority. Participants must comply with applicable Roblox and Discord terms and age requirements. NHBA-specific minimum age and any guardian consent requirements remain under review.</p></section>
    <section><h2 className="mb-2 text-xl font-bold text-white">2. Accounts and applications</h2><p>Use accounts you control, provide accurate league information and do not impersonate others. Registration requires linked Roblox and Discord accounts and completed server verification. An application is not a guarantee of a roster spot. Keep credentials private.</p></section>
    <section><h2 className="mb-2 text-xl font-bold text-white">3. Conduct and authorized use</h2><p>Do not harass, threaten, cheat, exploit bugs, falsify results, misuse personal information or attempt unauthorized access. Coaches and staff may use signing commands only within their assigned authority. League administrators may investigate misconduct and restrict participation consistent with league rules and applicable law.</p></section>
    <section><h2 className="mb-2 text-xl font-bold text-white">4. Competition and transfers</h2><p>Players may hold only one active signing. The agreed league policy allows one transfer per season, subject to administrative exceptions. Same-division transfers without coach release carry a three-game suspension; released players and cross-division transfers are immediately eligible under the transfer rule. Transfers close at the end of the regular season. Players cannot transfer to join an ongoing playoff run. League transfer decisions have no player appeal mechanism; this does not waive statutory rights or privacy requests.</p></section>
    <section><h2 className="mb-2 text-xl font-bold text-white">5. Service availability and changes</h2><p>Features may change or be unavailable during maintenance. Third-party platforms have their own rules. Material changes to these proposed terms should be communicated before taking effect. Nothing in these terms limits rights that cannot lawfully be waived.</p></section>
    <section><h2 className="mb-2 text-xl font-bold text-white">6. Contact and privacy</h2><p>The official contact channel is pending confirmation. See the <Link className="underline" href="/legal/privacy">Privacy Policy</Link> for proposed data practices.</p></section>
  </>;
}
