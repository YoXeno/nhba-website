"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSchools } from "../schools/use-schools";

type Application = { school: string; status: string };
type Account = {
  username: string | null; ready: boolean; school: string | null; pending: boolean;
  registrationOpen: boolean | null; offersAvailable: boolean; coachingAvailable: boolean;
  isStaff: boolean; isCoach: boolean; applications: Application[];
  coaching: (Application & { head?: boolean })[];
  offers: { id: string; school: string; expires_at: string }[];
};

const panel = "rounded-2xl border border-white/10 bg-[#101827] p-6";
const button = "inline-block rounded-lg bg-[#c92540] px-5 py-3 text-sm font-bold hover:bg-[#ac1830] disabled:opacity-50";
const input = "mt-2 block w-full rounded-lg border border-white/20 bg-[#080d18] p-3";

export default function Portal() {
  const [account, setAccount] = useState<Account | null>();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const directory = useSchools();
  useEffect(() => {
    function recheckAccess() {
      setAccount(undefined);
      setRevision(v => v + 1);
    }
    window.addEventListener("focus", recheckAccess);
    return () => window.removeEventListener("focus", recheckAccess);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/recruitment", { cache: "no-store", signal: controller.signal })
      .then(async response => {
        if (!response.ok && response.status !== 401) throw new Error();
        const data = response.ok ? await response.json() : null;
        if (!controller.signal.aborted) setAccount(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) { setAccount(undefined); setNotice("Account unavailable. Try refreshing."); }
      });
    return () => controller.abort();
  }, [revision]);

  async function send(body: Record<string, unknown>) {
    setBusy(true);
    try {
      const response = await fetch("/api/recruitment", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const data = await response.json();
      setNotice(response.ok ? data.message : data.error);
    } catch { setNotice("Could not confirm the action. Check the updated portal."); }
    finally { setBusy(false); setRevision(v => v+1); }
  }

  return (
    <main className="min-h-screen bg-[#080d18] px-5 py-14 text-white">
      <div className="mx-auto max-w-3xl space-y-6 wrap-anywhere">
        <p className="text-xs font-bold uppercase tracking-[.25em] text-red-400">NHBA · Recruitment</p>
        <h1 className="text-4xl font-black tracking-tight">{account?.username ?? "My NHBA"}</h1>
        <nav className="flex flex-wrap gap-5 text-sm font-bold underline">
          <Link href="/register">Player registration</Link>
          <Link href={account?.isCoach ? "/coach" : "/coach/login"}>Coach portal</Link>
          <Link href={account?.isStaff ? "/staff" : "/staff/login"}>Staff portal</Link>
          <button disabled={busy} onClick={() => setRevision(v => v+1)}>Refresh</button>
        </nav>
        <p role="status" className="text-amber-200">{notice || (account === undefined ? "Loading account…" : "")}</p>
        {account === null ? (
          <>
            <p className="text-sm leading-6 text-slate-300">Before signing in, read the <Link href="/legal/terms" className="underline">Terms of Service</Link> and <Link href="/legal/privacy" className="underline">Privacy Policy</Link>. You must meet NHBA’s age and guardian requirements.</p>
            <a className={button} href="/api/auth/discord?next=/portal">Sign in with Discord</a>
          </>
        ) : account && !account.ready ? (
          <Link className={button} href="/register">Finish account verification</Link>
        ) : account && (
          <>
            <section className={panel}>
              <h2 className="text-2xl font-bold">{account.school ?? "Signing offers"}</h2>
              {account.pending && <button className={button + " mt-4"} disabled={busy} onClick={() => void send({action:"retry"})}>Retry school role sync</button>}
              {!account.offersAvailable && <p className="mt-2 text-amber-200">Signing details are currently unavailable.</p>}
              {account.offersAvailable && !account.school && !account.offers.length && (
                <p className="mt-2 text-slate-300">No active offers.{account.registrationOpen && " Apply to a school to get started."}</p>
              )}
              {account.offers.map(offer => (
                <article key={offer.id} className="mt-5 border-t border-white/10 pt-4">
                  <h3 className="text-lg font-bold">{offer.school}</h3>
                  <p className="my-3 text-sm text-slate-300">Expires {new Date(offer.expires_at).toLocaleString()}. {account.school && account.school!==offer.school ? "Acceptance transfers your active signing. A same-division transfer without a coach release carries a three-game waiting period. " : ""}Signing closes your other offers and publishes your Roblox username on the roster.</p>
                  {["accept","decline"].map(action => (
                    <button className={action === "accept" ? button : "ml-5 underline"} key={action} disabled={busy} onClick={() => {
                      if (window.confirm("Confirm " + action + " for " + offer.school + "?")) void send({action,id:offer.id});
                    }}>{action === "accept" ? account.school && account.school!==offer.school ? "Accept transfer" : "Accept and sign" : "Decline"}</button>
                  ))}
                </article>
              ))}
              {!!account.applications.length && <h3 className="mt-6 font-bold">Player applications</h3>}
              {account.applications.map((a,i) => <p key={i} className="mt-2 text-slate-300">{a.school} · {a.status}</p>)}
            </section>
            <section className={panel} id="coaching">
              <h2 className="text-2xl font-bold">Apply to be a head coach</h2>
              <p className="mt-2 text-slate-300">League staff review your linked username and school choice. Portal access requires the Head Coach role and exactly one mapped school role in Discord.</p>
              {account.coaching.filter(c => c.head !== false).map((c,i) => <p key={i} className="mt-3 font-bold">{c.school} · Head coach · {c.status}</p>)}
              {!account.coachingAvailable || account.registrationOpen === null ? (
                <p className="mt-3 text-amber-200">Coaching applications are currently unavailable.</p>
              ) : !account.registrationOpen ? (
                <p className="mt-3 text-slate-300">Coaching applications are closed.</p>
              ) : <>
              {directory.status === "error" && <button className="underline" onClick={directory.retry}>Reload schools</button>}
              <form className="mt-5 grid items-end gap-4 sm:grid-cols-2" onSubmit={e => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                void send({action:"apply", school: form.get("school"), head: true});
              }}>
                <label>School<select name="school" className={input} required>
                  <option value="">Select school</option>
                  {directory.schools.map(s => <option key={s.id}>{s.name}</option>)}
                </select></label>
                <button className={button} disabled={busy || !directory.schools.length}>Submit coaching application</button>
              </form>
              </>}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
