import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Privacy Policy | NHBA" };

export default function PrivacyPage() {
  return <>
    <h1 className="text-4xl font-bold text-white">Privacy Policy</h1>
    <p>Proposed notice for the NHBA website and Discord bot. Effective date and responsible operator contact pending approval.</p>
    <section>
      <h2 className="mb-2 text-xl font-bold text-white">1. Account linking and Discord</h2>
      <p>When you connect, NHBA saves account IDs, usernames, an internal sign-in ID and verification and role update times. This happens even if you never submit an application. Staff reviewing applications can see the Discord account creation date derived from its ID, along with Roblox linking and verification dates. Account age does not establish your age or automatically affect eligibility. Session cookies support sign-in.</p>
      <p className="mt-3">NHBA checks Discord server membership and roles to verify participants and authorize staff and coaches. To detect duplicate head coaches, the bot checks the server member list, including members who have never signed in to NHBA.</p>
      <p className="mt-3">The bot processes server, member and interaction IDs, command options and school selections to handle requests, prevent duplicates and manage roles. NHBA records staff actions and the Discord IDs and schools of observed head coaches to maintain coaching history.</p>
    </section>
    <section>
      <h2 className="mb-2 text-xl font-bold text-white">2. Applications and offers</h2>
      <p>NHBA connects applications to your account and records your requested school and application status. Player applications include your verified Roblox username, league grade, position and the time you agreed to share your details. Your Practical Basketball username, jersey preference and introduction are optional.</p>
      <p className="mt-3">Authorized staff review player and coaching applications. The requested school’s head coach can see a player’s Roblox username, league grade, position and pending offer status in the coach portal. NHBA records offers, decisions and signings to manage rosters and eligibility.</p>
    </section>
    <section>
      <h2 className="mb-2 text-xl font-bold text-white">3. Public information and service providers</h2>
      <p>Public rosters show verified Roblox usernames for signed players and assigned head coaches. They exclude account IDs and application introductions. School roles can also show team membership in Discord. League profiles and competition records may display player handles and basketball information.</p>
      <p className="mt-3">Discord and Roblox provide account and platform services. Supabase handles authentication and data storage. Vercel hosts the website. Each provider has its own privacy policy.</p>
    </section>
    <section>
      <h2 className="mb-2 text-xl font-bold text-white">4. Retention and security</h2>
      <p>NHBA stores account and application records to run the league. The retention schedule, backup deletion process and treatment of historical competition records are pending review.</p>
      <p className="mt-3">The website checks account access and the bot verifies command signatures. Never share passwords or sign-in codes with staff.</p>
    </section>
    <section id="requests" className="scroll-mt-24">
      <h2 className="mb-2 text-xl font-bold text-white">5. Privacy requests</h2>
      <p>NHBA still needs to confirm a private contact channel, identity checks and the process for access, correction and deletion requests. Disconnecting a platform account does not automatically delete NHBA records.</p>
      <p className="mt-3">Keep requests private. Do not post account identifiers or personal details in public Discord channels.</p>
    </section>
    <section>
      <h2 className="mb-2 text-xl font-bold text-white">6. Younger participants</h2>
      <p>Review the <Link className="underline" href="/legal/terms#eligibility">platform age and guardian requirements</Link> before connecting. NHBA’s participation age, guardian consent process and handling of children’s information still need review before launch.</p>
      <p className="mt-3">Keep your real name, birth date, school, location and contact details out of applications. Choose your NHBA school and league grade only.</p>
    </section>
    <section><h2 className="mb-2 text-xl font-bold text-white">7. Updates</h2><p>This draft will be revised to reflect verified operational practices before publication. Material changes should be communicated to participants.</p></section>
  </>;
}
