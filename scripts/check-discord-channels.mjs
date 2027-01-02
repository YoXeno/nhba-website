import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { compileFunction } from "node:vm";
import ts from "typescript";
import { database, fixture, leader, head } from "./test-database.mjs";

const exports={};
const policy={};
compileFunction(ts.transpileModule(readFileSync("lib/discord-policy.ts","utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,["exports"])(policy);
compileFunction(ts.transpileModule(readFileSync("lib/discord-channel-policy.ts","utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,["require","exports"])(()=>policy,exports);
const {destinations,selectableChannels,validateChannels}=exports;
const guild="1565815822738526390", bot="1000000000000001", role="1000000000000002";
const publicId="1000000000000003", privateId="1000000000000004", blocked="1000000000000005";
test("Discord destinations reject unknown keys, unsafe IDs and shared staff destinations",()=>{
  assert.equal(destinations({unknown:publicId}),null);
  assert.equal(destinations({announcements:123}),null);
  assert.equal(destinations({announcements:publicId,staffAlerts:publicId}),null);
  assert.equal(destinations({supportAlerts:privateId,staffAlerts:privateId}),null);
  assert.equal(destinations({supportAlerts:publicId,announcements:publicId}),null);
  assert.deepEqual(destinations({announcements:publicId}),{announcements:publicId});
});
test("channel selector respects role/member overrides, channel types and guild boundaries",()=>{
  const make=(id,name,permission_overwrites=[],extra={})=>({id,name,type:0,permission_overwrites,...extra});
  const channels=selectableChannels(guild,bot,[role],[{id:guild,permissions:"3072"},{id:role,permissions:"0"}],[
    make(publicId,"public"),make(privateId,"staff",[{id:guild,type:0,deny:"1024",allow:"0"},{id:role,type:0,deny:"0",allow:"1024"}]),
    make(blocked,"blocked",[{id:bot,type:1,deny:"2048",allow:"0"}]),
    make("1000000000000006","voice",[],{type:2}),make("1000000000000007","other",[],{guild_id:bot}),
  ]);
  assert.deepEqual(channels.map(c=>[c.id,c.private]),[[publicId,false],[privateId,true]]);
  assert.equal(validateChannels({staffAlerts:publicId},channels),false);
  assert.equal(validateChannels({supportAlerts:publicId},channels),false);
  assert.equal(validateChannels({supportAlerts:privateId},channels),false);
  const supportChannel=selectableChannels(guild,bot,[role],[{id:guild,permissions:"3072"},{id:role,permissions:"0",tags:{bot_id:bot}}],[
    make(privateId,"support",[{id:guild,type:0,deny:"1024",allow:"0"},{id:role,type:0,deny:"0",allow:"1024"},{id:policy.roles.staff.support,type:0,deny:"0",allow:"1024"}]),
  ]);
  assert.equal(validateChannels({supportAlerts:privateId},supportChannel),true);
  assert.equal(validateChannels({staffAlerts:privateId,announcements:publicId},channels),true);
  assert.equal(validateChannels({announcements:blocked},channels),false);
});
test("private settings RPC enforces leadership, validates input, audits changes and rejects stale revisions",async()=>{
  const db=await database();
  try{
    await fixture(db);
    const getId=async n=>(await db.query("select auth_user_id from player_identities where discord_user_id=$1",["100000000000000"+n])).rows[0].auth_user_id;
    const owner=await getId(1), other=await getId(2);
    const save=(access,id,revision,settings)=>db.query("select set_discord_channels($1,$2,$3,$4) as revision",[access,id,revision,settings]);
    await assert.rejects(save(head(2),other,0,{announcements:publicId}),{code:"42501"});
    await assert.rejects(save(leader,other,0,{announcements:publicId}),{code:"42501"});
    await assert.rejects(save(leader,owner,0,{announcements:"bad"}),{code:"22023"});
    await assert.rejects(save(leader,owner,0,{staffAlerts:publicId,announcements:publicId}),{code:"22023"});
    await assert.rejects(save(leader,owner,0,{staffAlerts:privateId,supportAlerts:privateId}),{code:"22023"});
    const settings={announcements:publicId,staffAlerts:privateId,supportAlerts:"1000000000000009"};
    assert.equal((await save(leader,owner,0,settings)).rows[0].revision,1);
    assert.equal((await save(leader,owner,1,settings)).rows[0].revision,1);
    await assert.rejects(save(leader,owner,0,{}),{code:"40001"});
    assert.equal((await db.query("select count(*)::int as count from league_audit where action='discord_channel_settings'")).rows[0].count,1);
    await db.exec("reset role; set role anon");
    await assert.rejects(db.query("select * from discord_channel_settings"),{code:"42501"});
    await assert.rejects(save(leader,owner,1,{}),{code:"42501"});
  }finally{await db.close();}
});
