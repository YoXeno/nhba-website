import { createHash } from "node:crypto";

export const fields = [
  "ThreesAttempted", "ThreesMade", "TwosAttempted", "TwosMade",
  "FreeThrowsAttempted", "FreeThrowsMade", "OffensiveRebounds", "DefensiveRebounds",
  "Assists", "Blocks", "Steals", "Turnovers", "Fouls", "PlusMinus",
] as const;
export type Stats = Record<(typeof fields)[number], number>;
type Side = "home" | "away";
export type Member = {
  player: string;
  username: string;
  roblox: string;
  side: Side;
  suspensions: string[];
  restricted?: boolean;
};
export type Line = Pick<Member, "player" | "username" | "side"> & Stats;
export type SegmentReport = {
  home:number; away:number; lines:Line[];
  comparison?:{same:number; changed:number; added:number; absent:number};
};
function compareSegments(previous:Line[],current:Line[]) {
  const before=new Map(previous.map(line=>[line.player,line]));
  let same=0,changed=0,added=0;
  for(const line of current) {
    const prior=before.get(line.player);
    if(!prior) added++;
    else if(fields.every(key=>line[key]===prior[key])) same++;
    else changed++;
    before.delete(line.player);
  }
  return {same,changed,added,absent:before.size};
}

export type Snapshot = { home: string; away: string; roster: Member[] };
type ObjectValue = Record<string, unknown>;

export class InvalidResult extends Error {}

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new InvalidResult(message);
}

function object(value: unknown, keys: readonly string[]): ObjectValue {
  check(value !== null && typeof value === "object" && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k)),
    "Missing or unexpected export fields.");
  return value as ObjectValue;
}

function integer(n: unknown, min = 0, max = 10000): number {
  check(typeof n === "number" && Number.isSafeInteger(n) && n >= min && n <= max,
    "Invalid or out-of-range integer.");
  return n;
}

export function points(line: Stats) {
  return line.ThreesMade * 3 + line.TwosMade * 2 + line.FreeThrowsMade;
}

function readStats(row: ObjectValue) {
  const stats = {} as Stats;
  for (const key of fields) stats[key] = integer(row[key], key === "PlusMinus" ? -10000 : 0);
  check(stats.ThreesMade <= stats.ThreesAttempted && stats.TwosMade <= stats.TwosAttempted &&
    stats.FreeThrowsMade <= stats.FreeThrowsAttempted, "Makes exceed attempts.");
  return stats;
}

export function digest(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

// Native Practical Basketball files contain username maps, without school,
// score or timing metadata. Resolve names only within the saved tipoff roster.
function nativeTeams(input: unknown, snapshot: Snapshot) {
  const teams = object(input, ["Home","Away"]);
  function team(side: Side) {
    const rows = teams[side === "home" ? "Home" : "Away"];
    check(rows && typeof rows === "object" && !Array.isArray(rows), "Expected player rows by username.");
    const Players = Object.entries(rows).map(([name,value]) => {
      const matches = snapshot.roster.filter(m=>m.username.toLowerCase() === name.toLowerCase());
      check(matches.length === 1 && matches[0].side === side, "Unknown, ambiguous or incorrectly assigned username.");
      const stats = readStats(object(value, fields));
      return { RobloxUserId:matches[0].roblox, ...stats };
    });
    return { School:snapshot[side], Players, Score:Players.reduce((n,p)=>n+points(p),0) };
  }
  return { Home:team("home"), Away:team("away") };
}

// Only the server supplies the immutable tipoff roster. Never trust an upload's
// player names, authorization flags, final score or eligibility decisions.
export function combineExports(raw: unknown, snapshot: Snapshot, timing?: unknown) {
  check(Array.isArray(raw) && raw.length >= 1 && raw.length <= 4, "Supply one to four segment files.");
  // Legacy whole-quarter timing remains supported. The clock format records
  // the agreed restart boundary (game clock remaining) after each independent
  // native export, so a restart in the middle of a quarter is not counted twice.
  const clockMode = timing !== null && typeof timing === "object" && Object.hasOwn(timing,"endings");
  const native = timing === undefined ? null : object(timing,["quarterSeconds",clockMode ? "endings" : "segments"]);
  const counts = native?.segments;
  const endings = native?.endings;
  if (native) {
    const values = clockMode ? endings : counts;
    check(Array.isArray(values) && values.length === raw.length,
      clockMode ? "Provide an end clock for every file." : "Provide the quarter count for every file.");
  }
  const segmentEndings: {quarter:number;remainingSeconds:number}[] = [];
  const members = new Map(snapshot.roster.map(m => [m.roblox, m]));
  const combined = new Map<string, Line>();
  const violations = new Set<Side>();
  const inconclusive = new Set<string>();
  const hashes: string[] = [];
  const segmentReports:SegmentReport[]=[];
  let quarters = 0, duration = native ? integer(native.quarterSeconds,1,3600) : 0, elapsedSeconds = 0;
  for (const [index,file] of raw.entries()) {
    check(typeof file === "string" && Buffer.byteLength(file) <= 65536, "Invalid segment file.");
    let input: unknown;
    let keys = 0;
    try {
      input = JSON.parse(file, function (key,value) {
        if (key && !Array.isArray(this)) keys++;
        return value;
      });
    } catch { throw new InvalidResult("Invalid segment JSON."); }
    // JSON.parse silently keeps only the last occurrence of a duplicate key.
    const written = Array.from(file.matchAll(/"(?:[^"\\]|\\.)*"\s*(:?)/g)).filter(m=>m[1]).length;
    check(keys === written, "Duplicate or empty JSON key.");
    let segment: ObjectValue;
    if (native && Array.isArray(endings) && clockMode) {
      const end = object(endings[index],["quarter","remainingSeconds"]);
      const quarter = integer(end.quarter,1,4);
      const remainingSeconds = integer(end.remainingSeconds,0,duration);
      const elapsed = quarter*duration-remainingSeconds;
      check(elapsed>elapsedSeconds,"Segment end clocks must advance in game order.");
      elapsedSeconds = elapsed;
      quarters = Math.floor(elapsedSeconds/duration);
      segmentEndings.push({quarter,remainingSeconds});
      segment = nativeTeams(input,snapshot);
    } else if (native && Array.isArray(counts)) {
      const count = integer(counts[index],1,4-quarters);
      quarters += count;
      segment = nativeTeams(input,snapshot);
    } else {
      segment = object(input, ["FirstQuarter", "QuartersPlayed", "QuarterSeconds", "Home", "Away"]);
      check(integer(segment.FirstQuarter, 1, 4) === quarters + 1, "Segments must be consecutive from quarter one.");
      const count = integer(segment.QuartersPlayed, 1, 4 - quarters);
      quarters += count;
      const seconds = integer(segment.QuarterSeconds, 1, 3600);
      check(!duration || duration === seconds, "Quarter duration changed.");
      duration = seconds;
    }
    const seen = new Set<string>();
    const canonical: Array<[string, Stats]> = [];
    const segmentLines:Line[]=[];
    const scores={home:0,away:0};
    for (const side of ["home", "away"] as const) {
      const team = object(segment[side === "home" ? "Home" : "Away"], ["School", "Score", "Players"]);
      check(team.School === snapshot[side], "Incorrect school or home/away assignment.");
      check(Array.isArray(team.Players) && team.Players.length > 0 &&
        team.Players.length <= snapshot.roster.length, "Invalid player count.");
      let score = 0;
      for (const value of team.Players) {
        const row = object(value, ["RobloxUserId", ...fields]);
        const member = typeof row.RobloxUserId === "string" && members.get(row.RobloxUserId);
        check(member && member.side === side && !seen.has(member.player),
          "Unknown, duplicate or incorrectly assigned player.");
        seen.add(member.player);
        const stats = readStats(row);
        score += points(stats);
        canonical.push([member.roblox, stats]);
        const line:Line={player:member.player,username:member.username,side,...stats};
        segmentLines.push(line);
        if (member.suspensions.length || member.restricted) {
          if (fields.some(k => stats[k] !== 0)) violations.add(side);
          else inconclusive.add(member.player);
        }
        const previous = combined.get(member.player);
        if (previous) {
          for (const key of fields) previous[key] += stats[key];
        } else {
          combined.set(member.player,{...line});
        }
      }
      check(integer(team.Score) === score, "Team score does not match player scoring.");
      scores[side]=score;
    }
    // A renamed or renumbered copy of a segment must not count again.
    canonical.sort(([a], [b]) => a.localeCompare(b));
    const hash = digest(canonical);
    check(!hashes.includes(hash), "Repeated stat sheet: every player's stats match an earlier file.");
    hashes.push(hash);
    if(raw.length>1) {
      const previous=segmentReports.at(-1);
      segmentReports.push({...scores,lines:segmentLines.sort((a,b)=>a.player.localeCompare(b.player)),
        ...(previous ? {comparison:compareSegments(previous.lines,segmentLines)} : {})});
    }
  }
  const lines = [...combined.values()].sort((a, b) => a.player.localeCompare(b.player));
  const score = (side: Side) => lines.filter(l => l.side === side).reduce((n, l) => n + points(l), 0);
  const home = score("home"), away = score("away");
  const margin = Math.abs(home - away);
  return {
    home, away, lines, quarters, duration, hashes,
    ...(segmentReports.length ? {segmentReports} : {}),
    ...(clockMode ? {segmentEndings,elapsedSeconds} : native ? { segmentQuarters:counts } : {}), violations: [...violations],
    review: inconclusive.size > 0,
    complete: margin > 0 && (quarters === 4 || margin >= 30),
    mercyEligible: margin >= 30,
  };
}
