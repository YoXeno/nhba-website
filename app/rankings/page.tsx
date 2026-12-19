import { LeaguePage } from "../league-ui";
import Published from "./published";

export const metadata = { title: "Rankings | NHBA" };

export default function RankingsPage() {
  return (
    <LeaguePage
      eyebrow="National & regional"
      title="Rankings"
      description="National rankings use the latest published week. Until the first release, browse the active field by region and division."
    >
      <Published />
      <section className="league-block">
        <h2 className="league-heading">How rankings work</h2>
        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          <div>
            <h3 className="eyebrow">Elo ratings</h3>
            <p className="league-copy mt-2">
              Season 1 starts at 1,500 Elo. Each verified game uses a K-factor of 40, including postseason games.
              Rankings update when the competition week closes. The opening ranks determine upset bonuses of 50, 75 or 100 Elo for beating a team one, two or three tiers higher.
              Equal Elo uses point differential, wins, points scored, fewest points allowed, then the persisted opening rank.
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
