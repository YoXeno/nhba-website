"use client";

import Link from "next/link";
import { Suspense, use, useEffect, useState } from "react";
import { PortalGate, PortalSection, PortalShell, useConfirmation, usePortal } from "../portal-shell";
import { AccountNotice, discordInvite } from "../register/account-notice";
import { useSchools } from "../schools/use-schools";
import { useStats } from "../league-data/live";

export type Profile = { slug: string; username: string } | null;
type Application = { school: string; status: string };
type Account = {
  username: string | null;
  ready: boolean;
  school: string | null;
  pending: boolean;
  registrationOpen: boolean | null;
  offersAvailable: boolean;
  coachingAvailable: boolean;
  isStaff: boolean;
  isCoach: boolean;
  applications: Application[];
  coaching: (Application & { head?: boolean })[];
  offers: { id: string; school: string; expires_at: string }[];
};
type Action = { action: "accept" | "decline"; id: string } | { action: "retry" } |
  { action: "apply"; school: string; head: true };
type Controls = { account: Account; busy: boolean; send: (body: Action) => Promise<void> };

const groups = [
  { label: "My season", items: [
    { id: "overview", label: "Overview" },
    { id: "offers", label: "Signing offers" },
    { id: "eligibility", label: "Eligibility" },
    { id: "statistics", label: "My statistics" },
  ] },
  { label: "Applications", items: [
    { id: "applications", label: "Player applications" },
    { id: "coaching", label: "Head coach" },
  ] },
];

function OtherPortals({ account }: { account?: Account }) {
  return (
    <nav className="portal-actions text-sm" aria-label="Other portals">
      <Link className="text-link" href={account?.isCoach ? "/coach" : "/coach/login"}>Coach portal</Link>
      <Link className="text-link" href={account?.isStaff ? "/staff" : "/staff/login"}>Staff portal</Link>
      <Link className="text-link" href="/support">Support tickets</Link>
    </nav>
  );
}

function Applications({ applications }: { applications: Application[] }) {
  return (
    <ul className="portal-list">
      {applications.map(({ school, status }, i) => (
        <li className="portal-row" key={school + i}>
          <strong>{school}</strong>
          <span className="status capitalize">{status.replaceAll("_", " ")}</span>
        </li>
      ))}
    </ul>
  );
}

function Offers({ account, busy, send }: Controls) {
  const confirm = useConfirmation();

  return (
    <section className="portal-panel">
      <h2 className="portal-title">Signing offers</h2>
      {!account.offersAvailable ? (
        <p className="mt-3 text-amber-200">Signing details are currently unavailable. Refresh to try again.</p>
      ) : !account.offers.length ? (
        <>
          <p className="my-4 text-[var(--muted)]">No active offers.</p>
          <a href="#applications" className="button button-outline">View applications</a>
        </>
      ) : (
        <ul className="portal-list">
          {account.offers.map(offer => {
            const transfer = account.school && account.school !== offer.school;
            const label = transfer ? "Accept transfer" : "Accept and sign";
            const terms = (transfer
              ? "You’ll leave " + account.school + ". A same-division transfer without a coach release carries a three-game suspension. "
              : "") + "Signing closes your other offers and publishes your Roblox username on the roster.";
            async function decide(action: "accept" | "decline") {
              const accept = action === "accept";
              const message = accept ? "Sign with " + offer.school + "?\n\n" + terms : "Decline the offer from " + offer.school + "?";
              if (await confirm(message, accept ? label : "Decline offer")) await send({ action, id: offer.id });
            }
            return (
              <li key={offer.id} className="portal-row">
                <div className="space-y-2">
                  <h3 className="text-lg font-bold">{offer.school}</h3>
                  <p className="text-sm text-amber-200">
                    Expires <time dateTime={offer.expires_at}>{new Date(offer.expires_at).toLocaleString()}</time>
                  </p>
                  <p className="max-w-prose text-sm leading-6 text-[var(--muted)]">{terms}</p>
                </div>
                <div className="portal-actions">
                  <button className="button button-primary" disabled={busy} onClick={() => void decide("accept")}
                    aria-label={label + " with " + offer.school}>{label}</button>
                  <button className="button button-outline" disabled={busy} onClick={() => void decide("decline")}
                    aria-label={"Decline offer from " + offer.school}>Decline</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function SeasonStats({ slug }: { slug: string }) {
  const feed = useStats();
  if (feed.status === "loading") return <p role="status">Loading your season…</p>;
  if (feed.status === "error") return (
    <p role="alert">Season statistics are unavailable. <button className="underline" onClick={feed.retry}>Try again</button></p>
  );
  if (feed.status === "unpublished") return <p>No active season has been published.</p>;
  const player = feed.items[0]?.players.find(row => row.slug === slug);
  if (!player) return <p>Your numbers will appear after your first verified appearance this season.</p>;

  const { appearances, points, rebounds, Assists } = player.totals;
  const average = (value: number) => appearances ? (value / appearances).toFixed(1) : "—";
  const numbers = [
    ["Games played", appearances], ["Points per game", average(points)],
    ["Rebounds per game", average(rebounds)], ["Assists per game", average(Assists)],
  ] as const;
  return (
    <>
      <dl className="grid grid-cols-2 gap-5 sm:grid-cols-4">
        {numbers.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-[var(--muted)]">{label}</dt>
            <dd className="mt-1 text-3xl font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <Link href={"/players/" + player.slug} className="button button-primary" prefetch={false}>Career and game log</Link>
    </>
  );
}

function MyStats({ profile, username }: { profile: Promise<Profile>; username: string | null }) {
  const { active } = usePortal();
  if (active !== "statistics") return null;
  const player = use(profile);
  return (
    <section className="portal-panel space-y-5">
      <h2 className="portal-title">My season statistics</h2>
      {player && player.username === username ? (
        <SeasonStats slug={player.slug} />
      ) : (
        <p role="alert">We couldn’t confirm your stats profile.{" "}
          <button className="underline" onClick={() => window.location.reload()}>Reload portal</button>
        </p>
      )}
      <div className="portal-actions">
        <Link className="text-link" href="/statistics">League statistics</Link>
        <Link className="text-link" href="/players">Player profiles</Link>
      </div>
    </section>
  );
}

function PlayerHome({ account, send, busy, profile }: Controls & { profile: Promise<Profile> }) {
  const directory = useSchools();
  const school = directory.schools.find(s => s.name === account.school);
  const offerCount = account.offers.length;
  const coaching = account.coaching.filter(c => c.head !== false);
  const status = !account.offersAvailable ? "Signing details unavailable" : account.school ?? "Unsigned";

  return (
    <>
      <PortalSection id="overview">
        <section className="portal-panel">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
            <h2 className="portal-title">My season</h2>
            <span className="status is-positive">Account verified</span>
          </div>
          <dl className="portal-list">
            <div className="portal-row">
              <dt>School</dt>
              <dd className="font-semibold">{school ? (
                <Link className="underline underline-offset-4" href={"/schools/" + school.slug}>{status}</Link>
              ) : status}</dd>
            </div>
            <div className="portal-row">
              <dt>Signing offers</dt>
              <dd>
                {!account.offersAvailable ? "Unavailable" : offerCount ? (
                  <a href="#offers" className="button button-primary">Review {offerCount} {offerCount === 1 ? "offer" : "offers"}</a>
                ) : "No active offers"}
              </dd>
            </div>
            <div className="portal-row">
              <dt>Game eligibility</dt>
              <dd><a href="#eligibility" className="text-link">Check eligibility</a></dd>
            </div>
            <div className="portal-row">
              <dt>Statistics</dt>
              <dd><a href="#statistics" className="text-link">View my numbers</a></dd>
            </div>
          </dl>
          {account.pending && (
            <div className="portal-actions mt-4">
              <span className="status is-warning">Discord school role pending</span>
              <button className="button button-outline" disabled={busy} onClick={() => void send({ action: "retry" })}>Retry school role sync</button>
            </div>
          )}
          <div className="portal-actions mt-5">
            {account.registrationOpen && !account.school && !offerCount && (
              <Link className="button button-primary" href="/register">Apply to a school</Link>
            )}
            <a href="#applications" className="button button-outline">My applications</a>
            <Link href="/register" className="button button-quiet">Linked accounts</Link>
          </div>
        </section>
        <div className="mt-4"><OtherPortals account={account} /></div>
      </PortalSection>

      <PortalSection id="offers">
        <Offers account={account} send={send} busy={busy} />
      </PortalSection>

      <PortalSection id="eligibility">
        <section className="portal-panel space-y-5">
          <h2 className="portal-title">Game eligibility</h2>
          <dl className="portal-list">
            <div className="portal-row"><dt>Discord and Roblox</dt><dd className="status is-positive">Verified</dd></div>
            <div className="portal-row"><dt>School</dt><dd>{status}</dd></div>
          </dl>
          <p className="max-w-prose text-[var(--muted)]">
            Use <code className="text-white">/eligibility</code> in the NHBA Discord to check your remaining suspension
            games and any active review restrictions. Contact staff if the command is unavailable.
          </p>
          <div className="portal-actions">
            {discordInvite && <a href={discordInvite} className="button button-primary" target="_blank" rel="noopener noreferrer">
              Open NHBA Discord <span aria-hidden="true">↗</span><span className="sr-only"> (opens in a new tab)</span>
            </a>}
            <Link href="/register" className="button button-outline">Manage verification</Link>
          </div>
          <details>
            <summary>Transfer rules</summary>
            <p className="text-sm leading-6 text-[var(--muted)]">
              You can transfer once per season unless leadership grants an exception. A same-division transfer without
              a coach release carries a three-game suspension. A release or a cross-division transfer waives that waiting
              period. Existing disciplinary suspensions still apply.
            </p>
            <Link href="/legal/terms" className="text-link">Read league terms</Link>
          </details>
        </section>
      </PortalSection>

      <PortalSection id="statistics">
        <Suspense fallback={<p role="status">Loading your profile…</p>}>
          <MyStats profile={profile} username={account.username} />
        </Suspense>
      </PortalSection>

      <PortalSection id="applications">
        <section className="portal-panel space-y-4">
          <h2 className="portal-title">Player applications</h2>
          {account.applications.length ? <Applications applications={account.applications} /> : <p>No applications yet.</p>}
          {account.registrationOpen === null ? <p>Registration status is unavailable.</p> :
            !account.registrationOpen && <p>Registration is closed.</p>}
          <div className="portal-actions">
            {account.registrationOpen && <Link href="/register" className="button button-primary">Apply to a school</Link>}
            <a href="#offers" className="button button-outline">Check signing offers</a>
          </div>
        </section>
      </PortalSection>

      <PortalSection id="coaching">
        <section className="portal-panel space-y-4">
          <h2 className="portal-title">Apply to be a head coach</h2>
          <p className="max-w-prose text-sm leading-6 text-[var(--muted)]">
            League staff review your linked username and school choice. Coach portal access requires the Head Coach role
            and exactly one mapped school role in Discord.
          </p>
          {coaching.length > 0 && <Applications applications={coaching} />}
          {!account.coachingAvailable || account.registrationOpen === null ? (
            <p className="text-amber-200">Coaching applications are currently unavailable.</p>
          ) : !account.registrationOpen ? (
            <p>Coaching applications are closed.</p>
          ) : directory.status === "loading" ? (
            <p role="status">Loading schools…</p>
          ) : !directory.schools.length ? (
            <p role="alert">Schools are unavailable. <button className="underline" onClick={directory.retry}>Reload schools</button></p>
          ) : (
            <form className="grid items-end gap-4 sm:grid-cols-2" onSubmit={event => {
              event.preventDefault();
              const selected = new FormData(event.currentTarget).get("school");
              if (typeof selected === "string") void send({ action: "apply", school: selected, head: true });
            }}>
              <label className="portal-field">School
                <select name="school" required>
                  <option value="">Select school</option>
                  {directory.schools.map(s => <option key={s.id}>{s.name}</option>)}
                </select>
              </label>
              <button className="button button-primary" disabled={busy}>Submit coaching application</button>
            </form>
          )}
          <Link href={account.isCoach ? "/coach" : "/coach/login"} className="text-link">Open coach portal</Link>
        </section>
      </PortalSection>
    </>
  );
}

export default function PlayerPortal({ profile }: { profile: Promise<Profile> }) {
  const [account, setAccount] = useState<Account | null>();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [revision, setRevision] = useState(0);
  const [failed, setFailed] = useState(false);

  function refresh() {
    setFailed(false);
    setAccount(undefined);
    setNotice("");
    setRevision(v => v + 1);
  }

  useEffect(() => {
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/recruitment", { cache: "no-store", signal: controller.signal })
      .then(async response => {
        if (!response.ok && response.status !== 401) throw new Error();
        const data = response.ok ? await response.json() : null;
        if (!controller.signal.aborted) {
          setAccount(data);
          if (!data && new URLSearchParams(window.location.search).has("account_error")) {
            setNotice("Discord sign-in didn’t finish. Please try again.");
          }
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setAccount(undefined);
          setFailed(true);
        }
      })
      .finally(() => { if (!controller.signal.aborted) setUpdating(false); });
    return () => controller.abort();
  }, [revision]);

  async function send(body: Action) {
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/recruitment", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const data = await response.json();
      setNotice(response.ok ? data.message : data.error);
    } catch {
      setNotice("Could not confirm the action. Check the updated portal.");
    } finally {
      setBusy(false);
      setUpdating(true);
      setRevision(v => v + 1);
    }
  }

  if (account === undefined) return (
    <PortalGate role="Player" title="My NHBA">
      {failed ? (
        <>
          <p role="alert">We couldn’t load your account.</p>
          <button className="button button-primary" onClick={refresh}>Try again</button>
          <Link href="/register">Player registration</Link>
        </>
      ) : <p role="status">Loading account…</p>}
    </PortalGate>
  );

  if (account === null) return (
    <PortalGate role="Player" title="Player sign in">
      <p>Check signing offers, see your school and follow your season statistics.</p>
      <AccountNotice />
      {notice && <p role="alert" className="text-amber-200">{notice}</p>}
      <a className="button button-primary" href="/api/auth/discord?next=/portal">Continue with Discord</a>
      <Link href="/register" className="underline">New to NHBA? Register as a player</Link>
      <OtherPortals />
    </PortalGate>
  );

  if (!account.ready) return (
    <PortalGate role="Player" title="Finish verification">
      <p>Connect your Discord and Roblox accounts and verify your NHBA server role to access offers and applications.</p>
      <div className="portal-actions">
        <Link className="button button-primary" href="/register">Finish account verification</Link>
        <button className="button button-outline" disabled={busy} onClick={refresh}>Refresh</button>
      </div>
      <OtherPortals account={account} />
    </PortalGate>
  );

  return (
    <PortalShell role="Player" title={account.username ?? "My NHBA"} groups={groups}
      actions={<button className="button button-outline" disabled={busy || updating} onClick={refresh}>Refresh</button>}>
      <p role="status" className="mb-4 text-amber-100 empty:hidden">{busy ? "Updating…" : notice}</p>
      <PlayerHome account={account} send={send} busy={busy || updating} profile={profile} />
    </PortalShell>
  );
}
