
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getPortalAccess } from "@/lib/portal-access";
import { hasCapability, type Capability } from "@/lib/discord-policy";
import { PortalGate, PortalShell } from "@/app/portal-shell";
import StaffDashboard from "./staff-dashboard";
import RuleOperations from "./rule-operations";
import GameReports from "../coach/game-reports";

export const instant = false;

export default async function StaffPage() {
  await connection();

  const access = await getPortalAccess();

  if (!access.signedIn) {
    redirect("/staff/login");
  }

  if (!access.isStaff || !access.discordId) {
    return (
      <PortalGate role="Staff" title="Staff access required">
        <p>Your current Discord staff role could not be confirmed. Check your roles and try again.</p>
        <Link className="button button-outline" href="/">Return home</Link>
      </PortalGate>
    );
  }

  const can = (capability: Capability) => hasCapability(access, capability);
  const administration = can("administration");
  const review = can("review_stats");
  const support = can("support");
  const awards = can("awards");
  const leadership = access.isLeadership;
  const reportTypes: Record<string, Capability> = {
    incident: "incident",
    correction: "review_stats",
    moderation: "moderation_report",
    integrity: "moderation",
    support: "support",
  };
  const kinds = Object.keys(reportTypes).filter(kind => can(reportTypes[kind]));
  const groups = [
    { label: "League overview", items: [{ id: "overview", label: "At a glance" }] },
    { label: "Schools and coaches", items: administration ? [
      { id: "schools", label: "School directory" },
      { id: "coaches", label: "Head coaches" },
    ] : [] },
    { label: "Players and recruitment", items: administration ? [
      { id: "applications", label: "Player applications" },
      { id: "rosters", label: "Active signings" },
    ] : [] },
    { label: "Games and results", items: review ? [
      { id: "game-reports", label: "Game reports" },
    ] : [] },
    { label: "Rankings and playoffs", items: [
      ...(review ? [{ id: "season", label: "Season management" }] : []),
      ...(awards ? [{ id: "awards", label: "Awards" }] : []),
    ] },
    { label: "Moderation and eligibility", items: [
      ...(kinds.some(kind => kind !== "support") ? [{ id: "league-rule-operations", label: "Review queue" }] : []),
      ...(leadership ? [{ id: "transfers", label: "Transfer exceptions" }] : []),
    ] },
    { label: "Discord settings", items: leadership ? [
      { id: "channels", label: "Message channels" },
      { id: "roles", label: "School roles" },
    ] : [] },
    { label: "League controls", items: leadership ? [
      { id: "controls", label: "Registration and rosters" },
    ] : [] },
    { label: "Support and administration", items: [
      ...(support ? [{ id: "support", label: "Support tickets" }] : []),
      ...(kinds.length ? [{ id: "report", label: "File a private report" }] : []),
    ] },
  ].filter(group => group.items.length > 0);

  return (
    <PortalShell role="Staff" title="League operations" groups={groups}>
      {administration && <StaffDashboard />}
      {review && <GameReports school={null} />}
      <RuleOperations
        kinds={kinds}
        administration={administration}
        leadership={leadership}
        awards={awards}
        support={support}
      />
    </PortalShell>
  );
}
