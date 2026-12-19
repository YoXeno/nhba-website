"use client";

import { useEffect,useState } from "react";
import Link from "next/link";

type Case = {id:string;kind:string;game:string|null;player:string|null;evidence:string;status:string;decision:string|null;createdAt:string;restrictionActive:boolean};
type Props={kinds:string[];leadership:boolean;awards:boolean;support:boolean};
const input="w-full rounded-lg border border-white/15 bg-[#080d18] p-3";
const button="rounded-lg bg-red-600 px-4 py-3 font-bold disabled:opacity-50";
const card="space-y-3 rounded-xl border border-white/10 bg-[#101827] p-5";
const categories=["Player of the Week","MVP","DPOY","FOY","6MOY","MIP","All-NHBA First Team","All-NHBA Second Team","All-NHBA Third Team"];

export default function RuleOperations({kinds,leadership,awards,support}:Props) {
  const [cases,setCases]=useState<Case[]>();
  const [selected,setSelected]=useState("");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [revision,setRevision]=useState(0);
  const [thresholds,setThresholds]=useState<{fg_attempts:number|null;three_attempts:number|null;ft_attempts:number|null}|null>(null);
  useEffect(()=>{
    const controller=new AbortController();
    fetch("/api/staff/rules",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"list"}),signal:controller.signal,cache:"no-store"})
      .then(async res=>{if(!res.ok)throw Error();const data=await res.json();if(!Array.isArray(data.items))throw Error();if(!controller.signal.aborted){setCases(data.items);setThresholds(data.thresholds??null);}})
      .catch(()=>{if(!controller.signal.aborted){setCases(undefined);setMessage("Private review queue unavailable. Refresh before taking action.");}});
    return ()=>controller.abort();
  },[revision]);
  async function send(body:Record<string,unknown>) {
    if(busy)return;
    setBusy(true);setMessage("");
    try {
      const res=await fetch("/api/staff/rules",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store"});
      const data=await res.json();
      if(!res.ok) throw new Error(data.error??"Decision unavailable.");
      setMessage("Decision recorded.");setRevision(n=>n+1);
    } catch(e) {setMessage(e instanceof Error ? e.message : "Unable to confirm the request.");}
    finally {setBusy(false);}
  }
  const active=cases?.find(c=>c.id===selected)??cases?.[0];
  return <section id="league-rule-operations" className="mx-auto mt-8 max-w-7xl space-y-4 px-4 pb-10 text-white">
    <h2 className="text-2xl font-bold">League rule operations</h2>
    <p role="status" className="text-amber-200">{message}</p>
    <div className="grid gap-4 lg:grid-cols-2">
      {!!kinds.length && <form className={card} onSubmit={e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget));void send({...data,action:"create"});}}>
        <h3 className="text-lg font-bold">Private report</h3>
        <label className="block">Report type<select name="kind" className={input}>{kinds.map(kind=><option key={kind} value={kind}>{kind}</option>)}</select></label>
        <label className="block">Game ID (from game center URL)<input name="game" className={input}/></label>
        <label className="block">Player profile ID (from player URL)<input name="player" className={input}/></label>
        <label className="block">Evidence and context<textarea name="evidence" className={input} required maxLength={1500}/></label>
        <button className={button} disabled={busy}>Submit private report</button>
      </form>}
      <div className={card}>
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-lg font-bold">Private review queue</h3><button className="underline" onClick={()=>setRevision(n=>n+1)}>Refresh</button></div>
        {!cases ? <p>Checking review access…</p> : !active ? <p>No reports available for your role.</p> : <>
          <select aria-label="Select review case" className={input} value={active.id} onChange={e=>setSelected(e.target.value)}>{cases.map(c=><option key={c.id} value={c.id}>{c.kind} · {c.status} · {new Date(c.createdAt).toLocaleDateString()}</option>)}</select>
          <p className="whitespace-pre-wrap wrap-anywhere">{active.evidence}</p>
          {active.game && <Link className="underline" href={"/games/"+active.game}>Game center</Link>}{active.player && <Link className="ml-3 underline" href={"/players/"+active.player}>Player profile</Link>}
          {active.decision && <p>Decision · {active.decision}</p>}
          {((active.status==="open"&&(leadership || (support&&active.kind==="support"))) || (leadership&&active.restrictionActive)) && <form className="space-y-2" key={active.id} onSubmit={e=>{
            e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget));const action=String(data.action);
            if (!window.confirm("Record this reviewed decision?")) return;
            const until=data.until ? new Date(String(data.until)).toISOString() : undefined;
            void send({action,id:active.id,evidence:data.evidence,until,games:Number(data.games)});
          }}>
            <label className="block">Decision<select name="action" className={input}>
              {active.status==="open" && <option value="resolve">Resolve case</option>}
              {leadership && ["integrity","moderation"].includes(active.kind) && active.player && (active.status==="open" ? <><option value="restrict">Temporary eligibility restriction</option><option value="suspend">Issue game suspension</option></> : active.restrictionActive && <option value="lift">Lift restriction</option>)}
            </select></label>
            {leadership && active.player && <><label className="block">Restriction expires (local time)<input name="until" type="datetime-local" className={input}/></label><label className="block">Suspension games<input name="games" type="number" min={1} className={input}/></label></>}
            <label className="block">Documented decision evidence<textarea name="evidence" className={input} required maxLength={1500}/></label>
            <button className={button} disabled={busy}>Record decision</button>
          </form>}
        </>}
      </div>
      {awards && <form className={card} onSubmit={e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget));if(window.confirm("Publish this verified award selection?")) void send({...data,action:"award",season:Number(data.season),week:Number(data.week),slot:Number(data.slot)});}}>
        <h3 className="text-lg font-bold">Verified award selection</h3>
        <p className="text-sm text-slate-300">Season awards require seven regular-season appearances. Weekly awards require a verified appearance in the closed week.</p>
        <label>Season<input className={input} name="season" type="number" min={1} defaultValue={1} required/></label>
        <label>Week (0 for season honors)<input className={input} name="week" type="number" min={0} max={14} defaultValue={0} required/></label>
        <label>Award<select name="category" className={input}>{categories.map(c=><option key={c}>{c}</option>)}</select></label>
        <label>Slot (1–5 for All-NHBA teams)<input className={input} name="slot" type="number" min={1} max={5} defaultValue={1} required/></label>
        <label>Player profile ID<input className={input} name="player" required/></label>
        <label>Selection rationale<textarea className={input} name="evidence" required maxLength={1500}/></label>
        <button className={button} disabled={busy}>Publish selection</button>
      </form>}
      {leadership && <>
        <form className={card} key={"thresholds-"+revision+JSON.stringify(thresholds)} onSubmit={e=>{e.preventDefault();const data=new FormData(e.currentTarget);const number=(name:string)=>data.get(name) ? Number(data.get(name)) : null;if(window.confirm("Save these league-approved attempt minimums?"))void send({action:"thresholds",fg:number("fg"),three:number("three"),ft:number("ft"),evidence:data.get("evidence")});}}>
          <h3 className="text-lg font-bold">Shooting minimum attempts</h3><p className="text-sm text-slate-300">Leave an unapproved cutoff blank to withhold that percentage leaderboard.</p>
          {thresholds ? <><label>FG attempts<input type="number" min={1} name="fg" defaultValue={thresholds.fg_attempts??""} className={input}/></label><label>3PT attempts<input type="number" min={1} name="three" defaultValue={thresholds.three_attempts??""} className={input}/></label><label>FT attempts<input type="number" min={1} name="ft" defaultValue={thresholds.ft_attempts??""} className={input}/></label>
          <label>Approval evidence<textarea name="evidence" required maxLength={1500} className={input}/></label><button className={button} disabled={busy}>Save minimums</button></> : <p>Current minimums unavailable.</p>}
        </form>
        <form className={card} onSubmit={e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget));if(window.confirm("Authorize one additional regular-season transfer?"))void send({...data,action:"transferException",season:Number(data.season)});}}>
          <h3 className="text-lg font-bold">Transfer exception</h3><p className="text-sm text-slate-300">An extra transfer remains subject to the regular-season deadline and league controls.</p>
          <label>Season<input className={input} name="season" type="number" min={1} required/></label><label>Player profile ID<input className={input} name="player" required/></label><label>Decision evidence<textarea className={input} name="evidence" maxLength={1500} required/></label><button className={button} disabled={busy}>Approve exception</button>
        </form>
      </>}
    </div>
  </section>;
}
