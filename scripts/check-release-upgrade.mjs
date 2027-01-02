import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { database, fixture, leader } from "./test-database.mjs";

const pending = [
  "20261217010402_results_intake.sql",
  "20261217011058_recruitment.sql",
  "20261217012148_official_k40.sql",
  "20261217015641_discord_authorization.sql",
  "20261217223239_game_review.sql",
  "20261218164000_season_membership.sql",
  "20261219052500_season_rules.sql",
  "20261219052600_playoffs.sql",
  "20261219052700_staff_integrity_awards.sql",
  "20261219052800_result_rules.sql",
  "20261219052900_roster_windows.sql",
  "20261219055000_archive_protest_window.sql",
  "20261226090000_remove_stat_thresholds.sql",
  "20261230092912_discord_channel_settings.sql",
  "20261230100311_direct_signing_offers.sql",
  "20261231235115_game_notifications.sql",
  "20270101160000_reset_competition_schedule.sql",
  "20270101170000_protect_no_show_forfeits.sql",
  "20270101173000_multi_sheet_review_alerts.sql",
  "20270102063025_player_support_tickets.sql",
  "20270102180000_support_and_review_notifications.sql",
  "20270102193000_explicit_schedule_calendar.sql",
];

test("upgrade from registration safety preserves existing records and saves all 32 mappings atomically", async t => {
  // Production already has the early schema and registration_safety, under a different timestamp.
  const db = await database(file => !pending.includes(file));
  t.after(() => db.close());
  await fixture(db);
  const sql = async (text, args = []) => (await db.query(text,args)).rows;
  const schools = () => sql("select id,name,discord_role_id from schools order by name");
  const original = await schools();
  assert.equal(original.length,32);
  await db.exec("reset role");
  await sql("insert into school_staff(discord_user_id,school,is_head_coach) values($1,$2,true)",[leader.actor,original[0].name]);
  const before = await sql("select * from school_staff");
  await db.transaction(async tx => {
    for (const file of pending) await tx.exec(readFileSync("supabase/migrations/"+file,"utf8"));
  });
  assert.deepEqual(await schools(),original);
  assert.deepEqual(await sql("select * from school_staff"),before);
  assert.equal((await sql("select count(*)::int n from player_identities where player_slug is not null"))[0].n,3);
  assert.equal((await sql("select count(*)::int n from competition_seasons"))[0].n,0);
  await db.exec("set role service_role");
  const save = (mapping,authority = leader) => sql(
    "select save_school_roles($1,$2,$3,'1565815822738526390','1581106157987303557')",
    [authority,leader.actor,mapping]);
  const ids = original.map(row => row.id);
  const mappings = Object.fromEntries(ids.map((id,i) => [id,String(3000000000000000+i)]));
  const invalid = { ...mappings };
  delete invalid[ids[2]];
  await assert.rejects(save(invalid),{code:"22023"});
  await assert.rejects(save({...mappings,[ids[2]]:mappings[ids[1]]}),{code:"22023"});
  await assert.rejects(save({...mappings,[ids[10]]:"1565815822797242555"}),{code:"23514"});
  await assert.rejects(save(mappings,{actor:leader.actor,roles:[]}),{code:"42501"});
  assert.deepEqual(await schools(),original);
  assert.equal((await sql("select guild_id from nhba_discord_settings"))[0].guild_id,null);
  await save(mappings);
  await save(mappings);
  await assert.rejects(save({...mappings,[ids[4]]:"4000000000000000"}),/mapping_conflict/);
  const saved = await schools();
  assert.ok(saved.every(s=>mappings[s.id]===s.discord_role_id));
  assert.equal((await sql("select count(*)::int n from league_controls where enabled"))[0].n,0);
  await assert.rejects(sql("select * from league_staff"),{code:"42501"});
  await assert.rejects(sql("select * from school_staff"),{code:"42501"});
  await assert.rejects(sql("select save_school_roles($1,$2,$3,$4)",[leader.actor,mappings,"test","test"]),{code:"42501"});
  for (const role of ["anon","authenticated"]) {
    await db.exec("reset role;set role "+role);
    await assert.rejects(save(mappings),{code:"42501"});
    await assert.rejects(sql("select * from coach_applications"),{code:"42501"});
    await assert.rejects(sql("select * from head_coach_history"),{code:"42501"});
  }
});
