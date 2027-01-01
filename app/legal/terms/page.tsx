import { discordInvite } from "@/lib/discord-invite";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Terms of Service | NHBA" };

export default function TermsPage() {
  return <>
    <h1 className="text-4xl font-bold text-white">Terms of Service</h1>
    <p>These terms govern participation in the NHBA website, Discord bot and related league services, operated by the NHBA administration led by Xeno (Discord: bh_xeno). By joining or using league services, you agree to follow these terms. If you do not agree, do not participate or link your accounts.</p>
    <section id="eligibility" className="scroll-mt-24">
      <h2 className="mb-2 text-xl font-bold text-white">1. About NHBA and eligibility</h2>
      <p>NHBA (National High School Basketball Association) is an independent Roblox basketball community, not an actual school athletics association. NHBA is not affiliated with, sponsored by or endorsed by Roblox, Discord or the schools represented in league play.</p>
      <p className="mt-3">You must be at least 13, meet any higher minimum age required where you live and be eligible to use both platforms. If you are under 18 or otherwise below the legal age of majority where you live, a parent or legal guardian must review these terms and the Privacy Policy with you and give permission before you participate. League grade is an in-game classification, not proof of age or real-world school enrollment.</p>
      <p className="mt-3">You must also follow the <a className="underline" href="https://discord.com/terms">Discord Terms of Service</a> and <a className="underline" href="https://en.help.roblox.com/hc/en-us/articles/115004647846-Roblox-Terms-of-Use">Roblox Terms of Use</a>.</p>
    </section>
    <section>
      <h2 className="mb-2 text-xl font-bold text-white">2. Accounts and registration</h2>
      <p>Use your own Discord and Roblox accounts, complete NHBA verification, and maintain only one league identity. Do not share accounts, impersonate another person, or create additional league identities to evade restrictions. Use usernames only; do not submit legal names, personal contact details or real-world school information. Keep passwords and sign-in codes private.</p>
      <p className="mt-3">Applying does not guarantee acceptance or a roster place. You can receive multiple signing offers but accept only one active signing. Offers expire after 48 hours and may be withdrawn before acceptance. Accepting an offer adds you to that school’s roster, publishes your verified Roblox username and closes your other offers. Coaching access requires current authorized Discord roles; an application alone does not grant access.</p>
    </section>
    <section>
      <h2 className="mb-2 text-xl font-bold text-white">3. Community conduct</h2>
      <p>Respect other participants. Harassment, discrimination, threats, bullying, impersonation, sexual or illegal content, disclosure of another person’s private information, spam, cheating, fabricated statistics, manipulation of results and attempts to bypass security or eligibility rules are prohibited. Do not exploit bugs; report them privately to staff.</p>
      <p className="mt-3">You are responsible for submissions you make. You retain ownership of your original content and permit NHBA to use it as reasonably necessary to operate, moderate and document league play. Staff may remove inappropriate submissions and investigate suspected misconduct.</p>
    </section>
    <section>
      <h2 className="mb-2 text-xl font-bold text-white">4. Competition, transfers and decisions</h2>
      <p>League records, schedules, ratings and statistics are subject to staff verification and correction. Only authorized staff may finalize official decisions. Do not knowingly field ineligible players or submit false results.</p>
      <p className="mt-3">Players may hold only one active signing and normally transfer once per season, subject to administrative exceptions. Same-division transfers without coach release carry a three-game suspension; a coach release or cross-division transfer removes that transfer-specific waiting period. Existing disciplinary suspensions still apply.</p>
      <p className="mt-3">Recruitment and releases are subject to current league controls and playoff restrictions. Transfers close at the end of the regular season; players cannot transfer to join an ongoing playoff run. There is no player appeal process for transfer decisions, coach release refusals or transfer suspensions. This does not waive statutory rights or privacy requests.</p>
    </section>
    <section>
      <h2 className="mb-2 text-xl font-bold text-white">5. Enforcement and availability</h2>
      <p>NHBA may investigate rule violations, correct inaccurate records, restrict access, suspend or remove participants, and close registration or league operations. Account-age or account-linking indicators alone do not prove wrongdoing; staff review is required. You may stop using league services and request account deletion as described in the Privacy Policy.</p>
      <p className="mt-3">NHBA is community-run; features may be interrupted, changed or discontinued. Services are provided as available, without guarantees to the extent permitted by applicable law. Nothing here limits rights or remedies that cannot lawfully be waived.</p>
    </section>
    <section>
      <h2 className="mb-2 text-xl font-bold text-white">6. Changes and contact</h2>
      <p>We will update the effective date when these terms change and communicate material changes through the site or official <a className="underline" href={discordInvite}>NHBA Discord</a>. Contact league administration there. For private information or account requests, DM bh_xeno instead of posting publicly. See the <Link className="underline" href="/legal/privacy">Privacy Policy</Link>.</p>
    </section>
  </>;
}
