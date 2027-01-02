import assert from "node:assert/strict";
import * as crypto from "node:crypto";
import { readFileSync } from "node:fs";
import { compileFunction } from "node:vm";
import test from "node:test";
import ts from "typescript";

// Run the actual Route Handlers without booting the site or loading any credentials.
// Each fixture keeps the same session and changes only its current authorization.
const origin = "https://test.invalid";
const id = "11111111-1111-4111-8111-111111111111";
const actor = "1000000000000001";
const school = "Test School";
const leader = { isStaff: true, isLeadership: true, roleIds: ["1581106143118233671"] };
const coach = {
  isCoach: true, isHeadCoach: true, school, schoolRoleId: "1000000000000002",
  roleIds: ["1581106157987303557", "1000000000000002"],
};
const control = { action: "control", operation: "registration", enabled: true };

function fixture({ errors = {}, useRealSync = false, saveError = null, readBack = true, competition, directSigning = false } = {}) {
  const schools = Array.from({ length: 32 }, (_, i) => ({
    id: String(i), name: "School " + i, is_active: true, discord_role_id: null,
  }));
  const { privateKey, publicKey } = crypto.generateKeyPairSync("ed25519");
  const env = {
    DISCORD_BOT_TOKEN: "fixture",
    DISCORD_APPLICATION_ID: "1000000000000003",
    DISCORD_GUILD_ID: "1565815822738526390",
    DISCORD_PUBLIC_KEY: publicKey.export({ format: "der", type: "spki" }).subarray(-32).toString("hex"),
  };
  const calls = [];
  const tasks = [];
  const replies = [];
  let roles = {};
  const access = async () => ({
    signedIn: true, authId: id, discordId: actor, isStaff: false, isLeadership: false,
    isCoach: false, isHeadCoach: false, school: null, schoolRoleId: null, coachIssue: null,
    roleIds: [], ...roles,
  });
  const admin = {
    from(table) {
      calls.push(table);
      const rows = {
        ...competition?.tables,
        schools, player_applications: [{discord_user_id:actor}],
        player_identities: [{discord_user_id:actor,linked_at:"2026-12-09T06:00:00Z",verified_at:"2026-12-13T06:00:00Z"}],
      };
      const query = { data: rows[table] ?? [], error: errors[table] ?? null };
      for (const method of ["range", "not", "contains", "select", "eq", "in", "or", "order", "limit", "insert", "update", "maybeSingle","single"]) {
        query[method] = () => {
          if(directSigning && table==="player_identities" && method==="maybeSingle") query.data={auth_user_id:id,discord_user_id:"1000000000000099",roblox_username:"player",verified_at:"2026-12-13T06:00:00Z",discord_role_synced_at:"2026-12-13T06:00:00Z"};
          if(directSigning && table==="signing_offers" && method==="maybeSingle") query.data={id};
          return query;
        };
      }
      return query;
    },
    async rpc(name,args) {
      calls.push(name);
      if (name === "support_ticket_command") {
        assert.equal(args.p_actor,id); assert.equal(args.p_access.discordId,actor);
        return {data:args.p_action==="list"?[]:{id},error:null};
      }
      if (name === "result_command" && competition) {
        competition.actions.push(args);
        return { data: args.p_action === "context" ? competition.context : { state: "pending" } };
      }
      if (name === "game_roster" && competition) return {data:competition.roster,error:competition.rosterError};
      if (name === "can_reset_competition_schedule" && competition) return {data:competition.canReset===true,error:null};
      if (name === "reset_competition_schedule" && competition) {
        competition.resetArgs=args;
        return competition.resetError ? {error:competition.resetError} : {data:224,error:null};
      }
      if (name === "week_time_actionable" && competition) return {data:competition.actionable!==false,error:null};
      if (name === "current_rankings" && competition) return {data:competition.release,error:null};
      if (name === "save_school_roles") {
        assert.equal(args.p_actor,actor);
        assert.equal(Object.keys(args.p_roles).length,32);
        if (saveError) return { error: saveError };
        if (readBack) for (const row of schools) row.discord_role_id = args.p_roles[row.id];
      }
      return { data: {}, error: null };
    },
  };
  const mocks = {
    "server-only": {},
    "@/lib/support-notifications": {dispatchSupportNotifications:async()=>0},
    "@/lib/game-notifications": {dispatchGameNotifications:async()=>0,acceptTipoff:async()=> "Tipoff confirmation recorded."},
    "node:crypto": crypto,
    "next/server": { NextResponse: Response, after: task => tasks.push(task) },
    "@/lib/portal-access": { getPortalAccess: access, getDiscordAccess: access, rpcAccess: a => a, getCoachDirectory: async () => ({ coaches: [], issues: [] }) },
    "@/lib/supabase/admin": { createAdminClient: () => admin },
    "@/lib/roster/roles": { syncSchools: async () => { calls.push("syncSchools"); return "OK"; } },
    "@/lib/roster/service": {
      RosterError: class extends Error {},
      uuid: /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i,
      rosterMessage: reason => reason,
      async getCoachRoster() {
        calls.push("getCoachRoster");
        return { players: [], applications: [], issues: [], canManage: true };
      },
      async coachAction() { calls.push("coachAction"); return "OK"; },
      async directCoachOffer(a,player) { assert.equal(a.school,school);assert.equal(player,id);calls.push("directCoachOffer");return id; },
    },
  };
  if (useRealSync) delete mocks["@/lib/roster/roles"];
  const botId = "1000000000000008";
  const botRole = "1000000000000009";
  async function fetch(url,opts) {
    if (!useRealSync) { if(opts?.method==="PATCH") replies.push(JSON.parse(opts.body)); return new Response(null,{status:204}); }
    assert.equal(opts.method,"GET");
    if (url.endsWith("/channels")) return Response.json([]);
    if (url.endsWith("/users/@me")) return Response.json({ id:botId, bot:true });
    if (url.endsWith("/members/"+botId)) return Response.json({ user:{id:botId}, roles:[botRole] });
    const role = (id,name,position=1,permissions="0") => ({id,name,permissions,position,managed:false});
    return Response.json({ id:env.DISCORD_GUILD_ID, owner_id:actor, roles:[
      role(env.DISCORD_GUILD_ID,"everyone",0), role(botRole,"bot",100,"268435456"),
      role(coach.roleIds[0],"Head Coach"),
      ...schools.map((row,i)=>role(String(3000000000000000+i),row.name)),
    ]});
  }
  const modules = new Map();
  function load(path) {
    if (path === "../discord-policy" || path === "./discord-policy") path = "@/lib/discord-policy";
    if (path === "../portal-access") path = "@/lib/portal-access";
    if (Object.hasOwn(mocks, path)) return mocks[path];
    if (path === "./box-score") path = "@/lib/results/box-score";
    assert.match(path, /^@\/(app|lib)\//);
    if (!modules.has(path)) {
      const source = readFileSync(path.slice(2) + ".ts", "utf8");
      const { outputText } = ts.transpileModule(source, {
        compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
      });
      const exports = {};
      modules.set(path, exports);
      const run = compileFunction(outputText, ["exports", "require", "process", "fetch"]);
      run(exports, load, { env }, fetch);
    }
    return modules.get(path);
  }
  async function request(route, body, headers = {}) {
    const method = body ? "POST" : "GET";
    const handler = load("@/app/api/" + route + "/route")[method];
    const response = await handler(new Request(origin + "/api/" + route, {
      method, body: JSON.stringify(body), headers: { origin, "content-type": "application/json", ...headers },
    }));
    for (const task of tasks.splice(0)) await task();
    return response;
  }
  function discord(type, name, signed = true, target = "", overrides = {}) {
    const body = {
      id: "1000000000000004", type, token: "test", guild_id: env.DISCORD_GUILD_ID,
      application_id: env.DISCORD_APPLICATION_ID, member: { user: { id: actor } },
      data: { name, options: [{ name: "school", value: target, focused: true },
        { name: "player", value: "1000000000000099" }] }, ...overrides,
    };
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = crypto.sign(null, Buffer.from(timestamp + JSON.stringify(body)), privateKey);
    return request("discord/interactions", body, signed ? {
      "x-signature-timestamp": timestamp, "x-signature-ed25519": signature.toString("hex"),
    } : {});
  }
  return { load, request, discord, calls, schools, replies, grant(next) { roles = next; calls.length = 0; } };
}

test("staff endpoints reauthorize a signed-in account and reserve registration changes for leadership", async () => {
  const { grant, request, calls } = fixture();
  grant(leader);
  const dashboard = await request("staff/management");
  assert.equal(dashboard.status, 200);
  assert.match(dashboard.headers.get("cache-control"), /no-store/);
  assert.equal((await request("staff/management", control)).status, 200);
  assert.ok(calls.includes("set_league_control"));
  grant({ isStaff: true });
  assert.equal((await request("staff/management", { ...control, isLeadership: true })).status, 403);
  assert.deepEqual(calls, []);
  grant({});
  assert.equal((await request("staff/management")).status, 403);
  assert.equal((await request("staff/management", control)).status, 403);
  assert.deepEqual(calls, []);
});

test("coach reads and offers stop on removal, reassignment invalidates stale school requests", async () => {
  const { grant, request, calls } = fixture();
  const offer = { school, action: "offer", id };
  grant(coach);
  assert.equal((await request("coach/roster")).status, 200);
  assert.equal((await request("coach/roster", offer)).status, 200);
  assert.deepEqual(calls, ["getCoachRoster", "coachAction"]);
  grant({ ...coach, school: "Other School" });
  assert.ok([400, 403, 409].includes((await request("coach/roster", offer)).status));
  assert.deepEqual(calls, []);
  for (const access of [{}, leader, { isAthleticDirector: true, roleIds: ["1565815822797242555"] }]) {
    grant(access);
    assert.equal((await request("coach/roster")).status, 403);
    assert.equal((await request("coach/roster", offer)).status, 403);
    assert.deepEqual(calls, []);
  }
});

test("assigned games and previews stay school scoped and submissions recalculate scores", async () => {
  const { fields } = await import("../lib/results/box-score.ts");
  const context = { side: "home", version: 1, state: "playing", home: "a", away: "b",
    roster: ["home","away"].map((side,i) => ({ side, username: "Player"+i, roblox: String(i),
      player: "private"+i, suspensions: i ? ["held"] : [] })) };
  const competition = { context, actions: [], tables: { competition_seasons: { season: 1, closed_week: 0 },
    competition_games: [{ id,home:"0",away:"1" },{ id:"other",home:"2",away:"3" }] } };
  const f = fixture({ competition });
  Object.assign(f.schools[0], { name: school, discord_role_id: coach.schoolRoleId });
  const send = body => f.request("results",body);
  f.grant(leader);
  assert.equal((await send({action:"assigned"})).status,403);
  f.grant(coach);
  const list = await (await send({action:"assigned",school:"School 2"})).json();
  assert.deepEqual(list.games.map(g=>g.id),[id]);
  const team = (School,i,Score) => ({School,Score,Players:[{RobloxUserId:String(i),
    ...Object.fromEntries(fields.map(k=>[k,0])),FreeThrowsAttempted:Score,FreeThrowsMade:Score}]});
  const file = JSON.stringify({FirstQuarter:1,QuartersPlayed:4,QuarterSeconds:360,Home:team("a",0,32),Away:team("b",1,20)});
  const body = {game:id,action:"preview",version:1,exports:[file],home:999};
  const preview = await (await send(body)).json();
  assert.equal(preview.home,32);
  assert.deepEqual(preview.violations,["away"]);
  assert.equal(preview.lines[0].points,32);
  assert.doesNotMatch(JSON.stringify(preview),/private|roblox|held|hashes/);
  assert.equal((await send({...body,version:0})).status,409);
  assert.equal((await send({...body,exports:["{}"]})).status,422);
  context.side=null;
  f.grant({...coach,...leader});
  assert.equal((await send({...body,action:"submit"})).status,403);
  assert.ok(competition.actions.every(a=>a.p_action==="context"));
  context.side="home";
  assert.equal((await send({...body,action:"submit"})).status,200);
  const write=competition.actions.at(-1);
  assert.equal(write.p_action,"submit");
  assert.equal(write.p_data.home,32);
  assert.deepEqual(write.p_originals,[file]);
  const stats=side=>Object.fromEntries(fields.map(k=>[k,JSON.parse(file)[side].Players[0][k]]));
  const raw=JSON.stringify({Home:{Player0:stats("Home")},Away:{Player1:stats("Away")}});
  const native={...body,exports:[raw],timing:{quarterSeconds:360,segments:[4]}};
  assert.deepEqual(await (await send(native)).json(),preview);
  assert.equal((await send({...native,action:"submit"})).status,200);
  assert.deepEqual(competition.actions.at(-1).p_originals,[raw]);
  assert.deepEqual(competition.actions.at(-1).p_data.hashes,write.p_data.hashes);
  const restarted=JSON.parse(raw);
  restarted.Home.Player0.FreeThrowsAttempted=5;
  restarted.Home.Player0.FreeThrowsMade=4;
  restarted.Away.Player1.FreeThrowsAttempted=9;
  restarted.Away.Player1.FreeThrowsMade=9;
  const files=[raw,JSON.stringify(restarted)];
  const endings=[{quarter:3,remainingSeconds:150},{quarter:4,remainingSeconds:0}];
  const clock={...body,exports:files,timing:{quarterSeconds:360,endings}};
  const clockPreview=await (await send(clock)).json();
  assert.deepEqual([clockPreview.home,clockPreview.away,clockPreview.quarters,clockPreview.elapsedSeconds],[36,29,4,1440]);
  assert.deepEqual(clockPreview.segmentEndings,endings);
  assert.doesNotMatch(JSON.stringify(clockPreview),/private|roblox|held|hashes/);
  assert.equal((await send({...clock,action:"submit"})).status,200);
  assert.deepEqual(competition.actions.at(-1).p_originals,files);
  assert.deepEqual(competition.actions.at(-1).p_data.segmentEndings,endings);
  assert.equal(competition.actions.at(-1).p_data.home,36);
  const candidate=competition.actions.at(-1).p_data;
  assert.equal((await send({...clock,timing:{quarterSeconds:360,endings:[{quarter:3,remainingSeconds:150},{quarter:3,remainingSeconds:180}]}})).status,422);
  assert.equal((await send({action:"segments",game:id,version:1})).status,403);
  context.candidate=candidate;
  f.grant(leader);
  assert.equal((await send({action:"segments",game:id,version:1})).status,403);
  context.canReview=true;
  const sheets=await (await send({action:"segments",game:id,version:1})).json();
  assert.deepEqual(sheets.items.map(s=>[s.home,s.away]),[[32,20],[4,9]]);
  assert.deepEqual(sheets.items[1].comparison,{same:0,changed:2,added:0,absent:0});
  assert.doesNotMatch(JSON.stringify(sheets),/private|roblox|held|hashes/);
  assert.equal((await send({action:"segments",game:id,version:0})).status,409);
});

test("only independent staff review reports, with no access to original uploads or private identity fields",async()=>{
  const competition={actions:[],context:{canRule:false},tables:{
    competition_seasons:{season:1,closed_week:0},
    competition_games:[{id,home:"0",away:"1",state:"pending",candidate:{home:4,away:0,lines:[],hashes:["sensitive"]}}],
    game_events:[],
  }};
  const f=fixture({competition});
  const send=action=>f.request("results",{action,game:id,version:1,reason:"Review",mercy:false});
  f.grant(coach);
  for(const action of ["review","history","reject","correct","verify","previewCorrection"]) {
    assert.equal((await send(action)).status,403);
  }
  f.grant(leader);
  const queue=await (await send("review")).json();
  assert.equal(queue.games[0].report.home,4);
  assert.doesNotMatch(JSON.stringify(queue),/sensitive|discord_role_id/);
  for(const action of ["history","reject","correct","verify"]) assert.equal((await send(action)).status,403);
  competition.context.canRule=true;
  assert.equal((await send("history")).status,200);
  for(const action of ["reject","verify"]) {
    assert.equal((await send(action)).status,200);
    assert.equal(competition.actions.at(-1).p_action,action);
  }
});

test("pregame readiness uses current roster counts and never exposes private identifiers",async()=>{
  const competition={actions:[],context:{side:"home",canRule:false,state:"scheduled",home:"s0",away:"s1"},roster:[
    ...Array.from({length:5},(_,i)=>({side:"home",suspensions:[],username:"private"+i,roblox:"secret"})),
    {side:"away",suspensions:["private-id"],username:"private"},
    {side:"away",suspensions:[],username:"private"},
  ]};
  const f=fixture({competition});
  f.schools.forEach((s,i)=>s.slug="s"+i);
  const check=()=>f.request("results",{action:"pregame",game:id});
  f.grant(coach);
  const response=await check();
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{home:{signedVerified:5,eligible:5},away:{signedVerified:2,eligible:1}});
  assert.ok(f.calls.includes("game_roster"));
  assert.ok(competition.actions.every(a=>a.p_action==="context"));
  competition.context.side=null;
  f.grant(coach);
  assert.equal((await check()).status,403);
  assert.ok(!f.calls.includes("game_roster"));
  f.grant(leader);
  assert.equal((await check()).status,403);
  competition.context.canRule=true;
  assert.equal((await check()).status,200);
  competition.context.state="playing";
  assert.equal((await check()).status,409);
});

test("staff weekly progress includes unreported games and protects manual closure",async()=>{
  const result={home:30,away:0,kind:"forfeit",lines:[]};
  const games=Array.from({length:16},(_,i)=>({id:"game"+i,week:1,home:String(i*2),away:String(i*2+1),state:"forfeited",result}));
  games[0].state="assigned"; games[0].result=null;
  const f=fixture({competition:{tables:{competition_seasons:{season:1,closed_week:0},competition_games:games}}});
  f.grant(leader);
  const review=async()=> (await f.request("results",{action:"review"})).json();
  let schedule=await review();
  assert.deepEqual(schedule.progress,{closedWeek:0,week:1,assigned:16,official:15,unresolved:1,canClose:false,deadline:null,bracketHeld:false});
  assert.equal(schedule.games[0].canForfeit,true);
  assert.equal(schedule.games[1].canForfeit,false);
  games[0].state="disputed"; games[0].candidate={home:5,away:2,lines:[],violations:["home"]};
  assert.equal((await review()).games[0].canForfeit,false);
  games[0].state="forfeited"; games[0].result=result;
  assert.equal((await review()).progress.canClose,true);
  games.pop();
  assert.equal((await review()).progress.canClose,false);
  f.grant({isStaff:true,roleIds:["1581106144179523594"]});
  schedule=await review();
  assert.equal(schedule.nextWeek,undefined);
  assert.equal(schedule.progress.assigned,15);
});

test("late week deadline is surfaced as stale and independent leadership alone may reschedule",async()=>{
  const competition={actionable:false,actions:[],context:{state:"scheduled",version:2,canResolve:true},tables:{competition_seasons:{season:1,closed_week:1},
    competition_games:[{id,week:2,stage:"regular",home:"0",away:"1",state:"scheduled",version:2,tipoff:"2026-12-20T00:00:00Z",result:null}],
    competition_deadlines:[{week:2,deadline:"2026-12-21T05:00:00Z"}]}};
  const f=fixture({competition});
  f.grant(leader);
  const schedule=await (await f.request("results",{action:"review"})).json();
  assert.equal(schedule.progress.deadlineStale,true);
  assert.equal(schedule.games[0].canReschedule,true);
  assert.equal(schedule.games[0].canStart,false);
  const body={action:"reschedule",game:id,version:2,reason:"Documented delay"};
  assert.equal((await f.request("results",body)).status,200);
  f.grant({isStaff:true,roleIds:["1581106144179523594"]});
  assert.equal((await f.request("results",body)).status,403);
  f.grant(leader);competition.context.canResolve=false;
  assert.equal((await f.request("results",body)).status,403);
});

test("season reset is leadership-only, uses current generation token and returns the same paused season",async()=>{
  const competition={canReset:true,tables:{competition_seasons:{season:2,closed_week:0},
    competition_games:[{id,week:1,stage:"regular",home:"0",away:"1",state:"assigned",version:0,tipoff:null,result:null}],
    competition_deadlines:[]}};
  const f=fixture({competition});
  const reset={action:"resetSchedule",season:2,game:id,reason:"Premature start"};
  f.grant({isStaff:true,roleIds:["1581106144179523594"]});
  assert.equal((await f.request("competition",reset)).status,403);
  f.grant(leader);
  const schedule=await (await f.request("results",{action:"review"})).json();
  assert.equal(schedule.resetGame,id);
  assert.equal((await f.request("competition",{...reset,game:"bad"})).status,400);
  const response=await f.request("competition",reset);
  assert.equal(response.status,200);
  assert.equal((await response.json()).gamesRemoved,224);
  assert.equal(competition.resetArgs.p_season,2);
  assert.equal(competition.resetArgs.p_expected_game,id);
  competition.resetError={code:"P0001",message:"schedule_reset_conflict"};
  assert.equal((await f.request("competition",reset)).status,409);
  competition.tables.competition_games=[];
  const paused=await (await f.request("results",{action:"review"})).json();
  assert.equal(paused.schedulePaused,true);
  assert.equal(paused.initialize,2);
  assert.equal(paused.season,2);
  assert.deepEqual(paused.games,[]);
});

test("unprivileged sessions cannot forge result or season authorization in the body", async () => {
  const { request, grant, calls } = fixture();
  const season = { action: "initialize", season: 1, firstSunday:"2027-01-10", ...leader };
  grant(leader);
  assert.equal((await request("competition", season)).status, 200);
  assert.ok(calls.includes("start_competition_on"));
  grant({});
  assert.equal((await request("competition", season)).status, 403);
  assert.equal((await request("results", { action: "context", game: id, ...coach })).status, 403);
  assert.equal((await request("results", { action: "verify", game: id, version: 0, ...leader })).status, 403);
  assert.deepEqual(calls, []);
});

test("Discord signature and current permissions guard school sync and signing autocomplete", async () => {
  const { grant, discord, calls } = fixture();
  assert.equal((await discord(2, "syncschools", false)).status, 401);
  assert.deepEqual(calls, []);
  grant(coach);
  const allowed = await (await discord(4, "sign")).json();
  assert.deepEqual(allowed.data.choices.map(choice => choice.value), [school]);
  grant({});
  const denied = await (await discord(4, "sign")).json();
  assert.deepEqual(denied.data.choices, []);
  await discord(2, "syncschools");
  assert.ok(!calls.includes("syncSchools"));
  grant(leader);
  await discord(2, "syncschools");
  assert.ok(calls.includes("syncSchools"));
});

test("signed legacy /sign checks current school and offers without an application", async () => {
  const { grant, discord, calls } = fixture({directSigning:true});
  grant(coach);
  await discord(2,"sign",true,school,{ guild_id:"1000000000000088" });
  await discord(2,"sign",true,school,{ application_id:"1000000000000088" });
  await discord(2,"sign",true,school,{ member:undefined, user:{ id:actor } });
  assert.deepEqual(calls,[]);
  await discord(2,"sign",true,school);
  assert.deepEqual(calls,["recruitment_interactions","player_identities","directCoachOffer"]);
  for (const access of [leader,{ ...coach,school:"Reassigned" },{}, { isAthleticDirector:true }]) {
    grant(access);
    await discord(2,"sign",true,school,{ member:{ user:{id:actor},roles:coach.roleIds } });
    assert.deepEqual(calls,["recruitment_interactions"]);
  }
});

test("manual coach appointments and assistant applications are unavailable", async () => {
  const { grant, request, calls } = fixture();
  grant(leader);
  for (const action of ["assign_coach","remove_coach"]) {
    assert.equal((await request("staff/management", { action, school, discord_user_id:actor })).status,400);
  }
  const res = await request("recruitment",{ action:"apply", school, head:false });
  assert.ok([400,409].includes(res.status));
  assert.deepEqual(calls,[]);
});

test("a missing coaching table or broken signing join cannot erase the staff school directory", async () => {
  const errors = { coach_applications:{code:"PGRST205"}, team_signings:{code:"PGRST200"} };
  const f = fixture({errors});
  f.grant(leader);
  const response = await f.request("staff/management");
  assert.equal(response.status,200);
  const data = await response.json();
  assert.equal(data.schools.length,32);
  assert.equal(data.identities[0].discordCreated,"2015-01-03");
  assert.equal(data.identities[0].linked,"2026-12-09");
  assert.equal(data.identities[0].verified,"2026-12-13");
  assert.deepEqual(data.unavailable.sort(),["candidates","signings"]);
  assert.match(data.warnings[0],/recruitment migration/);
  errors.schools={code:"42501",message:"private diagnostics"};
  const failure=await f.request("staff/management");
  assert.equal(failure.status,503);
  assert.doesNotMatch(await failure.text(),/private diagnostics/);
  delete errors.schools;
  f.schools.length=0;
  assert.equal((await f.request("staff/management")).status,503);
});

test("match reports missing RPC, checks all 32 persisted IDs, and refuses stale or partial matches",async()=>{
  const action={action:"syncschools"};
  const missing=fixture({useRealSync:true,saveError:{code:"PGRST202",message:"sensitive details"}});
  missing.grant(leader);
  const response=await missing.request("staff/management",action);
  assert.equal(response.status,503);
  const {error}=await response.json();
  assert.match(error,/32 roles matched.*migrations/);
  assert.doesNotMatch(error,/sensitive|bot permissions/);
  const stale=fixture({useRealSync:true,readBack:false});
  stale.grant(leader);
  assert.equal((await stale.request("staff/management",action)).status,503);
  const f=fixture({useRealSync:true});
  f.grant(leader);
  for(let i=0;i<2;i++){
    const saved=await f.request("staff/management",action);
    assert.equal(saved.status,200);
    assert.match((await saved.json()).message,/32.*verified/);
  }
  f.grant(leader);
  f.schools[0].discord_role_id="5555555555555555";
  assert.equal((await f.request("staff/management",action)).status,409);
  assert.ok(!f.calls.includes("save_school_roles"));
  f.schools.pop();
  assert.equal((await f.request("staff/management",action)).status,409);
  assert.ok(!f.calls.includes("save_school_roles"));
});

test("public games hide submissions, aggregate approved lines and replace corrected totals", async () => {
  const {fields} = await import("../lib/results/box-score.ts");
  const line = { ...Object.fromEntries(fields.map(k=>[k,0])), player:id, username:"TestGuard", side:"home",
    roblox:"secret", ThreesMade:1, ThreesAttempted:2, PlusMinus:-1 };
  const season = { season:1 };
  const row = { ...season, id, week:1, stage:"regular", home:"0", away:"1", state:"proposed",
    tipoff:"2026-01-01T00:00:00Z", completed_at:"2026-01-02T01:00:00Z", candidate:"secret", roster:"secret",
    result:{ home:3, away:2, lines:[line], kind:"played" } };
  const membership=Array.from({length:32},(_,i)=>({season:1,school:String(i),competition_region:"South",competition_division:i?"II":"I"}));
  const f=fixture({competition:{tables:{competition_games:[row], competition_seasons:season,season_teams:membership}}});
  f.schools.forEach((s,i)=>Object.assign(s,{slug:"s"+i,region:"South",division:i?"II":"I"}));
  const get = async (suffix="") => {
    const response = await f.load("@/app/api/games/route").GET(new Request(origin+"/api/games"+suffix));
    assert.equal(response.status,200);
    const json=await response.json();
    assert.doesNotMatch(JSON.stringify(json),/secret|discord|roblox|roster|candidate/i);
    return json.items[0];
  };
  const stats = () => get("?view=stats");
  assert.equal((await get()).tipoff,null);
  for (const state of ["playing","pending","disputed","rejected"]) {
    row.state=state;
    assert.equal((await get()).score,null);
    assert.deepEqual(await stats(),{players:[],teams:[]});
  }
  row.state="verified";
  assert.equal((await get()).score.lines,undefined);
  assert.equal((await get("?game="+id)).score.lines[0].points,3);
  assert.equal((await stats()).players[0].totals.PlusMinus,-1);
  const {leaders}=f.load("@/app/statistics/leaders");
  const data=await stats();
  assert.equal(data.teams[0].wins,1);
  assert.equal(leaders(data,true,"FG%")[0].value,50);
  assert.equal(leaders(data,true,"3P%")[0].value,50);
  for (const category of ["Points per game","Rebounds per game","Assists per game","FG%","3P%","FT%"]) {
    assert.equal(leaders(data,true,category)[0].games,1);
  }
  assert.equal(leaders(data,true,"FG%")[0].attempts,2);
  assert.equal(leaders(data,true,"Rebounds per game")[0].value,0);
  assert.equal(leaders(data,true,"Assists per game")[0].value,0);
  assert.equal(leaders(data,true,"Points per game")[0].value,3);
  assert.equal(leaders(data,true,"Box-score appearances")[0].value,1);
  assert.deepEqual(leaders(data,true,"Assist / turnover ratio"),[]);
  assert.deepEqual(leaders(data,true,"FT%")[0],{id,name:"TestGuard",value:null,attempts:0,games:1,position:null,unit:"%"});
  assert.equal(leaders(data,false,"Win Percentage")[0].value,100);
  assert.equal(leaders(data,false,"Point Differential")[1].value,-1);
  data.players.push({...data.players[0],slug:"another"});
  assert.deepEqual(leaders(data,true,"Points").map(row=>row.position),[1,1]);
  assert.equal((await get("?view=stats&division=Division+II")).players.length,0);
  assert.deepEqual(await get("?view=stats&stage=national"),{players:[],teams:[]});
  row.stage="regional";
  const zero={...Object.fromEntries(fields.map(k=>[k,0])),side:"home",player:"zero",username:"Zero"};
  row.result.lines.push(zero,{...zero,player:"miss",username:"Miss",FreeThrowsAttempted:1});
  const playoff=await get("?view=stats&stage=regional");
  assert.equal(playoff.players.length,2);
  assert.equal(leaders(playoff,true,"Points per game")[0].value,3);
  assert.deepEqual(leaders(playoff,true,"FT%").map(r=>[r.value,r.attempts,r.position]),[[0,1,1],[null,0,null]]);
  row.result.participants=[zero.player];
  assert.equal((await stats()).players.length,3);
  assert.equal(leaders(await stats(),true,"Points per game").find(r=>r.id==="zero").value,0);
  row.result.lines=[line];
  row.stage="regular";
  f.schools[0].region="West"; f.schools[0].division="II";
  assert.equal((await get()).home.region,"South");
  assert.equal((await get()).home.division,"Division I");
  row.state="corrected";
  line.ThreesMade=2;
  row.result.home=6;
  assert.equal((await stats()).players[0].totals.points,6);
  const model=f.load("@/lib/results/public");
  const {items}=await model.games({player:id});
  const career=model.career([...items,{...items[0],season:2}],id);
  assert.equal(career.log.length,2);
  assert.equal(career.totals.points,12);
  assert.equal(model.career(items,"missing"),null);
  row.state="forfeited";
  row.result.kind="ffl";
  assert.deepEqual((await stats()).players,[]);
  assert.equal((await stats()).teams[1].losses,1);
  row.state="disputed";
  assert.deepEqual((await stats()).teams,[]);
});

test("published ranking filters use season membership even after a school changes divisions",async()=>{
  const entries=Array.from({length:32},(_,i)=>({id:String(i),position:i+1,rating:1500,wins:0,losses:0,
    school:{name:`School ${i}`,slug:"s"+i}}));
  const membership=entries.map((r,i)=>({school:r.id,competition_region:"South",competition_division:i<16?"I":"II"}));
  const f=fixture({competition:{release:{season:1,week:0,publishedAt:"2026-12-01T00:00:00Z",standings:entries},
    tables:{season_teams:membership}}});
  f.schools[0].division="II";f.schools[0].region="West";
  const get=()=>f.load("@/app/api/rankings/route").GET(new Request(origin+"/api/rankings?scope=national"));
  const response=await get();
  assert.equal(response.status,200);
  const {items}=await response.json();
  assert.equal(items[0].division,"Division I");
  assert.equal(items[0].region,"South");
  assert.equal(items[31].position,32);
  membership.pop();
  assert.equal((await get()).status,503);
});

test("season generation and manual closure are restricted to leadership",async()=>{
  const f=fixture({competition:{tables:{competition_seasons:null,competition_games:[]}}});
  const body={action:"initialize",season:1,firstSunday:"2027-01-10"};
  f.grant({isStaff:true});
  assert.equal((await f.request("competition",body)).status,403);
  assert.equal((await f.request("competition",{...body,action:"close",week:1})).status,403);
  assert.ok(!f.calls.includes("start_competition_on"));
  f.grant(leader);
  assert.equal((await f.request("competition",{...body,firstSunday:undefined})).status,400);
  assert.equal((await f.request("competition",{...body,firstSunday:"2027-01-11"})).status,400);
  assert.equal((await f.request("competition",body)).status,200);
  assert.ok(f.calls.includes("start_competition_on"));
  assert.equal((await f.request("competition",{...body,action:"close",week:0})).status,400);
  assert.equal((await f.request("competition",{...body,action:"close",week:1})).status,200);
  assert.ok(f.calls.includes("close_competition_week"));
});

test("approved role scopes expose only their dashboard functions and require leadership for sanctions",async()=>{
  const f=fixture({competition:{tables:{competition_seasons:{season:1,closed_week:0},competition_games:[]}}});
  const admin={isStaff:true,roleIds:["1581106144179523594"]};
  const statistician={isStaff:true,roleIds:["1581106210990587945"]};
  const ref={isStaff:true,roleIds:["1581106161921556480"]};
  const mod={isStaff:true,roleIds:["1581106149711941782"]};
  const trial={isStaff:true,roleIds:["1581106150848466984"]};
  const support={isStaff:true,roleIds:["1581106151674744854"]};
  const rule=(action,extra={})=>f.request("staff/rules",{action,evidence:"Test evidence",id,...extra});
  f.grant(admin);
  assert.equal((await f.request("staff/management")).status,200);
  assert.equal((await f.request("competition",{action:"extend",season:1,week:1,until:"2027-01-01T01:00:00Z",reason:"Weather"})).status,200);
  assert.equal((await f.request("competition",{action:"assignPlayoffs",season:1})).status,403);
  f.grant(statistician);
  assert.equal((await f.request("staff/management")).status,403);
  assert.equal((await f.request("results",{action:"review"})).status,200);
  assert.equal((await rule("create",{kind:"correction",game:id})).status,200);
  assert.equal((await rule("create",{kind:"integrity",player:id})).status,403);
  assert.equal((await rule("award",{season:1,week:0,category:"MVP",slot:1,player:id})).status,200);
  assert.equal((await rule("restrict",{until:"2027-01-01T01:00:00Z"})).status,403);
  f.grant(ref);
  assert.equal((await f.request("results",{action:"review"})).status,403);
  assert.equal((await rule("create",{kind:"incident",game:id})).status,200);
  f.grant(mod);assert.equal((await rule("create",{kind:"integrity",player:id})).status,200);
  f.grant(trial);assert.equal((await rule("create",{kind:"integrity",player:id})).status,403);
  assert.equal((await rule("create",{kind:"moderation",player:id})).status,200);
  f.grant(support);assert.equal((await rule("create",{kind:"support"})).status,200);
  assert.equal((await rule("suspend",{games:3})).status,403);
  f.grant(leader);assert.equal((await rule("restrict",{until:"2027-01-01T01:00:00Z"})).status,200);
  assert.equal((await rule("thresholds",{fg:70,three:28,ft:14})).status,400);
  assert.ok(!f.calls.includes("set_stat_thresholds"));
  assert.ok(f.calls.includes("staff_case_command"));
});

test("new signing command infers live coach school and issues direct offers without applications", async()=>{
  const f=fixture({directSigning:true});
  const options=[{name:"player",value:"1000000000000099"}];
  const body={data:{name:"sign",options}};
  f.grant(coach);
  const resp=await f.discord(2,"sign",true,"",body);
  assert.equal((await resp.json()).type,5);
  assert.ok(f.calls.includes("directCoachOffer"));
  assert.ok(!f.calls.includes("player_applications"));
  f.grant({});
  await f.discord(2,"sign",true,"",{...body,member:{user:{id:actor},roles:coach.roleIds}});
  assert.deepEqual(f.calls,["recruitment_interactions"]);
  assert.match(f.replies.at(-1).content,/Head Coach/);
});
test("Discord registry has unique commands and sign requires no school picker",async()=>{
  const {commands}=await import("./discord-command-definitions.mjs");
  assert.equal(new Set(commands.map(c=>c.name)).size,commands.length);
  assert.equal(commands.find(c=>c.name==="sign").options.length,1);
  assert.equal(commands.find(c=>c.name==="sign").options[0].name,"player");
  assert.ok(commands.every(c=>/^[a-z0-9_-]{1,32}$/.test(c.name)&&c.description.length<=100));
});
test("private offer button ignores another application and requires a linked actor",async()=>{
  const f=fixture();
  f.grant({discordId:null,authId:null});
  const body={guild_id:undefined,member:undefined,user:{id:actor},data:{custom_id:"nhba:accept:"+id}};
  const response=await f.discord(3,"",true,"",body);
  assert.equal((await response.json()).type,5);
  assert.deepEqual(f.calls,["recruitment_interactions"]);
  assert.match(f.replies.at(-1).content,/Link your Discord/);
  f.grant({});
  await f.discord(3,"",true,"",{...body,application_id:"1000000000000088"});
  assert.deepEqual(f.calls,[]);
});

test("rescind finds a school-scoped direct invitation without requesting an application",async()=>{
  const f=fixture({directSigning:true});f.grant(coach);
  await f.discord(2,"rescind",true,"",{data:{name:"rescind",options:[{name:"player",value:"1000000000000099"}]}});
  assert.deepEqual(f.calls,["recruitment_interactions","player_identities","signing_offers","coachAction"]);
});

test("signed tipoff DM routes to the confirmation handler; foreign app and unsigned requests fail",async()=>{
  const f=fixture();
  const body={guild_id:undefined,member:undefined,user:{id:actor},data:{custom_id:"nhba:tipoff:"+id+":3"}};
  const response=await f.discord(3,"",true,"",body);
  assert.equal((await response.json()).type,5);
  assert.match(f.replies.at(-1).content,/Tipoff confirmation recorded/);
  f.grant({});
  await f.discord(3,"",true,"",{...body,application_id:"1000000000000088"});
  assert.deepEqual(f.calls,[]);
  assert.equal((await f.discord(3,"",false,"",body)).status,401);
  assert.equal((await f.request("internal/game-notifications")).status,401);
});


test("support intake admits linked players, scopes staff actions, rejects spoofed roles and cross-origin requests",async()=>{
  const f=fixture();
  const create={action:"create",id,subject:"Help",category:"account",message:"Cannot verify"};
  f.grant({signedIn:false,authId:null,discordId:null});
  assert.equal((await f.request("support",{action:"list"})).status,401);
  f.grant({authId:null,discordId:null});
  assert.equal((await f.request("support",create)).status,403);
  f.grant({});
  const list=await f.request("support",{action:"list"});
  assert.equal(list.status,200);assert.match(list.headers.get("cache-control"),/no-store/);
  assert.deepEqual(await list.json(),{items:[]});
  assert.equal((await f.request("support",create)).status,200);
  assert.equal((await f.request("support",{action:"staffThread",id,isLeadership:true,roleIds:["1581106151674744854"]})).status,403);
  assert.equal((await f.request("support",{...create,subject:""})).status,400);
  assert.equal((await f.request("support",{...create,category:"unknown"})).status,400);
  assert.equal((await f.request("support",{...create,message:"x".repeat(1600)})).status,400);
  assert.equal((await f.request("support",create,{origin:"https://other.invalid"})).status,403);
  assert.equal((await f.request("support",create,{"sec-fetch-site":"cross-site"})).status,403);
  f.grant({isStaff:true,roleIds:["1581106151674744854"]});
  assert.equal((await f.request("support",{action:"staffReply",id,message:"Try again",requestId:id})).status,200);
  f.grant({isStaff:true,roleIds:["1581106149711941782"]});
  assert.equal((await f.request("support",{action:"staffThread",id})).status,403);
});
