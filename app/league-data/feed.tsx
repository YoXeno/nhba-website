import Link from "next/link";
import type { ReactNode } from "react";

// These are public presentation models. API adapters own validation and publication rules.
export type Feed<T> =
  | { status: "unpublished" }
  | { status: "loading" }
  | { status: "error"; retry?: () => void }
  | { status: "ready"; items: readonly T[] };

export const unpublished = { status: "unpublished" } as const;

export type FeedProps<T> = {
  feed: Feed<T>;
  pending: ReactNode;
};

export type PublicSchool = { name: string; slug: string };

export function SchoolName({ school }: { school: PublicSchool }) {
  return (
    <Link className="feed-school" href={`/schools/${encodeURIComponent(school.slug)}`} prefetch={false}>
      {school.name}
    </Link>
  );
}

type PanelProps<T> = FeedProps<T> & {
  label: string;
  empty: string;
  children: (items: readonly T[]) => ReactNode;
};

export function FeedPanel<T>({ feed, pending, label, empty, children }: PanelProps<T>) {
  switch (feed.status) {
    case "unpublished":
      return pending;
    case "loading":
      return (
        <div className="feed-loading" role="status">
          <span className="sr-only">Loading {label}…</span>
          <span aria-hidden="true" /><span aria-hidden="true" /><span aria-hidden="true" />
        </div>
      );
    case "error":
      return (
        <div className="feed-notice" role="alert">
          Couldn’t load {label}.
          {feed.retry && <button type="button" onClick={feed.retry}>Try again</button>}
        </div>
      );
    case "ready":
      return feed.items.length ? children(feed.items) : <p className="feed-notice" role="status">{empty}</p>;
  }
}
