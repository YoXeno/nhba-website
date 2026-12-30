import Link from "next/link";
import { FeedPanel, SchoolName, type FeedProps, type PublicSchool } from "./feed";

type Game = {
  id: string;
  home: PublicSchool;
  away: PublicSchool;
  round: number;
  stage?: string;
};

export type Matchup = Game & {
  tipoff: string | null;
  status: string;
};

export type VerifiedScore = Game & {
  verified: true;
  kind?: string;
  homeScore: number;
  awayScore: number;
  completedAt: string;
};

const gameTime = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC", month: "short", day: "numeric", year: "numeric",
  hour: "numeric", minute: "2-digit", timeZoneName: "short",
});

const timestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i;

function GameTime({ value }: { value: string | null }) {
  if (!value || !timestamp.test(value) || !Number.isFinite(Date.parse(value))) {
    return <span>Time pending</span>;
  }
  return <time dateTime={value}>{gameTime.format(new Date(value))}</time>;
}

function MatchupCard({ game, time, status, score }: {
  game: Game;
  time: string | null;
  status: string;
  score?: VerifiedScore;
}) {
  return (
    <li className="feed-game">
      <div className="feed-caption">
        <span>{game.stage && game.stage !== "regular" ? game.stage + " · Week" : "Round"} {game.round}</span>
        <strong>{status}</strong>
      </div>
      <div className="feed-team">
        <span>Away</span><SchoolName school={game.away} />
        {score && <b>{score.awayScore}</b>}
      </div>
      <div className="feed-team">
        <span>Home</span><SchoolName school={game.home} />
        {score && <b>{score.homeScore}</b>}
      </div>
      <div className="feed-time">
        {score ? "Completed · " : "Tipoff · "}
        <GameTime value={time} />
      </div>
      <Link className="text-link" prefetch={false} href={"/games/"+game.id}>
        {score?.kind === "played" ? "Box score" : "Game center"} ↗
      </Link>
    </li>
  );
}

export function Schedule({ feed, pending }: FeedProps<Matchup>) {
  return (
    <FeedPanel feed={feed} pending={pending} label="matchups" empty="No matchups in this view.">
      {(games) => (
        <ul className="feed-games" aria-label="Matchups">
          {games.map((game) => (
            <MatchupCard key={game.id} game={game} time={game.tipoff} status={game.status} />
          ))}
        </ul>
      )}
    </FeedPanel>
  );
}

export function Scores({ feed, pending }: FeedProps<VerifiedScore>) {
  const invalid = feed.status === "ready" && feed.items.some((game) =>
    game.verified !== true ||
    [game.homeScore, game.awayScore].some((n) => !Number.isSafeInteger(n) || n < 0)
  );

  return (
    <FeedPanel
      feed={invalid ? { status: "error" } : feed}
      pending={pending}
      label="scores"
      empty="No verified scores in this view."
    >
      {(games) => (
        <ul className="feed-games" aria-label="Verified results">
          {games.map((game) => (
            <MatchupCard key={game.id} game={game} time={game.completedAt} status={game.kind && game.kind !== "played" ? game.kind : "Final"} score={game} />
          ))}
        </ul>
      )}
    </FeedPanel>
  );
}
