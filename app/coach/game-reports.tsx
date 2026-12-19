"use client";

import { useCallback, useEffect, useState } from "react";
import { BoxScore, type Report } from "../league-data/box-score";

type Side = "home" | "away";
type Timing = { quarterSeconds:number; segments:number[] };
type Preview = Report & { quarters: number; complete: boolean; review: boolean; violations: Side[] };
type Team = { id:string; name: string; slug: string };
type Game = {
  id: string; week: number; stage: string; state: keyof typeof labels; version: number;
  home: Team; away: Team; side: Side | null; proposedBy: Side | null; tipoff: string | null;
  canStart: boolean; canForfeit: boolean; report: Report | null;
  rejection: string | null; duration?:number; segmentQuarters?:number[]; complete: boolean; review: boolean; quarters: number;
  violations: Side[]; choice: "ffl" | "replay" | null;
  deadline:string|null; completedAt:string|null;advanceSchool:string|null;canProtest:boolean;
};
type Progress = { closedWeek:number; week:number; assigned:number; official:number; unresolved:number; canClose:boolean; deadline:string|null;bracketHeld:boolean;archiveReadyAt?:string };
type Schedule = { initialize?:number; nextWeek?:number; progress?:Progress; school: string | null; season: number | null; games: Game[]; leadership?:boolean;canExtend?:boolean;readOnly?:boolean };
type Eligibility = Record<Side,{ signedVerified:number; eligible:number }>;
type Event = { version: number; action: string; state: string; created_at: string; reason: string | null };
const labels = {
  assigned: "Assigned", proposed: "Time proposed", scheduled: "Scheduled", playing: "Ready to report",
  pending: "Pending approval", disputed: "Under review", verified: "Approved", corrected: "Approved after correction",
  rejected: "Rejected · resubmission requested",
  forfeited: "Forfeit", "double-forfeited": "Double forfeit",
};
const button = "min-h-11 rounded-lg border border-white/20 bg-white/5 px-4 py-2 font-bold disabled:opacity-50";
const input = "min-h-11 w-full min-w-0 rounded-lg border border-white/20 bg-[#080d18] p-3";

async function results<T>(body: Record<string, unknown>, signal?: AbortSignal, url = "/api/results"): Promise<T> {
  const response = await fetch(url, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    cache: "no-store", signal: signal ?? AbortSignal.timeout(30000),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Unable to check this game. Refresh the schedule.");
  return data;
}

function GameDetail({ game, refresh, staff,leadership,readOnly }: { game: Game; refresh: () => void; staff: boolean;leadership:boolean;readOnly:boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [native,setNative] = useState<{name:string; text:string}[]>([]);
  const [draft, setDraft] = useState<{ files: string[]; timing?: Timing; preview: Preview } | null>(null);
  const target = { game: game.id, version: game.version };
  const preview = draft?.preview;
  const [reason,setReason] = useState("");
  const [events,setEvents] = useState<Event[]>();
  const [mercy,setMercy] = useState(false);
  const [impact,setImpact] = useState(false);
  const [statisticsEvidence,setStatisticsEvidence]=useState("");
  const [footageEvidence,setFootageEvidence]=useState("");
  const [noShow,setNoShow]=useState(false);
  const [participants,setParticipants]=useState<string[]>([]);
  const [eligibility,setEligibility] = useState<Eligibility>();
  const pending = game.state === "pending" || game.state === "disputed";
  const official = game.state === "verified" || game.state === "corrected";
  const forfeited = game.state === "forfeited" || game.state === "double-forfeited";
  const pregame = ["assigned","proposed","scheduled"].includes(game.state);
  const violation = game.violations?.[0];
  const winner = violation === "home" ? "away" : "home";
  const margin = game.report ? game.report[winner] - game.report[violation] : 0;
  const canEdit = staff && leadership && !!events && !violation && (pending || official);
  const canApprove=staff && !readOnly && !!events && !violation && (game.state==="pending" || (game.state==="disputed"&&leadership));
  useEffect(() => {
    if (!staff || readOnly) return;
    const controller = new AbortController();
    results<{events:Event[]}>({ action:"history", game:game.id },controller.signal)
      .then(data => { if (!controller.signal.aborted) setEvents(data.events); })
      .catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  },[game.id,staff,readOnly]);

  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try { await task(); }
    catch (e) {
      setError(e instanceof Error && e.name === "Error" ? e.message : "Could not confirm the request. Refresh before retrying.");
    } finally { setBusy(false); }
  }

  function send(action: string, extra = {}) {
    void run(async () => {
      await results({ ...target, action, ...extra });
      refresh();
    });
  }

  function rule(action: string, extra = {}) {
    if (!reason.trim() && !(action === "verify" && game.state === "pending" && !participants.length)) {
      setError("Enter the reason for this decision.");
      return;
    }
    const warning = action === "reject" ? "Both coaches will see your reason." :
      official || action === "dispute" ? "This removes the official result until staff approve it again." : "This decision will be recorded.";
    if (window.confirm("Confirm " + action + " for this game? " + warning)) {
      send(action, { reason:reason.trim(), ...extra });
    }
  }

  async function checkFiles(files:string[],timing?:Timing) {
    const preview = await results<Preview>({ ...target, action: staff ? "previewCorrection" : "preview", exports:files, timing });
    setDraft({ files, timing, preview });
  }

  function load(files: File[]) {
    setDraft(null);
    setNative([]);
    void run(async () => {
      if (!files.length || files.length > 4 || files.some(f => f.size > 65536)) {
        throw new Error("Choose one to four JSON files, up to 64 KiB each.");
      }
      const segments = await Promise.all(files.map(async f => {
        const text = await f.text();
        try { return { text, name:f.name, first: JSON.parse(text)?.FirstQuarter }; }
        catch { throw new Error(f.name + " is not valid JSON."); }
      }));
      if (segments.every(s=>s.first === undefined)) {
        setNative(segments);
        return;
      }
      await checkFiles(segments.sort((a,b) => a.first - b.first).map(s => s.text));
    });
  }

  return <div className="mt-5 space-y-4">
    <p className="text-sm text-slate-300">{game.stage} · {staff ? "Staff review" : "You are " + game.side} · {game.tipoff
      ? new Date(game.tipoff).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) + " (local time)"
      : "Time to be agreed"}</p>
    {game.deadline && <p className="text-sm text-slate-300">Deadline · {new Date(game.deadline).toLocaleString("en-US",{timeZone:"America/Chicago",dateStyle:"full",timeStyle:"short"})} Central time</p>}
    {!staff && game.canProtest && <form className="space-y-2" onSubmit={e=>{e.preventDefault();rule("dispute");}}>
      <label className="block">Game protest evidence<textarea className={input} value={reason} onChange={e=>setReason(e.target.value)} maxLength={1500} required /></label>
      <button className={button} disabled={busy}>File coach game protest</button><p className="text-sm">Protests must be filed within 24 hours of game completion.</p>
    </form>}
    {pregame && (!staff || events) && <div className="space-y-2">
      <button className={button} disabled={busy} onClick={()=>void run(async()=>{
        setEligibility(undefined);
        setEligibility(await results<Eligibility>({action:"pregame",game:game.id}));
      })}>Check roster eligibility</button>
      {eligibility && <div role="status" className="space-y-1 text-sm">
        {(["home","away"] as const).map(side=><p key={side}>
          {game[side].name} · {eligibility[side].eligible} eligible of {eligibility[side].signedVerified} signed and verified
          {eligibility[side].eligible<5 && " · Fewer than five eligible players"}
        </p>)}
        <p>Eligibility at the last check. Rosters and suspensions are captured again at tipoff.</p>
      </div>}
    </div>}
    {!staff && game.state === "proposed" && (game.proposedBy === game.side
      ? <p>Waiting for the opposing coach to confirm.</p>
      : <button className={button} disabled={busy} onClick={() => send("confirm")}>Confirm proposed tipoff</button>)}
    {!staff && ["assigned","proposed"].includes(game.state) && (
      <form className="flex flex-wrap items-end gap-3" onSubmit={e => {
        e.preventDefault();
        const time = new Date(String(new FormData(e.currentTarget).get("time")));
        if (!(time.getTime() > Date.now())) return setError("Choose a future local time.");
        send("propose", { tipoff: time.toISOString() });
      }}>
        <label className="min-w-0">Tipoff in your local time
          <input type="datetime-local" className={input} name="time" required disabled={busy} />
        </label>
        <button className={button} disabled={busy}>Propose tipoff</button>
      </form>
    )}
    {game.state === "scheduled" && (!staff || events) && (game.canStart
      ? <button disabled={busy} className={button} onClick={() => {
          if (window.confirm("Start this game and freeze both rosters and eligibility now?")) send("start");
        }}>Start game and capture rosters</button>
      : <p>Refresh at tipoff. The previous week must be closed before starting.</p>)}
    {game.rejection && <p className="text-amber-200">Returned to coaches · {game.rejection}</p>}
    {game.report && <BoxScore game={game} report={game.report} />}
    {staff && readOnly && game.report && <form className="space-y-2" onSubmit={e=>{e.preventDefault();void run(async()=>{
      await results({action:"create",kind:"correction",game:game.id,evidence:reason},undefined,"/api/staff/rules");setReason("");setError("Correction request recorded for leadership review.");
    });}}><label>Correction request evidence<textarea className={input} value={reason} onChange={e=>setReason(e.target.value)} required maxLength={1500}/></label><button className={button} disabled={busy}>Request correction</button></form>}
    {pending && <>
      {game.duration && <p>{game.quarters} quarters · {game.duration} seconds per quarter
        {game.segmentQuarters && " · Reported quarters by file " + game.segmentQuarters.join(" + ")}</p>}
      <p>Awaiting staff review. This report does not count toward official stats, standings or Elo.</p>
      {!game.complete && <p>Incomplete or tied game. Check all segments.</p>}
      {game.review && <p>Suspended player with an all-zero line. Participation requires evidence.</p>}
      {game.violations.map(side => <p key={side} className="text-amber-200">Suspended player activity flagged for {game[side].name}.</p>)}
      {game.violations.length === 1 && margin >= 30 && <p>Opponent decision · {game.choice ?? "Waiting for " + game[winner].name}</p>}
      {!staff && game.violations.length === 1 && margin >= 30 && game.side === winner &&
        <div className="flex flex-wrap gap-2">{(["replay","ffl"] as const).map(choice =>
          <button className={button} disabled={busy} key={choice} onClick={() => {
            if (window.confirm("Record your choice of " + choice + " for staff review?")) send("choose",{choice});
          }}>Choose {choice === "ffl" ? "FFL" : choice}</button>)}</div>}
    </>}
    {staff && events && <>
      <details><summary className="cursor-pointer font-bold">Decision history</summary>
        {events.map(e => <p key={e.version} className="mt-2 text-sm">v{e.version} · {new Date(e.created_at).toLocaleString()} · {e.action} → {e.state} {e.reason}</p>)}
      </details>
      {(pending || official || forfeited || game.canForfeit) && <fieldset className="space-y-3" disabled={busy}>
        <label className="block">Decision reason or evidence
          <textarea className={input} value={reason} maxLength={1500} onChange={e => setReason(e.target.value)} />
        </label>
        <p className="text-sm text-slate-300">Rejection reasons go to both coaches. Keep private details out of rejection notes.</p>
        {canApprove && game.complete && game.report && Math.abs(game.report.home-game.report.away)>=30 &&
          <label className="block"><input type="checkbox" checked={mercy} onChange={e=>setMercy(e.target.checked)} /> Confirm mercy ending</label>}
        <div className="flex flex-wrap gap-2">
          {canApprove && <>
            {!!game.report?.lines.some(line=>line.zeroLine) && <fieldset className="w-full space-y-1"><legend>Confirm all-zero lines only with participation evidence in the decision reason</legend>
              {game.report.lines.filter(line=>line.zeroLine && line.player).map(line=><label key={line.player} className="block"><input type="checkbox" checked={participants.includes(line.player!)} onChange={e=>setParticipants(prev=>e.target.checked?[...prev,line.player!]:prev.filter(p=>p!==line.player))}/> {line.username}</label>)}
            </fieldset>}
            <button className={button} disabled={!game.complete || (game.quarters<4 && !mercy)} onClick={()=>rule("verify",{mercy,participants})}>Approve result</button>
            <button className={button} onClick={()=>rule("reject")}>Reject and request resubmission</button>
          </>}
          {leadership && (official || forfeited) && <button className={button} onClick={()=>rule("dispute")}>Dispute and withhold result</button>}
          {game.canForfeit && <>
            <label className="block w-full"><input type="checkbox" checked={noShow} onChange={e=>setNoShow(e.target.checked)}/> No-show claim (document evidence in decision reason)</label>
            {(["home","away"] as const).map(winner=><button className={button} key={winner}
              onClick={()=>rule("forfeit",{winner,noShow,evidence:reason})}>Forfeit · {game[winner].name} wins</button>)}
            <button className={button} onClick={()=>rule("double-forfeit",{noShow,evidence:reason})}>Record double forfeit</button>
          </>}
          {leadership && game.state==="double-forfeited" && game.stage!=="regular" && <div className="w-full space-y-2"><p>Playoff advancement requires leadership adjudication.{game.advanceSchool && " Advancement recorded."}</p>{(["home","away"] as const).map(side=><button key={side} className={button} disabled={!reason.trim()} onClick={()=>void run(async()=>{
            if (!window.confirm("Record playoff advancement for "+game[side].name+"?")) return;
            await results({action:"resolveDoubleForfeit",game:game.id,winner:game[side].id,reason},undefined,"/api/competition");refresh();
          })}>Advance {game[side].name}</button>)}</div>}
          {leadership && (pending || official) && (["home","away"] as const).filter(side=>!game.violations.includes(side)).map(side=>
            <button className={button} key={side} onClick={()=>rule("flag",{side})}>Flag {side} suspension evidence</button>)}
          {leadership && game.state==="disputed" && (!violation || game.violations.length===2 || (margin<30 || game.choice==="replay")) &&
            <button className={button} onClick={()=>rule("replay")}>Order replay</button>}
          {leadership && game.state==="disputed" && game.violations.length===1 && (margin<30 || game.choice==="ffl") && <>
            {margin<30 && <div className="w-full space-y-2"><label><input type="checkbox" checked={impact} onChange={e=>setImpact(e.target.checked)} /> Evidence establishes material impact</label>
              <label className="block">Statistical evidence<textarea className={input} maxLength={1500} value={statisticsEvidence} onChange={e=>setStatisticsEvidence(e.target.value)}/></label>
              <label className="block">Footage evidence<textarea className={input} maxLength={1500} value={footageEvidence} onChange={e=>setFootageEvidence(e.target.value)}/></label></div>}
            <button className={button} disabled={margin<30 && (!impact||!statisticsEvidence.trim()||!footageEvidence.trim())} onClick={()=>rule("ffl",{materialImpact:impact,statisticsEvidence,footageEvidence})}>Record FFL</button>
          </>}
        </div>
      </fieldset>}
    </>}
    {((!staff && ["playing","rejected"].includes(game.state)) || canEdit) && <>
      {staff && <h4 className="font-bold">Upload a correction</h4>}
      <p className="text-sm text-slate-300">Upload 1–4 Practical Basketball JSON files in game order, starting with quarter one.
        Home <strong>{game.home.name}</strong> · Away <strong>{game.away.name}</strong>. Check both teams and the calculated score before submission.</p>
      <input aria-label="Game JSON exports" type="file" multiple accept=".json,application/json" disabled={busy}
        className={input} onChange={e => load(Array.from(e.target.files ?? []))} />
    </>}
    {!!native.length && <form className="space-y-3" onChange={()=>setDraft(null)} onSubmit={e=>{
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      const timing = { quarterSeconds:Number(data.get("seconds")), segments:native.map((_,i)=>Number(data.get("file"+i))) };
      void run(()=>checkFiles(native.map(s=>s.text),timing));
    }}>
      <fieldset className="space-y-3" disabled={busy}>
        <legend>Confirm game timing missing from the export</legend>
        <label className="block">Seconds per quarter<input type="number" required min={1} max={3600} name="seconds" className={input} /></label>
        {native.map((file,i)=><label className="block" key={i}>
          File {i+1} · {file.name} · Quarters played in this file
          <input type="number" required name={"file"+i} min={1} max={4} className={input} />
        </label>)}
        {native.length>1 && <p>Check the file order. Use consecutive segments only. Cumulative exports would count earlier stats twice.</p>}
        <button className={button}>Preview box score</button>
      </fieldset>
    </form>}
    {draft && preview && <>
      <h3 className="text-lg font-bold">Final score preview · {preview.quarters} quarters</h3>
      <BoxScore game={game} report={preview} />
      {!preview.complete && <p className="text-amber-200">Tied or incomplete game. Check for missing segments before submitting for review.</p>}
      {preview.review && <p className="text-amber-200">A suspended player has an all-zero line. Staff must review participation.</p>}
      {preview.violations.map(side => <p className="text-amber-200" key={side}>{game[side].name} has suspended player activity. Staff must resolve it.</p>)}
      <p className="text-sm">Only staff can correct or approve a submitted result. Approval is required for official stats, standings and Elo.</p>
      <button disabled={busy} className={button} onClick={() => {
        const upload = { exports: draft.files, timing: draft.timing };
        if (staff) return rule("correct", upload);
        if (window.confirm("Submit " + game.home.name + " " + preview.home + " – " + preview.away + " " + game.away.name + " for staff review?")) {
          send("submit", upload);
        }
      }}>{staff ? "Save correction for review" : game.state === "rejected" ? "Resubmit corrected report" : "Submit score and statistics"}</button>
    </>}
    {busy && <p role="status">Checking game…</p>}
    {error && <p role="alert" className="text-amber-200">{error}</p>}
  </div>;
}

function SeasonActions({schedule,refresh}:{schedule:Schedule;refresh:()=>void}) {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const season=schedule.initialize ?? schedule.season;
  const week=schedule.nextWeek??schedule.progress?.week;
  if (!season || (!schedule.initialize && !week)) return null;
  async function apply(action:string,warning:string,extra:Record<string,unknown>={}) {
    if (busy || !window.confirm(warning)) return;
    setBusy(true);
    setError("");
    try {
      await results({action,season,week,...extra},undefined,"/api/competition");
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Refresh before retrying.");
    } finally { setBusy(false); }
  }
  return <div className="mt-4 space-y-2">
    {schedule.initialize && <button disabled={busy} className={button} onClick={()=>void apply("initialize","Generate 224 regional games and publish opening rankings?")}>Generate season {season}</button>}
    {!schedule.initialize && schedule.nextWeek && schedule.nextWeek<=19 && <button disabled={busy || !schedule.progress?.canClose} className={button} onClick={()=>void apply("close","Close the completed week and publish rankings?")}>Close week {week}</button>}
    {schedule.nextWeek && schedule.nextWeek>=15 && schedule.nextWeek<=19 && !schedule.progress?.assigned && <button className={button} disabled={busy} onClick={()=>void apply("assignPlayoffs","Assign the next fixed playoff round from official results?")}>Assign playoff round {week}</button>}
    {schedule.progress?.bracketHeld && schedule.nextWeek && <><p role="alert">Bracket advancement requires review. Only unstarted assignments can be repaired.</p>
      <button className={button} disabled={busy} onClick={()=>{const reason=window.prompt("Document the bracket repair reason");if(reason?.trim())void apply("assignPlayoffs","Repair pristine assignments?",{repair:true,reason});}}>Review and repair bracket</button></>}
    {schedule.nextWeek===20 && <button className={button} disabled={busy} onClick={()=>void apply("archive","Archive this season after both championships and all disputes are finalized?")}>Archive season {season}</button>}
    {schedule.progress?.archiveReadyAt && <p className="text-sm text-slate-300">Final protest window closes {new Date(schedule.progress.archiveReadyAt).toLocaleString()}.</p>}
    {schedule.canExtend && week && week<=19 && <form className="space-y-2" onSubmit={e=>{e.preventDefault();const data=new FormData(e.currentTarget);const until=new Date(String(data.get("until")));if(Number.isFinite(until.getTime()))void apply("extend","Record a documented extension?",{until:until.toISOString(),reason:data.get("reason")});}}>
      <label className="block">Extend week {week} deadline (local time)<input className={input} type="datetime-local" name="until" required/></label>
      <label className="block">Reason<textarea className={input} name="reason" maxLength={1500} required/></label><button className={button} disabled={busy}>Record extension</button>
    </form>}
    {error && <p role="alert">{error}</p>}
  </div>;
}

export default function GameReports({ school }: { school: string | null }) {
  const [schedule, setSchedule] = useState<Schedule>();
  const [selected, setSelected] = useState("");
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [filter,setFilter] = useState("All games");
  const refresh = useCallback(() => {
    setSchedule(undefined);
    setError("");
    setRevision(v => v + 1);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(25000)]);
    results<Schedule>({ action: school === null ? "review" : "assigned" }, signal).then(data => {
      if (data.school !== school) throw new Error("Assignment changed. Reload the portal.");
      if (controller.signal.aborted) return;
      setSelected(id => data.games.some(g => g.id === id) ? id :
        (data.games.find(g => school ? g.state === "playing" : ["pending","disputed"].includes(g.state)) ?? data.games[0])?.id ?? "");
      setSchedule(data);
      setError("");
    }).catch(e => {
      if (controller.signal.aborted) return;
      setSchedule(undefined);
      setError(e.name === "Error" ? e.message : "Could not load games. Please refresh.");
    });
    const recheck = () => setRevision(v => v + 1);
    window.addEventListener("focus", recheck);
    return () => {
      window.removeEventListener("focus", recheck);
      controller.abort();
    };
  }, [school, revision]);
  const games = schedule?.games ?? [];
  const needsReview = (g:Game) => ["pending","disputed","rejected"].includes(g.state);
  const visible = games.filter(g=>filter==="All games" || (filter==="Needs review" ? needsReview(g) :
    filter==="Current week" ? g.week===schedule?.progress?.week : ["verified","corrected","forfeited","double-forfeited"].includes(g.state)));
  const game = visible.find(g => g.id === selected) ?? visible[0];
  return <section className="mt-8 min-w-0 rounded-2xl border border-white/10 bg-[#101827] p-5 wrap-anywhere sm:p-7">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-2xl font-bold">Game reports{schedule?.season ? " · Season " + schedule.season : ""}</h2>
      <button className={button} onClick={refresh}>Refresh games</button>
    </div>
    {schedule?.progress && <div className="mt-4 rounded-lg border border-white/10 p-4" role="status">
      <h3 className="font-bold">Week {schedule.progress.week} · {schedule.progress.official} of {schedule.progress.assigned} games official</h3>
      <p className="text-sm text-slate-300">{schedule.progress.closedWeek ? `Manually closed through week ${schedule.progress.closedWeek}. ` : "Opening rankings published. "}
        {schedule.progress.unresolved} unresolved games through this week. {schedule.progress.canClose ? "Ready for manual closure." : "Closure pending."}</p>
      {schedule.progress.deadline && <p className="text-sm">Deadline {new Date(schedule.progress.deadline).toLocaleString("en-US",{timeZone:"America/Chicago",dateStyle:"medium",timeStyle:"short"})} Central time</p>}
    </div>}
    {school === null && schedule && <SeasonActions schedule={schedule} refresh={refresh} />}
    {school === null && !!games.length && <label className="mt-4 block">Show games
      <select className={input} value={filter} onChange={e=>setFilter(e.target.value)}>
        <option>All games</option><option>Current week</option><option>Needs review</option><option>Official results</option>
      </select>
    </label>}
    {!game && <p className="mt-4" role="status">{error || (schedule ? "No games in this view." : "Loading games…")}</p>}
    {game && <>
      <label className="mt-4 block">{school ? "Assigned game" : "Select a report"}
        <select className={input} value={game.id} onChange={e => setSelected(e.target.value)}>
          {visible.map(g => <option key={g.id} value={g.id}>Week {g.week} · {g.away.name} at {g.home.name} · {labels[g.state]}</option>)}
        </select>
      </label>
      <h3 className="mt-4 font-bold" role="status">{game.away.name} at {game.home.name} · {labels[game.state]}</h3>
      <GameDetail key={game.id + ":" + game.version} game={game} refresh={refresh} staff={school === null} leadership={schedule?.leadership===true} readOnly={schedule?.readOnly===true} />
    </>}
  </section>;
}
