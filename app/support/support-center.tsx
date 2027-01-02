"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { discordInvite } from "@/lib/discord-invite";
import { AccountNotice } from "../register/account-notice";

const categories: Record<string, string> = {
  account: "Account / verification", recruitment: "Signing / recruitment",
  competition: "Games / statistics", website: "Website / Discord bot", other: "Other",
};
type Summary = { id: string; subject: string; category: string; status: "open" | "closed"; createdAt: string };
type Thread = Summary & {
  description: string; requester?: string; robloxUsername?: string | null;
  messages: { id: string; from: "staff" | "requester"; message: string; createdAt: string }[];
};
class SupportError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}
async function send<T>(body: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  const response = await fetch("/api/support", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body), cache: "no-store", signal,
  });
  const data = await response.json();
  if (!response.ok) throw new SupportError(data.error ?? "Support unavailable.", response.status);
  return data;
}
function notice(error: unknown) {
  return error instanceof SupportError ? error.message : "Unable to confirm the request. Try again.";
}
function time(value: string) {
  return <time dateTime={value}>{new Date(value).toLocaleString()}</time>;
}

// Reusing the key for the same submission makes retries safe after a lost response.
function useRequestKey() {
  const previous = useRef<{ content: string; id: string } | null>(null);
  return {
    id(content: string) {
      if (previous.current?.content !== content) previous.current = { content, id: crypto.randomUUID() };
      return previous.current.id;
    },
    clear() { previous.current = null; },
  };
}

export function SupportThread({ id, staff = false, revision = 0, onChange }: {
  id: string; staff?: boolean; revision?: number; onChange?: () => void;
}) {
  const [thread, setThread] = useState<Thread>();
  const [error, setError] = useState("");
  const [legacy, setLegacy] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const pending = useRef(false);
  const request = useRequestKey();

  useEffect(() => {
    const controller = new AbortController();
    send<Thread>({ action: staff ? "staffThread" : "thread", id }, controller.signal)
      .then(data => {
        if (!controller.signal.aborted) { setThread(data); setError(""); setLegacy(false); }
      }).catch(e => {
        if (!controller.signal.aborted) {
          setThread(undefined);
          if (staff && e instanceof SupportError && e.status === 404) setLegacy(true);
          else setError(notice(e));
        }
      });
    return () => controller.abort();
  }, [id, staff, revision, reload]);

  // An older staff case does not have a player-visible conversation.
  if (legacy) return <p className="text-sm text-slate-300">Internal support report — no player ticket conversation.</p>;
  return <section className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="portal-title">{staff ? "Player conversation" : thread?.subject ?? "Ticket details"}</h2>
      <button className="button button-outline" disabled={busy} onClick={() => setReload(n => n + 1)}>Refresh</button>
    </div>
    {error && <p role="alert" className="text-amber-200">{error}</p>}
    {!thread ? (!error && <p role="status">Loading ticket…</p>) : <>
      <div className="portal-actions">
        <span className={thread.status === "open" ? "status is-positive" : "status"}>{thread.status === "open" ? "Open" : "Closed"}</span>
        <span className="text-sm text-slate-300">{categories[thread.category]}</span>
      </div>
      {staff && <p className="text-sm wrap-anywhere">Subject: {thread.subject} · Discord: {thread.requester}{thread.robloxUsername && " · Roblox: " + thread.robloxUsername}</p>}
      <p className="text-sm text-slate-400">Ticket <span className="select-all">{thread.id}</span></p>
      <div className="rounded-lg border border-slate-700 p-4 space-y-2">
        <p className="text-sm text-slate-300">{staff ? "Requester" : "You"} · {time(thread.createdAt)}</p>
        <p className="whitespace-pre-wrap wrap-anywhere">{thread.description}</p>
      </div>
      <div className="space-y-3" aria-label="Ticket replies">
        {thread.messages.map(m => <div className="rounded-lg bg-slate-800/70 p-4 space-y-2" key={m.id}>
          <p className="text-sm font-medium text-slate-300">{m.from === "staff" ? "NHBA support" : staff ? "Requester" : "You"} · {time(m.createdAt)}</p>
          <p className="whitespace-pre-wrap wrap-anywhere">{m.message}</p>
        </div>)}
      </div>
      {thread.status === "open" ? <form className="space-y-3" onSubmit={async e => {
        e.preventDefault();
        if (pending.current || !message.trim()) return;
        pending.current = true;
        setBusy(true);
        setError("");
        try {
          await send({ action: staff ? "staffReply" : "reply", id, message, requestId: request.id(message.trim()) });
          request.clear();
          setMessage("");
          setReload(n => n + 1);
          onChange?.();
        } catch (e) { setError(notice(e)); }
        finally { pending.current = false; setBusy(false); }
      }}>
        <label className="portal-field">{staff ? "Reply visible to the requester" : "Add a reply"}
          <textarea value={message} onChange={e => setMessage(e.target.value)} required maxLength={1500} rows={4} disabled={busy} />
        </label>
        {staff && <p className="text-sm text-slate-300">Only include information intended for the requester. Internal notes belong in the case decision.</p>}
        <button className="button button-primary" disabled={busy || !message.trim()}>{busy ? "Sending…" : "Send reply"}</button>
      </form> : <p className="text-sm text-slate-300">This ticket is closed. If you need more help, open a new ticket.</p>}
    </>}
  </section>;
}

export default function SupportCenter() {
  const [items, setItems] = useState<Summary[]>();
  const [signedOut, setSignedOut] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState("");
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [noticeText, setNoticeText] = useState("");
  const pending = useRef(false);
  const request = useRequestKey();

  useEffect(() => {
    const controller = new AbortController();
    send<{items: Summary[]}>({ action: "list" }, controller.signal)
      .then(data => {
        if (!controller.signal.aborted) { setItems(data.items); setError(""); setSignedOut(false); }
      }).catch(e => {
        if (!controller.signal.aborted) {
          setItems(undefined);
          if (e instanceof SupportError && (e.status === 401 || e.status === 403)) setSignedOut(true);
          else setError(notice(e));
        }
      });
    return () => controller.abort();
  }, [revision]);

  const active = items?.find(t => t.id === selected) ?? items?.[0];
  const count = items?.filter(t => t.status === "open").length ?? 0;
  return <main className="page-container py-12 space-y-6">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="eyebrow">NHBA</p><h1 className="text-4xl font-bold mt-2">Support</h1>
        <p className="mt-2 text-slate-300">Get private help with your account or the league.</p></div>
      <Link className="button button-outline" href="/portal">Player portal</Link>
    </div>
    <p className="text-sm text-slate-300 max-w-3xl">Use usernames only. Don’t include passwords, sign-in codes, real names, birth dates, addresses, or personal contact details. Tickets and replies are visible to you and authorized support staff. For privacy or deletion requests, use the <Link className="underline" href="/legal/privacy#requests">private privacy contact</Link>.</p>
    {signedOut ? <section className="portal-panel space-y-4">
      <h2 className="portal-title">Sign in to open a ticket</h2>
      <p>You only need a linked Discord account; Roblox verification is not required for support.</p>
      <AccountNotice />
      <a className="button button-primary" href="/api/auth/discord?next=/support">Continue with Discord</a>
    </section> : !items ? <section className="portal-panel space-y-3">
      {error ? <><p role="alert">{error}</p><button className="button button-outline" onClick={() => setRevision(n => n + 1)}>Try again</button></> : <p role="status">Loading your tickets…</p>}
    </section> : <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="space-y-5 min-w-0">
        <form className="portal-panel space-y-4" onSubmit={async e => {
          e.preventDefault();
          if (pending.current) return;
          const form = e.currentTarget;
          const fields = Object.fromEntries(new FormData(form));
          pending.current = true;
          setBusy(true);
          setNoticeText("");
          try {
            const data = await send<{id:string}>({ ...fields, action: "create", id: request.id(JSON.stringify(fields)) });
            request.clear();
            form.reset();
            setSelected(data.id);
            setNoticeText("Ticket submitted.");
            setRevision(n => n + 1);
          } catch (e) { setNoticeText(notice(e)); }
          finally { pending.current = false; setBusy(false); }
        }}>
          <h2 className="portal-title">Open a ticket</h2>
          <p className="text-sm text-slate-300">{count} of 3 open tickets</p>
          <label className="portal-field">Category<select name="category" required disabled={busy}>
            {Object.entries(categories).map(([key,label]) => <option value={key} key={key}>{label}</option>)}
          </select></label>
          <label className="portal-field">Subject<input name="subject" required maxLength={80} disabled={busy} /></label>
          <label className="portal-field">What happened?<textarea name="message" required rows={5} maxLength={1500} disabled={busy} /></label>
          <button className="button button-primary" disabled={busy || count >= 3}>{busy ? "Submitting…" : "Submit ticket"}</button>
          {noticeText && <p role="status" className="text-sm">{noticeText}</p>}
        </form>
        <section className="portal-panel space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="portal-title">My tickets</h2>
            <button className="button button-outline" onClick={() => setRevision(n => n + 1)}>Refresh</button>
          </div>
          {!items.length ? <p className="text-slate-300">No tickets yet.</p> : <ul className="divide-y divide-slate-700">
            {items.map(t => <li key={t.id}><button className={"w-full text-left p-3 rounded-lg space-y-2 " + (active?.id === t.id ? "bg-slate-700" : "hover:bg-slate-800")} onClick={() => setSelected(t.id)} aria-pressed={active?.id === t.id}>
              <span className="font-semibold block wrap-anywhere">{t.subject}</span>
              <span className="text-sm text-slate-300">{t.status === "open" ? "Open" : "Closed"} · {categories[t.category]}</span>
            </button></li>)}
          </ul>}
        </section>
      </div>
      <div className="portal-panel min-w-0 self-start">
        {active ? <SupportThread key={active.id} id={active.id} revision={revision} onChange={() => setRevision(n => n + 1)} /> : <p className="text-slate-300">When you submit a ticket, your conversation with support will appear here.</p>}
      </div>
    </div>}
    <p className="text-sm text-slate-300">Can’t sign in? Visit the <a className="underline" href={discordInvite}>official NHBA Discord</a> and contact a staff member privately.</p>
  </main>;
}
