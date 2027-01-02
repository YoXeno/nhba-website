"use client";

import Link from "next/link";
import { PortalSection, useConfirmation, usePortal } from "@/app/portal-shell";
import { useCallback, useEffect, useState } from "react";
import { BoxScore, type Report } from "../league-data/box-score";
import { sundayDate, roundDate, chicagoToday } from "@/lib/results/calendar";

type Side = "home" | "away";
type ClockEnding = { quarter:number; remainingSeconds:number };
type Timing = { quarterSeconds:number; endings:ClockEnding[] };
type Preview = Report & { quarters: number; complete: boolean; review: boolean; violations: Side[]; segmentEndings?:ClockEnding[]; elapsedSeconds?:number };
type Team = { id:string; name: string; slug: string };
type Game = {
  id: string; week: number; stage: string; state: keyof typeof labels; version: number;
  home: Team; away: Team; side: Side | null; proposedBy: Side | null; tipoff: string | null;
  canStart: boolean; canForfeit: boolean; canReschedule?:boolean; report: Report | null;
  rejection: string | null; duration?:number; segmentQuarters?:number[]; segmentEndings?:ClockEnding[]; elapsedSeconds?:number; segmentCount?:number; complete: boolean; review: boolean; quarters: number;
  violations: Side[]; choice: "ffl" | "replay" | null;
  deadline:string|null; completedAt:string|null;advanceSchool:string|null;canProtest:boolean;
};
type Progress = { closedWeek:number; week:number; assigned:number; official:number; unresolved:number; canClose:boolean; deadline:string|null;bracketHeld:boolean;deadlineStale?:boolean;archiveReadyAt?:string };
type Schedule = { schedulePaused?:boolean; resetGame?:string; initialize?:number; nextWeek?:number; progress?:Progress; school: string | null; season: number | null; games: Game[]; leadership?:boolean;canExtend?:boolean;readOnly?:boolean };
type Eligibility = Record<Side,{ signedVerified:number; eligible:number }>;
type Event = { version: number; action: string; state: string; created_at: string; reason: string | null };
const labels = {
  assigned: "Assigned", proposed: "Time proposed", scheduled: "Scheduled", playing: "Ready to report",
  pending: "Pending approval", disputed: "Under review", verified: "Approved", corrected: "Approved after correction",
  rejected: "Rejected · resubmission requested",
  forfeited: "Forfeit", "double-forfeited": "Double forfeit",
};
const button = "button button-outline";
const primary = "button button-primary";
const input = "mt-1";

function clockLabel(end:ClockEnding) {
  return "Q"+end.quarter+" "+Math.floor(end.remainingSeconds/60)+":"+String(end.remainingSeconds%60).padStart(2,"0");
}


async function results<T>(body: Record<string, unknown>, signal?: AbortSignal, url = "/api/results"): Promise<T> {
  const response = await fetch(url, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    cache: "no-store", signal: signal ?? AbortSignal.timeout(30000),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Unable to check this game. Refresh the schedule.");
  return data;
}

function isPregame(game: Game) {
  return ["assigned", "proposed", "scheduled"].includes(game.state);
}

function EligibilityCheck({ game }: { game: Game }) {
  const [eligibility, setEligibility] = useState<Eligibility>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function check() {
    setBusy(true);
    setError("");
    setEligibility(undefined);
    try {
      setEligibility(await results<Eligibility>({ action: "pregame", game: game.id }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t check eligibility. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="space-y-3">
    <button className={primary} disabled={busy} onClick={() => void check()}>
      {busy ? "Checking…" : "Check roster eligibility"}
    </button>
    {error && <p className="text-amber-200" role="alert">{error}</p>}
    <div role="status">
      {eligibility && <>
        <ul className="portal-list">
          {(["home", "away"] as const).map(side => {
            const { eligible, signedVerified } = eligibility[side];
            return <li className="portal-row" key={side}>
              <div>
                <strong>{game[side].name}</strong>
                <p className="text-sm text-slate-300">{signedVerified} signed and verified</p>
              </div>
              <span className={eligible < 5 ? "status is-warning" : "status is-positive"}>
                {eligible} eligible{eligible < 5 && " · Fewer than five"}
              </span>
            </li>;
          })}
        </ul>
        <p className="text-sm text-slate-300">Rosters and suspensions are checked again at tipoff.</p>
      </>}
    </div>
  </div>;
}

type Sheet = Report & { comparison?:{same:number;changed:number;added:number;absent:number} };
function SheetReview({game}:{game:Game}) {
  const [sheets,setSheets]=useState<Sheet[]>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function load() {
    setBusy(true);setError("");
    try { setSheets((await results<{items:Sheet[]}>({action:"segments",game:game.id,version:game.version})).items); }
    catch(e) { setError(e instanceof Error?e.message:"Cannot compare sheets."); }
    finally { setBusy(false); }
  }
  return <div className="portal-panel space-y-3">
    <h4 className="font-bold">Interrupted-game review · {game.segmentCount} stat sheets</h4>
    <p className="text-sm text-slate-300">Check that each sheet belongs to this matchup, represents new stats and continues at the reported restart clock. Substitutions can change the players shown.</p>
    {!sheets && <button className={button} disabled={busy} onClick={()=>void load()}>{busy?"Loading…":"Compare individual stat sheets"}</button>}
    {error && <p className="text-amber-200" role="alert">{error}</p>}
    {sheets?.map((sheet,index)=><details key={index} className="space-y-2">
      <summary className="cursor-pointer font-bold">File {index+1} · {sheet.home}–{sheet.away}{game.segmentEndings?.[index] ? " · "+clockLabel(game.segmentEndings[index]) : ""}</summary>
      {sheet.comparison && <p className="text-sm text-slate-300">{sheet.comparison.changed} player(s) with changed stats · {sheet.comparison.same} unchanged · {sheet.comparison.added} newly listed · {sheet.comparison.absent} absent from this sheet.</p>}
      <BoxScore game={game} report={sheet}/>
    </details>)}
  </div>;
}

function GameDetail({ game, refresh, staff, leadership, readOnly, checkEligibility, onStarted }: {
  game: Game;
  refresh: () => void;
  staff: boolean;
  leadership: boolean;
  readOnly: boolean;
  checkEligibility?: () => void;
  onStarted?: () => void;
}) {
  const confirm = useConfirmation();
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
  const [forfeitType,setForfeitType]=useState<""|"noShow"|"other">("");
  const [participants,setParticipants]=useState<string[]>([]);
  const pending = game.state === "pending" || game.state === "disputed";
  const official = game.state === "verified" || game.state === "corrected";
  const forfeited = game.state === "forfeited" || game.state === "double-forfeited";
  const pregame = isPregame(game);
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
      if (action === "start") onStarted?.();
      refresh();
    });
  }

  async function rule(action: string, extra = {}) {
    if (!reason.trim() && !(action === "verify" && game.state === "pending" && !participants.length)) {
      setError("Enter the reason for this decision.");
      return;
    }
    const warning = action === "reject" ? "Both coaches will see your reason." :
      official || action === "dispute" ? "This removes the official result until staff approve it again." : "This decision will be recorded.";
    if (await confirm("Confirm " + action + " for this game? " + warning)) {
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
    <p className="text-sm text-slate-300">
      <span className="capitalize">{game.stage.replaceAll("-", " ")}</span> · {staff ? "Staff review" : game.side === "home" ? "Home game" : "Away game"}
      {!checkEligibility && " · " + tipoff(game)}
    </p>
    {game.deadline && <p className="text-sm text-slate-300">Deadline · {new Date(game.deadline).toLocaleString("en-US",{timeZone:"America/Chicago",dateStyle:"full",timeStyle:"short"})} Central time</p>}
    {!staff && game.canProtest && <details><summary>File a game protest</summary><form className="space-y-2" onSubmit={e=>{e.preventDefault();rule("dispute");}}>
      <label className="block">Game protest evidence<textarea className={input} value={reason} onChange={e=>setReason(e.target.value)} maxLength={1500} required /></label>
      <button className={button} disabled={busy}>File coach game protest</button><p className="text-sm">Protests must be filed within 24 hours of game completion.</p>
    </form></details>}
    {pregame && (!staff || events) && (checkEligibility
      ? <button className={button} onClick={checkEligibility}>Check roster eligibility</button>
      : <EligibilityCheck game={game} />)}
    {!staff && game.state === "proposed" && (game.proposedBy === game.side
      ? <p>Waiting for the opposing coach to confirm.</p>
      : <button className={primary} disabled={busy} onClick={() => send("confirm")}>Confirm proposed tipoff</button>)}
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
        <button className={primary} disabled={busy}>Propose tipoff</button>
      </form>
    )}
    {game.state === "scheduled" && (!staff || events) && (game.canStart
      ? <button disabled={busy} className={primary} onClick={async () => {
          if (await confirm("Start this game and freeze both rosters and eligibility now?")) send("start");
        }}>Start game and capture rosters</button>
      : <p>Refresh at tipoff. The previous week must be closed before starting.</p>)}
    {game.rejection && <p className="text-amber-200">Returned to coaches · {game.rejection}</p>}
    {game.report && <BoxScore game={game} report={game.report} />}
    {staff && (game.segmentCount??0)>1 && <SheetReview key={game.id+":"+game.version} game={game}/>}
    {staff && readOnly && game.report && <form className="space-y-2" onSubmit={e=>{e.preventDefault();void run(async()=>{
      await results({action:"create",kind:"correction",game:game.id,evidence:reason},undefined,"/api/staff/rules");setReason("");setError("Correction request recorded for leadership review.");
    });}}><label>Correction request evidence<textarea className={input} value={reason} onChange={e=>setReason(e.target.value)} required maxLength={1500}/></label><button className={button} disabled={busy}>Request correction</button></form>}
    {pending && <>
      {game.duration && <p>{game.quarters} quarters · {game.duration} seconds per quarter
        {game.segmentQuarters && " · Reported quarters by file " + game.segmentQuarters.join(" + ")}
        {game.segmentEndings && " · Reported end clocks: " + game.segmentEndings.map(clockLabel).join(" → ")}</p>}
      <p>Awaiting staff review. This report does not count toward official stats, standings or Elo.</p>
      {!game.complete && <p>Incomplete or tied game. Check all segments.</p>}
      {game.review && <p>Suspended player with an all-zero line. Participation requires evidence.</p>}
      {game.violations.map(side => <p key={side} className="text-amber-200">Suspended player activity flagged for {game[side].name}.</p>)}
      {game.violations.length === 1 && margin >= 30 && <p>Opponent decision · {game.choice ?? "Waiting for " + game[winner].name}</p>}
      {!staff && game.violations.length === 1 && margin >= 30 && game.side === winner &&
        <div className="flex flex-wrap gap-2">{(["replay","ffl"] as const).map(choice =>
          <button className={button} disabled={busy} key={choice} onClick={async () => {
            if (await confirm("Record your choice of " + choice + " for staff review?")) send("choose",{choice});
          }}>Choose {choice === "ffl" ? "FFL" : choice}</button>)}</div>}
    </>}
    {staff && events && <>
      <details><summary className="cursor-pointer font-bold">Decision history</summary>
        {events.map(e => <p key={e.version} className="mt-2 text-sm">v{e.version} · {new Date(e.created_at).toLocaleString()} · {e.action} → {e.state} {e.reason}</p>)}
      </details>
      {(pending || official || forfeited || game.canForfeit || game.canReschedule) && <fieldset className="space-y-3" disabled={busy}>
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
            <button className={primary} disabled={!game.complete || (game.quarters<4 && !mercy)} onClick={()=>rule("verify",{mercy,participants})}>Approve result</button>
            <button className={button} onClick={()=>rule("reject")}>Reject and request resubmission</button>
          </>}
          {leadership && (official || forfeited) && <button className={button} onClick={()=>rule("dispute")}>Dispute and withhold result</button>}
          {game.canReschedule && <div className="space-y-2">
            <p className="text-sm text-slate-300">Return an unstarted game to scheduling if its proposed or agreed tipoff is no longer usable. Both coaches must agree on a new time.</p>
            <button className={button} disabled={!reason.trim()} onClick={()=>rule("reschedule")}>Return to scheduling</button>
          </div>}
          {game.canForfeit && <details className="w-full">
            <summary>Forfeits and no-shows</summary>
            <label className="portal-field mt-2 mb-4">Ruling type
              <select value={forfeitType} onChange={e=>setForfeitType(e.target.value as ""|"noShow"|"other")}>
                <option value="">Choose the reason type</option>
                <option value="noShow">No-show / missed deadline</option>
                <option value="other">Other documented league violation</option>
              </select>
            </label>
            <p className="mb-3 text-sm text-slate-300">A no-show requires a missed confirmed tipoff or an expired deadline after the week opened. Unaccepted proposals and dates before the previous week closed do not count. Include evidence in the decision reason.</p>
            <div className="portal-actions">
              {(["home", "away"] as const).map(winner => <button className={button} key={winner}
                disabled={!forfeitType || !reason.trim()} onClick={() => rule("forfeit", { winner, noShow:forfeitType==="noShow", evidence: reason })}>Forfeit · {game[winner].name} wins</button>)}
              <button className={button} disabled={!forfeitType || !reason.trim()} onClick={() => rule("double-forfeit", { noShow:forfeitType==="noShow", evidence: reason })}>Record double forfeit</button>
            </div>
          </details>}
          {leadership && game.state==="double-forfeited" && game.stage!=="regular" && <div className="w-full space-y-2"><p>Playoff advancement requires leadership adjudication.{game.advanceSchool && " Advancement recorded."}</p>{(["home","away"] as const).map(side=><button key={side} className={button} disabled={!reason.trim()} onClick={()=>void run(async()=>{
            if (!await confirm("Record playoff advancement for "+game[side].name+"?")) return;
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
      const endings = native.map((_,i)=>{
        const [minutes,seconds]=String(data.get("clock"+i)).split(":").map(Number);
        return {quarter:Number(data.get("quarter"+i)),remainingSeconds:minutes*60+seconds};
      });
      const timing = { quarterSeconds:Number(data.get("seconds")), endings };
      void run(()=>checkFiles(native.map(s=>s.text),timing));
    }}>
      <fieldset className="space-y-3" disabled={busy}>
        <legend>Confirm game timing missing from the export</legend>
        <label className="block">Seconds per quarter<input type="number" required min={1} max={3600} name="seconds" className={input} /></label>
        {native.map((file,i)=><fieldset className="space-y-2" key={i}>
          <legend className="text-sm font-bold break-all">File {i+1} · {file.name}</legend>
          <div className="flex flex-wrap items-end gap-3">
            <label>Ending quarter<select className={input} name={"quarter"+i} defaultValue={i===native.length-1?"4":""} required>
              <option value="" disabled>Select quarter</option>
              {[1,2,3,4].map(q=><option key={q} value={q}>Q{q}</option>)}
            </select></label>
            <label>Time remaining (M:SS)<input className={input} name={"clock"+i} type="text" required
              pattern="[0-9]{1,2}:[0-5][0-9]" placeholder="2:30" defaultValue={i===native.length-1?"0:00":""}/></label>
          </div>
        </fieldset>)}
        {native.length>1 && <p>Use independent stat sheets in game order. Enter the agreed restart time (nearest supported 30-second interval) as the end of each interrupted file. The next file continues from that clock, not a new quarter. Do not upload cumulative totals.</p>}
        {native.length===1 && <p>For a full game, use Q4 at 0:00. For an early mercy or interruption, enter the actual ending quarter and approximate remaining clock.</p>}
        <button className={primary}>Preview box score</button>
      </fieldset>
    </form>}
    {draft && preview && <>
      <h3 className="text-lg font-bold">Final score preview · {preview.segmentEndings?.length ? clockLabel(preview.segmentEndings.at(-1)!) : preview.quarters+" quarters"}</h3>
      <BoxScore game={game} report={preview} />
      {!preview.complete && <p className="text-amber-200">Tied or incomplete game. Check for missing segments before submitting for review.</p>}
      {preview.review && <p className="text-amber-200">A suspended player has an all-zero line. Staff must review participation.</p>}
      {preview.violations.map(side => <p className="text-amber-200" key={side}>{game[side].name} has suspended player activity. Staff must resolve it.</p>)}
      <p className="text-sm">Only staff can correct or approve a submitted result. Approval is required for official stats, standings and Elo.</p>
      <button disabled={busy} className={primary} onClick={async () => {
        const upload = { exports: draft.files, timing: draft.timing };
        if (staff) return rule("correct", upload);
        if (await confirm("Submit " + game.home.name + " " + preview.home + " – " + preview.away + " " + game.away.name + " for staff review?")) {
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
  const confirm = useConfirmation();
  const [firstSunday,setFirstSunday]=useState("");
  const validSunday=sundayDate(firstSunday)&&firstSunday>=chicagoToday();
  const season=schedule.initialize ?? schedule.season;
  const week=schedule.nextWeek??schedule.progress?.week;
  if (!season || (!schedule.initialize && !week)) return null;
  async function apply(action:string,warning:string,extra:Record<string,unknown>={}) {
    if (busy || !await confirm(warning)) return;
    setBusy(true);
    setError("");
    try {
      await results({action,season,week,...extra},undefined,"/api/competition");
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Refresh before retrying.");
    } finally { setBusy(false); }
  }
  return <div className="mt-4 space-y-4">
    <div className="portal-actions empty:hidden">
    {schedule.initialize && <div className="w-full space-y-3">
      <label className="portal-field">Week 1 deadline (Sunday, 11 PM Central)
        <input type="date" min={chicagoToday()} value={firstSunday} disabled={busy} onChange={e=>setFirstSunday(e.target.value)} required />
      </label>
      {firstSunday && !validSunday && <p role="alert" className="text-amber-200">Choose today or a future Sunday.</p>}
      {validSunday && <dl className="grid gap-2 text-sm sm:grid-cols-3">
        {[[1,"Week 1"],[14,"Regular season ends"],[19,"Scheduled national finals"]].map(([number,label])=><div key={label}><dt className="text-slate-400">{label}</dt><dd className="font-bold">{roundDate(firstSunday,Number(number))}</dd></div>)}
      </dl>}
      <p className="text-sm text-slate-300">224 regional matchups; weekly deadlines are Sundays at 11 PM Central. Coaches agree on tipoff times. Confirm the calendar before generating.</p>
      <button disabled={busy || !validSunday} className={button} onClick={()=>void apply("initialize","Generate 224 regional games for Season "+season+"? Week 1 closes "+roundDate(firstSunday,1)+" at 11 PM Central. Confirm the calendar.",{firstSunday})}>{schedule.schedulePaused ? "Generate schedule for season " : "Generate season "}{season}</button>
    </div>}
    {!schedule.initialize && schedule.nextWeek && schedule.nextWeek<=19 && <button disabled={busy || !schedule.progress?.canClose} className={button} onClick={()=>void apply("close","Close the completed week and publish rankings?")}>Close week {week}</button>}
    {schedule.nextWeek && schedule.nextWeek>=15 && schedule.nextWeek<=19 && !schedule.progress?.assigned && <button className={button} disabled={busy} onClick={()=>void apply("assignPlayoffs","Assign the next fixed playoff round from official results?")}>Assign playoff round {week}</button>}
    {schedule.nextWeek===20 && <button className={button} disabled={busy} onClick={()=>void apply("archive","Archive this season after both championships and all disputes are finalized?")}>Archive season {season}</button>}
    </div>
    {schedule.leadership && !schedule.initialize && schedule.progress?.closedWeek===0 && <div className="space-y-2 border-t border-white/10 pt-3">
      <p className="text-sm text-slate-300">Reset an accidentally generated schedule before any tipoff proposals or game activity. Season membership, rankings and transfer records stay intact.</p>
      <button className={button} disabled={busy || !schedule.resetGame} onClick={()=>void apply("resetSchedule",
        "Reset scheduling for Season "+season+"? All untouched matchups and deadlines will be removed. This is the same season; registrations, rosters, rankings and transfer history are preserved.",
        {game:schedule.resetGame,reason:"Premature schedule generation"})}>Reset season {season} scheduling</button>
      {!schedule.resetGame && <p className="text-sm text-slate-300">Reset unavailable once game activity exists.</p>}
    </div>}
    {schedule.progress?.bracketHeld && schedule.nextWeek && <>
      <p role="alert">Bracket advancement requires review. Only unstarted assignments can be repaired.</p>
      <details>
        <summary>Review and repair bracket</summary>
        <form className="space-y-3" onSubmit={e => {
          e.preventDefault();
          const reason = String(new FormData(e.currentTarget).get("reason") ?? "").trim();
          if (reason) void apply("assignPlayoffs", "Repair pristine assignments?", { repair: true, reason });
        }}>
          <label className="portal-field">Reason for repair<textarea required name="reason" /></label>
          <button className={button} disabled={busy}>Repair bracket</button>
        </form>
      </details>
    </>}
    {schedule.progress?.archiveReadyAt && <p className="text-sm text-slate-300">Final protest window closes {new Date(schedule.progress.archiveReadyAt).toLocaleString()}.</p>}
    {schedule.canExtend && week && week<=19 && <details><summary>Extend this week’s deadline</summary><form className="space-y-2" onSubmit={e=>{e.preventDefault();const data=new FormData(e.currentTarget);const until=new Date(String(data.get("until")));if(Number.isFinite(until.getTime()))void apply("extend","Record a documented extension?",{until:until.toISOString(),reason:data.get("reason")});}}>
      <label className="block">Extend week {week} deadline (local time)<input className={input} type="datetime-local" name="until" required/></label>
      <label className="block">Reason<textarea className={input} name="reason" maxLength={1500} required/></label><button className={button} disabled={busy}>Record extension</button>
    </form></details>}
    {error && <p role="alert">{error}</p>}
  </div>;
}

export function useSchedule(school: string | null) {
  const [schedule, setSchedule] = useState<Schedule>();
  const [selected, setSelected] = useState("");
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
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
        (data.games.find(g => school ? ["playing", "rejected"].includes(g.state) : ["pending","disputed"].includes(g.state)) ?? data.games[0])?.id ?? "");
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
  return { schedule, selected, setSelected, error, refresh };
}

type ScheduleState = ReturnType<typeof useSchedule>;

function tipoff(game: Game) {
  if (!game.tipoff) return "Time to be agreed";
  return new Date(game.tipoff).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) + " local time";
}

function MatchStatus({ game }: { game: Game }) {
  const tone = ["verified", "corrected", "scheduled"].includes(game.state) ? "is-positive"
    : ["playing", "pending", "disputed", "proposed"].includes(game.state) ? "is-warning"
    : game.state === "rejected" ? "is-negative" : "";
  return <span className={"status " + tone}>{labels[game.state]}</span>;
}

function ScheduleHeading({ title, schedule, refresh, error }: ScheduleState & { title: string }) {
  return <>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        {schedule?.season && <p className="eyebrow mb-1">Season {schedule.season}</p>}
        <h2 className="portal-title">{title}</h2>
      </div>
      <button className={button} onClick={refresh}>Refresh games</button>
    </div>
    {!schedule && <p className="mt-3" role={error ? "alert" : "status"}>{error || "Loading games…"}</p>}
  </>;
}

function SelectGame({ label, games, game, onSelect }: {
  label: string;
  games: Game[];
  game: Game;
  onSelect: (id: string) => void;
}) {
  return <label className="portal-field">
    {label}
    <select value={game.id} onChange={e => onSelect(e.target.value)}>
      {games.map(g => <option key={g.id} value={g.id}>
        Week {g.week} · {g.away.name} at {g.home.name} · {labels[g.state]}
      </option>)}
    </select>
  </label>;
}

export function ScheduleSummary({ schedule, error, refresh }: ScheduleState) {
  if (!schedule) return <p role="status" className="mb-5 text-sm">
    {error || "Checking your schedule…"} {error && <button className={button} onClick={refresh}>Refresh games</button>}
  </p>;
  const next = schedule.games.find(isPregame);
  const reports = schedule.games.filter(g => ["playing", "rejected"].includes(g.state));
  return <div className="portal-row mb-5">
    <div>
      <p className="eyebrow mb-2">Up next{next && " · Week " + next.week}</p>
      {next ? <>
        <strong className="text-lg">{next.side === "home" ? "Home vs. " + next.away.name : "Away at " + next.home.name}</strong>
        <p className="mt-1 text-sm text-slate-300">{labels[next.state]} · {tipoff(next)}</p>
      </> : <p>No upcoming games assigned.</p>}
    </div>
    <div className="portal-actions">
      <a className={button} href="#upcoming">Upcoming games</a>
      {!!reports.length && <a className={primary} href="#game-reports">Reports due ({reports.length})</a>}
    </div>
  </div>;
}

export function CoachSchedule(state: ScheduleState) {
  const { navigate } = usePortal();
  const [eligibilityId, setEligibilityId] = useState("");
  const { schedule, refresh, setSelected } = state;
  const upcoming = schedule?.games.filter(isPregame) ?? [];
  const target = upcoming.find(g => g.id === eligibilityId) ?? upcoming[0];

  return <>
    <PortalSection id="upcoming">
      <div className="portal-panel space-y-5">
        <ScheduleHeading {...state} title="Upcoming games" />
        {schedule && !upcoming.length && <p role="status">No upcoming games assigned.</p>}
        <div className="divide-y divide-white/10">
          {upcoming.map(game => (
            <details key={game.id} name="coach-matchups" className="py-2 open:pb-5">
              <summary className="cursor-pointer">
                Week {game.week} · {game.away.name} at {game.home.name}
                <span className="mt-2 flex flex-wrap items-center gap-3">
                  <MatchStatus game={game} />
                  <span className="text-sm font-normal text-slate-300">{tipoff(game)}</span>
                </span>
              </summary>
              <GameDetail key={game.version} game={game} refresh={refresh} staff={false}
                leadership={false} readOnly={false}
                checkEligibility={() => { setEligibilityId(game.id); navigate("eligibility"); }}
                onStarted={() => { setSelected(game.id); navigate("game-reports"); }} />
            </details>
          ))}
        </div>
      </div>
    </PortalSection>
    <PortalSection id="eligibility">
      <div className="portal-panel space-y-5">
        <ScheduleHeading {...state} title="Roster eligibility" />
        <p className="text-sm text-slate-300">Each school needs five eligible players at tipoff. Check both teams before starting a game.</p>
        {schedule && (target ? <>
          <SelectGame label="Upcoming game" games={upcoming} game={target} onSelect={setEligibilityId} />
          <EligibilityCheck key={target.id + ":" + target.version} game={target} />
        </> : <p>No upcoming games to check.</p>)}
        <a className="button button-quiet" href="#upcoming">Back to upcoming games</a>
      </div>
    </PortalSection>
    <ReportPanel {...state} staff={false} />
  </>;
}

function ReportPanel({ staff, ...state }: ScheduleState & { staff: boolean }) {
  const { schedule, selected, setSelected, refresh } = state;
  const [filter, setFilter] = useState("All games");
  const games = schedule?.games ?? [];
  const visible = games.filter(g => {
    if (!staff) return !isPregame(g);
    if (filter === "Needs review") return ["pending", "disputed", "rejected"].includes(g.state);
    if (filter === "Current week") return g.week === schedule?.progress?.week;
    if (filter === "Official results") return ["verified", "corrected", "forfeited", "double-forfeited"].includes(g.state);
    return true;
  });
  const game = visible.find(g => g.id === selected) ??
    visible.find(g => !staff && ["playing", "rejected"].includes(g.state)) ?? visible[0];

  return <PortalSection id="game-reports">
    <div className="portal-panel space-y-5">
      <ScheduleHeading {...state} title="Game reports" />
      {staff && !!games.length && <label className="portal-field">
        Show games
        <select value={filter} onChange={e => setFilter(e.target.value)}>
          <option>All games</option><option>Current week</option><option>Needs review</option><option>Official results</option>
        </select>
      </label>}
      {schedule && !game && <p role="status">{staff
        ? "No games in this view."
        : <>No games to report. <a href="#upcoming" className="underline">View upcoming games</a></>}
      </p>}
      {game && <>
        <SelectGame label={staff ? "Select a report" : "Assigned game"} games={visible} game={game} onSelect={setSelected} />
        <div className="portal-row" role="status">
          <h3 className="text-lg font-bold">{game.away.name} at {game.home.name}</h3>
          <MatchStatus game={game} />
        </div>
        <GameDetail key={game.id + ":" + game.version} game={game} refresh={refresh} staff={staff}
          leadership={schedule?.leadership === true} readOnly={schedule?.readOnly === true} />
      </>}
    </div>
  </PortalSection>;
}

export default function GameReports({ school }: { school: null }) {
  const state = useSchedule(school);
  const { schedule, refresh } = state;
  const progress = schedule?.progress;

  return <>
    <ReportPanel {...state} staff />
    <PortalSection id="season">
      <div className="portal-panel space-y-5">
        <ScheduleHeading {...state} title="Season management" />
        {progress ? <div className="space-y-2" role="status">
          <h3 className="font-bold">Week {progress.week} · {progress.official} of {progress.assigned} games official</h3>
          <p className="text-sm text-slate-300">
            {progress.closedWeek ? "Closed through week " + progress.closedWeek + ". " : "Opening rankings published. "}
            {progress.unresolved} unresolved games through this week. {progress.canClose ? "Ready for manual closure." : "Closure pending."}
          </p>
          {progress.deadlineStale && <p role="alert" className="text-amber-200">This deadline elapsed before the previous week closed. Extend this week to a future time before recording deadline-based no-shows.</p>}
          {progress.deadline && <p className="text-sm">
            Deadline · {new Date(progress.deadline).toLocaleString("en-US", { timeZone: "America/Chicago", dateStyle: "medium", timeStyle: "short" })} Central time
          </p>}
        </div> : schedule && <p>No season in progress.</p>}
        {schedule && <SeasonActions schedule={schedule} refresh={refresh} />}
        <div className="portal-actions">
          <Link className={button} href="/rankings">Rankings</Link>
          <Link className={button} href="/championships">Championships</Link>
        </div>
      </div>
    </PortalSection>
  </>;
}
