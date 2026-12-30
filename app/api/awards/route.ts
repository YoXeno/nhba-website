import { createAdminClient } from "@/lib/supabase/admin";
import { failure,reply } from "@/lib/results/http";

export async function GET(request:Request) {
  const params=new URL(request.url).searchParams;
  const season=Number(params.get("season"));
  if (!Number.isSafeInteger(season) || season<1) return failure(400,"Invalid season.");
  try {
    const admin=createAdminClient();
    const category=params.get("record"),stage=params.get("stage");
    if(category) {
      if(!["Points","Rebounds","Assists","Steals","Blocks","Three-Pointers Made","Single-Game Scoring","Single-Season Scoring","Career Scoring"].includes(category) || (stage && !["regular","regional","national"].includes(stage))) return failure(400,"Invalid record category.");
      const {data,error}=await admin.rpc("published_records",{p_season:season,p_category:category,p_stage:stage});
      return error ? failure(503,"Records unavailable.") : reply({items:data});
    }
    const {data,error}=await admin.rpc("published_awards",{p_season:season});
    return error ? failure(503,"Awards unavailable.") : reply({items:data});
  } catch {return failure(503,"Awards unavailable.");}
}
