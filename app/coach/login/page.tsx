
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getPortalAccess } from "@/lib/portal-access";
import { PortalGate } from "@/app/portal-shell";

export const instant = false;

export default async function CoachLoginPage() {
  await connection();
  const access = await getPortalAccess();

  if (access.isCoach) redirect("/coach");

  return (
    <PortalGate role="Coach" title="Coach sign in">
      <p>Use your Discord account with the Head Coach role and exactly one mapped NHBA school role.</p>
      <p className="text-sm leading-6">
        Before signing in, read the <Link href="/legal/terms" className="underline">Terms of Service</Link> and <Link href="/legal/privacy" className="underline">Privacy Policy</Link>. You must meet NHBA’s age and guardian requirements.
      </p>
      {access.signedIn ? (
        <p role="alert" className="text-amber-200">
          {access.coachIssue ?? "Your current coaching roles could not be confirmed. Contact league staff to check your assignment."}
        </p>
      ) : (
        <a href="/api/auth/discord?next=/coach" className="button button-primary">Continue with Discord</a>
      )}
      <div className="portal-actions">
        <Link href="/portal#coaching" className="button button-outline">Apply to coach</Link>
        <Link href="/" className="button button-quiet">Return home</Link>
      </div>
    </PortalGate>
  );
}
