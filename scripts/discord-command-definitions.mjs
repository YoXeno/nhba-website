const user = (required=true) => ({type:6,name:"player",description:"NHBA Discord member",required});
const school = (required=true) => ({type:3,name:"school",description:"NHBA school name or slug",required,max_length:120});
const game = () => ({type:3,name:"game",description:"Game UUID from the NHBA website",required:true,max_length:36});
const details = (max_length=1500)=>({type:3,name:"details",description:"Announcement text",required:true,max_length});
const command=(name,description,options=[])=>({name,description,type:1,options});
export const commands=[
  command("cmds","List NHBA commands"),
  command("verify","Link Discord and Roblox on the NHBA website"),
  command("profile","Open a verified player's public profile",[user(false)]),
  command("stats","Show verified career statistics",[user(false)]),
  command("offers","Review and respond to your pending offers"),
  command("roster","Show the public roster for an NHBA school",[school()]),
  command("schedule","Show upcoming NHBA games",[school(false)]),
  command("rankings","Show published weekly Elo rankings",[{type:3,name:"region",description:"Limit to a region",required:false,choices:["South","West","Midwest","Northeast"].map(v=>({name:v,value:v}))}]),
  command("eligibility","Check your own eligibility and suspensions"),
  command("sign","Issue a 48-hour offer to a verified player at your assigned school",[user()]),
  command("release","Grant an active player release permission at your assigned school",[user()]),
  command("rescind","Withdraw an outstanding offer issued by your school",[user()]),
  command("myteam","Show your assigned school roster and applications"),
  command("tryouts","Publish a tryout announcement for your assigned school",[details(1000)]),
  command("pregame","Check eligibility counts for an assigned game",[game()]),
  command("reportgame","Open your assigned game reporting portal"),
  command("syncschools","Founder and Overseer: match existing school roles"),
  command("syncroles","Resync your verified Eligible role"),
  command("suspend","Leadership: issue a suspension from an open moderation or integrity case",[user(),{type:3,name:"case",description:"Open case UUID from the staff portal",required:true,max_length:36},{type:4,name:"games",description:"Number of games",required:true,min_value:1,max_value:100},details()]),
  command("unsuspend","Open staff suspension review",[user()]),
  command("inspect","Authorized staff: review player eligibility",[user()]),
  command("gameinfo","Show public game information",[game()]),
  command("forfeit","Leadership: open an evidence-based forfeit review",[game(),details()]),
  command("leaguecontrols","Staff: view current league controls"),
  command("announce","Leadership: publish an official league announcement",[details()]),
];
