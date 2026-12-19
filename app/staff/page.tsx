
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getPortalAccess } from "@/lib/portal-access";
import StaffDashboard from "./staff-dashboard";
import RuleOperations from "./rule-operations";
import GameReports from "../coach/game-reports";
import { hasCapability,type Capability } from "@/lib/discord-policy";

export const instant = false;

export default async function StaffPage() {
  await connection();

  const access = await getPortalAccess();

  if (!access.signedIn) {
    redirect("/staff/login");
  }

  if (!access.isStaff || !access.discordId) {
    return (
      <main>
        <h1>Access Denied</h1>
        <p>Your current Discord staff role could not be confirmed. Check your roles and try again.</p>
      </main>
    );
  }

  const kinds=Object.entries({incident:"incident",correction:"review_stats",moderation:"moderation_report",integrity:"moderation",support:"support"} as Record<string,Capability>)
    .filter(([,capability])=>hasCapability(access,capability)).map(([kind])=>kind);
  return <>
    <header className="mx-auto max-w-7xl px-5 pt-8"><h1 className="text-3xl font-black">NHBA staff portal</h1><a className="mt-2 inline-block text-link" href="#league-rule-operations">League rule operations ↓</a></header>
    {hasCapability(access,"administration") ? <StaffDashboard /> : hasCapability(access,"review_stats") ? <main className="mx-auto max-w-7xl px-5"><GameReports school={null}/></main> : null}
    <RuleOperations kinds={kinds} leadership={access.isLeadership} awards={hasCapability(access,"awards")} support={hasCapability(access,"support")} />
  </>;
}
