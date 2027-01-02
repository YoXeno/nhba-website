import { discordInvite } from "@/lib/discord-invite";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Privacy Policy | NHBA" };

export default function PrivacyPage() {
  return <>
    <h1 className="text-4xl font-bold text-white">Privacy Policy</h1>
    <p className="text-sm text-slate-400">Last updated January 2, 2027 — support ticket and notification disclosure.</p>
    <p>The National High School Basketball Association (NHBA) is an independent Roblox basketball league run by the NHBA administration, led by Xeno (Discord: bh_xeno). This policy explains how our website, Discord bot and related league services handle information and how to make a private request.</p>
    <section>
      <h2 className="mb-2 text-xl font-bold text-white">1. Information we collect</h2>
      <ul className="list-disc space-y-3 pl-6">
        <li><strong>Discord and sign-in:</strong> Discord account ID and username, internal authentication identifier, linking and verification timestamps, and server-role confirmation. Supabase authentication may receive additional account metadata authorized during Discord sign-in, such as profile information; consult the permission screen before approving. We do not ask for your Discord password.</li>
        <li><strong>Roblox:</strong> We request the openid and profile permissions through Roblox account authorization and save the verified account ID and username with linking and verification times. We do not ask for your Roblox password. These account records are created when you connect, even if you never apply.</li>
        <li><strong>Applications:</strong> Verified username, chosen NHBA school, league grade, position, application status and consent time. Practical Basketball username, jersey number and introduction are optional. Coaching applications record the linked identity, school and status. We no longer ask for real names; older records may contain previously submitted names, which are excluded from current application reads.</li>
        <li><strong>Competition records:</strong> Roster membership, offers, signings, transfers, eligibility and suspension information, game reports, scores, statistics, ratings, results and staff decisions as these services are used.</li>
        <li><strong>Discord bot and administration:</strong> Server, member and interaction IDs, role membership, command options, school selections, and records of staff actions and coaching assignments. The bot may check the server member list, including people who have not signed in, to validate role assignments and detect duplicate head coaches.</li>
        <li><strong>Support tickets:</strong> If you request support, we store the linked account, category, subject, description, replies, timestamps and resolution status. Your ticket conversation is visible to you and authorized support staff. Internal case decisions are not shown to requesters. The bot may send generic ticket activity notifications in a private staff channel or to your linked Discord account; ticket contents remain in the website portal. The retention and private request process below also apply to tickets.</li>
        <li><strong>Technical information:</strong> Authentication and temporary account-linking cookies, technical requests and operational logs. Hosting and authentication providers may process network addresses, browser information and request details for security and service operation.</li>
      </ul>
      <p className="mt-3">Use usernames only. Do not provide real names, birth dates, real-world school names, locations, passwords or personal contact details in applications or game reports.</p>
    </section>
    <section>
      <h2 className="mb-2 text-xl font-bold text-white">2. Why we use it</h2>
      <p>We use information to sign you in, verify your accounts and Discord membership, operate league features, process applications and offers, confirm staff and coach permissions, maintain accurate league records, and investigate abuse and resolve disputes.</p>
      <p className="mt-3">We enforce unique linked accounts. Staff may review the Discord account creation date derived from its ID and Roblox linking and verification dates. Account age is not a person’s age and does not prove alternate-account use. NHBA does not use automated bans based solely on these indicators. Advanced device or GPU fingerprinting and VPN detection are not part of current NHBA verification; we will review and update this notice before introducing additional checks.</p>
    </section>
    <section>
      <h2 className="mb-2 text-xl font-bold text-white">3. Who can see your information</h2>
      <p>Public rosters show verified Roblox usernames for signed players and assigned head coaches. Public competition records may display usernames, team history, statistics, schedules, results and awards where available. Discord school roles can also reveal team membership. Public rosters exclude private account IDs and application introductions.</p>
      <p className="mt-3">Authorized staff review identity, applications, eligibility, administrative records and reports as needed. The requested school’s head coach can see a player’s verified Roblox username, league grade, position and pending offer status. Coaches are restricted to their assigned schools.</p>
      <p className="mt-3">NHBA does not sell personal information or share it for advertising. We use Discord and Roblox for platform services, Supabase for authentication and database hosting, and Vercel for website hosting. They process information under their own terms and privacy notices. Information may also be disclosed when legally required or necessary to protect participants and service security.</p>
      <p className="mt-3"><a className="underline" href="https://discord.com/privacy">Discord privacy</a> · <a className="underline" href="https://en.help.roblox.com/hc/en-us/articles/115004630823-Roblox-Privacy-and-Cookie-Policy">Roblox privacy</a> · <a className="underline" href="https://supabase.com/privacy">Supabase privacy</a> · <a className="underline" href="https://vercel.com/legal/privacy-policy">Vercel privacy</a></p>
    </section>
    <section>
      <h2 className="mb-2 text-xl font-bold text-white">4. Cookies, retention and security</h2>
      <p>Session cookies support sign-in. Temporary Roblox authorization cookies are set to expire after ten minutes and are cleared on completion. We use access controls and signed Discord interactions to protect league records. No system can guarantee absolute security.</p>
      <p className="mt-3">We keep account and application information while needed to administer participation and resolve outstanding issues. Historic competition records may be retained without direct account identifiers so game results remain accurate. Security, moderation and audit records may be kept as needed for legitimate investigations, record integrity and legal obligations. We aim to remove unnecessary personal information rather than keep it indefinitely.</p>
      <p className="mt-3">Backups and infrastructure logs may retain information after it is removed from active systems until the relevant provider retention cycle ends. Retention depends on service configuration; we do not promise a fixed backup expiration period. Contact us for available details about your records.</p>
    </section>
    <section id="requests" className="scroll-mt-24">
      <h2 className="mb-2 text-xl font-bold text-white">5. Your choices and privacy requests</h2>
      <p>To request access to, correction of, or deletion of your information, contact NHBA’s privacy contact, <strong>bh_xeno</strong>, by private Discord DM through the <a className="underline" href={discordInvite}>official NHBA Discord server</a>. Tell us the type of request and your linked username. We may confirm ownership through the linked account before acting; never send passwords, tokens or sign-in codes.</p>
      <p className="mt-3">We aim to complete verified deletion requests within 30 days, subject to applicable law, necessary security or dispute records and technical limitations. We will explain any delay or information we need to retain. Historical results and statistics may be preserved in anonymized form where possible. Requests are handled manually. Parents or guardians may contact us privately for assistance with their child’s account.</p>
      <p className="mt-3">You can revoke NHBA authorization in Discord or Roblox account settings. Revoking access or leaving the server does not automatically delete existing NHBA records. Depending on applicable law, you may have additional privacy rights. Do not post privacy requests publicly.</p>
    </section>
    <section>
      <h2 className="mb-2 text-xl font-bold text-white">6. Younger participants</h2>
      <p>NHBA account linking and league participation are intended for users age 13 or older who satisfy the platform and local age requirements. Users under 18 or otherwise below the age of majority must obtain parent or legal guardian permission before participating. See the <Link className="underline" href="/legal/terms#eligibility">eligibility requirements</Link>.</p>
      <p className="mt-3">We do not knowingly collect personal information from children under 13. If we learn that an ineligible child has provided account or application information, we will restrict participation and take appropriate steps to remove that information. Parents or guardians can contact bh_xeno privately to report a concern or request removal.</p>
    </section>
    <section>
      <h2 className="mb-2 text-xl font-bold text-white">7. Updates</h2>
      <p>We will revise the effective date when this policy changes and communicate material changes through our website or official Discord. Contact bh_xeno privately with questions about this policy.</p>
    </section>
  </>;
}
