import { setTimeout as sleep } from "node:timers/promises";

const maxWaitMs=300_000;
const maxRetries=5;
const seconds=value=>value!==null&&value!==undefined&&value!==""&&Number.isFinite(Number(value))&&Number(value)>=0?Number(value):null;
function options(items=[]) {
  return items.map(o=>({
    type:o.type,name:o.name,description:o.description,required:o.required??false,autocomplete:o.autocomplete??false,
    min_length:o.min_length??null,max_length:o.max_length??null,min_value:o.min_value??null,max_value:o.max_value??null,
    choices:(o.choices??[]).map(c=>({name:c.name,value:c.value})),channel_types:o.channel_types??[],options:options(o.options??[]),
  }));
}
function matches(current,desired) {
  return current.name===desired.name&&current.type===desired.type&&current.description===desired.description&&
    JSON.stringify(options(current.options??[]))===JSON.stringify(options(desired.options??[]));
}

// Register individually: preserve other guild commands and never bulk-delete them.
export async function registerGuildCommands({commands,baseUrl,headers,fetcher=fetch,wait=sleep,log=console.log}) {
  let pendingDelay=0;
  async function pause(delay,label) {
    if(delay>maxWaitMs) throw new Error(`Discord requires waiting ${Math.ceil(delay/1000)} seconds before ${label}. Run the same command after that cooldown.`);
    if(delay>0){log(`Discord cooldown: waiting ${Math.ceil(delay/1000)}s before ${label}.`);await wait(delay);}
  }
  async function request(url,init,label) {
    for(let attempt=0;;attempt++){
      if(pendingDelay){const delay=pendingDelay;pendingDelay=0;await pause(delay,label);}
      const response=await fetcher(url,{...init,headers,cache:"no-store"});
      if(response.status===429){
        const body=await response.json().catch(()=>({}));
        const candidates=[seconds(body.retry_after),seconds(response.headers.get("retry-after"))].filter(v=>v!==null);
        if(!candidates.length)throw new Error("Discord rate limited the request without specifying a retry time. Wait before rerunning.");
        const delay=Math.ceil(Math.max(...candidates)*1000)+250;
        if(attempt>=maxRetries||delay>maxWaitMs)throw new Error(`Discord still requires waiting ${Math.ceil(delay/1000)} seconds before ${label}. Run the same command after that cooldown.`);
        await pause(delay,label);continue;
      }
      if(!response.ok)throw new Error(`Discord could not ${label} (${response.status}).`);
      if(response.headers.get("x-ratelimit-remaining")==="0"){
        const reset=seconds(response.headers.get("x-ratelimit-reset-after"));
        if(reset!==null)pendingDelay=Math.ceil(reset*1000)+250;
      }
      return response;
    }
  }
  const current=await (await request(baseUrl,{},"read the application's server commands")).json();
  if(!Array.isArray(current))throw new Error("Discord returned an unexpected list of server commands.");
  let changed=0,unchanged=0;
  for(const definition of commands){
    const existing=current.find(item=>item.name===definition.name&&item.type===definition.type);
    if(existing&&matches(existing,definition)){unchanged++;log(`Already up to date: /${definition.name}`);continue;}
    await request(existing?`${baseUrl}/${encodeURIComponent(existing.id)}`:baseUrl,
      {method:existing?"PATCH":"POST",body:JSON.stringify(definition)},`register /${definition.name}`);
    changed++;log(`Registered /${definition.name} in the configured NHBA Discord server.`);
  }
  return {changed,unchanged};
}
