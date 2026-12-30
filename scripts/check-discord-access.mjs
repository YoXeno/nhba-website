import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { compileFunction } from "node:vm";
import ts from "typescript";

const actor = "1000000000000001";
const guild = "1565815822738526390";
const founder = "1581106143118233671";
const overseer = "1565815822797242553";
const head = "1581106157987303557";
const director = "1565815822797242555";
const a = "2000000000000001";
const b = "2000000000000002";
const member = (roles, id = actor) => ({ user: { id }, roles });

// Load real session, Discord REST, policy and directory code. Replace only the I/O.
function fixture() {
  const env = { DISCORD_GUILD_ID: guild, DISCORD_BOT_TOKEN: "fixture" };
  const state = {
    env, member: member([]), status: 200, scanStatus: 200, scans: [], snapshots: [],
    user: { id: "account", identities: [{ provider: "discord", id: actor }] },
    linked: true, scan: null, calls: 0, writeError: false,
    settings: { guild_id: guild, head_coach_role_id: head },
    controls: [], controlsError: false, signings: [], applications: [],rosterWindow:{recruitment:true,release:true},
    schools: Array.from({ length: 32 }, (_, i) => ({
      id: String(i + 1), division: i % 2 ? "II" : "I",
      name: "School " + (i+1), is_active: true, discord_role_id: [a,b][i] ?? null,
    })),
  };
  async function fetch(url, options) {
    assert.equal(options.cache, "no-store");
    assert.equal(options.redirect, "error");
    assert.equal(options.method ?? "GET", "GET");
    assert.ok(url.startsWith("https://discord.com/api/v10/guilds/" + guild + "/members"));
    if (url.endsWith("/members/" + actor)) {
      state.calls++;
      return Response.json(state.member, { status: state.status });
    }
    const query = new URL(url).searchParams;
    assert.equal(query.get("limit"), "1000");
    const cursor = query.get("after");
    state.scans.push(cursor);
    return Response.json(state.scan ? state.scan(cursor) : [state.member], { status: state.scanStatus });
  }
  const admin = {
    from(table) {
      const data = {
        schools: state.schools, nhba_discord_settings: [{ id: true, ...state.settings }],
        player_identities: state.linked ? [{ auth_user_id: "account", discord_user_id: actor }] : [],
        team_signings: state.signings, player_applications: state.applications,
        league_controls: state.controls, head_coach_history: [],
      };
      assert.ok(Object.hasOwn(data, table), "unexpected authorization table " + table);
      const query = {
        data: data[table],
        error: table === "league_controls" && state.controlsError ? { code: "42501" } : null,
        eq(key, value) { this.data = this.data.filter(row => row[key] === value); return this; },
        in(key, values) { this.data = this.data.filter(row => values.includes(row[key])); return this; },
        maybeSingle() { this.data = this.data[0] ?? null; return this; },
      };
      query.is = query.eq;
      query.single = query.maybeSingle;
      query.select = query.order = () => query;
      return query;
    },
    async rpc(name, args) {
      if(name==="roster_window") return {data:state.rosterWindow[args.p_operation],error:null};
      assert.equal(name, "observe_head_coaches");
      if (state.writeError) return { error: {} };
      state.snapshots.push(args.p_coaches);
      return { error: null };
    },
  };
  const modules = {
    "server-only": {},
    "./roles": {},
    "@/lib/supabase/server": { createServerClient: () => ({
      auth: { getUser: async () => ({ data: { user: state.user } }) },
    }) },
    "@/lib/supabase/admin": { createAdminClient: () => admin },
  };
  function load(path) {
    if (path === "./discord-policy") path = "@/lib/discord-policy";
    if (Object.hasOwn(modules,path)) return modules[path];
    assert.match(path,/^@\/(lib\/(portal-access|discord|discord-policy|roster\/service)|app\/api\/coach\/roster\/route)$/);
    const source = readFileSync(path.slice(2) + ".ts", "utf8");
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
    });
    const exports = {};
    compileFunction(outputText,["exports","require","process","fetch"])(exports,load,{ env },fetch);
    return modules[path] = exports;
  }
  state.portal = load("@/lib/portal-access").getPortalAccess;
  state.roster = () => load("@/app/api/coach/roster/route");
  state.command = () => load("@/lib/portal-access").getDiscordAccess(actor);
  state.grant = (...roles) => { state.member = member(roles); };
  return state;
}

test("the roster route follows the live school and refuses another school's actions", async () => {
  const f = fixture();
  const route = f.roster();
  for (const [i, school] of f.schools.entries()) {
    school.discord_role_id = String(2000000000000001 + i);
    f.signings.push({ school: school.name, status: "active", id: "signing-" + i,
      player_identities: { verified_at: "verified", roblox_username: "player-" + i } });
    f.applications.push({ school: school.name, status: "pending", id: "application-" + i,
      roblox_username: "applicant-" + i, signing_offers: [] });
  }
  const origin = "https://test.invalid";
  f.grant(head, a);
  for (const other of f.schools.slice(1)) {
    const response = await route.POST(new Request(origin + "/api/coach/roster", {
      method: "POST", headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({ school: other.name, action: "offer", id: "11111111-1111-4111-8111-111111111111" }),
    }));
    assert.equal(response.status, 400);
  }
  for (const i of [0, 1]) {
    f.grant(head, f.schools[i].discord_role_id);
    const response = await route.GET();
    assert.equal(response.status, 200);
    assert.match(response.headers.get("cache-control"), /private, no-store/);
    const roster = await response.json();
    assert.equal(roster.school, f.schools[i].name);
    assert.deepEqual(roster.players.map(p => p.name), ["player-" + i]);
    assert.deepEqual(roster.applications.map(p => p.name), ["applicant-" + i]);
  }
  f.grant(b);
  assert.equal((await route.GET()).status, 403);
});

test("roster availability respects league, division and school closures independently", async () => {
  const f = fixture();
  f.grant(head, a);
  const { GET } = f.roster();
  async function check(recruitmentOpen, releaseOpen) {
    const response = await GET();
    assert.equal(response.status, 200);
    const roster = await response.json();
    assert.equal(roster.recruitmentOpen, recruitmentOpen);
    assert.equal(roster.releaseOpen, releaseOpen);
    assert.equal(roster.canManage, true);
    assert.equal(roster.school, "School 1");
  }
  f.controls = [
    { operation: "recruitment", scope: "league", enabled: false },
    { operation: "release", scope: "league", enabled: true },
    { operation: "recruitment", scope: "school:1", enabled: true },
    { operation: "release", scope: "school:2", enabled: false },
    { operation: "recruitment", scope: "II", enabled: false },
  ];
  await check(false, true);
  f.controls[0].enabled = true;
  await check(true, true);
  f.rosterWindow.recruitment=false;await check(false,true);f.rosterWindow.recruitment=true;
  f.controls.push({ operation: "release", scope: "I", enabled: false });
  await check(true, false);
  f.controls[2].enabled = false;
  await check(false, false);
  f.controls.shift();
  await check(null, false);
  f.controlsError = true;
  await check(null, null);
});

test("a single authenticated session loses staff authority immediately on role removal", async () => {
  const f = fixture();
  for (const id of [founder,overseer]) {
    f.grant(id);
    const access = await f.portal();
    assert.ok(access.isStaff && access.isLeadership && !access.isCoach);
    assert.equal((await f.command()).isLeadership,true);
    f.grant();
    assert.equal((await f.portal()).isStaff,false);
    assert.equal((await f.command()).isLeadership,false);
  }
  assert.equal(f.calls,8);
  assert.deepEqual(f.scans,[]);
});

test("Athletic Director is coaching only and approved staff roles have limited privileges", async () => {
  const f = fixture();
  for (const role of [director, "1581106144179523594", "1581106149711941782", "1581106150848466984",
    "1581106151674744854", "1579630264697495678", "1581106132309643274"]) {
    f.grant(role,a);
    const access = await f.portal();
    assert.equal(access.isAthleticDirector,role===director);
    assert.equal(access.isLeadership || access.isCoach || access.isHeadCoach,false);
    assert.equal(access.isStaff,["1581106144179523594","1581106149711941782","1581106150848466984","1581106151674744854"].includes(role));
  }
  f.grant(director,head,a);
  assert.equal((await f.portal()).school,"School 1");
  assert.equal((await f.portal()).isStaff,false);
});

test("head access follows live assignment, role removal, reassignment, active school and conflicts", async () => {
  const f = fixture();
  f.grant(head,a);
  assert.equal((await f.portal()).school,"School 1");
  f.grant(head,b);
  assert.equal((await f.portal()).school,"School 2");
  assert.equal((await f.command()).school,"School 2");
  f.grant(head);
  assert.match((await f.portal()).coachIssue,/No mapped/);
  f.grant(b);
  assert.equal((await f.portal()).isCoach,false);
  f.grant(head,a,b);
  assert.match((await f.portal()).coachIssue,/Multiple school/);
  f.grant(head,a);
  f.schools[0].is_active=false;
  assert.equal((await f.portal()).isCoach,false);
  f.schools[0].is_active=true;
  f.scan=()=>[member([head,b])];
  assert.equal((await f.portal()).isCoach,false);
  f.scan=()=>[f.member,member([head,a,b],"1000000000000002")];
  assert.match((await f.portal()).coachIssue,/Multiple head/);
  assert.deepEqual(f.snapshots.at(-1),[]);
});

test("a second, unlinked head on a later page blocks access and incomplete pages never update history", async () => {
  const f = fixture();
  f.grant(head,a);
  const page = [f.member,...Array.from({length:999},(_,i) => member([],String(1000000000000002+i)))];
  f.scan=cursor=>cursor==="0"?page:[member([head,a],"1000000000001500")];
  assert.match((await f.portal()).coachIssue,/Multiple head/);
  assert.deepEqual(f.scans,["0",page.at(-1).user.id]);
  f.scan=()=>[];
  assert.equal((await f.portal()).isCoach,false);
  f.scan=()=>page;
  assert.equal((await f.portal()).isCoach,false);
  assert.deepEqual(f.snapshots,[[]]);
  f.scan=null;
  f.scanStatus=403;
  assert.equal((await f.command()).isCoach,false);
  assert.deepEqual(f.snapshots,[[]]);
  f.scanStatus=200;
  f.writeError=true;
  assert.equal((await f.portal()).isCoach,false);
});

test("fail closed on guild mismatch, bad mappings, missing identity, malformed responses and Discord outages", async () => {
  const f = fixture();
  f.grant(head,a);
  f.schools[1].discord_role_id=a;
  assert.equal((await f.portal()).isCoach,false);
  f.schools[1].discord_role_id=director;
  assert.equal((await f.portal()).isCoach,false);
  f.schools[1].discord_role_id=b;
  f.settings.guild_id=actor;
  assert.equal((await f.portal()).isCoach,false);
  assert.deepEqual(f.snapshots,[]);
  f.grant(founder);
  for (const code of [403,404,429,503]) {
    f.status=code;
    assert.equal((await f.portal()).isStaff,false);
  }
  f.status=200;
  for (const invalid of [member([founder],a),member([founder,founder]),member([founder,123]),
    { ...member([founder]),pending:true },{roles:[founder],user:{id:actor,bot:true}},
    {roles:[founder],user:{id:actor,system:true}}]) {
    f.member=invalid;
    assert.equal((await f.portal()).isStaff,false);
  }
  f.grant(founder);
  f.env.DISCORD_GUILD_ID=actor;
  assert.equal((await f.portal()).isStaff,false);
  f.env.DISCORD_GUILD_ID=guild;
  f.user.identities[0].id=b;
  assert.equal((await f.portal()).isStaff,false);
  f.linked=false;
  assert.equal((await f.command()).isStaff,false);
});
