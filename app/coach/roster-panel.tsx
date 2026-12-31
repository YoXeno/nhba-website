"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { getCoachRoster } from "@/lib/roster/service";
import { PortalSection, useConfirmation } from "@/app/portal-shell";
import { CoachSchedule, ScheduleSummary, useSchedule } from "./game-reports";

type Roster = Awaited<ReturnType<typeof getCoachRoster>>;
type Action = { action: "release" | "retry" | "revoke" | "offer"; id: string; name: string };
type Directory = { state: "loading" | "error" | "denied" } | { state: "ready"; roster: Roster };

const endpoint = "/api/coach/roster";
const button = "button button-outline";

export default function CoachRosterPanel({ school }: { school: string }) {
  const router = useRouter();
  const [directory, setDirectory] = useState<Directory>({ state: "loading" });
  const [revision, setRevision] = useState(0);
  const confirm = useConfirmation();
  const games = useSchedule(school);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; text: string } | null>(null);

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

  async function request(action: Action) {
    const name = action.name;
    const prompts = {
      release: ["Allow " + name + " to transfer? The player stays on your roster until the transfer is complete.", "Grant release"],
      offer: ["Send " + name + " a signing offer to join " + school + "?", "Send offer"],
      revoke: ["Withdraw the pending signing offer for " + name + "?", "Revoke offer"],
      retry: null,
    };
    const prompt = prompts[action.action];
    if (!prompt || await confirm(prompt[0], prompt[1])) await submit(action);
  }

  const roster = directory.state === "ready" ? directory.roster : null;
  const pending = roster?.applications.filter(player => player.pendingOffer).length ?? 0;
  const feedback = (
    <div className="space-y-2 text-sm empty:hidden">
      {saving ? <p role="status">Processing your request…</p> : notice && (
        <p role="status" className={notice.error ? "text-amber-200" : "text-emerald-200"}>{notice.text}</p>
      )}
      {directory.state === "loading" && <p role="status">Loading roster and applications…</p>}
      {directory.state === "denied" && (
        <p role="alert">
          Couldn’t confirm your coaching access. <a className="underline" href="/coach/login">Sign in with your assigned account</a>
        </p>
      )}
      {directory.state === "error" && <p role="alert">Couldn’t load your roster or applications. Try refreshing.</p>}
      {roster && roster.issues.length > 0 && (
        <ul className="space-y-1 text-amber-200" role="status">
          {roster.issues.map((issue, index) => <li key={index}>{issue}</li>)}
        </ul>
      )}
    </div>
  );
  const refreshButton = (
    <button type="button" className={button} disabled={saving || directory.state === "loading"} onClick={refresh}>
      Refresh roster
    </button>
  );

  return <>
    <PortalSection id="roster">
      <ScheduleSummary {...games} />
      <div className="portal-panel space-y-4" aria-busy={saving}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="portal-title">Team roster{roster && " · " + roster.players.length}</h2>
            {roster && <p className="mt-1 text-sm text-slate-300">Head coach · {roster.headCoach ?? "Not listed"}</p>}
          </div>
          <div className="portal-actions">
            {refreshButton}
            <a className="button button-primary" href="#recruitment">
              Recruitment{roster && " (" + roster.applications.length + ")"}
            </a>
          </div>
        </div>
        {feedback}
        {roster && <>
          <p className="text-sm leading-6 text-slate-300">
            {roster.releaseOpen === true
              ? "Grant a release to allow a transfer. The player stays on your roster until the transfer is complete."
              : roster.releaseOpen === false
                ? "Player releases are closed for your school."
                : "Release status is unavailable. Refresh the roster to check again."}
          </p>
          {!roster.players.length ? <p>No signed players yet.</p> : (
            <ul className="portal-list">
              {roster.players.map(player => (
                <li className="portal-row" key={player.id}>
                  <div className="flex flex-wrap items-center gap-3">
                    <strong>{player.name}</strong>
                    <span className={player.releaseGranted ? "status" : "status is-positive"}>
                      {player.releaseGranted ? "Release granted" : "Signed"}
                    </span>
                    {player.syncPending && <span className="status is-warning">Discord sync pending</span>}
                  </div>
                  {roster.canManage && <div className="portal-actions empty:hidden">
                    {player.syncPending && (
                      <button className={button} disabled={saving}
                        onClick={() => void request({ action: "retry", id: player.id, name: player.name })}>
                        Retry Discord sync<span className="sr-only"> for {player.name}</span>
                      </button>
                    )}
                    {roster.releaseOpen === true && !player.releaseGranted && (
                      <button className="button button-quiet" disabled={saving}
                        onClick={() => void request({ action: "release", id: player.id, name: player.name })}>
                        Grant release<span className="sr-only"> for {player.name}</span>
                      </button>
                    )}
                  </div>}
                </li>
              ))}
            </ul>
          )}
        </>}
      </div>
    </PortalSection>

    <PortalSection id="recruitment">
      <div className="portal-panel space-y-4" aria-busy={saving}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="portal-title">Recruitment</h2>
            {roster && <p className="mt-1 text-sm text-slate-300">
              {roster.applications.length - pending} awaiting review · {pending} offers pending
            </p>}
          </div>
          {refreshButton}
        </div>
        {feedback}
        {roster && <>
          <p className="text-sm leading-6 text-slate-300">
            {roster.recruitmentOpen === true
              ? "Players have 48 hours to accept a signing offer in their portal."
              : roster.recruitmentOpen === false
                ? "Recruitment is closed. You can still review applications and revoke pending offers."
                : "Recruitment status is unavailable. Refresh the roster to check again."}
          </p>
          {!roster.applications.length ? <p>No applications yet.</p> : (
            <ul className="portal-list" aria-label="Applications">
              {roster.applications.map(application => (
                <li key={application.id} className="portal-row">
                  <div>
                    <strong>{application.name}</strong>
                    <p className="text-sm text-slate-300">{application.grade} · {application.position}</p>
                  </div>
                  <div className="portal-actions">
                    {application.pendingOffer ? <>
                      <span className="status is-warning">Offer pending</span>
                      {roster.canManage && (
                        <button className={button} disabled={saving}
                          onClick={() => void request({ action: "revoke", id: application.id, name: application.name })}>
                          Revoke offer<span className="sr-only"> for {application.name}</span>
                        </button>
                      )}
                    </> : roster.canManage && roster.recruitmentOpen === true && (
                      <button className="button button-primary" disabled={saving}
                        onClick={() => void request({ action: "offer", id: application.id, name: application.name })}>
                        Send offer<span className="sr-only"> to {application.name}</span>
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>}
      </div>
    </PortalSection>

    <CoachSchedule {...games} />
  </>;
}
