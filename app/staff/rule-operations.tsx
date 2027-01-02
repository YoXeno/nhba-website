"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { SupportThread } from "@/app/support/support-center";
import { PortalSection, useConfirmation, usePortal } from "@/app/portal-shell";

type Case = {
  id: string;
  kind: string;
  game: string | null;
  player: string | null;
  evidence: string;
  status: string;
  decision: string | null;
  createdAt: string;
  restrictionActive: boolean;
};

type Props = {
  kinds: string[];
  administration: boolean;
  leadership: boolean;
  awards: boolean;
  support: boolean;
};

type Actions = {
  busy: boolean;
  send: (body: Record<string, unknown>, success: string) => Promise<boolean>;
};

const reportLabels: Record<string, string> = {
  incident: "Game incident",
  correction: "Statistics correction",
  moderation: "Moderation",
  integrity: "Player integrity",
  support: "Support",
};

const categories = [
  "Player of the Week", "MVP", "DPOY", "FOY", "6MOY", "MIP",
  "All-NHBA First Team", "All-NHBA Second Team", "All-NHBA Third Team",
];

function DecisionForm({ item, leadership, busy, send }: Actions & { item: Case; leadership: boolean }) {
  const confirm = useConfirmation();
  const [action, setAction] = useState(item.status === "open" ? "resolve" : "lift");
  const canRestrict = leadership && ["integrity", "moderation"].includes(item.kind) && item.player;
  const options = item.status === "open" ? [
    { value: "resolve", label: "Resolve case" },
    ...(canRestrict ? [
      { value: "restrict", label: "Temporary eligibility restriction" },
      { value: "suspend", label: "Issue game suspension" },
    ] : []),
  ] : [{ value: "lift", label: "Lift restriction" }];

  return (
    <form className="mt-6 space-y-4" onSubmit={async e => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      const until = data.get("until");
      const decision = options.find(o => o.value === action)?.label;
      if (!await confirm(decision + " for this case? The decision and evidence will be recorded.", "Record decision")) return;
      await send({
        action, id: item.id, evidence: data.get("evidence"),
        until: until ? new Date(String(until)).toISOString() : undefined,
        games: Number(data.get("games")),
      }, "Decision recorded.");
    }}>
      <label className="portal-field">Decision
        <select value={action} onChange={e => setAction(e.target.value)}>
          {options.map(o => <option value={o.value} key={o.value}>{o.label}</option>)}
        </select>
      </label>
      {action === "restrict" && (
        <label className="portal-field">Restriction expires (local time)<input name="until" type="datetime-local" required /></label>
      )}
      {action === "suspend" && (
        <label className="portal-field">Suspension length in games<input name="games" type="number" min={1} required /></label>
      )}
      <label className="portal-field">{item.kind === "support" ? "Internal resolution note (not shared with requester)" : "Decision evidence"}<textarea name="evidence" rows={4} required maxLength={1500} /></label>
      <button className="button button-primary" disabled={busy}>Record decision</button>
    </form>
  );
}

type QueueProps = Actions & {
  title: string;
  cases?: Case[];
  error: boolean;
  refresh: () => void;
  leadership: boolean;
  support: boolean;
};

function CaseQueue({ title, cases, error, refresh, leadership, support, busy, send }: QueueProps) {
  const [selected, setSelected] = useState("");
  const item = cases?.find(c => c.id === selected) ?? cases?.find(c => c.status === "open") ?? cases?.[0];
  return (
    <div className="portal-panel space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="portal-title">{title}</h2>
        <button className="button button-outline" onClick={refresh} disabled={busy}>Refresh</button>
      </div>
      {error ? <p role="alert" className="text-amber-200">Review queue unavailable. Refresh to try again.</p>
        : !cases ? <p role="status">Checking review access…</p>
        : !item ? <p>No reports available for your role.</p>
        : <>
          <label className="portal-field">Select a case
            <select value={item.id} onChange={e => setSelected(e.target.value)} disabled={busy}>
              {cases.map(c => (
                <option key={c.id} value={c.id}>
                  {reportLabels[c.kind] ?? c.kind} · {c.status} · {new Date(c.createdAt).toLocaleDateString()} · {c.id.slice(0, 8)}
                </option>
              ))}
            </select>
          </label>
          <div className="portal-actions">
            <span className="status capitalize">{item.status}</span>
            {item.restrictionActive && <span className="status is-warning">Active restriction</span>}
            {item.game && <Link className="underline" href={"/games/" + item.game}>Game center</Link>}
            {item.player && <Link className="underline" href={"/players/" + item.player}>Player profile</Link>}
          </div>
          <p className="whitespace-pre-wrap wrap-anywhere">{item.evidence}</p>
          {item.kind === "support" && support && <SupportThread key={item.id + item.status} id={item.id} staff />}
          <p className="text-sm text-slate-300">Case ID · <span className="select-all">{item.id}</span></p>
          {item.decision && <p className="whitespace-pre-wrap wrap-anywhere">Decision · {item.decision}</p>}
          {((item.status === "open" && (leadership || (support && item.kind === "support"))) ||
            (leadership && item.restrictionActive)) && (
            <DecisionForm key={item.id + item.status} item={item} leadership={leadership} busy={busy} send={send} />
          )}
        </>}
    </div>
  );
}

function ReportForm({ kinds, send, busy }: Actions & { kinds: string[] }) {
  const [kind, setKind] = useState(kinds[0]);
  const needsGame = ["incident", "correction"].includes(kind);
  const needsPlayer = ["integrity", "moderation"].includes(kind);
  return (
    <form className="portal-panel space-y-4" onSubmit={async e => {
      e.preventDefault();
      const form = e.currentTarget;
      const data = Object.fromEntries(new FormData(form));
      if (await send({ ...data, action: "create" }, "Private report submitted.")) form.reset();
    }}>
      <h2 className="portal-title">Private report</h2>
      <label className="portal-field">Report type
        <select name="kind" value={kind} onChange={e => setKind(e.target.value)}>
          {kinds.map(k => <option key={k} value={k}>{reportLabels[k]}</option>)}
        </select>
      </label>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="portal-field">Game ID{!needsGame && " (optional)"}
          <input name="game" required={needsGame} placeholder="From the game center URL" />
        </label>
        <label className="portal-field">Player profile ID{!needsPlayer && " (optional)"}
          <input name="player" required={needsPlayer} placeholder="From the player profile URL" />
        </label>
      </div>
      <label className="portal-field">Evidence and context<textarea name="evidence" rows={5} required maxLength={1500} /></label>
      <button className="button button-primary" disabled={busy}>Submit private report</button>
    </form>
  );
}

function AwardForm({ send, busy }: Actions) {
  const confirm = useConfirmation();
  const [category, setCategory] = useState(categories[0]);
  const weekly = category === "Player of the Week";
  const team = category.startsWith("All-NHBA");
  return (
    <form className="portal-panel space-y-4" onSubmit={async e => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(e.currentTarget));
      if (await confirm("Publish the verified " + category + " selection for season " + data.season + "?", "Publish selection")) {
        await send({
          ...data, action: "award", season: Number(data.season),
          week: weekly ? Number(data.week) : 0, slot: team ? Number(data.slot) : 1,
        }, "Award selection published.");
      }
    }}>
      <h2 className="portal-title">Publish an award</h2>
      <label className="portal-field">Award
        <select name="category" value={category} onChange={e => setCategory(e.target.value)}>
          {categories.map(c => <option key={c}>{c}</option>)}
        </select>
      </label>
      <p className="text-sm text-slate-300">
        {weekly ? "Weekly awards require a verified appearance in the closed week."
          : "Season awards require seven regular-season appearances."}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="portal-field">Season<input name="season" type="number" min={1} defaultValue={1} required /></label>
        {weekly && <label className="portal-field">Week<input name="week" type="number" min={1} max={14} required /></label>}
        {team && <label className="portal-field">Team slot (1–5)<input name="slot" type="number" min={1} max={5} defaultValue={1} required /></label>}
      </div>
      <label className="portal-field">Player profile ID<input name="player" required /></label>
      <label className="portal-field">Selection rationale<textarea name="evidence" rows={4} required maxLength={1500} /></label>
      <button className="button button-primary" disabled={busy}>Publish selection</button>
    </form>
  );
}

export default function RuleOperations({ kinds, administration, leadership, awards, support }: Props) {
  const { active, confirm } = usePortal();
  const [cases, setCases] = useState<Case[]>();
  const [unavailable, setUnavailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ section: string; text: string }>();
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/staff/rules", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "list" }), signal: controller.signal, cache: "no-store",
    }).then(async res => {
      if (!res.ok) throw new Error();
      const data = await res.json();
      if (!Array.isArray(data.items)) throw new Error();
      if (!controller.signal.aborted) {
        setCases(data.items);
        setUnavailable(false);
      }
    }).catch(() => {
      if (!controller.signal.aborted) {
        setCases(undefined);
        setUnavailable(true);
      }
    });
    return () => controller.abort();
  }, [revision]);

  function refresh() {
    setMessage(undefined);
    setUnavailable(false);
    setRevision(n => n + 1);
  }

  async function send(body: Record<string, unknown>, success: string) {
    if (busy) return false;
    setBusy(true);
    setMessage(undefined);
    try {
      const res = await fetch("/api/staff/rules", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body), cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Decision unavailable.");
      setMessage({ section: active, text: success });
      setRevision(n => n + 1);
      return true;
    } catch (e) {
      setMessage({ section: active, text: e instanceof Error ? e.message : "Unable to confirm the request." });
      return false;
    } finally {
      setBusy(false);
    }
  }

  const queue = { busy, send, leadership, support, refresh, error: unavailable };
  const review = kinds.some(kind => kind !== "support");
  const reports = cases?.filter(c => c.kind !== "support");
  const tickets = cases?.filter(c => c.kind === "support");
  const openCount = (items?: Case[]) => {
    if (unavailable) return "Unavailable";
    return items ? items.filter(c => c.status === "open").length + " open" : "Checking…";
  };

  return (
    <>
      {message?.section === active && (
        <p className="sticky top-20 z-10 mb-4 rounded-md bg-slate-800 p-4 text-sm text-white" role="status">{message.text}</p>
      )}
      {!administration && (
        <PortalSection id="overview">
          <div className="portal-panel">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="portal-title">League overview</h2>
              <button className="button button-outline" disabled={busy} onClick={refresh}>Refresh cases</button>
            </div>
            <div className="portal-list my-4">
              {kinds.includes("correction") && <a className="portal-row hover:underline" href="#game-reports">Game reports <span aria-hidden="true">→</span></a>}
              {review && <a className="portal-row hover:underline" href="#league-rule-operations">Private review queue <span className="status">{openCount(reports)}</span></a>}
              {support && <a className="portal-row hover:underline" href="#support">Support tickets <span className="status">{openCount(tickets)}</span></a>}
              {awards && <a className="portal-row hover:underline" href="#awards">Publish an award <span aria-hidden="true">→</span></a>}
            </div>
            <div className="portal-actions">
              {!!kinds.length && <a className="button button-primary" href="#report">File a private report</a>}
              <Link href="/schedule" className="button button-outline">View schedule</Link>
            </div>
          </div>
        </PortalSection>
      )}
      {review && (
        <PortalSection id="league-rule-operations">
          <CaseQueue {...queue} cases={reports} title="Private review queue" />
        </PortalSection>
      )}
      {support && (
        <PortalSection id="support">
          <CaseQueue {...queue} cases={tickets} title="Support tickets" />
        </PortalSection>
      )}
      {!!kinds.length && (
        <PortalSection id="report"><ReportForm kinds={kinds} busy={busy} send={send} /></PortalSection>
      )}
      {awards && (
        <PortalSection id="awards"><AwardForm busy={busy} send={send} /></PortalSection>
      )}
      {leadership && (
        <PortalSection id="transfers">
          <form className="portal-panel space-y-4" onSubmit={async e => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.currentTarget));
            if (await confirm("Authorize one additional regular-season transfer for season " + data.season + "?", "Approve exception")) {
              await send({ ...data, action: "transferException", season: Number(data.season) }, "Transfer exception approved.");
            }
          }}>
            <h2 className="portal-title">Transfer exception</h2>
            <p className="text-sm text-slate-300">An extra transfer remains subject to the regular-season deadline and league controls.</p>
            <label className="portal-field">Season<input name="season" type="number" min={1} required /></label>
            <label className="portal-field">Player profile ID<input name="player" required /></label>
            <label className="portal-field">Decision evidence<textarea name="evidence" rows={4} maxLength={1500} required /></label>
            <button className="button button-primary" disabled={busy}>Approve exception</button>
          </form>
        </PortalSection>
      )}
    </>
  );
}
