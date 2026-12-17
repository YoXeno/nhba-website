import assert from "node:assert/strict";
import test from "node:test";
import { application, database, fixture, leader } from "./test-database.mjs";

test("registration defaults closed, authenticates identities, and accepts exact directory names", async t => {
  const db = await database();
  t.after(() => db.close());
  await fixture(db, 34);
  const { rows } = await db.query("select name from schools where is_active");
  assert.equal(rows.length, 32);
  const apply = application(2, rows[0].name);
  await assert.rejects(db.exec(apply), /registration_closed/);
  await assert.rejects(db.exec("select set_league_control('1000000000000002','registration','league',true)"), { code: "42501" });
  await assert.rejects(db.query("select set_league_control($1,'1000000000000002','registration','league',true)", [leader]), { code: "42501" });
  for (const roles of [[],["1565815822797242555"],["1581106144179523594"],["1581106157987303557"]]) {
    await assert.rejects(db.query("select set_league_control($1,$2,'registration','league',true)",
      [{actor:"1000000000000002",roles},"1000000000000002"]),{code:"42501"});
  }
  await db.query("select set_league_control($1,$2,'registration','league',true)",[leader,leader.actor]);
  await assert.rejects(db.exec(application(2, "Inactive")), /inactive_school/);
  for (const [index, school] of rows.entries()) await db.exec(application(index + 2, school.name));
  assert.equal((await db.query("select count(*)::int n from player_applications where full_name is null")).rows[0].n, 32);
  await assert.rejects(db.exec(apply), { code: "23505" });
  await assert.rejects(db.exec("update player_identities set roblox_user_id='222' where roblox_user_id='2'"), /identity_locked/);
  await assert.rejects(db.exec("update player_identities set discord_user_id='123456789012345678' where roblox_user_id='2'"), /identity_locked/);
  await db.exec("update player_identities set discord_role_synced_at=null where roblox_user_id='34'");
  await assert.rejects(db.exec(application(34, rows[0].name)), { code: "42501" });
  await assert.rejects(db.exec("select sign_verified_player('1','2','test')"), { code: "42501" });
  await db.exec("set role authenticated");
  for (const table of ["league_audit", "league_controls", "player_applications"]) {
    await assert.rejects(db.exec("select * from " + table), { code: "42501" });
  }
});
