import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { database, fixture, actor, leader } from "./test-database.mjs";

const access = n => ({ actor: actor(n), roles: [] });
const support = { actor: actor(3), roles: ["1581106151674744854"] };
const moderator = { actor: actor(3), roles: ["1581106149711941782"] };
const auth = n => `md5('${n}')::uuid`;

test("player tickets reuse private cases, isolate ownership and staff notes, and support safe replies and retries", async t => {
  const db = await database();
  t.after(() => db.close());
  await fixture(db, 4);
  // An account that can sign in to Discord but cannot finish Roblox verification.
  await db.exec("reset role; insert into auth.users values(md5('5')::uuid); insert into player_identities(auth_user_id,discord_user_id,discord_username) values(md5('5')::uuid,'1000000000000005','member5'); set role service_role;");
  const call = async (n, grants, action, id = null, subject = null, category = null, message = null, request = null) => (
    await db.query(`select support_ticket_command($1,${auth(n)},$2,$3,$4,$5,$6,$7) data`, [grants,action,id,subject,category,message,request])
  ).rows[0].data;
  const jobs = async id => (await db.query("select kind,state,attempts from support_notifications where ticket=$1 order by kind",[id])).rows;
  const ticket = randomUUID(), original = "I cannot finish linking Roblox";
  assert.deepEqual(await call(5,access(5),"list"),[]);
  assert.deepEqual(await call(5,access(5),"create",ticket,"Verification","account",original),{id:ticket});
  assert.deepEqual(await call(5,access(5),"create",ticket,"Verification","account",original),{id:ticket});
  assert.deepEqual(await jobs(ticket),[{kind:"created",state:"queued",attempts:0}]);
  const claim = (await db.query("select * from claim_support_notification($1)",[ticket])).rows[0];
  assert.equal(claim.state,"sending");
  assert.equal((await db.query("select * from claim_support_notification($1)",[ticket])).rows.length,0);
  await db.query("update support_notifications set state='sent' where id=$1",[claim.id]);
  await assert.rejects(call(5,access(5),"create",ticket,"Changed","account",original),{code:"23505"});
  await assert.rejects(call(5,access(4),"list"),{code:"42501"});
  assert.equal((await call(5,access(5),"list")).length,1);
  assert.deepEqual(await call(4,access(4),"list"),[]);
  await assert.rejects(call(4,access(4),"thread",ticket),{code:"P0002"});
  await assert.rejects(call(4,access(4),"reply",ticket,null,null,"Invading",randomUUID()),{code:"P0002"});
  await assert.rejects(call(3,moderator,"staffThread",ticket),{code:"42501"});
  await assert.rejects(call(3,access(3),"staffReply",ticket,null,null,"No role",randomUUID()),{code:"42501"});

  const fixtureThread = await call(3,support,"staffThread",ticket);
  assert.equal(fixtureThread.requester,"member5");
  assert.equal(fixtureThread.description,original);
  assert.equal((await call(5,access(5),"thread",ticket)).requester,undefined);
  const staffQueue = (await db.query(`select staff_case_command($1,${auth(3)},'list') data`, [support])).rows[0].data;
  assert.ok(staffQueue.some(c => c.id===ticket && c.kind==="support"));
  const playerMessage = randomUUID(), staffMessage = randomUUID();
  await call(5,access(5),"reply",ticket,null,null,"Follow-up",playerMessage);
  await call(3,support,"staffReply",ticket,null,null,"Try signing in again.",staffMessage);
  await call(3,support,"staffReply",ticket,null,null,"Try signing in again.",staffMessage);
  assert.deepEqual((await jobs(ticket)).map(j=>[j.kind,j.state]),[["created","sent"],["requesterReply","queued"],["staffReply","queued"]]);
  const own = await call(5,access(5),"thread",ticket);
  assert.deepEqual(own.messages.map(m=>m.from),["requester","staff"]);
  for (const m of own.messages) assert.deepEqual(Object.keys(m).sort(),["createdAt","from","id","message"]);
  assert.ok(!JSON.stringify(own).includes(actor(3)));
  await db.query(`select staff_case_command($1,${auth(3)},'resolve',null,$2,null,null,'PRIVATE INTERNAL NOTE')`,[support,ticket]);
  assert.deepEqual((await jobs(ticket)).map(j=>[j.kind,j.state]),[["created","sent"],["requesterReply","skipped"],["resolved","queued"],["staffReply","skipped"]]);
  const closed = await call(5,access(5),"thread",ticket);
  assert.equal(closed.status,"closed");
  assert.ok(!JSON.stringify(closed).includes("PRIVATE INTERNAL NOTE"));
  assert.ok(!JSON.stringify(await call(5,access(5),"list")).includes("PRIVATE INTERNAL NOTE"));
  await assert.rejects(call(5,access(5),"reply",ticket,null,null,"Too late",randomUUID()),/case_closed/);
  // Existing staff-created support reports are not surfaced to the account as a player ticket.
  const legacy = (await db.query(`select staff_case_command($1,${auth(1)},'create','support',null,null,null,'Internal report') data`,[leader])).rows[0].data.id;
  assert.deepEqual(await jobs(legacy),[]);
  assert.deepEqual(await call(1,leader,"list"),[]);
  await assert.rejects(call(1,leader,"thread",legacy),{code:"P0002"});
  await assert.rejects(call(3,support,"staffThread",legacy),{code:"P0002"});

  // Quotas are enforced at the database boundary, not merely in the UI.
  for(let i=0;i<3;i++) await call(5,access(5),"create",randomUUID(),"Case "+i,"other","Issue");
  await assert.rejects(call(5,access(5),"create",randomUUID(),"Spam","other","Issue"),{code:"P0429"});
  await db.exec("reset role; set role authenticated;");
  await assert.rejects(db.query("select * from support_ticket_messages"),{code:"42501"});
  await assert.rejects(db.query("select * from support_notifications"),{code:"42501"});
  await assert.rejects(db.query("select * from claim_support_notification(null)"),{code:"42501"});
  await assert.rejects(db.query("select * from support_tickets"),{code:"42501"});
  await assert.rejects(call(5,access(5),"list"),{code:"42501"});
  await db.exec("reset role; set role anon;");
  await assert.rejects(db.query("select * from support_notifications"),{code:"42501"});
  await assert.rejects(db.query("select * from claim_support_notification(null)"),{code:"42501"});
  await assert.rejects(db.query("select * from support_tickets"),{code:"42501"});
  await assert.rejects(call(5,access(5),"list"),{code:"42501"});
});
