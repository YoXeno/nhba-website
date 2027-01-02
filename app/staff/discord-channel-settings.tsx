"use client";

import { useState, useEffect } from "react";
import { usePortal } from "@/app/portal-shell";
import {
  channelPurposes, destinations, matchesPurpose, validateChannels, type Channel, type Destinations, type Purpose,
} from "@/lib/discord-channel-policy";

type Saved = { settings: Destinations; revision: number; channels: Channel[] };

async function request(body?: { settings: Destinations; revision: number }): Promise<Saved> {
  const response = await fetch("/api/staff/discord-channels", body ? {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  } : { cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? "Channel settings unavailable.");
  if (!destinations(data.settings) || !Number.isSafeInteger(data.revision) || !Array.isArray(data.channels)) {
    throw new Error("Channel settings unavailable.");
  }
  return data;
}

export default function DiscordChannelSettings() {
  const { active, confirm } = usePortal();
  const [saved, setSaved] = useState<Saved | null>(null);
  const [draft, setDraft] = useState<Destinations>({});
  const [busy, setBusy] = useState(true);
  const [status, setStatus] = useState("");

  // Only request server channels once staff open settings. Keep their draft while navigating.
  useEffect(() => {
    if (active !== "channels" || saved) return;
    let current = true;
    void request().then(data => {
      if (current) {
        setSaved(data);
        setDraft(data.settings);
        setStatus("");
      }
    }).catch(e => {
      if (current) setStatus(e instanceof Error ? e.message : "Channel lookup failed.");
    }).finally(() => {
      if (current) setBusy(false);
    });
    return () => { current = false; };
  }, [active, saved]);

  const changed = !!saved && Object.keys(channelPurposes).some(key => draft[key as Purpose] !== saved.settings[key as Purpose]);
  const valid = !!saved && !!destinations(draft) && validateChannels(draft, saved.channels);

  async function refresh() {
    if (changed && !await confirm("Discard your unsaved destinations and refresh Discord channels?", "Discard changes")) return;
    setBusy(true);
    setStatus("");
    try {
      const data = await request();
      setSaved(data);
      setDraft(data.settings);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Channel lookup failed.");
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!saved || !changed || !valid || busy) return;
    if (!await confirm("Save the selected Discord channels for NHBA messages?", "Save channels")) return;
    setBusy(true);
    setStatus("");
    try {
      const data = await request({ settings: draft, revision: saved.revision });
      setSaved(data);
      setDraft(data.settings);
      setStatus("Channel settings saved.");
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Could not save channel settings.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="portal-panel space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="portal-title">Discord message channels</h2>
        <button type="button" className="button button-outline" onClick={refresh} disabled={busy}>Refresh channels</button>
      </div>
      <p className="text-sm leading-6 text-slate-300">
        Choose where the NHBA bot can send messages. Saving does not post anything or enable automatic notifications.
      </p>
      {!saved && busy && <p role="status">Loading Discord channels…</p>}
      {saved && <>
        <div className="grid gap-4 md:grid-cols-2">
          {(Object.entries(channelPurposes) as [Purpose, string][]).map(([key, label]) => {
            const choices = saved.channels.filter(c => matchesPurpose(key,c));
            const selected = draft[key] ?? "";
            return (
              <label key={key} className="portal-field">
                {label}
                <select value={selected} disabled={busy} onChange={event => {
                  const value = event.target.value;
                  setStatus("");
                  setDraft(prev => {
                    const next = { ...prev };
                    if (value) next[key] = value;
                    else delete next[key];
                    return next;
                  });
                }}>
                  <option value="">Not configured</option>
                  {selected && !choices.some(c => c.id === selected) && (
                    <option value={selected} disabled>Previously selected channel unavailable</option>
                  )}
                  {choices.map(c => (
                    <option key={c.id} value={c.id}>{c.category ? c.category + " / " : ""}#{c.name}</option>
                  ))}
                </select>
              </label>
            );
          })}
        </div>
        <p className="text-sm leading-6 text-slate-300">
          Staff and support alerts each require a separate channel hidden from @everyone. Support alerts require an explicit @everyone view denial and view access only for leadership, Tickets Support and the NHBA bot. Ticket contents stay in the portal.
        </p>
        {!valid && <p role="alert" className="text-sm text-amber-200">Remove unavailable channels and choose distinct private alert destinations.</p>}
        <button className="button button-primary" type="button" onClick={save} disabled={busy || !changed || !valid}>
          {busy ? "Working…" : "Save channels"}
        </button>
      </>}
      {status && <p role="status" className="text-sm text-slate-200">{status}</p>}
    </section>
  );
}
