import { LeaguePage } from "../league-ui";
import { unpublished } from "../league-data/feed";
import { Rankings } from "../league-data/tables";
import SchoolBrowser from "../schools/school-browser";

export const metadata = { title: "Rankings | NHBA" };

export default function RankingsPage() {
  return (
    <LeaguePage
      eyebrow="National & regional"
      title="Rankings"
      description="Official rankings are pending. Browse the active schools by region and division."
    >
      <Rankings feed={unpublished} pending={<SchoolBrowser rankings />} />
      <section className="league-block">
        <h2 className="league-heading">How rankings work</h2>
        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          <div>
            <h3 className="eyebrow">Elo ratings</h3>
            <p className="league-copy mt-2">
              Each school starts at 1,500 Elo. Verified games adjust the rating using a K-factor of 32.
              NHBA releases rankings after every game in the round is verified.
            </p>
          </div>
          <div>
            <h3 className="eyebrow">Ranking groups</h3>
            <p className="league-copy mt-2">
              Both divisions compete in one national ranking. Each region also has an overall ranking
              and separate Division I and Division II rankings.
            </p>
          </div>
        </div>
      </section>
    </LeaguePage>
  );
}
