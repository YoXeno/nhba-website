// Smoke-test the built Next app against a loopback-only, read-only API fixture.
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
import { fields } from "../lib/results/box-score.ts";

const schools = Array.from({length:32},(_,i)=>({
  id:`school-${i+1}`,name:`Fixture School ${i+1}`,slug:`fixture-school-${i+1}`,
  city:"Fixture City",state:"Fixture State",region:["South","West","Midwest","Northeast"][Math.floor(i/8)],
  division:i%8<4 ? "I" : "II",
}));
const seasons = [{season:2,archived:false},{season:1,archived:true}];
const membership = seasons.flatMap(({season})=>schools.map((school,i)=>({
  season,school:school.id,competition_region:school.region,
  competition_division:season===1 && i===0 ? "II" : season===1 && i===4 ? "I" : school.division,
})));
const gameId="11111111-1111-4111-8111-111111111111";
const lines = ["home","away"].map((side,i)=>({
  ...Object.fromEntries(fields.map(field=>[field,0])),
  player:`00000000-0000-4000-8000-00000000000${i+1}`,username:`FixturePlayer${i+1}`,side,
  ThreesMade:i===0?1:0,ThreesAttempted:i===0?1:0,TwosMade:i===1?1:0,TwosAttempted:i===1?1:0,
}));
const result = {home:3,away:2,kind:"played",lines};
const firstGame = {id:gameId,season:2,week:1,stage:"regular",home:schools[0].id,away:schools[1].id,
  state:"verified",tipoff:"2026-12-01T18:00:00Z",completed_at:"2026-12-01T19:00:00Z",result};
const games = [firstGame,{...firstGame,id:"22222222-2222-4222-8222-222222222222",week:2,state:"disputed",result:null},
  {...firstGame,id:"33333333-3333-4333-8333-333333333333",season:1}];
const release = {season:2,week:0,publishedAt:"2026-12-01T00:00:00Z",standings:schools.map((school,i)=>({
  id:school.id,position:i+1,rating:1500,wins:0,losses:0,school:{name:school.name,slug:school.slug},
}))};

function matching(rows,params) {
  return rows.filter(row=>Object.entries(row).every(([field,value])=>{
    const filter=params.get(field);
    if (filter?.startsWith("eq.")) return String(value)===filter.slice(3);
    if (filter?.startsWith("in.(")) return filter.slice(4,-1).split(",").includes(String(value));
    if (filter==="not.is.null") return value!==null;
    return true;
  }));
}

const unexpected = [];
const fixture = createServer((req,res)=>{
  const {pathname:path,searchParams} = new URL(req.url,"http://localhost");
  const route = `${req.method} ${path}`;
  const responses = {
    "GET /rest/v1/schools":schools,
    "GET /rest/v1/league_controls":{enabled:false},
    "GET /rest/v1/competition_seasons":matching(seasons,searchParams),
    "GET /rest/v1/competition_games":matching(games,searchParams),
    "GET /rest/v1/season_teams":matching(membership,searchParams),
    "GET /rest/v1/stat_thresholds":{fg_attempts:null,three_attempts:null,ft_attempts:null},
    "POST /rest/v1/rpc/current_rankings":release,
    "POST /rest/v1/rpc/published_awards":[],
    "POST /rest/v1/rpc/published_records":[],
  };
  res.setHeader("Content-Type","application/json");
  if (!Object.hasOwn(responses,route)) {
    unexpected.push(route);
    res.statusCode=403;
    res.end(JSON.stringify({message:"Fixture does not allow this operation"}));
  } else res.end(JSON.stringify(responses[route]));
});

async function listen(server) {
  server.listen(0,"127.0.0.1");
  await once(server,"listening");
  return server.address().port;
}

const fixturePort = await listen(fixture);
const reservation = createServer();
const port = await listen(reservation);
await new Promise(resolve=>reservation.close(resolve));

const env = {
  ...process.env,
  SUPABASE_URL:`http://127.0.0.1:${fixturePort}`,
  SUPABASE_PUBLISHABLE_KEY:"fixture-publishable",
  SUPABASE_SECRET_KEY:"fixture-secret",
  NEXT_PUBLIC_SITE_URL:`http://localhost:${port}`,
  ROBLOX_CLIENT_ID:"fixture",ROBLOX_CLIENT_SECRET:"fixture",ROBLOX_REDIRECT_URI:`http://localhost:${port}/api/roblox/callback`,
  DISCORD_APPLICATION_ID:"fixture",DISCORD_PUBLIC_KEY:"fixture",DISCORD_BOT_TOKEN:"fixture",
  DISCORD_GUILD_ID:"fixture",DISCORD_VERIFIED_ROLE_ID:"fixture",NEXT_PUBLIC_DISCORD_INVITE:"",
  NEXT_TELEMETRY_DISABLED:"1",
};
let next,exited;

try {
  // Public site URL is compiled into the production build. Use the same local
  // origin for both build and start so the OAuth handoff can be checked safely.
  const build = spawn(process.execPath,["node_modules/next/dist/bin/next","build"],{env,stdio:"inherit"});
  assert.equal((await once(build,"exit"))[0],0,"Local production build failed.");
  next = spawn(process.execPath,["node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","--port",String(port)],{env,stdio:"inherit"});
  exited = once(next,"exit");
  let ready = false;
  for (let attempt=0;attempt<60 && next.exitCode===null;attempt++) {
    try {
      const res = await fetch(`http://localhost:${port}/api/registration`,{signal:AbortSignal.timeout(1000)});
      if (res.ok && (await res.json()).open===false) { ready=true;break; }
    } catch { /* Server is starting. */ }
    await delay(500);
  }
  assert.ok(ready,"Local app did not start with closed registration.");
  const check=spawn(process.execPath,["scripts/check-public-integration.mjs",String(port)],{stdio:"inherit",env});
  const [code]=await once(check,"exit");
  assert.equal(code,0,"Local integration checks failed.");
  const get = async(path)=>{
    const response = await fetch(`http://localhost:${port}${path}`,{signal:AbortSignal.timeout(10000)});
    assert.equal(response.status,200,path);
    return response.json();
  };
  const current=await get("/api/games");
  assert.equal(current.season,2);
  assert.equal(current.items.length,2);
  assert.ok(current.items.find(g=>g.id===gameId).score);
  assert.equal(current.items.find(g=>g.round===2).score,null);
  const archived=await get("/api/games?season=1");
  assert.equal(archived.items.length,1);
  assert.equal(archived.items[0].home.division,"Division II");
  const stats=await get("/api/games?view=stats&stage=regular");
  assert.equal(stats.items[0].players[0].totals.points,3);
  assert.equal(stats.items[0].players[0].totals.appearances,1);
  assert.equal((await get("/api/games?game="+gameId)).items[0].score.lines.length,2);
  assert.equal((await get("/api/rankings")).items.length,32);
  console.log("PASS local active season, archive, verified scores, statistics and ranking release");
  assert.deepEqual(unexpected,[],"Unexpected requests to the read-only fixture.");
} finally {
  if (next) {
    next.kill();
    await exited;
  }
  await new Promise(resolve=>fixture.close(resolve));
}
