import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { database, fixture, leader, head, mapHeads } from "./test-database.mjs";
import { combineExports, fields } from "../lib/results/box-score.ts";

const line = (id,points,plus=0) => ({
  RobloxUserId: String(id), ...Object.fromEntries(fields.map(k=>[k,0])),
  FreeThrowsMade:points,FreeThrowsAttempted:points,PlusMinus:plus,
});

function segment(game,h,a,first=1,count=4) {
  const team = (side,score) => ({
    School:game[side],Score:score,
    Players:game.roster.filter(p=>p.side===side).map((p,i)=>line(p.roblox,i ? 0 : score)),
  });
  return {FirstQuarter:first,QuartersPlayed:count,QuarterSeconds:360,Home:team("home",h),Away:team("away",a)};
}

test("interruptions, duplicate segments, shooting checks and historical eligibility",() => {
  const game = {home:"h",away:"a",roster:[{player:"p",username:"p",roblox:"1",side:"home",suspensions:[]},
    {player:"q",username:"q",roblox:"2",side:"away",suspensions:[]},
    {player:"r",username:"r",roblox:"3",side:"away",suspensions:["held"]}]};
  const combine = (...segments) => combineExports(segments.map(s=>JSON.stringify(s)),game);
  const early = segment(game,10,9,1,1);
  const late = segment(game,20,7,2,3);
  assert.equal(combine(early).complete,false);
  assert.equal(combine(early,late).home,30);
  assert.equal(combine(early,late).lines[0].FreeThrowsMade,30);
  assert.equal(combine(early,late).review,true);
  assert.deepEqual(combine(early,late).violations,[]);
  late.Away.Players[1].PlusMinus=-1;
  assert.deepEqual(combine(early,late).violations,["away"]);
  assert.throws(()=>combine(early,{...early,FirstQuarter:2}),/Repeated/);
  assert.throws(()=>combine(early,{...late,QuarterSeconds:300}),/duration/);
  assert.throws(()=>combine(early,{...late,FirstQuarter:3}),/consecutive/);
  assert.equal(combine(segment(game,10,10)).complete,false);
  assert.equal(combine(segment(game,30,0,1,1)).complete,true);
  for (const change of [{ThreesMade:1},{TwosAttempted:-1},{Assists:1.5},{Fouls:"3"},{RobloxUserId:"2"},{RobloxUserId:"9"}]) {
    const bad = structuredClone(early);
    Object.assign(bad.Home.Players[0],change);
    assert.throws(()=>combine(bad));
  }
});

test("K40, the 400 scale, tier gaps, mercy, FFL, ordinary forfeits and season carry", async t => {
  const db=await database(); t.after(()=>db.close());
  const delta = async (...values) => {
    const {rows:[row]}=await db.query("select * from elo_delta($1,$2,$3,$4,$5,$6,$7,$8)",values);
    return [Number(row.home_change),Number(row.away_change)];
  };
  for (const [rank,bonus] of [[8,0],[9,50],[17,75],[25,100]]) {
    assert.deepEqual(await delta(1500,1500,rank,1,50,14,"played",false),[20+bonus,-20]);
    assert.deepEqual(await delta(1500,1500,1,rank,14,50,"played",true),[-50,50+bonus]);
  }
  assert.deepEqual(await delta(1500,1500,1,32,30,0,"played",true),[50,-50]);
  assert.deepEqual(await delta(1500,1500,32,1,30,0,"forfeit",false),[20,-20]);
  assert.deepEqual(await delta(1500,1500,32,1,30,0,"ffl",true),[50,-50]);
  assert.deepEqual(await delta(1500,1500,32,1,0,0,"double-forfeit",false),[-40,-40]);
  assert.ok(Math.abs((await delta(1900,1500,1,2,2,0,"played",false))[0]-40/11)<1e-10);
  await assert.rejects(delta(1500,1500,1,2,29,0,"played",true));
  await assert.rejects(delta(1500,1500,1,2,0,0,"played",false));
  const carry=await db.query("select carry_elo(x)::int rating from unnest(array[2500,2000,1500,1000,500]) x");
  assert.deepEqual(carry.rows.map(r=>r.rating),[2000,1750,1500,1250,1000]);
});

test("season membership backfills and survives later directory changes",async t=>{
  const migration="20261218164000_season_membership.sql";
  const db=await database(file=>file<migration); t.after(()=>db.close()); await fixture(db);
  const query=async(sql,args=[]) => (await db.query(sql,args)).rows;
  await query("select start_competition($1,md5('1')::uuid,1)",[leader]);
  await db.exec("reset role");
  await db.exec(readFileSync("supabase/migrations/"+migration,"utf8"));
  const original=await query("select school,competition_region,competition_division from season_teams order by school");
  assert.equal(original.length,32);
  const [first]=original;
  await query("update schools set division=case division when 'I' then 'II' else 'I' end where id=$1",[first.school]);
  assert.deepEqual(await query("select school,competition_region,competition_division from season_teams order by school"),original);
  await db.exec("set role service_role");
  await assert.rejects(query("update season_teams set competition_division=case competition_division when 'I' then 'II' else 'I' end where school=$1",[first.school]),/immutable_season_membership/);
  await db.exec("reset role; set role authenticated");
  await assert.rejects(query("select * from season_teams"),{code:"42501"});
});

test("one season, weekly releases, immutable snapshots, review, corrections and replay",async t=>{
  const db=await database(); t.after(()=>db.close()); await fixture(db,18);
  const sql=async(q,args=[])=>(await db.query(q,args)).rows;
  const run=async(q,args=[])=>(await sql(q,args))[0];
  const start=`select start_competition('${JSON.stringify(leader)}',md5('1')::uuid,1)`;
  await assert.rejects(run(`select start_competition('${JSON.stringify(leader)}',md5('2')::uuid,1)`),{code:"42501"});
  await run(start);
  const ranks=()=>sql("select school,start_rank,division,region from season_teams join schools on school=id order by start_rank");
  const initial=await ranks();
  await run(start);
  assert.deepEqual(await ranks(),initial);
  assert.equal(initial.length,32);
  initial.forEach((s,i)=>assert.equal(s.division,i<16?"I":"II"));
  const games=await sql("select * from competition_games order by week,id");
  assert.equal(games.length,224);
  const regions=new Map(initial.map(s=>[s.school,s.region]));
  for (const game of games) assert.equal(regions.get(game.home),regions.get(game.away));
  for (let week=1;week<=14;week++) {
    const round=games.filter(g=>g.week===week);
    assert.equal(round.length,16);
    assert.equal(new Set(round.flatMap(g=>[g.home,g.away])).size,32);
  }
  for (const school of initial) {
    const own=games.filter(g=>g.home===school.school || g.away===school.school);
    assert.equal(new Set(own.map(g=>g.week)).size,14);
    assert.equal(new Set(own.filter(g=>g.home===school.school).map(g=>g.away)).size,7);
    assert.ok(own.every(g=>!g.tipoff && own.some(h=>h.home===g.away && h.away===g.home)));
  }
  const g=games[0];
  const command=async (id,action,version,data={},actor=1,originals=null) => (await run(
    "select result_command($9,md5($1)::uuid,$2,$3,$4,$5,$6,$7,$8) as response",
    [String(actor),id,action,version,action+version,"Synthetic evidence",JSON.stringify(data),originals,actor===1?leader:head(actor)])).response;
  const close=`select close_competition_week('${JSON.stringify(leader)}',md5('1')::uuid,1,1)`;
  await assert.rejects(run(close),/unresolved/);
  await db.exec("reset role");
  await mapHeads(db, [[2,(await db.query("select name from schools where id=$1",[g.home])).rows[0].name]]);
  await sql("insert into team_signings(player_auth_user_id,school,signed_by_discord_id) select md5(n::text)::uuid,s.name,'1000000000000002' from generate_series(3,14) n join schools s on s.id=case when n<=8 then $1::uuid else $2::uuid end",[g.home,g.away]);
  await db.exec("insert into player_suspensions(player,games,issued_by,evidence) select player_slug,2,md5('1')::uuid,'Test' from player_identities where roblox_user_id='14'; set role service_role");
  await sql("update competition_games set state='scheduled',tipoff=now() where id=$1",[g.id]);
  await command(g.id,"start",0);
  const snapshot=await command(g.id,"context",1);
  assert.equal(snapshot.roster.length,12);
  const original=segment(snapshot,53,40);
  const suspended=original.Away.Players.find(p=>p.RobloxUserId==="14");
  const active=original.Away.Players.find(p=>p.RobloxUserId!=="14");
  Object.assign(active,line(active.RobloxUserId,40));
  Object.assign(suspended,line(14,0));
  const files=[JSON.stringify(original)];
  const candidate=combineExports(files,snapshot);
  const submitted = await command(g.id,"submit",1,candidate,2,files);
  assert.equal(submitted.state,"disputed");
  assert.equal((await command(g.id,"submit",1,candidate,2,files)).duplicate,true);
  assert.equal((await run("select result from competition_games where id=$1",[g.id])).result,null);
  assert.equal(Number((await run("select elo from season_teams where school=$1",[g.home])).elo),1500);
  await assert.rejects(command(g.id,"verify",2,{},2),{code:"42501"});
  const balance=async()=>(await run("select remaining::int from suspension_balance")).remaining;
  assert.equal(await balance(),2);
  await command(g.id,"verify",2);
  assert.equal(await balance(),1);
  const rating=async()=>Number((await run("select elo from season_teams where school=$1",[g.home])).elo);
  const after=await rating();
  assert.ok(after>1500);
  assert.equal((await command(g.id,"verify",2)).duplicate,true);
  assert.equal(await rating(),after);
  await command(g.id,"dispute",3);
  assert.equal(await balance(),2);
  assert.equal(await rating(),1500);
  original.Home.Score=38;
  Object.assign(original.Home.Players[0],line(original.Home.Players[0].RobloxUserId,38));
  // A clean correction must also stay unofficial until staff verify it.
  original.Away.Players = original.Away.Players.filter(p => p.RobloxUserId !== "14");
  const revised=[JSON.stringify(original)];
  assert.equal((await command(g.id,"correct",4,combineExports(revised,snapshot),1,revised)).state,"pending");
  assert.equal((await run("select result from competition_games where id=$1",[g.id])).result,null);
  assert.equal(await rating(),1500);
  assert.equal((await command(g.id,"verify",5)).state,"corrected");
  assert.equal(await rating(),1480);
  assert.equal(await balance(),1);
  assert.equal((await run("select count(*)::int n from game_events where originals is not null")).n,2);
  for (const other of games.slice(1,16)) await command(other.id,"double-forfeit",0);
  assert.equal((await run("select max(week) w from ranking_releases")).w,0);
  await run(close); await run(close);
  assert.equal((await run("select max(week) w from ranking_releases")).w,1);
  assert.equal((await run("select sum(losses)::int n from season_teams")).n,31);
  const week2=games.find(m=>m.week===2 && (m.home===g.home || m.away===g.home));
  await command(week2.id,"forfeit",0,{winner:"home"});
  const updated=await rating();
  await command(g.id,"dispute",6);
  assert.equal((await run("select current_rankings() r")).r.week,0);
  await command(g.id,"verify",7);
  assert.equal(await rating(),updated);
  assert.equal((await run("select current_rankings() r")).r.week,1);
  await db.exec("reset role; update competition_seasons set archived=true; set role service_role");
  await run(`select start_competition('${JSON.stringify(leader)}',md5('1')::uuid,2)`);
  assert.equal((await run("select count(*)::int n from season_teams")).n,64);
  assert.equal((await run("select b.elo=1500+(a.elo-1500)*0.5 ok from season_teams a join season_teams b using(school) where a.season=1 and b.season=2 and a.school=$1",[g.home])).ok,true);
  assert.equal((await run("select count(*)::int n from ranking_releases where season=1")).n,2);
});

test("suspended-player FFL requires a separate ruling and the winning coach's mercy choice", async t => {
  const db = await database(); t.after(()=>db.close()); await fixture(db,16);
  await db.exec(`select start_competition('${JSON.stringify(leader)}',md5('1')::uuid,1);reset role`);
  const {rows:[game]}=await db.query("select * from competition_games where week=1 limit 1");
  await mapHeads(db, [[2,(await db.query("select name from schools where id=$1",[game.home])).rows[0].name]]);
  await db.query("insert into team_signings(player_auth_user_id,school,signed_by_discord_id) select md5(n::text)::uuid,s.name,'1000000000000002' from generate_series(3,14) n join schools s on s.id=case when n<=8 then $1::uuid else $2::uuid end",[game.home,game.away]);
  await db.exec("insert into player_suspensions(player,games,issued_by,evidence) select player_slug,2,md5('1')::uuid,'Test' from player_identities where roblox_user_id='14';set role service_role");
  await db.query("update competition_games set state='scheduled',tipoff=now() where id=$1",[game.id]);
  const act=async (action,version,data={},actor=1,raw=null)=>(await db.query(
    "select result_command($9,md5($1)::uuid,$2,$3,$4,$5,$6,$7,$8) r",
    [String(actor),game.id,action,version,action+version,"Test evidence",JSON.stringify(data),raw,actor===1?leader:head(actor)])).rows[0].r;
  await act("start",0);
  const ctx=await act("context",1);
  const exportFile=segment(ctx,55,20);
  exportFile.Away.Players.find(row=>row.RobloxUserId==="14").PlusMinus=-1;
  const raw=[JSON.stringify(exportFile)];
  assert.equal((await act("submit",1,combineExports(raw,ctx),2,raw)).state,"disputed");
  assert.equal((await db.query("select count(*)::int n from game_notifications where game=$1 and kind='reportReview' and recipient='staffAlerts' and state='queued'",[game.id])).rows[0].n,1);
  for (const action of ["verify","forfeit","double-forfeit","ffl","replay"]) await assert.rejects(act(action,2,{winner:"home"}));
  await act("choose",2,{choice:"ffl"},2);
  await act("ffl",3);
  const {rows:[r]}=await db.query("select result from competition_games where id=$1",[game.id]);
  assert.deepEqual(r.result,{home:30,away:0,mercy:true,lines:[],kind:"ffl"});
  const {rows:[elo]}=await db.query("select home_change::int h,away_change::int a from elo_history where game_id=$1",[game.id]);
  assert.deepEqual(elo,{h:50,a:-50});
  assert.equal((await db.query("select remaining from suspension_balance")).rows[0].remaining,2);
});

test("two heads schedule, freeze eligibility, submit, receive a rejection and resubmit for independent review",async t=>{
  const db=await database(); t.after(()=>db.close()); await fixture(db,16);
  const row=async(q,args=[]) => (await db.query(q,args)).rows[0];
  await row("select start_competition($1,md5('1')::uuid,1)",[leader]);
  const g=await row("select g.*,h.name h,a.name a from competition_games g join schools h on h.id=g.home join schools a on a.id=g.away where week=1 limit 1");
  await mapHeads(db,[[2,g.h],[3,g.a]]);
  await db.exec("reset role");
  await row("insert into team_signings(player_auth_user_id,school,signed_by_discord_id) select md5(n::text)::uuid,case when n<=9 then $1 else $2 end,'1000000000000002' from generate_series(4,15) n",[g.h,g.a]);
  await db.exec("set role service_role");
  const act=async(n,action,v,data={},reason=null,files=null)=>(await row(
    "select result_command($1,md5($2)::uuid,$3,$4,$5,$6,$7,$8,$9) r",
    [n===1?leader:head(n),String(n),g.id,action,v,JSON.stringify([action,v,data,reason]),reason,data,files])).r;
  await act(2,"propose",0,{tipoff:new Date(Date.now()+60000).toISOString()});
  await assert.rejects(act(2,"confirm",1),{code:"42501"});
  await act(3,"confirm",1);
  await row("update competition_games set tipoff=now() where id=$1",[g.id]);
  await act(3,"start",2);
  const snapshot=await act(2,"context",3);
  assert.equal(snapshot.roster.length,12);
  await db.exec("reset role; insert into player_suspensions(player,games,issued_by,evidence) select player_slug,1,md5('1')::uuid,'after tipoff' from player_identities where roblox_user_id='4'; set role service_role");
  const endings=[{quarter:3,remainingSeconds:150},{quarter:4,remainingSeconds:0}];
  const nativeFile=(h,a)=>{
    const exportSegment=segment(snapshot,h,a);
    const team=side=>Object.fromEntries(exportSegment[side].Players.map(({RobloxUserId,...stats})=>[
      snapshot.roster.find(m=>m.roblox===RobloxUserId).username,stats]));
    return JSON.stringify({Home:team("Home"),Away:team("Away")});
  };
  const submit=async(v,h)=>{
    const files=[nativeFile(30,20),nativeFile(h-30,20)];
    return act(2,"submit",v,combineExports(files,snapshot,{quarterSeconds:360,endings}),null,files);
  };
  assert.equal((await submit(3,51)).state,"pending");
  const alert=()=>row("select count(*)::int n from game_notifications where game=$1 and kind='multiReport' and recipient='staffAlerts' and state='queued'",[g.id]);
  assert.equal((await alert()).n,1);
  assert.equal((await submit(3,51)).duplicate,true);
  assert.equal((await alert()).n,1);
  await assert.rejects(act(2,"reject",4,{},"bad"),{code:"42501"});
  await assert.rejects(act(1,"reject",4),{code:"22023"});
  assert.equal((await act(1,"reject",4,{},"Check final quarter")).state,"rejected");
  assert.equal((await alert()).n,0);
  assert.equal((await row("select count(*)::int n from game_notifications where game=$1 and kind='reportRejected' and state='queued'",[g.id])).n,2);
  await assert.rejects(act(1,"verify",5));
  await assert.rejects(submit(5,51),{code:"23505"});
  assert.deepEqual((await act(3,"context",5)).roster,snapshot.roster);
  assert.equal((await submit(5,52)).state,"pending");
  assert.equal((await alert()).n,1);
  await assert.rejects(submit(5,53),{code:"40001"});
  await act(1,"verify",6);
  assert.equal((await alert()).n,0);
  const saved=await row("select result,rejection_note from competition_games where id=$1",[g.id]);
  assert.equal(saved.result.home,52);
  assert.equal(saved.result.away,40);
  const audit=await row("select originals,candidate from game_events where game_id=$1 and action='submit' order by version desc limit 1",[g.id]);
  assert.equal(audit.originals.length,2);
  assert.deepEqual(audit.candidate.segmentEndings,endings);
  assert.equal(audit.candidate.elapsedSeconds,1440);
  assert.deepEqual(audit.candidate.segmentReports.map(s=>[s.home,s.away]),[[30,20],[22,20]]);
  assert.deepEqual(audit.candidate.segmentReports[1].comparison,{same:11,changed:1,added:0,absent:0});
  assert.equal(saved.rejection_note,null);
  assert.equal((await row("select reason from game_events where game_id=$1 and action='reject'",[g.id])).reason,"Check final quarter");
  assert.equal((await row("select remaining from suspension_balance")).remaining,1);
});

test("native username export reproduces supplied 120–135 game without storing usernames",()=>{
  // Anonymized source rows, in export order.
  const columns = ["ThreesAttempted","OffensiveRebounds","Fouls","TwosMade","Assists",
    "FreeThrowsAttempted","FreeThrowsMade","Blocks","Steals","PlusMinus","TwosAttempted",
    "Turnovers","DefensiveRebounds","ThreesMade"];
  const rows = [
    [14,0,0,5,9,1,1,0,0,-15,8,0,0,7],
    [2,1,2,6,4,2,2,1,0,-15,7,0,3,1],
    [4,7,3,4,3,2,2,0,0,-15,8,4,5,3],
    [11,2,4,1,11,0,0,0,0,-15,2,1,1,10],
    [9,0,1,4,2,0,0,1,0,-15,6,0,1,4],
    [11,2,0,3,5,0,0,0,0,19,3,0,1,8],
    [1,0,2,0,17,0,0,0,0,18,4,5,10,0],
    [20,0,1,7,5,0,0,0,0,18,8,1,2,14],
    [5,3,1,9,10,10,10,0,0,19,12,0,2,3],
    [0,0,0,2,0,0,0,0,0,-7,2,0,0,0],
    [2,2,2,0,2,0,0,0,1,13,1,0,2,2],
    [0,0,0,1,0,0,0,0,0,-5,1,0,0,0],
  ];
  const game={home:"h",away:"a",roster:rows.map((_,i)=>({username:"Player"+i,
    roblox:String(i+1),player:"public"+i,side:i<5?"home":"away",suspensions:i===0?["held"]:[]}))};
  const entries=rows.map((row,i)=>["player"+i,Object.fromEntries(columns.map((k,j)=>[k,row[j]]))]);
  const native={Home:Object.fromEntries(entries.slice(0,5)),Away:Object.fromEntries(entries.slice(5))};
  const raw=JSON.stringify(native);
  const timing={quarterSeconds:360,segments:[4]};
  const result=combineExports([raw],game,timing);
  assert.deepEqual([result.home,result.away,result.lines.length],[120,135,12]);
  assert.deepEqual(result.violations,["home"]);
  assert.equal(result.lines[0].username,"Player0");
  assert.throws(()=>combineExports([raw],game));
  assert.throws(()=>combineExports([raw],game,{...timing,segments:[5]}));
  assert.throws(()=>combineExports([raw.replace("player0","missing")],game,timing));
  assert.throws(()=>combineExports([raw.replace("player0","player7")],game,timing));
  assert.throws(()=>combineExports([raw.replace("player0","PLAYER1")],game,timing));
  assert.throws(()=>combineExports([raw.replace("player0","player1")],game,timing),/Duplicate/);
  assert.throws(()=>combineExports([raw,raw],game,{...timing,segments:[1,3]}),/Repeated/);
  native.Home.player1.TwosMade--;
  const second=JSON.stringify(native);
  const split=combineExports([raw,second],game,{...timing,segments:[1,3]});
  assert.deepEqual([split.home,split.away,split.quarters],[238,270,4]);
});

test("native interrupted games resume at a partial-quarter clock boundary", () => {
  const game = {home:"h",away:"a",roster:[
    {player:"p",username:"P",roblox:"1",side:"home",suspensions:[]},
    {player:"q",username:"Q",roblox:"2",side:"away",suspensions:[]},
  ]};
  const stats=(score,plus,assists)=>({...Object.fromEntries(fields.map(k=>[k,0])),
    FreeThrowsAttempted:score,FreeThrowsMade:score,PlusMinus:plus,Assists:assists});
  const file=(h,a,plus,assists)=>JSON.stringify({Home:{P:stats(h,plus,assists)},Away:{Q:stats(a,-plus,0)}});
  const files=[file(40,35,5,6),file(18,21,-3,4),file(12,9,3,2)];
  const at=(quarter,remainingSeconds)=>({quarter,remainingSeconds});
  const combine=(raw,endings,quarterSeconds=360)=>combineExports(raw,game,{quarterSeconds,endings});
  // First interruption: Q3 with 2:30 remaining; second: Q4, 1:00 remaining.
  const early=combine([files[0]],[at(3,150)]);
  assert.equal(early.quarters,2);
  assert.equal(early.elapsedSeconds,930);
  assert.equal(early.complete,false);
  const complete=combine(files,[at(3,150),at(4,60),at(4,0)]);
  assert.deepEqual([complete.home,complete.away,complete.quarters,complete.elapsedSeconds],[70,65,4,1440]);
  assert.equal(complete.lines[0].PlusMinus,5);
  assert.equal(complete.lines[0].Assists,12);
  assert.equal(complete.complete,true);
  assert.deepEqual(complete.segmentEndings,[at(3,150),at(4,60),at(4,0)]);
  // Q4 is not "complete" until the clock expires (or mercy rules apply).
  assert.equal(combine(files.slice(0,2),[at(3,150),at(4,30)]).complete,false);
  assert.equal(combine([file(50,20,30,1)],[at(3,30)]).complete,true);
  assert.equal(combine([file(20,20,0,1)],[at(4,0)]).complete,false);
  assert.throws(()=>combine(files.slice(0,2),[at(3,150),at(3,180)]),/advance/);
  assert.throws(()=>combine(files.slice(0,2),[at(2,0),at(3,360)]),/advance/);
  assert.throws(()=>combine(files.slice(0,2),[at(4,0),at(4,0)]),/advance/);
  assert.throws(()=>combine([files[0]],[at(1,360)]),/advance/);
  assert.throws(()=>combine([files[0]],[at(3,361)]));
  assert.throws(()=>combine([files[0]],[at(5,0)]));
  assert.throws(()=>combine([files[0]],[at(3,-1)]));
  assert.throws(()=>combine([files[0]],[at(3,1.5)]));
  assert.throws(()=>combine(files, [at(4,0)]));
  assert.throws(()=>combine([files[0],files[0]],[at(3,150),at(4,0)]),/Repeated/);
  // Same numerical stats after JSON keys are reordered must still be rejected.
  const original=JSON.parse(files[0]);
  const reverse=stats=>Object.fromEntries(Object.entries(stats).reverse());
  const reordered=JSON.stringify({Away:{Q:reverse(original.Away.Q)},Home:{P:reverse(original.Home.P)}});
  assert.throws(()=>combine([files[0],reordered],[at(3,150),at(4,0)]),/Repeated/);
  // A single changed number is enough for a distinct sheet, but it is reviewable.
  original.Home.P.Assists++;
  const changed=combine([files[0],JSON.stringify(original)],[at(3,150),at(4,0)]);
  assert.deepEqual(changed.segmentReports[1].comparison,{same:1,changed:1,added:0,absent:0});
  assert.equal(changed.segmentReports[0].lines[0].Assists,6);
  assert.equal(changed.lines[0].Assists,13);
  assert.deepEqual(complete.segmentReports[1].comparison,{same:0,changed:2,added:0,absent:0});
  assert.deepEqual(complete.segmentReports.map(s=>[s.home,s.away]),[[40,35],[18,21],[12,9]]);
  assert.throws(()=>combine([files[0],files[1].replace('"P":','"WrongPlayer":')],[at(3,150),at(4,0)]),/Unknown/);

  // Full-game uploads are still accepted using the same clock format.
  const full=combine([files[0]],[at(4,0)]);
  assert.equal(full.complete,true);
  assert.deepEqual(full.hashes,combineExports([files[0]],game,{quarterSeconds:360,segments:[4]}).hashes);
});
