import Link from "next/link";
import { FeedPanel, SchoolName, type FeedProps, type PublicSchool } from "./feed";

export type PublicPlayer = {
  slug: string;
  displayName: string;
  school: PublicSchool | null;
  jerseyNumber: string | null;
  position: string | null;
};

export function PlayerProfile({ player }: { player: PublicPlayer }) {
  return (
    <article className="feed-player">
      {player.jerseyNumber != null && (
        <span className="feed-number"><span className="sr-only">Jersey </span>#{player.jerseyNumber}</span>
      )}
      <div>
        <h2><Link prefetch={false} href={"/players/"+encodeURIComponent(player.slug)}>{player.displayName}</Link></h2>
        {player.position && <p>{player.position}</p>}
        {player.school && <SchoolName school={player.school} />}
      </div>
    </article>
  );
}

export function PlayerDirectory({ feed, pending }: FeedProps<PublicPlayer>) {
  return (
    <FeedPanel feed={feed} pending={pending} label="player profiles" empty="No public player profiles in this view.">
      {(players) => (
        <ul className="feed-players" aria-label="Player profiles">
          {players.map((player) => <li key={player.slug}><PlayerProfile player={player} /></li>)}
        </ul>
      )}
    </FeedPanel>
  );
}

export function SchoolRoster({ feed, pending, school }: FeedProps<PublicPlayer> & { school: PublicSchool }) {
  const roster = feed.status === "ready" ? {
    ...feed,
    items: feed.items.filter((player) => player.school?.slug === school.slug),
  } : feed;

  return (
    <FeedPanel feed={roster} pending={pending} label="roster" empty="No players listed for this school.">
      {(players) => (
        <ul className="feed-roster" aria-label={`${school.name} roster`}>
          {players.map((player) => (
            <li key={player.slug}>
              <span className="feed-number">{player.jerseyNumber != null ? `#${player.jerseyNumber}` : "—"}</span>
              <strong>{player.displayName}</strong>
              {player.position && <span>{player.position}</span>}
            </li>
          ))}
        </ul>
      )}
    </FeedPanel>
  );
}
