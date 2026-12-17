import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";

export async function database(include = () => true) {
  const db = new PGlite();
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql as 'select null::uuid';
  `);
  for (const file of readdirSync("supabase/migrations").filter(f => f.endsWith(".sql") && include(f)).sort()) {
    await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
  }
  return db;
}

export async function fixture(db, count = 3) {
  await db.exec(`
    insert into auth.users select md5(n::text)::uuid from generate_series(1,${count}) n;
    insert into player_identities(auth_user_id,discord_user_id,discord_username,roblox_user_id,
      roblox_username,linked_at,verified_at,discord_role_synced_at)
      select md5(n::text)::uuid,'100000000000000'||n,'member'||n,n,'player'||n,now(),now(),now()
        from generate_series(1,${count}) n;
    -- A legacy whitelist row must never grant staff access.
    insert into league_staff(discord_user_id) values('1000000000000002');
    set role service_role;
  `);
}

export const application = (n, school) => `
  insert into player_applications(auth_user_id,discord_user_id,roblox_user_id,roblox_username,
    school,grade,position,consent_at,status)
  select auth_user_id,discord_user_id,roblox_user_id,roblox_username,
    '${school}','9th','Center',now(),'pending' from player_identities where roblox_user_id='${n}'`;

export const actor = n => "100000000000000" + n;
export const leader = { actor: actor(1), roles: ["1581106143118233671"] };
export const head = n => ({
  actor: actor(n), roles: ["1581106157987303557", "200000000000000" + n], schoolRoleId: "200000000000000" + n,
});

export async function observe(db, assignments) {
  await db.query("select observe_head_coaches(clock_timestamp(),$1)", [JSON.stringify(
    assignments.map(([n,school]) => ({discord_user_id:actor(n),school,is_head_coach:true}))
  )]);
}

export async function mapHeads(db, assignments) {
  const { rows } = await db.query("select id,name from schools where is_active order by name");
  const mappings = Object.fromEntries(rows.map(({id,name},i) => {
    const assignment = assignments.find(([,school]) => school === name);
    return [id, assignment ? head(assignment[0]).schoolRoleId : String(3000000000000000+i)];
  }));
  await db.query("select save_school_roles($1,$2,$3,'1565815822738526390','1581106157987303557')",
    [leader,leader.actor,mappings]);
  await observe(db, assignments);
}
