import { getPortalAccess, rpcAccess } from "@/lib/portal-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { authorizedPost, failure, reply } from "@/lib/results/http";
import { listDeliveryChannels, readChannelSettings } from "@/lib/discord-channels";
import { destinations, validateChannels } from "@/lib/discord-channel-policy";

export async function GET() {
  try {
    const access=await getPortalAccess();
    if(!access.signedIn) return failure(401,"Sign in required.");
    if(!access.isLeadership||!access.authId) return failure(403,"Founder or Overseer required.");
    const [saved,channels]=await Promise.all([readChannelSettings(createAdminClient()),listDeliveryChannels()]);
    return reply({...saved,channels});
  }catch{return failure(503,"Discord channel settings unavailable. Check bot configuration and the database migration.");}
}

export async function POST(request:Request) {
  return authorizedPost(request,async(admin,actor,body,access)=>{
    if(!access.isLeadership) return failure(403,"Founder or Overseer required.");
    const settings=destinations(body.settings);
    if(!settings||typeof body.revision!=="number"||!Number.isSafeInteger(body.revision)||body.revision<0) return failure(400,"Invalid channel settings.");
    const channels=await listDeliveryChannels();
    if(!validateChannels(settings,channels)) return failure(400,"Choose available channels. Choose distinct private destinations. Support alerts must be restricted to leadership, Tickets Support and the NHBA bot.");
    const {data,error}=await admin.rpc("set_discord_channels",{p_access:rpcAccess(access),p_actor:actor,p_revision:body.revision,p_channels:settings});
    if(error) return error.code==="40001"?failure(409,"Settings changed. Refresh and retry."):error.code==="42501"?failure(403,"Founder or Overseer required."):failure(503,"Could not save channel settings.");
    return reply({settings,revision:data,channels});
  });
}
