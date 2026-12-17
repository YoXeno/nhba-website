import assert from "node:assert/strict";
import * as crypto from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { compileFunction } from "node:vm";
import { NextResponse } from "next/server.js";
import ts from "typescript";

const origin = "https://test.invalid";
const discordId = "1000000000000001";
const discord = { provider: "discord", id: discordId };
const verifiedRole = "1565815822738526397";
const school = "Test School";
const application = { school, grade: "9th", position: "Center", practicalUsername: "",
  jerseyNumber: null, introduction: "", shareConsent: true };

// Keep the same authenticated user and stored player row while changing the
// provider identities returned by getUser(). No external requests or writes.
function fixture() {
  const user = { id: "test-user", identities: [discord], user_metadata: { sub: discordId } };
  const row = { discord_user_id: discordId, discord_username: "test", roblox_user_id: "123",
    roblox_username: "player", verified_at: "verified", discord_role_synced_at: "synced" };
  const env = { NEXT_PUBLIC_SITE_URL: origin, DISCORD_VERIFIED_ROLE_ID: verifiedRole,
    ROBLOX_CLIENT_ID: "test", ROBLOX_CLIENT_SECRET: "test", ROBLOX_REDIRECT_URI: origin + "/api/roblox/callback" };
  const cookies = { nhba_roblox_oauth_state: user.id + ".state", nhba_roblox_pkce_verifier: "test" };
  const calls = [];
  const current = { membership: { ok: true, roles: [verifiedRole] }, grant: { ok: true } };
  const session = {
    auth: { getUser: async () => ({ data: { user } }) },
    from(table) {
      assert.equal(table, "player_identities");
      return {
        select(fields) { assert.match(fields, /discord_user_id/); return this; },
        eq(key, value) { assert.equal(key, "auth_user_id"); assert.equal(value, user.id); return this; },
        maybeSingle: async () => ({ data: row, error: null }),
      };
    },
  };
  const admin = {
    from(table) {
      const query = {
        data: table === "schools" ? { name: school } : null, error: null,
        update() { calls.push("update " + table); return this; },
        insert() { calls.push("insert " + table); return this; },
      };
      for (const method of ["eq", "select", "maybeSingle", "single"]) query[method] = () => query;
      return query;
    },
  };
  const modules = {
    "server-only": {}, "node:crypto": crypto, "next/server": { NextResponse },
    "next/headers": { cookies: async () => ({ get: key => ({ value: cookies[key] }) }) },
    "@/lib/supabase/server": { createServerClient: async () => session },
    "@/lib/supabase/admin": { createAdminClient: () => admin },
    "@/lib/discord": {
      async grantVerifiedPlayerRole(id) { calls.push("grant " + id); return current.grant; },
      roleSyncMessage: () => "Verification pending.",
      async getDiscordMemberRoles(id) { calls.push("lookup " + id); return current.membership; },
    },
  };
  function load(path) {
    if (Object.hasOwn(modules, path)) return modules[path];
    assert.match(path, /^@\/(app|lib)\//);
    const { outputText } = ts.transpileModule(readFileSync(path.slice(2) + ".ts", "utf8"), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
    });
    const run = compileFunction(outputText, ["exports", "require", "process", "fetch"]);
    modules[path] = {};
    run(modules[path], load, { env }, async url => {
      calls.push("Roblox");
      return Response.json(url.endsWith("/token") ? { access_token: "test" } : { sub: "123", preferred_username: "player" });
    });
    return modules[path];
  }
  function request(route, payload) {
    const method = payload ? "POST" : "GET";
    const handler = load("@/app/api/" + route + "/route")[method];
    const query = route === "roblox/callback" ? "?code=test&state=state" : "";
    return handler(new Request(origin + "/api/" + route + query, {
      method, headers: { origin, "content-type": "application/json" }, body: JSON.stringify(payload),
    }));
  }
  return { user, calls, request, current, env, cookies };
}

test("only the persisted Discord account can verify, apply and complete Roblox OAuth", async () => {
  const { request, calls } = fixture();
  const status = await (await request("account/status")).json();
  assert.equal(status.eligible, true);
  assert.ok(!JSON.stringify(status).includes(discordId));
  assert.equal((await request("discord/verify", {})).status, 200);
  assert.equal((await request("player-applications", application)).status, 201);
  assert.equal(new URL((await request("roblox")).headers.get("location")).hostname, "apis.roblox.com");
  assert.match((await request("roblox/callback")).headers.get("location"), /roblox_result=verified/);
  assert.deepEqual(calls, ["lookup " + discordId, "grant " + discordId, "update player_identities", "lookup " + discordId,
    "insert player_applications", "Roblox", "Roblox", "update player_identities", "grant " + discordId, "update player_identities"]);
});

test("Discord removal or replacement blocks an existing session before any side effects", async () => {
  const { request, calls, user } = fixture();
  assert.equal((await (await request("account/status")).json()).signedIn, true);
  calls.length = 0;
  for (const identities of [undefined, [], [{ provider: "discord", id: "1000000000000002" }],
    [{ provider: "other", id: discordId }]]) {
    user.identities = identities;
    const status = await (await request("account/status")).json();
    assert.equal(status.signedIn, false);
    assert.equal(status.discordUsername, null);
    assert.equal(status.robloxUsername, null);
    assert.equal((await request("discord/verify", {})).status, 409);
    assert.equal((await request("player-applications", application)).status, 409);
    for (const route of ["roblox", "roblox/callback"]) {
      assert.match((await request(route)).headers.get("location"), /roblox_result=discord_required/);
    }
    assert.deepEqual(calls, []);
  }
});

test("a previous sync cannot mask a removed role, failed Discord lookup or wrong role configuration", async () => {
  const { request, current, calls, env } = fixture();
  const wrongRole = "1581106157987303557";
  for (const membership of [{ ok: true, roles: [wrongRole] }, { ok: false, reason: "unavailable" }]) {
    current.membership = membership;
    const status = await (await request("account/status")).json();
    assert.equal(status.signedIn, true);
    assert.equal(status.verified, true);
    assert.equal(status.roleSynced, false);
    assert.equal(status.eligible, false);
    assert.equal((await request("player-applications", application)).status, 409);
  }
  assert.deepEqual(calls, Array(4).fill("lookup " + discordId));
  calls.length = 0;
  env.DISCORD_VERIFIED_ROLE_ID = wrongRole;
  current.membership = { ok: true, roles: [wrongRole, verifiedRole] };
  assert.equal((await (await request("account/status")).json()).eligible, false);
  assert.equal((await request("player-applications", application)).status, 409);
  assert.deepEqual(calls, []);
});

test("binding errors, missing consent and client-supplied identity fields prevent side effects", async () => {
  const { request, current, calls, cookies } = fixture();
  cookies.nhba_roblox_oauth_state = "other-user.state";
  assert.match((await request("roblox/callback")).headers.get("location"), /roblox_result=discord_required/);
  for (const extra of [{ shareConsent: false }, { roblox_username: "impostor" }, { discord_user_id: discordId }]) {
    assert.equal((await request("player-applications", { ...application, ...extra })).status, 400);
  }
  assert.deepEqual(calls, []);
  current.grant = { ok: false, reason: "permissions" };
  assert.equal((await request("discord/verify", {})).status, 502);
  assert.deepEqual(calls, ["grant " + discordId]);
});
