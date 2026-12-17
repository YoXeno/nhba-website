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

function fixture() {
  const { privateKey, publicKey } = crypto.generateKeyPairSync("ed25519");
  const env = {
    DISCORD_APPLICATION_ID: "1000000000000003",
    DISCORD_GUILD_ID: "1565815822738526390",
    DISCORD_PUBLIC_KEY: publicKey.export({ format: "der", type: "spki" }).subarray(-32).toString("hex"),
  };
  const calls = [];
  const tasks = [];
  let roles = {};
  const access = async () => ({
    signedIn: true, authId: id, discordId: actor, isStaff: false, isLeadership: false,
    isCoach: false, isHeadCoach: false, school: null, schoolRoleId: null, coachIssue: null,
    roleIds: [], ...roles,
  });
  const admin = {
    from(table) {
      calls.push(table);
      const query = { data: [], error: null };
      for (const method of ["select", "eq", "in", "order", "limit", "insert", "update", "maybeSingle"]) {
        query[method] = () => query;
      }
      return query;
    },
    async rpc(name) {
      calls.push(name);
      return { data: {}, error: null };
    },
  };
  const mocks = {
    "server-only": {},
    "node:crypto": crypto,
    "next/server": { NextResponse: Response, after: task => tasks.push(task) },
    "@/lib/portal-access": { getPortalAccess: access, getDiscordAccess: access, rpcAccess: a => a, getCoachDirectory: async () => ({ coaches: [], issues: [] }) },
    "@/lib/supabase/admin": { createAdminClient: () => admin },
    "@/lib/roster/roles": { syncSchools: async () => { calls.push("syncSchools"); return "OK"; } },
    "@/lib/roster/service": {
      RosterError: class extends Error {},
      async getCoachRoster() {
        calls.push("getCoachRoster");
        return { players: [], applications: [], issues: [], canManage: true };
      },
      async coachAction() { calls.push("coachAction"); return "OK"; },
    },
  };
  const modules = new Map();
  function load(path) {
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
      run(exports, load, { env }, async () => new Response(null, { status: 204 }));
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
  return { request, discord, calls, grant(next) { roles = next; calls.length = 0; } };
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

test("unprivileged sessions cannot forge result or season authorization in the body", async () => {
  const { request, grant, calls } = fixture();
  const season = { action: "initialize", season: 1, ...leader };
  grant(leader);
  assert.equal((await request("competition", season)).status, 200);
  assert.ok(calls.includes("start_competition"));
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

test("signed /sign checks current school before reading applicants or issuing an offer", async () => {
  const { grant, discord, calls } = fixture();
  grant(coach);
  await discord(2,"sign",true,school,{ guild_id:"1000000000000088" });
  await discord(2,"sign",true,school,{ application_id:"1000000000000088" });
  await discord(2,"sign",true,school,{ member:undefined, user:{ id:actor } });
  assert.deepEqual(calls,[]);
  await discord(2,"sign",true,school);
  assert.deepEqual(calls,["recruitment_interactions","player_applications","coachAction"]);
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
