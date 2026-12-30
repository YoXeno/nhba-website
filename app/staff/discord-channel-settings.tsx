"use client";

import { useState, useEffect, useCallback } from "react";
import { channelPurposes, destinations, validateChannels, type Channel, type Destinations, type Purpose } from "@/lib/discord-channel-policy";

type Saved = {settings:Destinations;revision:number;channels:Channel[]};
const endpoint="/api/staff/discord-channels";
async function request(body?:{settings:Destinations;revision:number}):Promise<Saved> {
  const response=await fetch(endpoint,body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{cache:"no-store"});
  const data=await response.json();
  if(!response.ok) throw new Error(data.error??"Channel settings unavailable.");
  if(!destinations(data.settings)||!Number.isSafeInteger(data.revision)||!Array.isArray(data.channels)) throw new Error("Channel settings unavailable.");
  return data;
}
export default function DiscordChannelSettings() {
  const [saved,setSaved]=useState<Saved|null>(null);
  const [draft,setDraft]=useState<Destinations>({});
  const [busy,setBusy]=useState(true);
  const [status,setStatus]=useState("");
  const refresh=useCallback(async()=>{
    setBusy(true);setStatus("");
    try {const data=await request();setSaved(data);setDraft(data.settings);}
    catch(e){setStatus(e instanceof Error?e.message:"Channel lookup failed.");}
    finally{setBusy(false);}
  },[]);
  useEffect(()=>{
    let active=true;
    void request().then(data=>{if(active){setSaved(data);setDraft(data.settings);}})
      .catch(e=>{if(active)setStatus(e instanceof Error?e.message:"Channel lookup failed.");})
      .finally(()=>{if(active)setBusy(false);});
    return()=>{active=false;};
  },[]);
  const changed=!!saved&&Object.keys(channelPurposes).some(key=>draft[key as Purpose]!==saved.settings[key as Purpose]);
  const valid=!!saved&&!!destinations(draft)&&validateChannels(draft,saved.channels);
  async function save(){
    if(!saved||!changed||!valid||busy)return;
    setBusy(true);setStatus("");
    try{const data=await request({settings:draft,revision:saved.revision});setSaved(data);setDraft(data.settings);setStatus("Channel settings saved.");}
    catch(e){setStatus(e instanceof Error?e.message:"Could not save channel settings.");}
    finally{setBusy(false);}
  }
  return <section className="mt-7 rounded-2xl border border-white/10 bg-[#101827] p-5 sm:p-7">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-bold text-white">Discord channel settings</h2>
      <button type="button" className="rounded-lg border border-white/15 px-4 py-2 text-sm font-bold text-white disabled:opacity-50" onClick={()=>void refresh()} disabled={busy}>Refresh channels</button>
    </div>
    <p className="mt-2 text-sm text-gray-400">Choose existing server channels where the NHBA bot can send messages. Saving does not post anything or enable automatic notifications.</p>
    {!saved&&busy&&<p role="status" className="mt-5 text-gray-400">Loading Discord channels...</p>}
    {saved&&<><div className="mt-6 grid gap-5 md:grid-cols-2">
      {(Object.entries(channelPurposes) as [Purpose,string][]).map(([key,label])=>{
        const choices=saved.channels.filter(c=>key!=="staffAlerts"||c.private);
        const selected=draft[key]??"";
        return <label key={key} className="grid gap-2 text-sm font-semibold text-gray-200">
          {label}
          <select className="w-full rounded-lg border border-white/15 bg-[#0a101d] p-3 text-white disabled:opacity-50" value={selected} disabled={busy} onChange={event=>{const value=event.target.value;setDraft(prev=>{const next={...prev};if(value)next[key]=value;else delete next[key];return next;});}}>
            <option value="">Not configured</option>
            {selected&&!choices.some(c=>c.id===selected)&&<option value={selected} disabled>Previously selected — unavailable</option>}
            {choices.map(c=><option key={c.id} value={c.id}>{c.category?c.category+" / ":""}#{c.name}</option>)}
          </select>
        </label>;
      })}
    </div>
    <p className="mt-5 text-xs text-gray-400">Staff alerts require a separate channel hidden from @everyone. Keep sensitive evidence in the staff portal.</p>
    {!valid&&<p role="alert" className="mt-3 text-sm text-amber-200">Remove unavailable channels and choose a separate private staff alerts destination.</p>}
    <button className="mt-5 rounded-lg bg-red-600 px-5 py-3 text-sm font-bold text-white disabled:opacity-40" type="button" onClick={()=>void save()} disabled={busy||!changed||!valid}>{busy?"Working…":"Save channels"}</button></>}
    {status&&<p role="status" className="mt-4 text-sm text-gray-200">{status}</p>}
  </section>;
}
