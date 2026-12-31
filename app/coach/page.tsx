
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getPortalAccess } from "@/lib/portal-access";
import { PortalGate, PortalShell } from "@/app/portal-shell";
import CoachRosterPanel from "./roster-panel";

export const instant = false;

const groups = [
  {
    label: "My team",
    items: [
      { id: "roster", label: "Team roster" },
      { id: "recruitment", label: "Recruitment" },
    ],
  },
  {
    label: "Game day",
    items: [
      { id: "upcoming", label: "Upcoming games" },
      { id: "eligibility", label: "Eligibility" },
      { id: "game-reports", label: "Game reports" },
    ],
  },
];

export default async function CoachPage() {
  await connection();
  const access = await getPortalAccess();

  if (!access.signedIn) redirect("/coach/login");

  if (!access.isCoach || !access.isHeadCoach || !access.school || !access.discordId) {
    return (
      <PortalGate role="Coach" title="Check your assignment">
        <p>
          {access.coachIssue ?? "Your Discord account needs the Head Coach role and exactly one mapped school role. Contact league staff if you need help."}
        </p>
        <Link href="/" className="button button-outline">Return to NHBA</Link>
      </PortalGate>
    );
  }

  return (
    <PortalShell role="Coach" title={access.school} groups={groups}>
      <CoachRosterPanel key={access.school} school={access.school} />
      <Link href="/" className="text-link mt-4">Return to NHBA</Link>
    </PortalShell>
  );
}
