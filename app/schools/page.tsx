import { LeaguePage } from "../league-ui";
import SchoolBrowser from "./school-browser";

export const metadata = { title: "Schools | NHBA" };

export default function SchoolsPage() {
  return (
    <LeaguePage
      eyebrow="NHBA directory"
      title="Schools"
      description="Explore the four regions and find your school in Division I or Division II."
    >
      <SchoolBrowser />
      <p className="league-copy">Division assignments are subject to league confirmation.</p>
    </LeaguePage>
  );
}
