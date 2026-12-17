import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Terms of Service | NHBA" };

export default function TermsPage() {
  return <>
    <h1 className="text-4xl font-bold text-white">Terms of Service</h1>
    <p>Proposed terms for the NHBA website and Discord bot. Effective date pending approval.</p>
    <section id="eligibility" className="scroll-mt-24">
      <h2 className="mb-2 text-xl font-bold text-white">1. Scope and eligibility</h2>
      <p>NHBA is a community league for Roblox basketball. Check both platforms’ requirements before connecting your accounts.</p>
      <ul className="mt-3 list-disc space-y-2 pl-6">
        <li>Discord requires you to be at least 13 and to meet any higher minimum age where you live. If you are below the age of majority, a parent or legal guardian must agree to the <a className="underline" href="https://discord.com/terms">Discord Terms of Service</a> on your behalf.</li>
        <li>Roblox requires a <a className="underline" href="https://create.roblox.com/docs/cloud/auth/oauth2-overview">13+ account to authorize account linking</a>. Review the <a className="underline" href="https://en.help.roblox.com/hc/en-us/articles/115004647846-Roblox-Terms-of-Use">Roblox Terms of Use</a> with a parent or legal guardian if you are a minor.</li>
      </ul>
      <p className="mt-3">NHBA’s minimum age and guardian consent requirements are still under review. League grade is a basketball classification. It does not verify your age.</p>
    </section>
    <section>
      <h2 className="mb-2 text-xl font-bold text-white">2. Accounts, applications and offers</h2>
      <p>Use only your own accounts, keep your credentials private and provide accurate league information. Account sharing and impersonation are prohibited. To apply, link Discord and Roblox and complete NHBA server verification.</p>
      <p className="mt-3">Submitting an application does not guarantee a roster spot. Players can receive multiple offers. Offers expire after 48 hours and the head coach can revoke an unaccepted offer. Accepting an offer adds you to that school’s roster, makes your verified Roblox username public and closes your other offers.</p>
      <p className="mt-3">Applying to coach does not grant access to a team. The coach portal requires the current Head Coach role and exactly one mapped NHBA school role in Discord.</p>
    </section>
    <section>
      <h2 className="mb-2 text-xl font-bold text-white">3. Conduct and authorized use</h2>
      <p>Do not harass, threaten, cheat, exploit bugs, falsify results, misuse personal information or attempt unauthorized access. Only the assigned head coach can issue offers for a school. Only the player receiving an offer can accept it.</p>
      <p className="mt-3">League staff may investigate misconduct and restrict participation under league rules. Staff cannot independently decide disputes involving their own school.</p>
    </section>
    <section>
      <h2 className="mb-2 text-xl font-bold text-white">4. Competition and transfers</h2>
      <p>Players may hold only one active signing. The league allows one transfer per season, subject to administrative exceptions. Same-division transfers without coach release carry a three-game suspension. A coach release or cross-division transfer allows immediate eligibility under the transfer rule. Existing disciplinary suspensions continue.</p>
      <p className="mt-3">Transfers close at the end of the regular season. Players cannot transfer to join an ongoing playoff run. Players cannot appeal transfer decisions, coach release refusals or transfer suspensions through the league. This does not waive statutory rights or privacy requests.</p>
    </section>
    <section><h2 className="mb-2 text-xl font-bold text-white">5. Service availability and changes</h2><p>Features may change or be unavailable during maintenance. Third-party platforms have their own rules. Material changes to these proposed terms should be communicated before taking effect. Nothing in these terms limits rights that cannot lawfully be waived.</p></section>
    <section><h2 className="mb-2 text-xl font-bold text-white">6. Contact and privacy</h2><p>The official contact channel is pending confirmation. See the <Link className="underline" href="/legal/privacy">Privacy Policy</Link> for proposed data practices.</p></section>
  </>;
}
