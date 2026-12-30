import assert from "node:assert/strict";
import test from "node:test";
import {registerGuildCommands} from "./discord-command-registration.mjs";
const command=(name,options=[])=>({type:1,name,description:name,options});
const baseUrl="https://discord.invalid/commands";
const response=(body,status=200,headers={})=>Response.json(body,{status,headers});
async function run(commands,responses) {
  const requests=[],delays=[];
  const result=await registerGuildCommands({commands,baseUrl,headers:{},log:()=>{},wait:async ms=>delays.push(ms),
    fetcher:async(url,init)=>{requests.push([url,init.method??"GET"]);return responses.shift();}});
  return {requests,delays,result};
}
test("resume skips already registered commands and retains unrelated commands",async()=>{
  const desired=[command("cmds"),command("sign",[{type:6,name:"player",description:"player",required:true}])];
  const r=await run(desired,[response([{...desired[0],id:"1",options:undefined},{...command("sign"),id:"2"},{...command("other"),id:"3"}]),response({})]);
  assert.deepEqual(r.requests,[[baseUrl,"GET"],[baseUrl+"/2","PATCH"]]);
  assert.deepEqual(r.result,{changed:1,unchanged:1});
});
test("handles 429 from list or write using retry-after seconds, then continues",async()=>{
  const r=await run([command("sign"),command("roster")],[
    response({retry_after:0.5},429),response([]),
    response({retry_after:1.75},429,{"retry-after":"2"}),response({}),
    response({})]);
  assert.deepEqual(r.delays,[750,2250]);
  assert.deepEqual(r.requests.map(r=>r[1]),["GET","GET","POST","POST","POST"]);
  assert.deepEqual(r.result,{changed:2,unchanged:0});
});
test("respects exhausted bucket before next write",async()=>{
  const r=await run([command("sign"),command("roster")],[response([]),
    response({},200,{"x-ratelimit-remaining":"0","x-ratelimit-reset-after":"1.25"}),response({})]);
  assert.deepEqual(r.delays,[1500]);
});
test("long or unspecified rate limits stop without guessing or repeatedly retrying",async()=>{
  for(const [body,message] of [[{retry_after:3600},/3601 seconds/],[{},/without specifying/]]){
    let requests=0;
    await assert.rejects(registerGuildCommands({commands:[command("sign")],baseUrl,headers:{},log:()=>{},
      fetcher:async()=>{requests++;return response(body,429);},wait:async()=>assert.fail("must not wait")}),message);
    assert.equal(requests,1);
  }
});
