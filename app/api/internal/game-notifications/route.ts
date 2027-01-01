import { timingSafeEqual } from "node:crypto";
import { dispatchGameNotifications } from "@/lib/game-notifications";

export const maxDuration=120;
async function run(request:Request) {
  const secret=process.env.NHBA_NOTIFICATION_SECRET;
  const received=Buffer.from(request.headers.get("authorization")??"");
  const expected=Buffer.from("Bearer "+(secret??""));
  const headers={"Cache-Control":"no-store"};
  if(!secret||secret.length<32||received.length!==expected.length||!timingSafeEqual(received,expected)){
    return Response.json({error:"Unauthorized"},{status:401,headers});
  }
  try{return Response.json({processed:await dispatchGameNotifications()},{headers});}
  catch{return Response.json({error:"Notification worker unavailable"},{status:503,headers});}
}
export const GET=run;
export const POST=run;
