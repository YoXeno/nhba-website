import assert from "node:assert/strict";
import test from "node:test";
import { postseason } from "../lib/results/bracket.ts";

test("only regional finalists advance, with separate divisions and reversible results",()=>{
  const division="Division I";
  const team=i=>({slug:String(i),division,region:"Region "+Math.floor(i/4)});
  const game=(a,b,round,stage="regional")=>({id:`${stage}-${a}-${b}-${round}`,home:team(a),away:team(b),stage,round,score:{home:2,away:1,kind:"played"}});
  const regionals=[0,4,8,12].flatMap(n=>[game(n,n+1,15),game(n+2,n+3,15),game(n,n+2,16)]);
  const regional=postseason(regionals,division,"Region 0");
  assert.deepEqual(regional.qualifiers.map(s=>s.slug),["0","2"]);
  assert.equal(regional.champion.slug,"0");
  const national=(a,b,w)=>game(a,b,w,"national");
  const games=[...regionals,national(0,4,17),national(2,6,17),national(8,12,17),
    national(10,14,17),national(0,8,18),national(2,10,18),national(0,2,19)];
  const view=()=>postseason(games,division,null);
  assert.equal(view().qualifiers.length,8);
  assert.deepEqual(view().rounds.map(r=>r.length),[4,2,1]);
  assert.equal(view().champion.slug,"0");
  assert.equal(postseason([...regionals,national(0,4,16)],division,null).held,true);
  assert.equal(postseason([...regionals,national(1,4,17)],division,null).held,true);
  assert.equal(postseason([...regionals,game(0,4,16)],division,"Region 0").held,true);
  assert.equal(postseason([...regionals,game(0,4,16)],division,"Region 2").held,false);
  assert.equal(postseason([...regionals,game(0,4,16)],division,null).held,true);
  const duplicate = game(0,3,15);
  assert.equal(postseason([...regionals,duplicate],division,"Region 0").held,true);
  assert.equal(postseason(games,"Division II",null).champion,null);
  games.at(-1).score=null;
  assert.equal(view().champion,null);
  games[0].score=null;
  assert.equal(view().held,true);
  games[0].score={home:2,away:3,kind:"played"};
  assert.equal(view().held,true);
  games[0].score={home:0,away:0,kind:"double-forfeit"};
  assert.equal(postseason(games,division,"Region 0").held,true);
  assert.equal(view().held,true);
});
