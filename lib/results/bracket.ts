import type { School, Summary } from "./public";

// Follow staff assignments in competition order. A result can be withdrawn,
// so rebuild the path from approved games on every read. Never infer a seed.
function bracket(games:Summary[], size:number, field?:School[]) {
  const entrants = new Map<string,School>();
  const rounds = Array.from({length:Math.log2(size)},()=>[] as Summary[]);
  const advances = new Map<string,number>();
  let champion:School | null = null;
  let held = false;
  for (const game of games.sort((a,b)=>a.round-b.round || a.id.localeCompare(b.id))) {
    const {home,away,score} = game;
    const depth = advances.get(home.slug) ?? 0;
    if (depth < 0 || depth >= rounds.length || depth !== (advances.get(away.slug) ?? 0)
      || [home,away].some(s=>field && !field.some(f=>f.slug===s.slug))
      || home.slug===away.slug || rounds[depth].length >= size / (2 ** (depth+1))) {
      held = true;
      break;
    }
    if (depth && rounds[depth-1].some(g=>g.round>=game.round &&
      [g.home.slug,g.away.slug].some(slug=>slug===home.slug || slug===away.slug))) {
      held = true;
      break;
    }
    rounds[depth].push(game);
    for (const school of [home,away]) {
      entrants.set(school.slug,school);
      advances.set(school.slug,-1);
    }
    if (!score) continue;
    const adjudicated=score.kind==="double-forfeit" && [home.slug,away.slug].includes(game.advancing ?? "");
    if (!adjudicated && (score.kind==="double-forfeit" || score.home===score.away)) {
      held = true;
      break;
    }
    const winner = adjudicated ? (game.advancing===home.slug ? home : away) : score.home>score.away ? home : away;
    advances.set(winner.slug,depth+1);
    if (depth===rounds.length-1) champion = winner;
  }
  const finalists = rounds.at(-1)?.[0];
  const qualified = finalists ? [finalists.home,finalists.away] :
    Array.from(entrants.values()).filter(s=>advances.get(s.slug)===rounds.length-1);
  return { rounds, held, champion:held ? null : champion, qualified:held ? [] : qualified };
}

export function postseason(items:readonly Summary[],division:string,region:string|null) {
  const assigned = items.filter(g=>g.stage!=="regular" && (g.home.division===division || g.away.division===division));
  const relevant = region ? assigned.filter(g=>g.stage==="regional" && (g.home.region===region || g.away.region===region)) : assigned;
  const invalid = relevant.some(g=>g.bracketHeld || g.home.division!==g.away.division ||
    (g.stage==="regional" && g.home.region!==g.away.region));
  const regional = (name:string)=>bracket(assigned.filter(g=>g.stage==="regional" && g.home.region===name),4);
  const regions = new Set(assigned.filter(g=>g.stage==="regional").map(g=>g.home.region));
  const regionalBrackets = Array.from(regions).map(regional);
  const field = regionalBrackets.flatMap(b=>b.qualified);
  const national = assigned.filter(g=>g.stage==="national");
  const view = region ? regional(region) : bracket(national,8,field);
  const held = invalid || view.held || (!region && national.length>0 &&
    (regions.size!==4 || field.length!==8 || new Set(field.map(s=>s.slug)).size!==8 ||
      regionalBrackets.some(b=>b.held || b.rounds.flat().some(g=>national.some(n=>n.round<=g.round)))));
  return {rounds:view.rounds, held, champion:held ? null : view.champion,
    qualifiers:held ? [] : region ? view.qualified : field};
}
