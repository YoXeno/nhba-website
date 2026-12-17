"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { getCoachRoster } from "@/lib/roster/service";

type Roster = Awaited<ReturnType<typeof getCoachRoster>>;
type Action = { action: "release" | "retry" | "revoke" | "offer"; id: string; name: string };
type Directory = { state: "loading" | "error" | "denied" } | { state: "ready"; roster: Roster };

const endpoint = "/api/coach/roster";
const panel = "min-w-0 rounded-2xl border border-white/10 bg-[#101827] p-5 sm:p-7";
const button = "min-h-11 cursor-pointer rounded-lg border border-white/20 bg-white/5 px-4 py-2 text-sm font-bold hover:border-white/50 disabled:cursor-wait disabled:opacity-50";

export default function CoachRosterPanel({ school }: { school: string }) {
  const router = useRouter();
  const [directory, setDirectory] = useState<Directory>({ state: "loading" });
  const [revision, setRevision] = useState(0);
  const [confirmation, setConfirmation] = useState<Action | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; text: string } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    let active = true;
    async function load() {
      try {
        const response = await fetch(endpoint, { cache: "no-store", signal: controller.signal });
        if (!active) return;
        if (response.status === 401 || response.status === 403) {
          setDirectory({ state: "denied" });
          router.refresh();
          return;
        }
        if (!response.ok) throw new Error();
        const roster: Roster & { school: string } = await response.json();
        if (!active) return;
        if (roster.school !== school) {
          setDirectory({ state: "denied" });
          router.refresh();
          return;
        }
        if (!Array.isArray(roster.players) || !Array.isArray(roster.applications) || !Array.isArray(roster.issues)) {
          throw new Error();
        }
        if (active) setDirectory({ state: "ready", roster });
      } catch {
        if (active) setDirectory({ state: "error" });
      } finally {
        window.clearTimeout(timeout);
      }
    }
    void load();
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [revision, school, router]);

  useEffect(() => {
    function recheckAccess() {
      dialog.current?.close();
      setConfirmation(null);
      setNotice(null);
      refresh();
    }
    window.addEventListener("focus", recheckAccess);
    return () => window.removeEventListener("focus", recheckAccess);
  }, []);

  function refresh() {
    setDirectory({ state: "loading" });
    setRevision((value) => value + 1);
  }

  async function submit({ action, id }: Action) {
    if (saving) return;
    setSaving(true);
    setNotice(null);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, id, school }),
        signal: AbortSignal.timeout(30000),
      });
      const { message, error } = await response.json();
      if (!response.ok && error) { setNotice({ error: true, text: error }); return; }
      if (typeof message !== "string" || !message.trim()) throw new Error();
      setNotice({ error: false, text: message });
    } catch {
      // The request may have completed even if its response never arrived.
      setNotice({ error: true, text: "Couldn’t confirm that action. Check the updated roster before trying again." });
    } finally {
      setSaving(false);
      refresh();
    }
  }

  function confirm(action: Action) {
    setConfirmation(action);
    dialog.current?.showModal();
  }

  const roster = directory.state === "ready" ? directory.roster : null;
  const isOffer = confirmation?.action === "offer";

  return (
    <section className="mt-8 space-y-4 wrap-anywhere" aria-label="Roster management">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black tracking-tight">Roster management</h2>
          {roster && <p className="mt-1 text-sm text-slate-300">Head coach · {roster.headCoach ?? "Not listed"}</p>}
        </div>
        {roster && <button type="button" className={button} disabled={saving} onClick={refresh}>Refresh roster</button>}
      </div>

      <div role="status" className="text-sm text-slate-200 empty:hidden">
        {saving ? "Processing your request…" : notice && (
          <p className={notice.error ? "text-amber-200" : "text-emerald-200"}>{notice.text}</p>
        )}
      </div>
      {directory.state === "loading" && (
        <div className="feed-loading" role="status">
          <span className="sr-only">Loading your roster and applications…</span>
          <span aria-hidden="true" /><span aria-hidden="true" /><span aria-hidden="true" />
        </div>
      )}
      {directory.state === "denied" && (
        <p className="feed-notice" role="alert">
          Your coaching access could not be confirmed. Sign in with your assigned account.
          <a className="font-bold underline" href="/coach/login">Coach login</a>
        </p>
      )}
      {directory.state === "error" && (
        <div className="feed-notice" role="alert">
          Couldn’t load your roster or applications.
          <button type="button" onClick={refresh}>Try again</button>
        </div>
      )}
      {roster && (
        <>
          {roster.issues.length > 0 && (
            <ul className="space-y-1 rounded-xl border border-amber-300/30 bg-amber-300/5 p-4 text-sm text-amber-100" role="status">
              {roster.issues.map((issue, index) => <li key={index}>{issue}</li>)}
            </ul>
          )}
          <div className="grid items-start gap-5 lg:grid-cols-2" aria-busy={saving}>
            <section className={panel}>
              <h3 className="text-xl font-bold">Team roster</h3>
              <p className="mt-2 text-sm leading-6 text-slate-300">
                {roster.releaseOpen === true
                  ? "A release allows a transfer. The player stays on your roster until the transfer is complete."
                  : roster.releaseOpen === false
                    ? "Player releases are closed for your school."
                    : "Release status is unavailable. Refresh the roster to check again."}
              </p>
              {!roster.players.length && <p className="feed-notice mt-5">No signed players to display.</p>}
              <ul className="mt-5 divide-y divide-white/10">
                {roster.players.map((player) => (
                  <li className="grid gap-3 py-4" key={player.id}>
                    <strong>{player.name}</strong>
                    {player.releaseGranted && <p className="text-sm text-slate-300">Release granted</p>}
                    {player.syncPending && <p className="text-sm text-amber-200">Discord sync pending</p>}
                    <div className="flex flex-wrap gap-2 empty:hidden">
                      {roster.canManage && roster.releaseOpen === true && !player.releaseGranted && (
                        <button type="button" className={button} disabled={saving}
                          onClick={() => confirm({ action: "release", id: player.id, name: player.name })}>
                          Grant release<span className="sr-only"> for {player.name}</span>
                        </button>
                      )}
                      {roster.canManage && player.syncPending && (
                        <button type="button" className={button} disabled={saving}
                          onClick={() => void submit({ action: "retry", id: player.id, name: player.name })}>
                          Retry Discord sync<span className="sr-only"> for {player.name}</span>
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
            <section className={panel}>
              <h3 className="text-xl font-bold">Applications</h3>
              <p className="mt-2 text-sm leading-6 text-slate-300">
                {roster.recruitmentOpen === true
                  ? "Send a signing offer for the player to review. Offers require player acceptance."
                  : roster.recruitmentOpen === false
                    ? "Recruitment is closed for your school. You can still review applications and revoke pending offers."
                    : "Recruitment status is unavailable. Refresh the roster to check again."}
              </p>
              {!roster.applications.length && <p className="feed-notice mt-5">No applications to display.</p>}
              <ul className="mt-5 divide-y divide-white/10">
                {roster.applications.map((application) => (
                  <li key={application.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                    <div><strong>{application.name}</strong><p className="text-sm text-slate-300">{application.grade} · {application.position}</p></div>
                    {roster.canManage && application.pendingOffer && (
                      <button type="button" className={button} disabled={saving} onClick={() => {
                        if (window.confirm("Revoke this offer?")) void submit({ action: "revoke", id: application.id, name: application.name });
                      }}>Revoke offer</button>
                    )}
                    {application.pendingOffer ? <span className="text-sm text-amber-200">Offer pending</span> : roster.canManage && roster.recruitmentOpen === true && (
                      <button type="button" className={button} disabled={saving}
                        onClick={() => confirm({ action: "offer", id: application.id, name: application.name })}>
                        Send offer<span className="sr-only"> to {application.name}</span>
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </>
      )}

      <dialog ref={dialog} onClose={() => setConfirmation(null)} aria-labelledby="confirm-heading" aria-describedby="confirm-details"
        className="m-auto w-[min(90vw,28rem)] rounded-2xl border border-white/15 bg-[#101827] p-6 text-white backdrop:bg-black/75">
        <h3 className="text-xl font-bold" id="confirm-heading">{isOffer ? "Send signing offer?" : "Grant release?"}</h3>
        <p className="mt-3 text-sm leading-6 text-slate-300" id="confirm-details">
          {isOffer ? <>Send <strong>{confirmation?.name}</strong> an offer to join your school?</> : (
            <>Allow <strong>{confirmation?.name}</strong> to transfer? This gives your approval and keeps the player on the current roster.</>
          )}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" className={button} onClick={() => dialog.current?.close()}>Cancel</button>
          <button type="button" className="min-h-11 cursor-pointer rounded-lg bg-[#c92540] px-4 text-sm font-bold hover:bg-[#ae1f35]"
            disabled={!confirmation || saving} onClick={() => {
              dialog.current?.close();
              if (confirmation) void submit(confirmation);
            }}>
            {isOffer ? "Send offer" : "Grant release"}
          </button>
        </div>
      </dialog>
    </section>
  );
}
