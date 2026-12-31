
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getPortalAccess } from "@/lib/portal-access";
import { PortalGate } from "@/app/portal-shell";

export const instant = false;

export default async function StaffLoginPage() {
  await connection();
  const access = await getPortalAccess();

  if (access.isStaff) redirect("/staff");

  return (
    <PortalGate role="Staff" title="Staff sign in">
      <p>Use the Discord account with your NHBA staff role.</p>
      <p className="text-sm leading-6">
        Before signing in, read the <Link href="/legal/terms" className="underline">Terms of Service</Link> and <Link href="/legal/privacy" className="underline">Privacy Policy</Link>. You must meet NHBA’s age and guardian requirements.
      </p>
      {access.signedIn ? (
        <p role="alert" className="text-amber-200">
          We couldn’t verify your staff role. Check your roles in Discord and try again.
        </p>
      ) : (
        <a href="/api/auth/discord?next=/staff" className="button button-primary w-full">
          Continue with Discord
        </a>
      )}
      <Link href="/" className="button button-quiet w-full">Return home</Link>
    </PortalGate>
  );
}
