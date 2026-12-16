import Link from "next/link";
import { EmptyPanel, LeaguePage } from "../league-ui";
import { unpublished } from "../league-data/feed";
import { PlayerDirectory } from "../league-data/players";

export const metadata = { title: "Players | NHBA" };

export default function PlayersPage() {
  return (
    <LeaguePage
      eyebrow="NHBA directory"
      title="Player profiles"
      description="Follow the players representing their schools in Practical Basketball."
    >
      <PlayerDirectory
        feed={unpublished}
        pending={
          <EmptyPanel title="Public profiles are pending">
            Player profiles will appear here when NHBA publishes its rosters.
            You can already <Link href="/schools">explore the schools</Link> in each region.
          </EmptyPanel>
        }
      />
      <div className="league-grid">
        <section className="league-block flex flex-col items-start">
          <p className="eyebrow">New players</p>
          <h2 className="league-heading mt-2">Join the league</h2>
          <p className="league-copy mt-3 mb-6">
            Connect your Discord and Roblox accounts to start your application.
          </p>
          <Link href="/register" className="button button-primary mt-auto">
            Player registration <span aria-hidden="true">↗</span>
          </Link>
        </section>
        <section className="league-block flex flex-col items-start">
          <p className="eyebrow">Returning players</p>
          <h2 className="league-heading mt-2">Your account</h2>
          <p className="league-copy mt-3 mb-6">
            Visit the player portal for account access and team information.
          </p>
          <Link href="/portal" className="button button-outline mt-auto">
            Open player portal <span aria-hidden="true">↗</span>
          </Link>
        </section>
      </div>
    </LeaguePage>
  );
}
