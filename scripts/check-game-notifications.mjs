import assert from "node:assert/strict";
import test from "node:test";
import { database, fixture, leader, head, mapHeads } from "./test-database.mjs";

test("tipoff notification queue is versioned, private, and idempotent",async t=>{
  const db=await database(); t.after(()=>db.close()); await fixture(db);
  const rows=async(q,args=[]) => (await db.query(q,args)).rows;
  await rows("select start_competition($1,md5('1')::uuid,1)",[leader]);
  const [g]=await rows("select * from competition_games where week=1 order by id limit 1");
  const [home]=await rows("select name from schools where id=$1",[g.home]);
  const [away]=await rows("select name from schools where id=$1",[g.away]);
  await db.exec("reset role"); await mapHeads(db,[[2,home.name],[3,away.name]]); await db.exec("set role service_role");
  await rows("update competition_deadlines set extended_until=greatest(deadline,now())+interval '4 days' where season=1 and week=1");
  const [{tipoff}]=await rows("select (now()+interval '48 hours')::text tipoff");
  const command=(actor,action,version,data={})=>rows("select result_command($1,md5($2)::uuid,$3,$4,$5,$6,null,$7,null)",[head(actor),String(actor),g.id,action,version,action+version,JSON.stringify(data)]);
  const jobs=()=>rows("select kind,recipient,state,version from game_notifications where game=$1 order by version,kind,recipient",[g.id]);
  assert.equal((await jobs()).length,0);
  await command(2,"propose",0,{tipoff});
  assert.deepEqual(await jobs(),[{kind:"proposal",recipient:"away",state:"queued",version:1}]);
  await assert.rejects(command(2,"confirm",1),{code:"42501"});
  await command(3,"propose",1,{tipoff});
  assert.equal((await jobs())[0].state,"skipped");
  await assert.rejects(command(2,"confirm",1),{code:"40001"});
  const [claim]=await rows("select * from claim_game_notification($1)",[g.id]);
  assert.equal(claim.recipient,"home");
  assert.equal(claim.state,"sending");
  assert.equal((await rows("select * from claim_game_notification($1)",[g.id])).length,0);
  await command(2,"confirm",2);
  await command(2,"confirm",2);
  const current=(await jobs()).filter(j=>j.version===3);
  assert.equal(current.filter(j=>j.kind==="confirmed").length,2);
  assert.equal(current.filter(j=>j.kind==="reminder24").length,2);
  assert.equal(current.filter(j=>j.kind==="reminder1").length,2);
  assert.equal(current.filter(j=>j.kind==="overdue").length,3);
  assert.equal((await rows("select * from claim_game_notification($1)",[g.id])).length,1);
  assert.equal((await rows("select * from claim_game_notification($1)",[g.id])).length,1);
  assert.equal((await rows("select * from claim_game_notification($1)",[g.id])).length,0);
  await rows("select result_command($1,md5('1')::uuid,$2,'forfeit',3,'test-forfeit','Synthetic evidence',$3,null)",[leader,g.id,JSON.stringify({winner:"home"})]);
  const result=(await jobs()).filter(j=>j.version===4);
  assert.deepEqual(result,[{kind:"result",recipient:"results",state:"queued",version:4}]);
  assert.ok((await jobs()).filter(j=>j.version===3&&j.kind.startsWith("reminder")).every(j=>j.state==="skipped"));
  await db.exec("reset role; set role authenticated");
  await assert.rejects(rows("select * from game_notifications"),{code:"42501"});
  await assert.rejects(rows("select * from claim_game_notification(null)"),{code:"42501"});
});

// Exercise the real delivery code with fake Discord and database transports.
// No bot credential, network access, production writes or real identities.
import { readFileSync } from "node:fs";
import { compileFunction } from "node:vm";
import ts from "typescript";
function supportWorker({kind="created",privateChannel=true,preview=false,configured=true,sendStatus=200,throws=false,closed=false,expired=false,attempts=1,changedLink=false}={}) {
  const env={VERCEL_ENV:preview?"preview":"production",NHBA_ENABLE_GAME_NOTIFICATIONS:"true",
    DISCORD_GUILD_ID:"1565815822738526390",DISCORD_BOT_TOKEN:"fixture"};
  const ticket="11111111-1111-4111-8111-111111111111",owner="22222222-2222-4222-8222-222222222222";
  const job={id:"33333333-3333-4333-8333-333333333333",ticket,kind,attempts,created_at:new Date(Date.now()-(expired?49*3600000:0)).toISOString()};
  const calls=[],updates=[];
  let claimed=false,identityReads=0;
  const admin={
    from(table){
      const query={
        select(){return query;},eq(){return query;},lt(){return Promise.resolve({error:null});},
        update(value){updates.push(value);return query;},
        maybeSingle(){
          if(table==="league_cases")return {data:{status:closed?"closed":"open",reporter:owner},error:null};
          if(table==="support_tickets")return {data:{case_id:ticket},error:null};
          if(table==="player_identities")return {data:{discord_user_id:changedLink&&identityReads++?"1000000000000099":"1000000000000001"},error:null};
          throw Error("Unexpected table");
        },
      };return query;
    },
    async rpc(name,args){
      assert.equal(name,"claim_support_notification");assert.equal(args.p_ticket,null);
      if(claimed)return {data:[],error:null};claimed=true;return {data:[job],error:null};
    },
  };
  const mocks={
    "server-only":{},
    "@/lib/supabase/admin":{createAdminClient:()=>admin},
    "@/lib/discord-policy":{guildId:env.DISCORD_GUILD_ID},
    "@/lib/discord-channels":{
      readChannelSettings:async()=>({settings:configured?{supportAlerts:"1000000000000002"}:{}}),
      listDeliveryChannels:async()=>[{id:"1000000000000002",private:privateChannel,supportPrivate:privateChannel}],
    },
  };
  async function fetch(url,options){
    const body=JSON.parse(options.body);calls.push({url,body});
    if(url.endsWith("/users/@me/channels"))return Response.json({id:"1000000000000003"});
    if(throws)throw Error("Ambiguous send");
    return new Response(sendStatus===429?JSON.stringify({retry_after:10}):null,{status:sendStatus});
  }
  const cache=new Map();
  function load(path){
    if(Object.hasOwn(mocks,path))return mocks[path];
    if(!cache.has(path)){
      const exports={};cache.set(path,exports);
      const source=readFileSync(path.slice(2)+".ts","utf8");
      const code=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
      compileFunction(code,["require","exports","process","fetch"])(load,exports,{env},fetch);
    }
    return cache.get(path);
  }
  return {run:()=>load("@/lib/support-notifications").dispatchSupportNotifications(),calls,updates,ticket,owner};
}
test("support worker sends only generic notices, suppresses unsafe destinations and avoids ambiguous retries",async()=>{
  for(const kind of ["created","requesterReply","staffReply","resolved"]){
    const f=supportWorker({kind,closed:kind==="resolved"});
    assert.equal(await f.run(),1);
    const sent=f.calls.at(-1);
    assert.match(sent.url,/\/channels\/100000000000000[23]\/messages$/);
    assert.deepEqual(sent.body.allowed_mentions,{parse:[]});
    assert.equal(sent.body.enforce_nonce,true);
    assert.ok(!JSON.stringify(sent.body).includes(f.ticket));
    assert.ok(!JSON.stringify(sent.body).includes(f.owner));
    assert.ok(sent.body.components[0].components[0].url.endsWith(["created","requesterReply"].includes(kind)?"/staff":"/support"));
    if(["staffReply","resolved"].includes(kind))assert.equal(f.calls[0].body.recipient_id,"1000000000000001");
    assert.equal(f.updates.at(-1).state,"sent");
  }
  for(const options of [{privateChannel:false},{configured:false},{expired:true},{closed:true},{preview:true},{kind:"staffReply",changedLink:true}]){
    const f=supportWorker(options);await f.run();
    assert.ok(!f.calls.some(c=>c.url.endsWith("/messages")));
    if(!options.preview)assert.equal(f.updates.at(-1).state,"skipped");
  }
  for(const [options,state] of [[{sendStatus:429},"queued"],[{sendStatus:429,attempts:5},"failed"],[{sendStatus:403},"failed"],[{sendStatus:503},"uncertain"],[{throws:true},"uncertain"]]){
    const f=supportWorker(options);await f.run();
    assert.equal(f.updates.at(-1).state,state);
    assert.equal(f.calls.length,1);
  }
});

test("overdue game worker delays unopened or stale rounds without exhausting send attempts",async()=>{
  for(const options of [{closed:0,actionable:false,defer:true},{closed:1,actionable:false,defer:true},{closed:1,actionable:true,defer:false}]){
    const calls=[],updates=[];
    const job={id:"11111111-1111-4111-8111-111111111111",game:"22222222-2222-4222-8222-222222222222",version:2,kind:"overdue",recipient:"staffAlerts",attempts:5};
    let claimed=false;
    const game={id:job.game,season:1,week:2,version:2,state:"scheduled",home:"home",away:"away",tipoff:new Date(Date.now()-7200000).toISOString()};
    const admin={
      from(table){
        const query={select(){return query;},eq(){return query;},in(){
          assert.equal(table,"schools");return {data:[{id:"home",name:"Home",is_active:true},{id:"away",name:"Away",is_active:true}],error:null};
        },lt(){return {error:null};},update(value){updates.push(value);return query;},
        maybeSingle(){assert.equal(table,"competition_games");return {data:game,error:null};},
        single(){
          if(table==="competition_seasons")return {data:{archived:false,closed_week:options.closed},error:null};
          if(table==="competition_games")return {data:{version:2},error:null};
          throw Error("Unexpected table");
        }};
        return query;
      },
      async rpc(name){
        if(name==="claim_game_notification"){if(claimed)return {data:[],error:null};claimed=true;return {data:[job],error:null};}
        if(name==="game_deadline")return {data:new Date(Date.now()-3600000).toISOString(),error:null};
        if(name==="week_time_actionable")return {data:options.actionable,error:null};
        throw Error("Unexpected RPC");
      }
    };
    const mocks={
      "server-only":{},
      "@/lib/supabase/admin":{createAdminClient:()=>admin},
      "@/lib/portal-access":{},
      "@/lib/results/box-score":{},
      "@/lib/discord-channels":{readChannelSettings:async()=>({settings:{staffAlerts:"1000000000000002"}}),listDeliveryChannels:async()=>[{id:"1000000000000002",private:true}]},
      "@/lib/discord-notification-delivery":{sendNotification:async(...args)=>{calls.push(args);return {state:"sent"};}},
    };
    const exports={};
    const source=readFileSync("lib/game-notifications.ts","utf8");
    const code=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
    compileFunction(code,["require","exports","process"])(name=>mocks[name],exports,{env:{VERCEL_ENV:"production",NHBA_ENABLE_GAME_NOTIFICATIONS:"true"}});
    assert.equal(await exports.dispatchGameNotifications(),1);
    assert.equal(calls.length,options.defer?0:1);
    assert.equal(updates.at(-1).state,options.defer?"queued":"sent");
    if(options.defer)assert.equal(updates.at(-1).attempts,4);
  }
});
