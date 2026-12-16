
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getPortalAccess } from "@/lib/portal-access";
import StaffDashboard from "./staff-dashboard";

export const instant = false;

export default async function StaffPage() {
  await connection();

  const access = await getPortalAccess();

  if (!access.signedIn) {
    redirect("/staff/login");
  }

  if (!access.isStaff) {
    return (
      <main>
        <h1>Access Denied</h1>
        <p>You do not have permission to access the NHBA Staff Portal.</p>
      </main>
    );
  }

  return <StaffDashboard />;
}
